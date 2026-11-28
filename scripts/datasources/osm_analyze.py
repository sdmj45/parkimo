import glob,math,sys,xml.etree.ElementTree as ET
from collections import Counter
def run(pat):
    nodes={};els={}
    fs=glob.glob(pat)
    for f in fs:
        for e in ET.parse(f).getroot():
            if e.tag=='node': nodes[e.get('id')]=(float(e.get('lat')),float(e.get('lon')))
    for f in fs:
        for e in ET.parse(f).getroot():
            if e.tag in('node','way'):
                t={x.get('k'):x.get('v') for x in e.findall('tag')}
                if not t: continue
                if e.tag=='node': c=nodes[e.get('id')]
                else:
                    pts=[nodes[n.get('ref')] for n in e.findall('nd') if n.get('ref') in nodes]
                    if not pts: continue
                    c=(sum(p[0] for p in pts)/len(pts),sum(p[1] for p in pts)/len(pts))
                els[(e.tag,e.get('id'))]=(t,c)
    dm=lambda a,b:111000*math.hypot(a[0]-b[0],(a[1]-b[1])*0.66)
    park=[(t,c) for t,c in els.values() if t.get('amenity')=='parking']
    big=[(t,c) for t,c in els.values() if t.get('shop') in('supermarket','mall','department_store') or t.get('building')=='retail' and t.get('name')]
    cust=[p for p in park if p[0].get('access')=='customers']
    print(pat,'parking',len(park),'customers',len(cust),'cap',sum(1 for p in park if 'capacity' in p[0]),'fee',sum(1 for p in park if 'fee' in p[0]),'hours',sum(1 for p in park if 'opening_hours' in p[0]),'shops/malls',len(big))
    print('  magasins avec parking<=150m:',sum(1 for t,c in big if any(dm(c,p[1])<=150 for p in park)),'/',len(big))
    print('  magasins avec parking access=customers<=150m:',sum(1 for t,c in big if any(dm(c,p[1])<=150 for p in cust)),'/',len(big))
    print('  noms:',[t.get('name') for t,c in big if t.get('shop')=='mall'])
for p in sys.argv[1:]: run(p)
