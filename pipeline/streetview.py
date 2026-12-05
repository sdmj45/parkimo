#!/usr/bin/env python3
"""开放街景判定路边街段是否收费（试点）。只用 Mapillary / Panoramax（均允许再利用），不用 Google 街景。
判定规则：街段 25 m 内有停车收费机（Mapillary object--parking-meter），或 Gemini 在街景照片里读到地面/标志的"PAYANT"→ paid；
其他一律 unknown（待核实），绝不判 free。结果存 D1 表 streetview_fee（私有），含来源平台、图片 ID、拍摄日期；照片 CC BY-SA，需署名。
验证：对 OSM 已有 fee 标签的街段做同样判定，统计准确度（不需要人工抽查）。人工覆盖（street_feature_overrides）的街段跳过。
用法：python3 -I pipeline/streetview.py [--dept 92] [--limit 150] [--validate 60]
环境：MAPILLARY_TOKEN（可缺，缺则只用 Panoramax）、GEMINI_API_KEY（可缺，缺则只用收费机）、Cloudflare 凭据或 PIPELINE_LOCAL。"""
import argparse, base64, json, math, os, random, re, shutil, subprocess, sys, tempfile, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import cf, llm, osm

from collections import Counter
ERR = Counter()
STAT = {"mly_img": 0, "pan_img": 0, "pan_err": 0, "mly_err": 0, "streets_with_img": 0, "streets": 0}
UA = {"User-Agent": "parkimo-pipeline/1.0"}
MLY = os.environ.get("MAPILLARY_TOKEN", "")
FEE = {"yes": "paid", "no": "free"}
PAN = "https://api.panoramax.xyz/api"
PROMPT = ("Photo taken from a street in France. Answer in JSON only: "
          '{"payant_text": true/false, "meter": true/false, "stalls": true/false}. '
          'payant_text = the word PAYANT is clearly readable painted on the road surface, or a sign clearly says "stationnement payant"/"payant". '
          "meter = a pay-and-display parking machine (horodateur) is clearly visible. stalls = marked parking bays are visible. "
          "Do not guess: if unreadable or absent, answer false.")


def get_json(url, headers=None, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={**UA, **(headers or {})}), timeout=60) as r: return json.loads(r.read())
        except Exception as e:
            if i == tries - 1: ERR[f"{url.split('?')[0].split('/')[2]} {getattr(e, 'code', type(e).__name__)}"] += 1; return None
            time.sleep(3 * (i + 1))


def get_bytes(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r: return r.read()
    except Exception as e: ERR[f"下载照片 {url.split('/')[2]} {getattr(e, 'code', type(e).__name__)}"] += 1; return None


def dist_to_line(p, line):  # p=(lon,lat)，line=[[lon,lat]]，返回米
    best = 1e9
    for a, b in zip(line, line[1:]):
        ax, ay = (a[0] - p[0]) * 73000, (a[1] - p[1]) * 111000
        bx, by = (b[0] - p[0]) * 73000, (b[1] - p[1]) * 111000
        dx, dy = bx - ax, by - ay
        t = 0 if dx == dy == 0 else max(0, min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy)))
        best = min(best, math.hypot(ax + t * dx, ay + t * dy))
    return best


def fetch_streets(dept):
    q = (f'[out:json][timeout:180];area["boundary"="administrative"]["admin_level"="6"]["ref:INSEE"="{dept}"]->.a;'
         'way(area.a)["highway"]["name"][~"^parking:(lane:)?(left|right|both)$"~"."];out geom tags;')
    for i in range(6):
        for ep in osm.OVERPASS:
            try:
                req = urllib.request.Request(ep, data=urllib.parse.urlencode({"data": q}).encode(), headers=UA)
                with urllib.request.urlopen(req, timeout=240) as r: els = json.loads(r.read())["elements"]
                out = []
                for e in els:
                    t, g = e.get("tags", {}), [[p["lon"], p["lat"]] for p in e.get("geometry", [])]
                    if len(g) < 2: continue
                    fees = {FEE[t[k]] for k in t if k.startswith("parking:") and k.endswith(":fee") or k.startswith("parking:fee:") if t.get(k) in FEE}
                    fees |= {FEE[t[k]] for k in ("fee",) if t.get(k) in FEE}
                    out.append({"fid": f"st-way-{e['id']}", "name": t.get("name"), "g": g, "osm_fee": fees.pop() if len(fees) == 1 else None})
                return out
            except Exception: time.sleep(15 + 15 * i)
    raise RuntimeError("Overpass 失败")


