# 路边停车规则数据（`web/src/lib/data/street_rules.json`）

结构化规则，格式同 `web/src/lib/rules.ts` 的 `Schedule`；按地点 commune 名前缀匹配，在城市落地页显示"现在状态"。每条必须有来源和核对日期。

## 巴黎（已录入，置信度：中）
- 周一至周六 9:00–20:00 收费，**8 月不免费**（与此前设想不同，paris.fr 明确"toute l'année / y compris en août"）；周日和法定节假日免费；停车场库（ouvrage）节假日仍收费。
- 来源：https://www.paris.fr/pages/payer-son-stationnement-2129 、https://www.paris.fr/pages/paris-reforme-son-stationnement-17981
- **价格（官方，页面 2026-08-24 更新）**：访客轻型车，zone 1（1–11 区）1h 3€、2h 6€、3h 12€、4h 19.5€、5h 28.5€、6h 37.5€；zone 2（12–20 区）2/4/8/13/19/25€；最长连续 6 小时，按 15 分钟计费。居民轻型车 1.5€/天、9€/周。重型车价格在页面图片里，未录入。
- 未录入：voie mixte（黄点）细则、森林另有价目表。
- 读取方式：2026-11-28 经用户授权，用 curl 低频读取 paris.fr 页面（robots.txt 无 Disallow），只记录事实和来源链接。

## Val-de-Marne（2026-11-28，经用户授权读取各市官网，遵守 robots.txt，低频；Villejuif 按 Crawl-delay 10 秒）
已录入（`street_rules.json`，仅文字规则，没有"现在状态"计算，因为分区地图无法结构化）：
- **Arcueil**（置信度高，页面 2025-09-16）：绿区（RER 站附近）免费限半天，周一至周五 9–19；蓝区（商业街）免费限 1h30，周一至周六 9–18:30；其余车位不收费。——与第三方"收费"的说法相反，以官方为准。
- **Villejuif**（中）：红/橙区周一至周六 9–19 收费，首 30 分钟免费，周日、节假日和 8 月免费；2€/小时，红区最长 2h30（16€），橙区最长 4h30（17€）；绿区何时收费官方页面日期互相矛盾（2026 年 9/10 月或 2027），已在说明里标注待核。居民月费两处文件不一致（28€ 与 35€），未录入。
- **Créteil**（中，页面 2025-07-03）：Centre Ancien 周一至周五 9–19、周日上午 9–13 收费；其他分区和价格页面没写。

未能录入（需用户处理）：
- **Gentilly**：www.gentilly.fr 在本环境持续连不上（代理断开），第三方说法互相矛盾，未录入。
- **Ivry-sur-Seine**（https://www.ivry94.fr/456/stationnement.htm）、**Vincennes**（https://www.vincennes.fr/mobilites-stationnement）、**Charenton**（https://www.charenton.fr/environnement/stationnement）、**Le Kremlin-Bicêtre、Vitry、其他市镇**：页面已找到但内容零散或需要读 PDF/地图，尚未整理。
