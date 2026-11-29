"""Gemini（可联网搜索）和 Mistral 的最小客户端，只用标准库。按日调用额度计数，写入 D1 usage 表。
API key 只从环境变量读（GEMINI_API_KEY / MISTRAL_API_KEY），不打印任何请求或响应内容。"""
import json, os, re, time, urllib.error, urllib.request

GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
MISTRAL_MODEL = os.environ.get("MISTRAL_MODEL", "mistral-small-latest")
LIMITS = {"gemini": int(os.environ.get("GEMINI_DAILY_CALLS", "200")), "mistral": int(os.environ.get("MISTRAL_DAILY_CALLS", "400"))}


class QuotaExhausted(Exception):
    """当日免费额度用完（本地计数或服务端 429）：停止该提供商，明天继续。"""


def today():
    return time.strftime("%Y-%m-%d", time.gmtime())


class LLM:
    def __init__(self, store):
        self.store = store
        self.dead = set()

    def _count(self, provider):
        if provider in self.dead: raise QuotaExhausted(provider)
        rows = self.store.query("SELECT calls FROM usage WHERE day=? AND provider=?", (today(), provider))
        if rows and rows[0]["calls"] >= LIMITS[provider]: self.dead.add(provider); raise QuotaExhausted(provider)
        self.store.query("INSERT INTO usage (day, provider, calls) VALUES (?,?,1) ON CONFLICT(day, provider) DO UPDATE SET calls = calls + 1", (today(), provider))

    def left(self, provider):
        if provider in self.dead: return 0
        rows = self.store.query("SELECT calls FROM usage WHERE day=? AND provider=?", (today(), provider))
        return LIMITS[provider] - (rows[0]["calls"] if rows else 0)

    def _post(self, provider, url, headers, body):
        self._count(provider)
        for i in range(3):
            req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", **headers})
            try:
                with urllib.request.urlopen(req, timeout=180) as r: return json.loads(r.read())
            except urllib.error.HTTPError as e:
                if e.code == 429:
                    if i == 2: self.dead.add(provider); raise QuotaExhausted(provider) from None
                    time.sleep(20 * (i + 1)); continue
                if e.code >= 500 and i < 2: time.sleep(5 * (i + 1)); continue
                raise RuntimeError(f"{provider} HTTP {e.code}") from None
            except (urllib.error.URLError, TimeoutError):
                if i < 2: time.sleep(5); continue
                raise RuntimeError(f"{provider} 网络错误") from None

    def gemini(self, prompt, search=False, schema=None):
        """返回 (文本, grounding 里的网页标题列表)。search=True 时启用 Google 搜索（此时不能同时强制 JSON）。"""
        body = {"contents": [{"role": "user", "parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0}}
        if search: body["tools"] = [{"google_search": {}}]
        else: body["generationConfig"]["responseMimeType"] = "application/json"
        r = self._post("gemini", f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent", {"x-goog-api-key": os.environ["GEMINI_API_KEY"]}, body)
        c = (r.get("candidates") or [{}])[0]
        text = "".join(p.get("text", "") for p in (c.get("content") or {}).get("parts", []))
        chunks = ((c.get("groundingMetadata") or {}).get("groundingChunks")) or []
        return text, [(x.get("web") or {}).get("title", "") for x in chunks]

    def mistral(self, prompt):
        r = self._post("mistral", "https://api.mistral.ai/v1/chat/completions", {"Authorization": "Bearer " + os.environ["MISTRAL_API_KEY"]},
                       {"model": MISTRAL_MODEL, "temperature": 0, "response_format": {"type": "json_object"}, "messages": [{"role": "user", "content": prompt}]})
        return r["choices"][0]["message"]["content"]


def parse_json(text):
    """容错：去掉 ```json 围栏，取第一个 {...} 或 [...]。失败返回 None。"""
    if not text: return None
    t = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.M).strip()
    for m in (t, *re.findall(r"(\{.*\}|\[.*\])", t, flags=re.S)):
        try: return json.loads(m)
        except ValueError: continue
    return None
