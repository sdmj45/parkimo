# 需人工核对的商家官网清单

以下 12 个站点，本环境网络策略未放行（连 robots.txt 都取不到），我无法抓取，也未绕过。网址为各站首页，具体页面路径我没能验证，请从首页的"门店查询/停车"入口进入。

## 每个站点记录的字段（照抄即可）
店名、地址、停车场类型（地面/地下/屋顶）、车位数、免费时长、是否需消费或验票、收费表、营业时间、限高、电动桩/残疾人位/两轮位、页面网址、查看日期。

## 站点
| 类别 | 站点 | 查什么 |
|---|---|---|
| 连锁超市 | https://www.auchan.fr | 门店页是否写停车信息 |
| 连锁超市 | https://www.carrefour.fr | 同上 |
| 连锁超市 | https://www.e.leclerc | 同上（各店独立） |
| 连锁超市 | https://www.lidl.fr | 同上 |
| 连锁超市 | https://www.intermarche.com | 同上 |
| 连锁超市 | https://www.monoprix.fr | 同上（市区店多无停车） |
| 商场运营商 | https://www.westfield.com/france | 各商场"停车/Parking"页：价格、免费时长、营业时间 |
| 商场运营商 | https://www.klepierre.com | 旗下商场页同上 |
| 商场运营商 | https://www.ceetrus.com | 旗下商场页同上 |
| 停车场运营商 | https://www.effia.com | Île-de-France 停车场列表 |
| 停车场运营商 | https://www.interparking.fr | 同上 |
| 停车场运营商 | https://www.q-park.fr | 同上 |

## 合规提示（人工查看时）
- 只记录事实性数据和来源链接，不整页复制文字和图片。
- 页面若标明禁止复制或再使用，标为"仅内部参考"。
- 优先从试点区域（Gentilly、Val-de-Marne）附近的门店开始。

## 2026-11-28 补充：网页搜索只拿到第三方信息的条目（待人工核对，未写入数据）
网页搜索对商家官网命中很差，下列只找到聚合站线索，**不能当事实录入**：

| 地点 | 线索（第三方） | 需在官方页核对 |
|---|---|---|
| Bercy 2（Charenton-le-Pont，94） | Parkopedia：约 2300 个车位，2 小时免费 https://www.parkopedia.fr/parking/carpark/centre_commercial_bercy_2/94220/charenton_le_pont/ | 官方停车页的免费时长、价格 |
| Westfield Belle Épine（Thiais，94） | 搜索无结果 | https://www.westfield.com/fr 该中心 Parking 页 |
| Italie Deux（巴黎 13 区） | 无免费时长线索；邻近 ENSAM 停车场 2.5€/h | 商场官网停车页 |
| Beaugrenelle（巴黎 15 区） | 第三方称按消费额有停车折扣，无全免；2014 年旧价 3.2€/h | 商场官网停车页 |

## Val-de-Marne 市镇路边停车（未录入，待人工取得官方文件）
网页搜索没有找到任何市镇官方法令/决议，只有第三方（Yespark、Parking.ai、Parkopedia），且互相矛盾，所以**没有写入规则数据**。
- Gentilly：第三方称 2013 年起收费，分红/橙/绿三区，Saemes 管理约 2500 个车位，"每天 19h–9h 全区免费""红区每天一次 30 分钟免费"。需向 mairie（gentilly.fr）或 Saemes 核实法令后再录。
- Arcueil：第三方称分蓝/红/绿三区；2023 年有"stationnement 公众咨询报告"（debatpublic.fr 上有 PDF）。需到市政府取现行收费决议。
- Le Kremlin-Bicêtre、Villejuif：未找到任何线索。
- 下一步建议：你在电脑上到各市镇官网（"stationnement / règlement / délibération tarifs"）下载 PDF，放进 `docs/` 或发给我，我再转成 `street_rules.json` 的结构化规则。
