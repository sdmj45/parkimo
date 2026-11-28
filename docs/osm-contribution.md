# 回馈 OpenStreetMap 候选清单（只整理，未提交）

来源：`data/retail_parking.csv` 中置信度为"高"的条目，由 `scripts/osm_candidates.py` 生成。

提交前请注意：
- 编辑 OSM 须遵守其贡献者条款：只写事实（是否免费、时长、车位数等），不要复制商家网站的整段文字或图片。
- 标签只是建议；价格规则复杂的（如 `fee:conditional`）请由熟悉 OSM 的贡献者在现场或确认后填写。
- 先在 OSM 上找到对应的 `amenity=parking` 要素再改，不要重复新建。

| 地点 | 所在地 | 事实（来自官方页面） | 建议标签 | 来源 |
|---|---|---|---|---|
| Centre commercial Grand Sud | Gentilly/Arcueil（待核实） | 免费，不限时 | `access=customers` `fee=no` | [1](https://grand-sud.klepierre.fr/services/parking) [2](https://grand-sud.klepierre.fr/practical-information) |
| Créteil Soleil | Créteil | 周一至周五前2.5小时免费；周末和节假日全天免费（特殊日除外） | （规则较复杂，见事实栏，人工判断） | [1](https://creteil-soleil.klepierre.fr/services/parking) [2](https://guide-creteil.fr/article/parking-creteil-soleil-tarifs/) |
| Westfield Vélizy 2 | Vélizy-Villacoublay | 对访客免费，无需消费；车位约 6000 | `access=customers` `fee=no` | [1](https://www.westfield.com/fr/france/velizy2/parking) [2](https://www.westfield.com/fr/france/velizy2/services/parking-gratuit) |
| Westfield Parly 2 | Le Chesnay-Rocquencourt | 对访客免费；车位约 4000 | `access=customers` `fee=no` | [1](https://www.westfield.com/fr/france/parly2/parking) |
| Thiais Village | Thiais | 免费，有盖；车位约 2400 | `access=customers` `fee=no` | [1](https://www.thiaisvillage.com/informations) |
| Italie Deux | Paris 13e | 购物满60€免费1小时，需到服务台验票；车位约 1479 | （规则较复杂，见事实栏，人工判断） | [1](https://www.italiedeux.com/fr/services/parking) [2](https://www.italiedeux.com/fr/faq-foire-aux-questions) |
| Westfield Rosny 2 | Rosny-sous-Bois | 对访客免费；车位约 6000 | `access=customers` `fee=no` | [1](https://www.westfield.com/fr/france/rosny2/parking) [2](https://www.westfield.com/fr/france/rosny2/services/parking-gratuit) |
| Westfield Carré Sénart | Lieusaint | 免费；车位约 6000 | `access=customers` `fee=no` | [1](https://www.westfield.com/fr/france/carresenart/parking) |

共 8 条。核对日期以 CSV 的 `checked` 列为准。
