#!/usr/bin/env python3
"""诊断 API key / 额度：各打一次最小请求（Gemini 普通、Gemini+搜索、Groq），只打印状态码和 Google/Groq 的额度说明，不打印内容。"""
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


def cfai_shape():
    """Workers AI 返回的结构：只打印字段名、长度和 finish_reason，不打印内容"""
    acct, tok = os.environ.get("CLOUDFLARE_ACCOUNT_ID"), os.environ.get("CLOUDFLARE_API_TOKEN")
    from llm import CFAI_PREF
    for m in CFAI_PREF:
        for rf in (True, False):
            body = {"model": m, "max_tokens": 4096, "temperature": 0, "messages": [{"role": "user", "content": 'Réponds uniquement par un objet JSON {"ok":true,"n":3}.'}]}
            if rf: body["response_format"] = {"type": "json_object"}
            try:
                req = urllib.request.Request(f"https://api.cloudflare.com/client/v4/accounts/{acct}/ai/v1/chat/completions", data=json.dumps(body).encode(), headers={"Authorization": "Bearer " + tok, "Content-Type": "application/json", "User-Agent": "parkimo-pipeline/1.0"})
                with urllib.request.urlopen(req, timeout=120) as r: o = json.loads(r.read())
                ch = (o.get("choices") or [{}])[0]; msg = ch.get("message") or {}
                print(f"cfai {m.split('/')[-1]} json_mode={rf}：message 字段 { {k: (len(v) if isinstance(v, str) else type(v).__name__) for k, v in msg.items()} }，finish={ch.get('finish_reason')}，顶层字段 {sorted(o)}")
            except urllib.error.HTTPError as e: print(f"cfai {m.split('/')[-1]} json_mode={rf}：HTTP {e.code}")
            except Exception as e: print(f"cfai {m.split('/')[-1]} json_mode={rf}：{type(e).__name__}")


def main():
    gk, mk = os.environ.get("GEMINI_API_KEY"), os.environ.get("GROQ_API_KEY")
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
    if mk:
        try:
            with urllib.request.urlopen(urllib.request.Request("https://api.groq.com/openai/v1/models", headers={"Authorization": "Bearer " + mk, "User-Agent": "parkimo-pipeline/1.0"}), timeout=60) as r:
                ids = [m["id"] for m in json.loads(r.read()).get("data", [])]
            print(f"Groq ListModels: OK，{len(ids)} 个模型")
            from llm import rank_groq
            for m in rank_groq(ids)[:2]:
                call(f"Groq {m}", "https://api.groq.com/openai/v1/chat/completions", {"Authorization": "Bearer " + mk, "User-Agent": "parkimo-pipeline/1.0"}, {"model": m, "messages": [{"role": "user", "content": "OK?"}], "max_tokens": 5})
        except urllib.error.HTTPError as e: print(f"Groq ListModels: HTTP {e.code}")
    else: print("没有 GROQ_API_KEY")
    gt = os.environ.get("GITHUB_MODELS_TOKEN")
    if gt:
        from llm import GH_PREF, GH_URL
        for m in GH_PREF[:3]: call(f"GitHub Models {m}", GH_URL, {"Authorization": "Bearer " + gt, "Accept": "application/vnd.github+json", "User-Agent": "parkimo-pipeline/1.0"}, {"model": m, "messages": [{"role": "user", "content": "OK?"}], "max_tokens": 5})
    else: print("没有 GITHUB_MODELS_TOKEN")


if __name__ == "__main__":
    main()
    cfai_shape()
