# 路边停车规则数据（`web/src/lib/data/street_rules.json`）

结构化规则，格式同 `web/src/lib/rules.ts` 的 `Schedule`；按地点 commune 名前缀匹配，在城市落地页显示"现在状态"。每条必须有来源和核对日期。

## 巴黎（已录入，置信度：中）
- 周一至周六 9:00–20:00 收费，**8 月不免费**（与此前设想不同，paris.fr 明确"toute l'année / y compris en août"）；周日和法定节假日免费；停车场库（ouvrage）节假日仍收费。
- 来源：https://www.paris.fr/pages/payer-son-stationnement-2129 、https://www.paris.fr/pages/paris-reforme-son-stationnement-17981
- **未录入价格**：搜索结果里第三方的价目（如 1h 3€/2€）与官方对不上；官方 2021 年后调整过价格，需在 paris.fr 页面核对后再录。居民价、SUV 加价、voie mixte（黄点，节假日免费）同样待核。
- 待人工核对清单：paris.fr 官方价格表（zone 1 = 1–11 区，zone 2 = 12–20 区，森林另有价格表）。

## Val-de-Marne
- 暂无结构化数据，见 PR 说明（市镇法令 PDF 需逐市取得）。
