import sys,json; sys.path.insert(0,'tools')
from api import J,get
B="https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/"
W="within_distance(geo_point_2d,geom'POINT(2.344 48.8135)',3km)"
# Gentilly commune bbox south of peripherique
r=J(B+"stationnement-voie-publique-emplacements/records",{"limit":0,"where":"geo_point_2d.lat<48.815 and geo_point_2d.lat>48.80 and geo_point_2d.lon>2.33 and geo_point_2d.lon<2.36"}); print('emplacements dans bbox Gentilly (sud du périph):',r and r['total_count'])
for ds in ["stationnement-voie-publique-emplacements","stationnement-en-ouvrage"]:
    b=get(B+ds+"/exports/json",{"where":W,"limit":-1},timeout=100)
    open(f"data/{ds}_3km.json","wb").write(b or b"")
    print(ds,len(json.loads(b)) if b else None)
