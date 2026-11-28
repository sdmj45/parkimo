# Parkimo 停车数据源实测报告

实测日期：2026-11-28。测试中心点：Gentilly 市中心（48.8135N, 2.344E），"3km 范围"指以此为圆心、半径 3 公里。所有数字均为本次实际下载/调用所得；拿不到的如实标明。

## 一、汇总表

| 数据源 | 能否获取 | 3km 范围内真实记录数 | 字段完整度（3km 内） | 许可证 | 备注 |
|---|---|---|---|---|---|
| 巴黎开放数据 · 路边车位 `stationnement-voie-publique-emplacements`（全库 65,821 条） | ✅ API+导出 | 7,322 条路段记录，合计约 40,387 个车位（含两轮 21,138、付费汽车约 12,939） | 类型/车位数/分区/标牌 100%；**具体时段仅 1–2%**；价格不在本表 | ODbL | 全部在巴黎境内；**Gentilly 本身（巴黎之外）为 0 条**；`datereleve` 出现 1970-01-01 无效值 |
| 巴黎 · 分区价格 `…zones-tarifaires`（2 个区） | ✅ | 2 条区域 | 汽车 1–6 小时、两轮、SUV 价格均有（如 1 区 6 €/h，2 区 4 €/h） | ODbL | 按区而非按街，需与车位的 `zoneres` 关联 |
| 巴黎 · 居民区/禁停 `…secteurs-residentiels`（162）、`…stationnement-interdit`（964,175） | ✅ | 禁停段 86,733 条 | 禁停有时段字段，但多数为标牌信息 | ODbL | 体量大，仅需按需取 |
| 巴黎 · 停车场 `stationnement-en-ouvrage`（125） | ✅ | 7 个 | 车位数/高度/营业时间 100%；1 小时与 24 小时价格 3/7（42%）；电动车位 0/7 | ODbL | 其余 4 个是"仅限月租"，无散客价 |
| 国家停车场库 BNLS（transport.data.gouv.fr 资源 78899） | ✅ CSV | 总计仅 826 个（全法国），3km 内 8 个（5km 内 54 个），含 Gentilly Centre Ville 1 个 | 3km 内车位数 8/8；1 小时价 4/8 | ODbL | 数据偏少且不新（Val-de-Marne 全省仅 3 条）；Gentilly 的 INSEE 码误写成 75112 |
| Saemes（data.gouv，64 个） | ✅ CSV | 3km 内 5 个（5km 内 23 个） | 全库车位数 64/64；1 小时价 37/64（58%）；3km 内 1 小时价 3/5 | 法国开放许可 | 与 BNLS 部分重复；编码为 latin-1 |
| Indigo（data.gouv，NeTEx/JSON，552 个） | ✅ JSON | 5km 内 51 个；Val-de-Marne 范围约 54 个；全 IDF 286 个 | 车位数、位置、费率表齐全（含 rateTables） | ODbL | **是 Val-de-Marne 最好的停车场来源**（Gentilly 周边 1.3 km 的 Porte d'Italie 起） |
| IDFM P+R `parking_relais_idf`（78 个） | ✅ API | **0**（最近 P+R 距 11.7 km；Val-de-Marne 仅 2 个） | 容量、运营方、价格类型 100%；PMR 车位仅 1/78 | 开放许可 v2.0 | 对试点区域没有价值，适合后续扩大范围 |
| IRVE 全国充电桩库（static.data.gouv.fr，107 MB，154,691 个充电点） | ✅ 完整下载 | **821 个充电点 / 244 个充电站** | 功率、插头、PMR、营业时间、访问条件 100%；是否免费 774/821（94%）；具体收费说明 453/821（55%） | 开放许可 | 另有 107 个点 ≥50 kW；访问受限 57 个 |
| OpenStreetMap（用 OSM API 分块取 Gentilly 周边约 1.9×2.4 km） | ⚠️ 仅 API 可用 | 停车场 430 个（面）、车位 742 个、自行车架 217、摩托车位 30、充电站 15 | 名称 8/430（2%）；是否收费 115/430（27%）；容量 128/430（30%）；营业时间 1/430；最长停留 0；限高 1/430 | ODbL | 街边停车标注：1,699 条路中仅 123 条有 `parking:*`，其中 95 条是"不可停车"；没有任何条件/时段标注 |
| OSM 大区 PBF（Geofabrik）/ Overpass | ❌ 本次无法连接 | — | — | — | 域名已放行，但代理始终中途断开（`ws_closed_mid_exchange`），重试 10+ 次均失败，非政策拒绝 |
| PRIM（IDFM 接口） | ❌ 403 | — | — | — | 需注册 API 密钥，本次没有 |
| 巴黎之外的市政数据（Val-de-Marne 开放数据平台） | ❌ | — | — | — | `data.valdemarne.fr` 无法解析（HTTP 502，主机不可达） |
| 各镇法规/收费 PDF（gentilly.fr 等） | ❌ | — | — | — | `www.gentilly.fr` 持续被中途断开，一个页面都没取到；data.gouv.fr 搜索接口对所有关键词都返回 0 条（异常，结论不可靠） |

