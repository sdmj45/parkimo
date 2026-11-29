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

第二轮（同日，同样合规方式）：
- **Ivry-sur-Seine**（高）：橙/绿/米色三类收费路段；橙色周一至周六 9–19、最长 2h30、首 20 分钟免费（每天一次）、1h 1.5€；绿色周一至周五 9–19、1h 1.2€、全天 6€；米色周一至周五 9–19、全天 10€；FPS 30€。每条街属哪一类要看官方平面图。
- **Vincennes**（高，含"现在状态"计算）：周一至周六 9–18 收费，**含 8 月**，周日和节假日免费；短时区 2.40€/小时、最长 2h（混合区 4h）；居民 2.20€/天、9€/周。
- **Charenton-le-Pont**（中）：全市周一至周六 9–19 全年收费（含 8 月，含摩托）；各区价格在官方"zones et tarifs"页，未逐项录入。

第三轮（同日）：
- **Saint-Maur-des-Fossés**（中）：白区免费（限 24h）；蓝区 1h30 免费（周一至周五 9–19，周末、节假日、8 月不限时）；红区 1440 位收费（最长 3h：30 分钟 1€、1h 2€、2h 4€、3h 30€，每半天首 30 分钟免费；周日、节假日、8 月免费）。官方页提到"2024 年 macaron"，疑似未更新，价格需现场确认。
- **Maisons-Alfort**（高，页面 2026-08-31）：地面停车全部免费；Centre-Ville 与 Alfort 有居民蓝区（非居民限 1h30，周一至周六除节假日 9–12、14–19）；Alfort 地下停车场收费。

第四轮（同日）：
- **Le Perreux-sur-Marne**（中，2022 年市长决定，可能已改）：绿/红区周二至周六 9:30–12:30、14–19，周日上午 9:30–12:30，周一、节假日、8 月免费；紫区周一至周六同时段，周日、节假日、8 月免费；最长 181 分钟（FPS 25€）；1h 2.20€。
- **Joinville-le-Pont**（中，2024-06 文件）：周一至周六 9–19 收费（周六 9–14 Gallieni 大道因集市免费），周日和节假日免费，每半天首 30 分钟免费；1h 1€、2h 3€、2h10–2h59 10€、3–4h 35€。
- **Nogent-sur-Marne**（低，2023 年试行方案传单）：红/黄/蓝区周一至周六 9–19，周日、节假日、8 月自由；无价格。
- **Alfortville**（低）：官方信函称自 2024-09-02 起全市为规则停车区；时段与价格官方文件未写。

第五轮（同日）：
- **Cachan**（高）：红区周一至周六 9–19，2h 4€（2h10 起 14–34€）；蓝区 1h30 免费；绿区半天免费；PMR 免费。
- **Villeneuve-Saint-Georges**（高）：橙/绿区周一、二、四、五 9–12、14–19，周三、周六 14–19 收费；橙区首 30 分钟免费，2h 2€；绿区（RER D 停车场）2h 2€、日 8€、周 20€。
- **Thiais**（高）：路边不收费，隔半月换边停车；市场广场地下停车场为蓝区。

未能录入（需用户处理）：
- 官网在本环境连不上（代理断开）：**Gentilly**（www.gentilly.fr）、**Le Kremlin-Bicêtre**（www.ville-kb.fr）、**Fontenay-sous-Bois**（www.fontenay-sous-bois.fr，另有 https://mesdemarches.fontenay-sous-bois.fr/）、**Italie 2**（italie2.com）。
- 官网拒绝自动访问（Cloudflare 403，不绕过）：**Champigny-sur-Marne**（https://www.champigny94.fr/la-ville-et-ses-projets/deplacements-transports）。搜索摘要称"全市地面停车免费，部分中心区为蓝区"，仅供线索，未录入。
- **Vitry-sur-Seine**：未找到收费规则页，入口 https://www.vitry94.fr/carrefours/deplacements/。
- **Choisy-le-Roi、Orly**：搜索未找到官方收费规则页（仅第三方站点，不采用）；官网入口 https://www.choisyleroi.fr/ 、 https://www.ville-orly.fr/ 。
- **L'Haÿ-les-Roses**（https://www.lhaylesroses.fr/cadre-de-vie/stationnement ）：2026-11-29 用浏览器打开仍是"Verification"验证页，不绕过。
- **Fresnes**（https://www.fresnes94.fr/ ）：robots.txt 限制较多，未读取。
- **Chevilly-Larue、Bry-sur-Marne、Boissy-Saint-Léger**：猜测的域名连不上，需用户提供官网地址；Bonneuil（www.ville-bonneuil.fr）robots 禁止 PDF，页面未检索到停车规则。
- 商超里仍为"低/中"置信度、官方页没有停车信息的：Val de Fontenay（fontenay.aushopping.com 页面无停车内容）、Westfield Les Ulis 2（官方 services/parking 页为空）、Quais d'Ivry、Carrefour Market Vitry、Lidl/Leclerc Gentilly。

## 2026-11-29 浏览器补读（用户电脑内置浏览器）
- **Sucy-en-Brie**（中）：已录入，页面可读。路边免费、半月轮换；蓝区 2h/白区 5h/橙区 30min，周一至周六 8–19；Effia 地下停车场首小时免费；P+R 信息为 2019 年旧文，标注可能过时。来源 https://www.ville-sucy.fr/mon-quotidien/le-stationnement-parking
- **Fontenay-sous-Bois**：官网已迁到 www.fontenay.fr，首页有"STATIONNEMENT VILLE"入口，但浏览器自动点击未跳转，未取到规则页，待人工给出具体链接。
- **Champigny-sur-Marne**：仍是 Cloudflare 403，跳过。
- **Gentilly、Italie 2、Argenteuil、saint-denis.fr（93）**：用户电脑上也打不开（拒绝/超时），跳过。ville-saint-denis.fr 仍跳到留尼汪的同名站，不采用。
- **Bay 2**（Collégien，77，Carrefour 的 centre-commercial.fr/bay2）：可访问，但"Infos pratiques"页只有营业时间、5 个充电桩，无车位数/停车价格，未录入。
- 未尝试：Le Kremlin-Bicêtre、Indigo 动态价格、波尔多/雷恩/格勒诺布尔。

## Antony（2026-11-29，置信度：低 / 待核实）
- ville-antony.fr 对自动请求返回 403（已放行域名，站点本身拒绝脚本），未读官网。仅用网页搜索得到第三方（Yespark、Parkopedia）信息：紫/橙/绿区周一至周六 9:00–12:30、14:00–18:30，周日 9:00–12:30 收费，其余时段免费；各区限时不同；两家对价格不一致。
- 没有各街道所属区的数据，故**不录入结构化时间表**，只作为 Antony 的说明和来源（置信度低）。Rue de la Station 是否路边免费：待核实，不能按此推断。