def bbox_of(g, pad=0.0003):
    xs, ys = [p[0] for p in g], [p[1] for p in g]
    return min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad


def mly_meters(g):
    """Mapillary 地图要素里 25 m 内的停车收费机；返回 [(id, last_seen)]"""
    if not MLY: return None
    b = bbox_of(g, 0.0004)
    d = get_json("https://graph.mapillary.com/map_features?" + urllib.parse.urlencode({"access_token": MLY, "fields": "id,object_value,geometry,last_seen_at", "object_values": "object--parking-meter", "bbox": ",".join(f"{v:.6f}" for v in b)}))
    if d is None: STAT["mly_err"] += 1; return None
    return [(f["id"], (f.get("last_seen_at") or "")[:10]) for f in d.get("data", []) if dist_to_line(f["geometry"]["coordinates"], g) <= 25]


def mid(g):
    return g[len(g) // 2]


def images(g, mx=3):
    """街段附近的开放街景照片，新→旧；返回 [{src,id,date,url}]"""
    out = []
    x, y = mid(g); pad = 0.00025
    if MLY:
        d = get_json("https://graph.mapillary.com/images?" + urllib.parse.urlencode({"access_token": MLY, "fields": "id,captured_at,thumb_1024_url,is_pano", "bbox": f"{x-pad:.6f},{y-pad:.6f},{x+pad:.6f},{y+pad:.6f}", "limit": 30}))
        for i in (d or {}).get("data", []):
            if i.get("thumb_1024_url") and not i.get("is_pano"): out.append({"src": "mapillary", "id": i["id"], "date": time.strftime("%Y-%m-%d", time.gmtime(i["captured_at"] / 1000)), "url": i["thumb_1024_url"]})
    d = get_json(f"{PAN}/search?" + urllib.parse.urlencode({"bbox": f"{x-pad:.6f},{y-pad:.6f},{x+pad:.6f},{y+pad:.6f}", "limit": 20}))
    if d is None: STAT["pan_err"] += 1
    for i in (d or {}).get("features", []):
        a = i.get("assets", {}); u = (a.get("sd") or a.get("thumb") or {}).get("href")
        if u: out.append({"src": "panoramax", "id": i["id"], "date": (i.get("properties", {}).get("datetime") or "")[:10], "url": u})
    out.sort(key=lambda i: i["date"], reverse=True)
    out = [i for i in out if i["date"] >= f"{time.gmtime().tm_year - 4}-01-01"][:mx]
    STAT["streets"] += 1; STAT["streets_with_img"] += bool(out)
    for i in out: STAT["mly_img" if i["src"] == "mapillary" else "pan_img"] += 1
    return out


class Vision:
    def __init__(self, st, cap):
        self.ok = bool(os.environ.get("GEMINI_API_KEY")); self.cap = cap; self.n = 0; self.ocr_n = 0; self.glm_n = 0; self.glm_bad = 0; self.glm_ok = 0; self.glm_stalls = 0; self.glm_meter = 0; self.glm_cap = min(cap, 400); self.gh_n = 0; self.gh_cap = min(cap, 100); self.gh_models = ["openai/gpt-4.1-mini", "openai/gpt-4o-mini"]; self.model = None
        llm.LIMITS["gemini_sv"] = cap; llm.LIMITS["github_sv"] = cap; llm.LIMITS["glm_sv"] = cap  # 单独计数，不占流水线每日额度
        self.l = llm.LLM(st)
        if not self.ok: self.models = []; return
        d = get_json("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {"x-goog-api-key": os.environ["GEMINI_API_KEY"]})
        names = [m["name"] for m in (d or {}).get("models", []) if "generateContent" in m.get("supportedGenerationMethods", [])]
        self.models = [llm.GEMINI_MODEL] if llm.GEMINI_MODEL else llm.rank_flash(names)[:4]  # 某个模型额度为 0 / 用完时换下一个
        self.model = self.models[0] if self.models else None
        self.ok = bool(self.model)

    def gh(self, img):
        """GitHub Models 视觉（工作流自带 GITHUB_TOKEN，需 permissions: models: read）：gpt-4.1-mini → gpt-4o-mini，新旧入口各试一次"""
        tok = os.environ.get("GITHUB_MODELS_TOKEN")
        if not tok: ERR["GitHub Models：没有 GITHUB_MODELS_TOKEN"] += 1; return None
        if self.gh_n >= self.gh_cap: return None
        hdr = {"Authorization": "Bearer " + tok, "Accept": "application/vnd.github+json", "User-Agent": "parkimo-pipeline/1.0"}
        msg = [{"role": "user", "content": [{"type": "text", "text": PROMPT}, {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + base64.b64encode(img).decode()}}]}]
        for model in self.gh_models:
            for url, name in ((llm.GH_URL, model), (llm.GH_URL_OLD, model.split("/")[-1])):
                try:
                    r = self.l._post("github_sv", url, hdr, {"model": name, "temperature": 0, "messages": msg}, dead_on_429=False)
                    self.gh_n += 1; time.sleep(2)
                    out = llm.parse_json(r["choices"][0]["message"]["content"])
                    self.gh_models = [model] + [m for m in self.gh_models if m != model]
                    return out
                except llm.QuotaExhausted as e: ERR[f"GitHub Models {name} 额度 {str(e)[:40]}"] += 1; self.l.dead.discard("github_sv")
                except Exception as e: ERR[f"GitHub Models {name} {type(e).__name__} {str(e)[:40]}"] += 1
        self.gh_n = self.gh_cap  # 候选都不可用，本次不再试
        return None

    def glm(self, img):
        """z.ai 国际站免费视觉模型 glm-4.6v-flash（定价页标 Free）。模型名写死，绝不调用 FlashX 等付费模型"""
        key = os.environ.get("ZAI_API_KEY")
        if not key or self.glm_n >= self.glm_cap: return None
        body = {"model": "glm-4.6v-flash", "temperature": 0.01, "thinking": {"type": "disabled"}, "messages": [{"role": "user", "content": [{"type": "text", "text": PROMPT}, {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + base64.b64encode(img).decode()}}]}]}
        try:
            r = self.l._post("glm_sv", "https://api.z.ai/api/paas/v4/chat/completions", {"Authorization": "Bearer " + key, "User-Agent": "parkimo-pipeline/1.0"}, body, dead_on_429=False)
            self.glm_n += 1; self.glm_bad = 0; time.sleep(1)  # 免费模型并发 1，顺序调用
            out = llm.parse_json(r["choices"][0]["message"]["content"])
            self.glm_ok += 1; self.glm_stalls += bool(out.get("stalls")); self.glm_meter += bool(out.get("meter"))
            return out
        except llm.QuotaExhausted as e:  # 429"服务繁忙"多半是暂时的：连续 5 次才停用
            ERR[f"GLM 429 {str(e)[:60]}"] += 1; self.glm_bad += 1; time.sleep(30)
            if self.glm_bad >= 5: self.glm_n = self.glm_cap
            self.l.dead.discard("glm_sv"); return None
        except Exception as e: ERR[f"GLM {type(e).__name__} {str(e)[:50]}"] += 1; self.glm_n += 1; return None

    def ocr(self, img):
        """本地 tesseract 法语 OCR：免费不限量的初筛；整张街景里读到 PAYANT 就当作证据"""
        if not shutil.which("tesseract"): ERR["OCR：没装 tesseract"] += 1; return None
        with tempfile.TemporaryDirectory() as d:
            f = os.path.join(d, "i.jpg"); open(f, "wb").write(img)
            try: t = subprocess.run(["tesseract", f, "-", "-l", "fra", "--psm", "11"], capture_output=True, text=True, timeout=60).stdout
            except Exception as e: ERR[f"OCR {type(e).__name__}"] += 1; return None
        self.ocr_n += 1
        return bool(re.search(r"P\s?A\s?Y\s?A\s?N\s?T", t.upper()))

    def gemini(self, img):
        if not self.ok or self.n >= self.cap: return None
        body = {"contents": [{"parts": [{"text": PROMPT}, {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(img).decode()}}]}], "generationConfig": {"temperature": 0, "responseMimeType": "application/json"}}
        try:
            r = self.l._post("gemini_sv", f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent", {"x-goog-api-key": os.environ["GEMINI_API_KEY"]}, body, dead_on_429=False)
            self.n += 1; time.sleep(4)
            return llm.parse_json(r["candidates"][0]["content"]["parts"][0]["text"])
        except llm.QuotaExhausted as e:
            ERR[f"Gemini 额度 {self.model} {str(e)[:50]}"] += 1
            self.l.dead.discard("gemini_sv"); self.models = self.models[1:]
            if self.models: self.model = self.models[0]
            else: self.ok = False
            return None
        except Exception as e: ERR[f"Gemini 出错 {type(e).__name__} {str(e)[:40]}"] += 1; self.n += 1; return None

    def read(self, url):
        """返回 {payant_text, via} 或 None：本地 OCR 初筛 → z.ai GLM-4.6V-Flash（免费）→ GitHub Models → Gemini（交叉/备用）"""
        if self.cap <= 0: return None
        img = get_bytes(url)
        if not img: return None
        if self.ocr(img): return {"payant_text": True, "via": "ocr"}
        r = self.gemini(img)
        if r is not None: return {**r, "via": "gemini"}
        r = self.glm(img)
        if r is not None: return {**r, "via": "glm"}
        r = self.gh(img)
        if r is not None: return {**r, "via": "github"}
        return None


def judge(s, vis):
    """返回 (fee, method, evidence)；fee 为 paid 或 None"""
    meters = mly_meters(s["g"])
    if meters: return "paid", "meter", {"src": "mapillary", "feature": meters[0][0], "seen": meters[0][1]}
    for im in images(s["g"]):
        r = vis.read(im["url"])
        if r and (r.get("payant_text") is True): return "paid", "payant_" + r["via"], {"src": im["src"], "image": im["id"], "date": im["date"]}
    return None, "none", {}


def pct(a, b): return f"{a}/{b} ({100 * a // b}%)" if b else "0/0"


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--dept", default="92"); ap.add_argument("--limit", type=int, default=150); ap.add_argument("--validate", type=int, default=60); ap.add_argument("--gemini-cap", type=int, default=150); ap.add_argument("--no-vision", action="store_true", help="只做收费机检测，不调用识图模型")
    a = ap.parse_args()
    if not (cf.configured() or os.environ.get("PIPELINE_LOCAL")): print("无 Cloudflare 凭据：跳过。"); return 0
    st = cf.Store()
    st.execute_script("CREATE TABLE IF NOT EXISTS streetview_fee (fid TEXT PRIMARY KEY, name TEXT, fee TEXT, method TEXT, src TEXT, ref TEXT, seen TEXT, checked_at TEXT);")
    streets = fetch_streets(a.dept)
    held = {r["fid"] for r in st.query("SELECT fid FROM street_feature_overrides")}  # 人工标过的街段不覆盖
    pool = [s for s in streets if s["fid"] not in held]
    random.seed(time.strftime('%Y-%m-%d', time.gmtime()))
    done = {r["fid"] for r in st.query("SELECT fid FROM streetview_fee")}  # 已判出收费的不再重判，每天换一批新的
    unk, known = [s for s in pool if s["osm_fee"] is None and s["fid"] not in done], [s for s in pool if s["osm_fee"]]
    todo, val = random.sample(unk, min(a.limit, len(unk))), random.sample(known, min(a.validate, len(known)))
    print(f"{a.dept} 省：OSM 有停车标签的街段 {len(streets)} 条，其中有收费标签 {sum(1 for s in streets if s['osm_fee'])} 条；人工覆盖跳过 {len(streets) - len(pool)} 条")
    print(f"MAPILLARY_TOKEN 环境变量长度：{len(MLY)}（0=工作流没拿到，检查变量/Secret 名是否为 MAPILLARY_TOKEN）")
    print(f"Mapillary token：{'有' if MLY else '无（只用 Panoramax，且无收费机检测）'}；Gemini：{'有' if os.environ.get('GEMINI_API_KEY') else '无'}")
    if MLY:  # 探针：巴黎周边一个较大范围，看 Mapillary 接口是否有数据、报什么错
        for what, u in (("images", {"fields": "id", "bbox": "2.2400,48.8900,2.2500,48.8950", "limit": 5}), ("map_features", {"fields": "id,object_value", "object_values": "object--parking-meter", "bbox": "2.2400,48.8900,2.2500,48.8950", "limit": 5})):
            try:
                with urllib.request.urlopen(urllib.request.Request("https://graph.mapillary.com/" + what + "?" + urllib.parse.urlencode({"access_token": MLY, **u}), headers=UA), timeout=60) as r: print(f"Mapillary 探针 {what}：HTTP {r.status}，{len(json.loads(r.read()).get('data', []))} 条")
            except Exception as e: print(f"Mapillary 探针 {what}：{getattr(e, 'code', type(e).__name__)} {(e.read()[:120].decode('utf8', 'replace') if hasattr(e, 'read') else '')}")
    vis = Vision(st, 0 if a.no_vision else a.gemini_cap)
    res = Counter()
    for s in todo:
        fee, method, ev = judge(s, vis)
        res["paid" if fee else "unknown"] += 1
        if fee:
            res[method] += 1
            st.query("INSERT INTO streetview_fee (fid,name,fee,method,src,ref,seen,checked_at) VALUES (?,?,?,?,?,?,?,datetime('now')) ON CONFLICT(fid) DO UPDATE SET fee=excluded.fee,method=excluded.method,src=excluded.src,ref=excluded.ref,seen=excluded.seen,checked_at=excluded.checked_at",
                     (s["fid"], s["name"], fee, method, ev.get("src"), ev.get("feature") or ev.get("image"), ev.get("seen") or ev.get("date")))
    # 验证集：对已有 OSM 收费标签的街段做同样判定（不写库）
    hit = {"paid": [0, 0], "free": [0, 0]}  # [判为 paid 的数量, 总数]
    for s in val:
        fee, method, ev = judge(s, vis)
        hit[s["osm_fee"]][1] += 1
        if fee == "paid": hit[s["osm_fee"]][0] += 1
    print("\n=== 试点报告 ===")
    print(f"待判定街段（OSM 无收费信息）抽样 {len(todo)} 条：判收费 {pct(res['paid'], len(todo))}（收费机 {res['meter']}，照片读到 PAYANT：本地 OCR {res['payant_ocr']} / GLM {res['payant_glm']} / GitHub Models {res['payant_github']} / Gemini {res['payant_gemini']}），其余 {res['unknown']} 条待核实")
    print(f"验证集（OSM 已标收费）：判出收费 {pct(*hit['paid'])}（召回）")
    print(f"验证集（OSM 已标免费）：误判收费 {pct(*hit['free'])}（假阳性；越低越好）")
    print(f"街景照片覆盖：{pct(STAT['streets_with_img'], STAT['streets'])} 条街段附近有近 4 年的照片（Mapillary {STAT['mly_img']} 张 / Panoramax {STAT['pan_img']} 张，Panoramax 请求失败 {STAT['pan_err']} 次）")
    print("错误统计：" + (", ".join(f"{k}×{v}" for k, v in ERR.most_common(8)) or "无"))
    print(f"Mapillary 请求失败 {STAT['mly_err']} 次；OCR {vis.ocr_n} 张、GLM 成功读出 {vis.glm_ok} 张（其中看到停车格 {vis.glm_stalls}、收费机 {vis.glm_meter}）、GitHub Models {vis.gh_n} 次、Gemini {vis.n} 次（上限 {a.gemini_cap}）")
    return 0


if __name__ == "__main__": sys.exit(main())