## 二、结论

**数据够不够？** 对"巴黎"够，对"Gentilly 及 Val-de-Marne 路边停车"基本不够。

1. **巴黎侧很充足**：路边车位、价格分区、停车场、送货区（3km 内约 1,059 个车位）、残疾人车位（约 675 个）、两轮、充电桩都有官方、带许可证的结构化数据。
2. **Gentilly 本身的路边停车没有任何官方开放数据**：巴黎数据在市界处截止（Gentilly 范围 0 条）；Val-de-Marne 的数据平台连不上；各镇法规 PDF 未能取到。这是最大缺口。
3. **停车场（ouvrage）有数据但覆盖不均**：Indigo 在 Val-de-Marne 覆盖好；BNLS 在 Val-de-Marne 只有 3 条；Saemes 偏巴黎。需要合并去重。
4. **时段/规则细节弱**：路边车位的具体收费时段在官方数据里只有约 1–2% 填写，通常只给标牌有无；OSM 基本没有街边停车规则、最长停留、营业时间。要显示"此刻能不能停、停多久"，需要靠区域通用规则（巴黎按 `zoneres` 分区规则）加人工整理。
5. **充电桩数据很好**，可作为独立图层，且全国库每天更新。
6. **OSM 作为补充而非主源**：容量、收费、时段缺失率都很高（30%以下），适合补位置和类型，不适合当价格来源。

## 三、建议的下一步

1. 要覆盖 Gentilly 的路边停车，先确定法规来源：单独逐镇（Gentilly、Arcueil、Kremlin-Bicêtre、Vitry 等）人工找收费决议与区段，再决定是否值得手工结构化。
2. 恢复 Overpass/Geofabrik 的可达性（或换网络）后，再拉整个大区 OSM 做重合率统计。
3. 申请 PRIM 密钥以获取实时 P+R/停车场余量。
4. 抽样实地核对 Gentilly 几条街（本次未做，无法评估准确率）。

## 四、本次未完成/不确定

- 未测：Paris 施工数据集（已确认存在，`chantiers-a-paris` 等，未统计）、实时数据、ZFE、各市镇 PDF。
- 3km 范围按直线距离计，包含 Paris 13/14/5 区一部分，并非 Gentilly 行政区边界。
- OSM 数字来自 OSM API 的 20 块拼接（约 1.9×2.4 km），不是 Gentilly 行政区全域。
- IRVE 的"Paris/Val-de-Marne 总量"没有采用，因邮编字段可能不全，只采用 3km 几何统计。

## 五、补测：超市与商场停车位

结论：**没有专门的超市/商场停车数据源，只能从 OSM 与停车场库里零散拿到，缺失严重。**

- OSM（Gentilly 周边约 1.9×2.4 km）：超市 14、商场 3（含 Auchan、E.Leclerc、Lidl、Intermarché、Aldi、Franprix、Centre Commercial Grand Sud、Okabé 等），小超市（convenience）31。
- 其中 `access=customers`（顾客专用）的停车场只有 11 个，且只有 2 个有名称/容量（Zenpark 等）；多数商店周边 150 m 内的停车场标为 `private` 或无任何访问/收费/容量标注。例如 Auchan、Okabé 商场地下停车场仅有"顾客专用"，无容量、免费时长、是否需消费。
- 商场相关的大型地下停车场（如 Italie 2）出现在 Indigo（1479 个车位）；Indigo 名称中含商场的条目（如 Pôle Marine、Euralille）都在外地，Gentilly 周边未发现超市专用条目。
- 免费时长、需不需要消费、营业时间：本次所有源里均没有。需要逐家查官网或实地核对。
