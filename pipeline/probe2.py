#!/usr/bin/env python3
"""街景识别可行性：Panoramax 在 92 省各市镇市中心的覆盖（数量、年份），并拿几张图交给免费视觉模型认路牌。只打印数量和模型对公共街景的简短描述。"""
import base64, collections, json, os, sys, urllib.parse, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
UA = "parkimo-pipeline/1.0 (+https://github.com/sdmj45/parkimo; open data research)"
PLACES = {"Antony": (2.2975, 48.7535), "Courbevoie": (2.2570, 48.8970), "Boulogne-Billancourt": (2.2400, 48.8350), "Colombes": (2.2530, 48.9230), "Clamart": (2.2640, 48.8010), "Nanterre": (2.2070, 48.8920), "Levallois-Perret": (2.2880, 48.8960), "Issy-les-Moulineaux": (2.2730, 48.8240)}


def get(url, raw=False, timeout=60):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=timeout) as r:
        b = r.read(); return b if raw else json.loads(b)


def coverage():
    sample = None
    for name, (x, y) in PLACES.items():
        d = 0.003  # 约 ±300 m
        try: j = get("https://api.panoramax.xyz/api/search?" + urllib.parse.urlencode({"bbox": f"{x-d},{y-d},{x+d},{y+d}", "limit": 100}))
        except Exception as e: print(f"Panoramax {name}：{type(e).__name__}"); continue
        fs = j.get("features", []); yrs = collections.Counter((f.get("properties", {}).get("datetime") or "?")[:4] for f in fs)
        print(f"Panoramax {name} 市中心 600 米见方：{len(fs)} 张（上限 100），年份 {dict(sorted(yrs.items()))}")
        if fs and sample is None: sample = fs
    return sample


def vision(sample):
    imgs = []
    for f in (sample or [])[:3]:
        a = (f.get("assets") or {}); u = (a.get("sd") or a.get("thumb") or {}).get("href")
        if u:
            try: imgs.append(get(u, raw=True))
            except Exception as e: print("下载街景图失败", type(e).__name__)
    print(f"取到 {len(imgs)} 张街景图，大小 {[len(b) // 1024 for b in imgs]} KB")
    q = "Décris les panneaux de stationnement et les marquages au sol visibles sur cette photo de rue (panneau B6d, zone bleue, stationnement payant, interdit, ligne jaune, horodateur). Si tu n'en vois aucun, dis-le. 2 phrases."
    acct, tok = os.environ.get("CLOUDFLARE_ACCOUNT_ID"), os.environ.get("CLOUDFLARE_API_TOKEN")
    for b in imgs:
        data = "data:image/jpeg;base64," + base64.b64encode(b).decode()
        for model in ("@cf/meta/llama-3.2-11b-vision-instruct", "@cf/meta/llama-4-scout-17b-16e-instruct"):
            try:
                req = urllib.request.Request(f"https://api.cloudflare.com/client/v4/accounts/{acct}/ai/v1/chat/completions", data=json.dumps({"model": model, "max_tokens": 200, "messages": [{"role": "user", "content": [{"type": "text", "text": q}, {"type": "image_url", "image_url": {"url": data}}]}]}).encode(), headers={"Authorization": "Bearer " + tok, "Content-Type": "application/json", "User-Agent": UA})
                with urllib.request.urlopen(req, timeout=120) as r: out = json.loads(r.read())
                print(f"视觉 {model.split('/')[-1]}：", (out["choices"][0]["message"]["content"] or "")[:300].replace("\n", " "), "| usage", out.get("usage"))
            except urllib.error.HTTPError as e:
                try: msg = str(json.loads(e.read()).get("errors"))[:200]
                except Exception: msg = ""
                print(f"视觉 {model.split('/')[-1]}：HTTP {e.code} {msg}")
            except Exception as e: print(f"视觉 {model.split('/')[-1]}：{type(e).__name__}")


if __name__ == "__main__":
    vision(coverage())
