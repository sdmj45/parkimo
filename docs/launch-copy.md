# 上线推广文案草稿（未发布；名称暂用 Parkimo，上线前替换）

原则：只写网站实际有的功能；不夸大数据覆盖（首版：巴黎 + Val-de-Marne，部分类型数据有限）。

## 法语（短帖）
**{名称} — la carte du stationnement gratuit (ou pas) à Paris et dans le Val-de-Marne**
Parkings, parkings-relais, centres commerciaux, bornes de recharge, places PMR et zones de livraison sur une seule carte. Filtre « Gratuit maintenant » (jours fériés inclus), sources et niveau de fiabilité sur chaque fiche, signalement d’erreur sans compte. Données ouvertes (ODbL), sans pub, en français, anglais et chinois. Beaucoup de lieux restent « à vérifier » : aidez-nous à les corriger !

## English
**{Name} — a free map of free (and paid) parking in Paris & Val-de-Marne**
Car parks, park & ride, shopping-centre parking, EV chargers, disabled bays and delivery bays on one map. "Free now" filter (French public holidays included), sources and confidence on every place, anonymous error reports. Open data (ODbL), ad-free, in French, English and Chinese. Many places are still marked "to be verified" — corrections welcome.

## 中文
**{名称}：巴黎及 Val-de-Marne 停车位地图（免费/收费一目了然）**
停车场库、P+R、商场超市停车、充电桩、无障碍车位、送货区都在一张地图上。可筛"现在免费"（含法国节假日），每个地点标明来源和置信度，纠错无需注册。数据开放（ODbL），无广告，支持法/英/中三语。不少地点仍是"待核实"，欢迎一起纠错。

## 发布前检查清单
- [ ] 站名与域名确定，替换 `{名称}`、`VITE_BRAND_NAME`、`VITE_SITE_URL`
- [ ] 法律页的运营方信息已补全
- [ ] Turnstile / D1 / Access 已配置，纠错表单实测可用
- [ ] 手动触发过一次 OSM 更新工作流
- [ ] 在 Search Console 提交 sitemap
- [ ] 发布渠道自行选择（本草稿不会自动发布）
