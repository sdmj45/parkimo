#!/usr/bin/env python3
"""街道级数据途径探测：开放数据门户里的停车区 GIS 图层、Panoramax 街景覆盖。只访问公开开放接口，打印数据集标题/数量等公开元信息。"""
import json, sys, urllib.parse, urllib.request

UA = "parkimo-pipeline/1.0 (+https://github.com/sdmj45/parkimo; open data research)"


def get(url, timeout=60):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"}), timeout=timeout) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, None
    except Exception as e: return type(e).__name__, None


def datagouv():
    seen = set()
    for q in ["stationnement payant voirie", "zones de stationnement payant", "stationnement sur voirie Hauts-de-Seine", "stationnement réglementé voirie", "zone bleue stationnement", "emplacements de stationnement voirie"]:
        st, j = get("https://www.data.gouv.fr/api/1/datasets/?" + urllib.parse.urlencode({"q": q, "page_size": 15}))
        print(f"data.gouv.fr 搜索「{q}」：HTTP {st}")
        for d in (j or {}).get("data", []):
            if d["id"] in seen: continue
            seen.add(d["id"])
            fm = sorted({(r.get("format") or "?").lower() for r in d.get("resources", [])})
            org = (d.get("organization") or {}).get("name", "-")
            print(f"  - {d['title'][:80]} | {org[:40]} | {','.join(fm)[:40]} | {d['page'].split('/')[-2]}")


def odsportal(name, base):
    for q in ["stationnement", "parking"]:
        st, j = get(f"{base}/api/explore/v2.1/catalog/datasets?" + urllib.parse.urlencode({"where": f'search("{q}")', "limit": 20, "select": "dataset_id,metas"}))
        print(f"{name} 搜索「{q}」：HTTP {st}，{(j or {}).get('total_count', '-')} 个")
        for d in (j or {}).get("results", [])[:12]: print(f"  - {d.get('dataset_id')}")


def panoramax():
    for name, bbox in [("Antony", "2.28,48.74,2.32,48.77"), ("Courbevoie", "2.23,48.89,2.27,48.91"), ("Boulogne", "2.21,48.82,2.26,48.85"), ("Colombes", "2.23,48.91,2.28,48.94")]:
        st, j = get("https://api.panoramax.xyz/api/search?" + urllib.parse.urlencode({"bbox": bbox, "limit": 1}))
        print(f"Panoramax {name}：HTTP {st}，匹配 {(j or {}).get('context', {}).get('matched', (j or {}).get('numberMatched', '-'))} 张，返回字段 {sorted((j or {}).keys())[:6]}")


def main():
    for f in (datagouv, panoramax, lambda: odsportal("CD92 开放数据", "https://data.hauts-de-seine.fr"), lambda: odsportal("OpenData Paris", "https://opendata.paris.fr"), lambda: odsportal("Île-de-France 开放数据", "https://data.iledefrance.fr")):
        try: f()
        except Exception as e: print("探测出错：", type(e).__name__)
    return 0


if __name__ == "__main__": sys.exit(main())
