#!/usr/bin/env python3
"""街景识别准确率测试：用库里已核实的街段（收费/免费是已知真值）找附近 Panoramax 街景，让免费视觉模型判断。
日志只打印汇总数字（命中率、混淆矩阵），不打印街名等数据内容。"""
import base64, collections, json, os, sys, urllib.parse, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cf
from probe2 import get, UA

Q = ("Regarde cette photo de rue. Réponds UNIQUEMENT en JSON : "
     '{"signe":"payant|zone_bleue|interdit|autre|aucun","horodateur":true|false,"marquage_jaune":true|false}. '
     '"payant" = panneau B6d/stationnement payant ou horodateur visible ; "zone_bleue" = panneau ou marquage bleu ; "interdit" = panneau d\'interdiction ou ligne jaune continue ; "aucun" = aucun signe de stationnement visible.')
N_PER = int(os.environ.get("PROBE3_PER", "12"))


def ask(img):
    acct, tok = os.environ["CLOUDFLARE_ACCOUNT_ID"], os.environ["CLOUDFLARE_API_TOKEN"]
    data = "data:image/jpeg;base64," + base64.b64encode(img).decode()
    body = {"model": "@cf/meta/llama-4-scout-17b-16e-instruct", "max_tokens": 120, "temperature": 0, "messages": [{"role": "user", "content": [{"type": "text", "text": Q}, {"type": "image_url", "image_url": {"url": data}}]}]}
    req = urllib.request.Request(f"https://api.cloudflare.com/client/v4/accounts/{acct}/ai/v1/chat/completions", data=json.dumps(body).encode(), headers={"Authorization": "Bearer " + tok, "Content-Type": "application/json", "User-Agent": UA})
    with urllib.request.urlopen(req, timeout=120) as r: out = json.loads(r.read())
    from llm import parse_json
    return parse_json(out["choices"][0]["message"]["content"]) or {}, (out.get("usage") or {}).get("neurons", 0)


def main():
    st = cf.Store()
    rows = st.query("SELECT street, fee, geom FROM segments WHERE insee='92002' AND kind='rule' AND status='verified' AND geom IS NOT NULL")
    by = {"paid": [], "free": []}; seen = set()
    for r in rows:
        if r["street"] in seen or r["fee"] not in by: continue
        try: lines = json.loads(r["geom"]); ln = max(lines, key=len); x, y = ln[len(ln) // 2]
        except Exception: continue
        seen.add(r["street"]); by[r["fee"]].append((x, y))
    print(f"可用街段：收费 {len(by['paid'])}，免费 {len(by['free'])}")
    conf = collections.Counter(); neurons = 0; noimg = 0
    for fee, pts in by.items():
        for x, y in pts[:N_PER]:
            d = 0.0004
            try: j = get("https://api.panoramax.xyz/api/search?" + urllib.parse.urlencode({"bbox": f"{x-d},{y-d},{x+d},{y+d}", "limit": 4}))
            except Exception: noimg += 1; continue
            fs = j.get("features", [])
            if not fs: noimg += 1; continue
            u = ((fs[0].get("assets") or {}).get("sd") or {}).get("href")
            try:
                v, n = ask(get(u, raw=True)); neurons += n
            except Exception as e: print("识别出错", type(e).__name__); continue
            conf[(fee, v.get("signe", "?") if isinstance(v, dict) else "?", bool(v.get("horodateur")))] += 1
    print(f"附近没有街景图的街段：{noimg}；用掉 Neurons 约 {int(neurons)}")
    print("真值 / 模型判断 / 看到horodateur → 张数：")
    for k, n in sorted(conf.items()): print("  ", k, n)
    paid = [(k, n) for k, n in conf.items() if k[0] == "paid"]; free = [(k, n) for k, n in conf.items() if k[0] == "free"]
    hit_p = sum(n for k, n in paid if k[1] == "payant" or k[2]); hit_f = sum(n for k, n in free if not (k[1] == "payant" or k[2]))
    print(f"收费街段识别为收费：{hit_p}/{sum(n for _, n in paid)}；免费街段未误判为收费：{hit_f}/{sum(n for _, n in free)}")
    return 0


if __name__ == "__main__": sys.exit(main())
