#!/usr/bin/env python3
"""诊断 API key / 额度：各打一次最小请求（Gemini 普通、Gemini+搜索、Mistral），只打印状态码和 Google/Mistral 的额度说明，不打印内容。"""
import json, os, sys, urllib.error, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def call(name, url, headers, body):
    try:
        req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", **headers})
        with urllib.request.urlopen(req, timeout=90) as r: print(f"{name}: HTTP {r.status} OK")
    except urllib.error.HTTPError as e:
        try: d = json.loads(e.read()).get("error", {}); detail = f"{d.get('status')} {str(d.get('message'))[:300]}"
        except Exception: detail = ""
        print(f"{name}: HTTP {e.code} {detail}")
    except Exception as e: print(f"{name}: {type(e).__name__}")


def main():
    gk, mk = os.environ.get("GEMINI_API_KEY"), os.environ.get("MISTRAL_API_KEY")
    if gk:
        ms = []
        try:
            with urllib.request.urlopen(urllib.request.Request("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", headers={"x-goog-api-key": gk}), timeout=60) as r:
                ms = [m["name"][7:] for m in json.loads(r.read()).get("models", []) if "generateContent" in m.get("supportedGenerationMethods", [])]
            print(f"ListModels: OK，{len(ms)} 个可 generateContent 的模型")
        except urllib.error.HTTPError as e: print(f"ListModels: HTTP {e.code}")
        from llm import rank_flash
        cands = rank_flash(["models/" + m for m in ms])[:2] + [m for m in ms if m.endswith("flash-lite")][:1] + [m for m in ms if m.startswith("gemma")][:1]
        for m in cands:
            u = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent"; h = {"x-goog-api-key": gk}
            call(f"Gemini {m} 普通", u, h, {"contents": [{"parts": [{"text": "OK?"}]}]})
            call(f"Gemini {m} +搜索", u, h, {"contents": [{"parts": [{"text": "Capitale de la France ?"}]}], "tools": [{"google_search": {}}]})
    else: print("没有 GEMINI_API_KEY")
    if mk: call("Mistral small", "https://api.mistral.ai/v1/chat/completions", {"Authorization": "Bearer " + mk}, {"model": "mistral-small-latest", "messages": [{"role": "user", "content": "OK?"}], "max_tokens": 5})
    else: print("没有 MISTRAL_API_KEY")


if __name__ == "__main__": main()
