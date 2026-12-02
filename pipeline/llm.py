"""Gemini（可联网搜索）和 Groq（OpenAI 兼容接口）的最小客户端，只用标准库。按日调用额度计数，写入 D1 usage 表。
API key 只从环境变量读（GEMINI_API_KEY / GROQ_API_KEY），不打印任何请求或响应内容。"""
import json, os, re, time, urllib.error, urllib.request

GEMINI_MODEL = os.environ.get("GEMINI_MODEL") or ""  # 为空则向 API 查询可用模型，自动选最新的 flash
GROQ_MODEL = os.environ.get("GROQ_MODEL") or ""  # 为空则向 Groq 查询可用模型，自动选 llama 70b / gpt-oss
LIMITS = {"gemini": int(os.environ.get("GEMINI_DAILY_CALLS", "200")), "groq": int(os.environ.get("GROQ_DAILY_CALLS", "400")), "groq2": int(os.environ.get("GROQ2_DAILY_CALLS", "400")), "github": int(os.environ.get("GITHUB_DAILY_CALLS", "120")), "cerebras": int(os.environ.get("CEREBRAS_DAILY_CALLS", "400")), "cfai": int(os.environ.get("CFAI_DAILY_CALLS", "40"))}
CFAI_MODEL = os.environ.get("CFAI_MODEL", "")
CFAI_NEURONS = int(os.environ.get("CFAI_DAILY_NEURONS", "7000"))  # 免费额度是每天 10,000 Neurons；留余量，自己按用量计数，到了就停
# 每百万 token 的 Neurons（Cloudflare 公布价）：(输入, 输出)；未列出的模型按最贵的估
CFAI_RATE = {"gpt-oss-120b": (31818, 68182), "llama-3.3-70b": (26668, 204805), "llama-4-scout": (24545, 77273)}
CFAI_PREF = ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/openai/gpt-oss-120b"]
CEREBRAS_MODEL = os.environ.get("CEREBRAS_MODEL", "")
CEREBRAS_PREF = ["gpt-oss-120b", "llama-3.3-70b", "qwen-3-235b-a22b-instruct-2507", "llama3.1-8b"]
GITHUB_MODEL = os.environ.get("GITHUB_MODEL", "")
GH_URL = "https://models.github.ai/inference/chat/completions"
GH_URL_OLD = "https://models.inference.ai.azure.com/chat/completions"
GH_PREF = ["openai/gpt-4.1-mini", "openai/gpt-4o-mini", "openai/gpt-4.1", "openai/gpt-4o", "meta/llama-3.3-70b-instruct"]


class QuotaExhausted(Exception):
    """当日免费额度用完（本地计数或服务端 429）：停止该提供商，明天继续。"""


def today():
    return time.strftime("%Y-%m-%d", time.gmtime())


def rank_flash(names):
    """ListModels 的名字 → 按优先级排序的 flash 模型（稳定版按版本从新到旧，其后是其他 flash 变体，排除 lite/image/tts 等）"""
    stable, other = [], []
    for n in names:
        m = re.fullmatch(r"models/gemini-(\d+(?:\.\d+)?)-flash", n)
        if m: stable.append((float(m.group(1)), n[len("models/"):]))
        elif "flash" in n and not re.search(r"lite|image|tts|live|exp|thinking|audio|8b", n): other.append(n[len("models/"):])
    return [n for _, n in sorted(stable, reverse=True)] + sorted(other, reverse=True)


def rank_gemma(names):
    """带搜索用：Gemma 指令版（it），版本、体量从大到小。免费层里 flash 的"搜索"额度为 0，但 gemma 可用（2026-11-29 diag 实测）"""
    out = []
    for n in names:
        m = re.fullmatch(r"models/(gemma-(\d+)-(\d+)b[\w-]*-it)", n)
        if m: out.append((int(m.group(2)), int(m.group(3)), m.group(1)))
    return [x[2] for x in sorted(out, reverse=True)]


def pick_flash(names):
    r = rank_flash(names)
    return r[0] if r else None


