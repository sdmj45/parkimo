"""INSEE 市镇名单：geo.api.gouv.fr（开放，免 key）。"""
import json, time, urllib.request


def load_dept(store, dept):
    url = f"https://geo.api.gouv.fr/departements/{dept}/communes?fields=nom,code&format=json"
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "parkimo-pipeline/1.0"}), timeout=60) as r:
        rows = json.loads(r.read())
    now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    for c in rows:
        store.query("INSERT OR IGNORE INTO communes (insee, name, dept, status, updated_at) VALUES (?,?,?,'pending',?)", (c["code"], c["nom"], dept, now))
    return len(rows)
