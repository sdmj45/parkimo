-- 停车规则流水线的 D1 表结构（私有库 parking-rules）。D1 即 SQLite，本地测试用 sqlite3 也能跑。
CREATE TABLE IF NOT EXISTS communes (
  insee TEXT PRIMARY KEY, name TEXT NOT NULL, dept TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',   -- pending / discovered / fetched / extracted / published / manual
  attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT, manual_reason TEXT,
  exhaustive INTEGER NOT NULL DEFAULT 0,    -- 1=官方名单明确"名单外的街不收费"（才允许做"可能免费"推断）
  pages TEXT,                               -- Gemini 找到的候选页面 JSON: [{url,kind,title}]
  updated_at TEXT, published_at TEXT, next_review_at TEXT
);
CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT, insee TEXT NOT NULL, url TEXT NOT NULL, kind TEXT,   -- pdf / html
  r2_key TEXT, sha256 TEXT, bytes INTEGER, http_status INTEGER, fetched_at TEXT, text_key TEXT,
  status TEXT NOT NULL DEFAULT 'ok',         -- ok / blocked / error
  UNIQUE (insee, url, sha256)
);
CREATE TABLE IF NOT EXISTS segments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, insee TEXT NOT NULL,
  street TEXT NOT NULL, side TEXT NOT NULL DEFAULT 'both',  -- both / pair / impair
  from_street TEXT, to_street TEXT, limits_fr TEXT,         -- 起止（路口名）或原文限定
  fee TEXT NOT NULL,                                        -- paid / free（免费但限时/需停车盘的算 free，限制写在说明里）
  zone TEXT, max_minutes INTEGER, hours TEXT, price_note TEXT,  -- hours = JSON [{d:[1..7],f:'09:00',t:'12:30'}]（1=周一）
  text_fr TEXT, text_en TEXT, text_zh TEXT,                 -- 三语说明：全部由结构化字段模板生成（不让 AI 自由翻译）
  quote_fr TEXT,                                            -- 官方法语原文摘录（已核对确实出现在原文里），前端折叠显示
  source_url TEXT, source_ref TEXT, source_date TEXT,
  geom TEXT, geom_status TEXT NOT NULL DEFAULT 'none',      -- JSON [[lon,lat],…]；full=整条街 / part=已按起止截取 / none=对不上 OSM
  partial INTEGER NOT NULL DEFAULT 0,                       -- 1=只规定了街的一部分，但没能按段画出
  kind TEXT NOT NULL DEFAULT 'rule',                        -- rule / infer（名单外居住路，仅 exhaustive 市镇）
  agreement TEXT NOT NULL DEFAULT 'both',                   -- both=Gemini 和 Groq 两个模型一致 / manual=人工/迁移的既有数据
  status TEXT NOT NULL DEFAULT 'verified',                  -- verified / review（不一致，不公开）
  checked_at TEXT, lat REAL, lon REAL, length_m INTEGER
);
CREATE INDEX IF NOT EXISTS seg_insee ON segments (insee, status);
CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, provider TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, provider));
CREATE TABLE IF NOT EXISTS r2_usage (key TEXT PRIMARY KEY, bytes INTEGER NOT NULL);

-- 市镇级收费区域（文档只写区域/价格、不列街道时）：两个模型一致才 verified，前端在该市镇灰色街道详情里显示
CREATE TABLE IF NOT EXISTS commune_zones (
  id INTEGER PRIMARY KEY AUTOINCREMENT, insee TEXT NOT NULL, zone TEXT NOT NULL, fee TEXT NOT NULL,   -- paid / free
  price_fr TEXT, hours_fr TEXT, quote_fr TEXT,              -- 价格/时段为原文摘录（已核对出现在原文里），不翻译不改写
  source_url TEXT, source_ref TEXT, source_date TEXT, status TEXT NOT NULL DEFAULT 'verified',
  min_lon REAL, min_lat REAL, max_lon REAL, max_lat REAL, checked_at TEXT
);
CREATE INDEX IF NOT EXISTS zones_insee ON commune_zones (insee, status);

-- 管理员覆盖层：后台对路段的修改存这里（不改流水线写的原始行），流水线重跑不会冲掉；删除覆盖行即撤销。NULL 字段 = 不覆盖。
CREATE TABLE IF NOT EXISTS segment_overrides (
  insee TEXT NOT NULL, street TEXT NOT NULL, side TEXT NOT NULL DEFAULT 'both', from_street TEXT NOT NULL DEFAULT '',
  fee TEXT, price_note TEXT, zone TEXT, max_minutes INTEGER,
  parking TEXT,                                             -- yes / no / unknown；no = 该段没有停车位，导出图层时剔除
  source_url TEXT, status TEXT,                             -- status: verified / review（review = 待核实，不公开）
  updated_by TEXT, updated_at TEXT,
  PRIMARY KEY (insee, street, side, from_street)
);
-- 后台对街段图层任意要素（按要素 id，如 st-way-123 / pst-ab12 / pl-5-0）的修改；构建时叠加到图层。status=review → 待核实（去掉收费信息）
CREATE TABLE IF NOT EXISTS street_feature_overrides (
  fid TEXT PRIMARY KEY, fee TEXT, status TEXT NOT NULL DEFAULT 'verified', updated_by TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS admin_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT, admin TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, detail TEXT, at TEXT NOT NULL DEFAULT (datetime('now'))
);