class LLM:
    def __init__(self, store):
        self.store = store
        self.dead = set()
        self.models = {}  # mode(search/plain) → 候选模型列表

    def _count(self, provider):
        if provider in self.dead: raise QuotaExhausted(provider)
        rows = self.store.query("SELECT calls FROM usage WHERE day=? AND provider=?", (today(), provider))
        if rows and rows[0]["calls"] >= LIMITS[provider]: self.dead.add(provider); raise QuotaExhausted(provider)
        self.store.query("INSERT INTO usage (day, provider, calls) VALUES (?,?,1) ON CONFLICT(day, provider) DO UPDATE SET calls = calls + 1", (today(), provider))

    def left(self, provider):
        if provider in self.dead: return 0
        rows = self.store.query("SELECT calls FROM usage WHERE day=? AND provider=?", (today(), provider))
        n = LIMITS[provider] - (rows[0]["calls"] if rows else 0)
        if provider == "cfai":  # 再按 Neurons 预算折算成还能调几次（按每次约 250 Neurons 估）
            used = self.store.query("SELECT calls FROM usage WHERE day=? AND provider='cfai_neurons'", (today(),))
            n = min(n, (CFAI_NEURONS - (used[0]["calls"] if used else 0)) // 250)
        return n

    def _post(self, provider, url, headers, body, dead_on_429=True):
        self._count(provider)
        for i in range(3):
            req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", **headers})
            try:
                with urllib.request.urlopen(req, timeout=180) as r:
                    raw = r.read(); ctype = r.headers.get("Content-Type", "")
                try: return json.loads(raw)
                except ValueError:  # 200 但正文不是 JSON：只记提供商/类型/长度，重试；仍不行就报错（不含内容）
                    print(f"  {provider} 响应不是 JSON（HTTP {r.status}，类型 {ctype[:40]}，{len(raw)} 字节）" + (f" 内容 {raw[:20]!r}" if len(raw) <= 20 else ""))  # 极短正文是服务端的状态词，不含数据
                    if i < 2: time.sleep(5 * (i + 1)); continue
                    raise RuntimeError(f"{provider} 响应不是 JSON") from None
            except urllib.error.HTTPError as e:
                if e.code == 429:
                    if i == 2:
                        if dead_on_429: self.dead.add(provider)
                        try: d = json.loads(e.read()).get("error", {}); detail = f"{d.get('status')} {str(d.get('message'))[:160]}"
                        except Exception: detail = ""
                        raise QuotaExhausted(f"{provider} 429 {detail}".strip()) from None
                    time.sleep(20 * (i + 1)); continue
                if e.code in (401, 402, 403) and provider != "gemini":  # key 无效 / 未开通计划：当天不再试，不消耗市镇的重试次数
                    self.dead.add(provider); raise QuotaExhausted(f"{provider} HTTP {e.code}（key 无效或未启用免费计划）") from None
                if e.code >= 500 and i < 2: time.sleep(10 * (i + 1)); continue
                raise RuntimeError(f"{provider} HTTP {e.code}") from None
            except (urllib.error.URLError, TimeoutError):
                if i < 2: time.sleep(5); continue
                raise RuntimeError(f"{provider} 网络错误") from None

    def _resolve_models(self):
        req = urllib.request.Request("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"]})
        try:
            with urllib.request.urlopen(req, timeout=60) as r: ms = json.loads(r.read()).get("models", [])
        except urllib.error.HTTPError as e: raise RuntimeError(f"gemini ListModels HTTP {e.code}") from None
        names = [m["name"] for m in ms if "generateContent" in m.get("supportedGenerationMethods", [])]
        flash, gemma = rank_flash(names)[:3], rank_gemma(names)[:2]
        if GEMINI_MODEL: flash = [GEMINI_MODEL]
        if not flash and not gemma: raise RuntimeError("gemini 没有可用模型")
        self.models = {"plain": flash + gemma, "search": gemma + flash}
        print("Gemini 候选（提取）：" + ", ".join(self.models["plain"]) + "；候选（搜索）：" + ", ".join(self.models["search"]))

    def gemini(self, prompt, search=False, schema=None):
        """返回 (文本, grounding 里的网页标题列表)。search=True 时启用 Google 搜索（此时不能同时强制 JSON）。"""
        body = {"contents": [{"role": "user", "parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0}}
        if search: body["tools"] = [{"google_search": {}}]
        else: body["generationConfig"]["responseMimeType"] = "application/json"
        if not self.models: self._resolve_models()
        mode = "search" if search else "plain"
        r = None
        for i, model in enumerate(list(self.models[mode])):
            try:
                r = self._post("gemini", f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent", {"x-goog-api-key": os.environ["GEMINI_API_KEY"]}, body, dead_on_429=False)
                self.models[mode] = [model] + [m for m in self.models[mode] if m != model]  # 成功的排第一，之后优先用它
                break
            except (QuotaExhausted, RuntimeError) as e:
                print(f"  Gemini {model} 不可用：{str(e)[:200]}")
                if i == len(self.models[mode]) - 1:
                    self.dead.add("gemini"); raise QuotaExhausted("gemini 所有候选模型都不可用") from None
        c = (r.get("candidates") or [{}])[0]
        text = "".join(p.get("text", "") for p in (c.get("content") or {}).get("parts", []))
        chunks = ((c.get("groundingMetadata") or {}).get("groundingChunks")) or []
        return text, [(x.get("web") or {}).get("title", "") for x in chunks]

    def _groq_models(self):
        req = urllib.request.Request("https://api.groq.com/openai/v1/models", headers={"Authorization": "Bearer " + os.environ["GROQ_API_KEY"], "User-Agent": "parkimo-pipeline/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r: ids = [m["id"] for m in json.loads(r.read()).get("data", [])]
        except urllib.error.HTTPError as e: raise RuntimeError(f"groq ListModels HTTP {e.code}") from None
        ranked = rank_groq(ids)
        if not ranked: raise RuntimeError("groq 没有可用的聊天模型")
        print("Groq 候选：" + ", ".join(ranked)); return ranked

    def github(self, prompt):
        """GitHub Models（用工作流的 GITHUB_TOKEN，需 permissions: models: read）。
        先走 models.github.ai；若它回 200 但正文不是 JSON（试跑里回的是 "OK"），改走旧入口 models.inference.ai.azure.com（模型名不带 openai/ 前缀）；候选模型依次回退"""
        if not hasattr(self, "gh_models"): self.gh_models = [GITHUB_MODEL] if GITHUB_MODEL else list(GH_PREF)
        hdr = {"Authorization": "Bearer " + os.environ["GITHUB_MODELS_TOKEN"], "Accept": "application/vnd.github+json", "User-Agent": "parkimo-pipeline/1.0"}
        msg = [{"role": "user", "content": prompt + "\n\nRéponds uniquement avec l'objet JSON demandé."}]
        for i, model in enumerate(list(self.gh_models)):
            for url, name in ((GH_URL, model), (GH_URL_OLD, model.split("/")[-1])):
                if url is GH_URL_OLD and not model.startswith("openai/"): continue
                try:
                    r = self._post("github", url, hdr, {"model": name, "messages": msg}, dead_on_429=False)
                    self.gh_models = [model] + [m for m in self.gh_models if m != model]
                    return r["choices"][0]["message"]["content"]
                except (QuotaExhausted, RuntimeError) as e:
                    print(f"  GitHub Models {name} 不可用（{url.split('/')[2]}）：{str(e)[:200]}")
            if i == len(self.gh_models) - 1: self.dead.add("github"); raise QuotaExhausted("github 所有候选模型都不可用") from None

    def cfai(self, prompt):
        """Cloudflare Workers AI（OpenAI 兼容接口；用现有的 Cloudflare token，需带 Workers AI 权限；每日免费额度）；候选模型依次回退"""
        if not hasattr(self, "cf_models"): self.cf_models = [CFAI_MODEL] if CFAI_MODEL else list(CFAI_PREF)
        url = f"https://api.cloudflare.com/client/v4/accounts/{os.environ['CLOUDFLARE_ACCOUNT_ID']}/ai/v1/chat/completions"
        msg = [{"role": "user", "content": prompt + "\n\nRéponds uniquement avec l'objet JSON demandé."}]
        for i, model in enumerate(list(self.cf_models)):
            if self.left("cfai") <= 0: self.dead.add("cfai"); raise QuotaExhausted("cfai 今日 Neurons 预算用完")
            try:
                r = self._post("cfai", url, {"Authorization": "Bearer " + os.environ["CLOUDFLARE_API_TOKEN"], "User-Agent": "parkimo-pipeline/1.0"}, {"model": model, "temperature": 0, "max_tokens": 4096, "response_format": {"type": "json_object"}, "messages": msg}, dead_on_429=False)  # 推理型模型不限 max_tokens 时常把额度花在思考上，正文为空
                self.cf_models = [model] + [m for m in self.cf_models if m != model]
                u = r.get("usage") or {}; rate = next((v for k, v in CFAI_RATE.items() if k in model), (31818, 204805))
                cost = int((u.get("prompt_tokens", 4000) * rate[0] + u.get("completion_tokens", 2000) * rate[1]) / 1e6) + 1
                self.store.query("INSERT INTO usage (day, provider, calls) VALUES (?,?,?) ON CONFLICT(day, provider) DO UPDATE SET calls = calls + ?", (today(), "cfai_neurons", cost, cost))
                return r["choices"][0]["message"]["content"]
            except (QuotaExhausted, RuntimeError) as e:
                print(f"  Workers AI {model} 不可用：{str(e)[:200]}")
                if i == len(self.cf_models) - 1: self.dead.add("cfai"); raise QuotaExhausted("cfai 所有候选模型都不可用") from None

    def cerebras(self, prompt):
        """Cerebras 免费层（OpenAI 兼容接口，key 在 cloud.cerebras.ai 免费申请）；候选模型依次回退"""
        if not hasattr(self, "cb_models"): self.cb_models = [CEREBRAS_MODEL] if CEREBRAS_MODEL else list(CEREBRAS_PREF)
        for i, model in enumerate(list(self.cb_models)):
            try:
                r = self._post("cerebras", "https://api.cerebras.ai/v1/chat/completions", {"Authorization": "Bearer " + os.environ["CEREBRAS_API_KEY"], "User-Agent": "parkimo-pipeline/1.0"},
                               {"model": model, "temperature": 0, "response_format": {"type": "json_object"}, "messages": [{"role": "user", "content": prompt}]}, dead_on_429=False)
                self.cb_models = [model] + [m for m in self.cb_models if m != model]
                return r["choices"][0]["message"]["content"]
            except (QuotaExhausted, RuntimeError) as e:
                print(f"  Cerebras {model} 不可用：{str(e)[:200]}")
                if i == len(self.cb_models) - 1: self.dead.add("cerebras"); raise QuotaExhausted("cerebras 所有候选模型都不可用") from None

    def groq(self, prompt, tag="groq"):
        """JSON 模式；候选模型依次回退。Groq 额度按模型独立：groq 用 llama/qwen 类，groq2 用 gpt-oss 类，各记各的用量，可互相做双模型核对"""
        if not hasattr(self, "groq_models"): self.groq_models = {}
        if tag not in self.groq_models:
            allm = [GROQ_MODEL] if GROQ_MODEL else self._groq_models()
            oss = [m for m in allm if "gpt-oss" in m]
            self.groq_models[tag] = (oss or allm) if tag == "groq2" else ([m for m in allm if m not in oss] or allm)
        ms = self.groq_models[tag]
        for i, model in enumerate(list(ms)):
            try:
                r = self._post(tag, "https://api.groq.com/openai/v1/chat/completions", {"Authorization": "Bearer " + os.environ["GROQ_API_KEY"], "User-Agent": "parkimo-pipeline/1.0"},
                               {"model": model, "temperature": 0, "response_format": {"type": "json_object"}, "messages": [{"role": "user", "content": prompt}]}, dead_on_429=False)
                ms[:] = [model] + [m for m in ms if m != model]
                return r["choices"][0]["message"]["content"]
            except (QuotaExhausted, RuntimeError) as e:
                print(f"  Groq {model} 不可用：{str(e)[:200]}")
                if i == len(ms) - 1: self.dead.add(tag); raise QuotaExhausted(f"{tag} 所有候选模型都不可用") from None


def rank_groq(ids):
    """Groq 模型 id → 优先级：llama-3.3-70b / 更大的 llama 与 gpt-oss-120b / gpt-oss-20b；排除 whisper、guard、tts 等"""
    bad = re.compile(r"whisper|guard|tts|embed|vision|distil|prompt|safeguard|compound|orpheus")
    ok = [i for i in ids if not bad.search(i)]
    pri = [r"llama-3\.3-70b", r"gpt-oss-120b", r"llama.*70b", r"gpt-oss-20b", r"llama.*(?:8b|scout|maverick)", r"qwen"]
    out = []
    for p in pri: out += [i for i in sorted(ok, reverse=True) if re.search(p, i) and i not in out]
    return out[:4]


def parse_json(text):
    """容错：去掉 ```json 围栏，取第一个 {...} 或 [...]。失败返回 None。"""
    if not text: return None
    t = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.M).strip()
    for m in (t, *re.findall(r"(\{.*\}|\[.*\])", t, flags=re.S)):
        try: return json.loads(m)
        except ValueError: continue
    return None
