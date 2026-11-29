"""存储后端：Cloudflare D1（SQL）+ R2（对象）。
线上用 Cloudflare REST API（只需 CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID）；
本地测试设 PIPELINE_LOCAL=<目录>，改用该目录下的 sqlite 文件和对象目录，不联网。
日志纪律：仓库公开，Actions 日志只打印计数和状态码，绝不打印行内容、URL 或响应正文。"""
import json, os, sqlite3, time, urllib.error, urllib.parse, urllib.request

API = "https://api.cloudflare.com/client/v4"
DB_NAME = os.environ.get("PIPELINE_DB", "parking-rules")
BUCKET = os.environ.get("PIPELINE_BUCKET", "parking-pipeline")
HERE = os.path.dirname(os.path.abspath(__file__))


def _call(method, path, body=None, raw=None, ctype="application/json", tries=4):
    tok = os.environ["CLOUDFLARE_API_TOKEN"]
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    for i in range(tries):
        req = urllib.request.Request(API + path, data=data, method=method, headers={"Authorization": "Bearer " + tok, "Content-Type": ctype})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503) and i < tries - 1:
                time.sleep(2 + 3 * i); continue
            try: errs = "; ".join(f"{x.get('code')} {x.get('message')}" for x in json.loads(e.read()).get("errors", []))[:200]
            except Exception: errs = ""
            raise RuntimeError(f"Cloudflare API {method} {path.split('?')[0].split('/')[-1]} → HTTP {e.code} {errs}".strip()) from None
        except (urllib.error.URLError, TimeoutError):
            if i < tries - 1: time.sleep(2 + 3 * i); continue
            raise RuntimeError("Cloudflare API 网络错误") from None


R2_MAX_BYTES = int(os.environ.get("R2_MAX_BYTES") or 8 * 1024 ** 3)  # R2 免费额度 10 GB；留余量，超过就拒绝写入（Cloudflare 本身没有自动封锁开关）


class R2Full(Exception):
    """已写入 R2 的总量会超过上限：停止写入，避免超出免费额度产生费用。"""


class Store:
    def __init__(self):
        self.local = os.environ.get("PIPELINE_LOCAL")
        if self.local:
            os.makedirs(os.path.join(self.local, "r2"), exist_ok=True)
            self.sql = sqlite3.connect(os.path.join(self.local, "db.sqlite")); self.sql.row_factory = sqlite3.Row
        else:
            self.acct = os.environ["CLOUDFLARE_ACCOUNT_ID"]
            try:
                self.db_id = self._ensure_db()
                self._ensure_bucket()
            except RuntimeError as e:
                raise RuntimeError(f"{e}（Cloudflare 令牌需要 Account→D1: Edit 和 Workers R2 Storage: Edit 权限，见 docs/pipeline.md）") from None
        self.execute_script(open(os.path.join(HERE, "schema.sql"), encoding="utf-8").read())

    # ---- D1 ----
    def _ensure_db(self):
        r = json.loads(_call("GET", f"/accounts/{self.acct}/d1/database?name={DB_NAME}&per_page=50"))
        for d in r.get("result") or []:
            if d["name"] == DB_NAME: return d["uuid"]
        r = json.loads(_call("POST", f"/accounts/{self.acct}/d1/database", {"name": DB_NAME}))
        return r["result"]["uuid"]

    def _ensure_bucket(self):
        try: _call("GET", f"/accounts/{self.acct}/r2/buckets/{BUCKET}")
        except RuntimeError:
            _call("POST", f"/accounts/{self.acct}/r2/buckets", {"name": BUCKET})

    def query(self, sql, params=()):
        """返回 list[dict]"""
        if self.local:
            cur = self.sql.execute(sql, params); rows = [dict(r) for r in cur.fetchall()] if cur.description else []
            self.sql.commit(); return rows
        r = json.loads(_call("POST", f"/accounts/{self.acct}/d1/database/{self.db_id}/query", {"sql": sql, "params": list(params)}))
        if not r.get("success"): raise RuntimeError("D1 查询失败")
        return r["result"][0].get("results") or []

    def execute_script(self, script):
        for stmt in [s.strip() for s in script.split(";\n") if s.strip()]: self.query(stmt)

    # ---- R2 ----
    def put(self, key, data: bytes, ctype="application/octet-stream"):
        used = self.query("SELECT COALESCE(SUM(bytes),0) n FROM r2_usage WHERE key != ?", (key,))[0]["n"]
        if used + len(data) > R2_MAX_BYTES: raise R2Full(f"R2 用量将超过上限 {R2_MAX_BYTES // 1024 ** 2} MB")
        self._put(key, data, ctype)
        self.query("INSERT INTO r2_usage (key, bytes) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET bytes = excluded.bytes", (key, len(data)))

    def _put(self, key, data, ctype):
        if self.local:
            p = os.path.join(self.local, "r2", key); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, "wb").write(data); return
        _call("PUT", f"/accounts/{self.acct}/r2/buckets/{BUCKET}/objects/{urllib.parse.quote(key, safe='/')}", raw=data, ctype=ctype)

    def get(self, key) -> bytes:
        if self.local: return open(os.path.join(self.local, "r2", key), "rb").read()
        return _call("GET", f"/accounts/{self.acct}/r2/buckets/{BUCKET}/objects/{urllib.parse.quote(key, safe='/')}")


def configured():
    return bool(os.environ.get("PIPELINE_LOCAL") or (os.environ.get("CLOUDFLARE_API_TOKEN") and os.environ.get("CLOUDFLARE_ACCOUNT_ID")))
