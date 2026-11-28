# 路边停车规则数据（`web/src/lib/data/street_rules.json`）

结构化规则，格式同 `web/src/lib/rules.ts` 的 `Schedule`；按地点 commune 名前缀匹配，在城市落地页显示"现在状态"。每条必须有来源和核对日期。

## 巴黎（已录入，置信度：中）
- 周一至周六 9:00–20:00 收费，**8 月不免费**（与此前设想不同，paris.fr 明确"toute l'année / y compris en août"）；周日和法定节假日免费；停车场库（ouvrage）节假日仍收费。
- 来源：https://www.paris.fr/pages/payer-son-stationnement-2129 、https://www.paris.fr/pages/paris-reforme-son-stationnement-17981
- **价格（官方，页面 2026-08-24 更新）**：访客轻型车，zone 1（1–11 区）1h 3€、2h 6€、3h 12€、4h 19.5€、5h 28.5€、6h 37.5€；zone 2（12–20 区）2/4/8/13/19/25€；最长连续 6 小时，按 15 分钟计费。居民轻型车 1.5€/天、9€/周。重型车价格在页面图片里，未录入。
- 未录入：voie mixte（黄点）细则、森林另有价目表。
- 读取方式：2026-11-28 经用户授权，用 curl 低频读取 paris.fr 页面（robots.txt 无 Disallow），只记录事实和来源链接。

## Val-de-Marne
- 暂无结构化数据，见 PR 说明（市镇法令 PDF 需逐市取得）。
