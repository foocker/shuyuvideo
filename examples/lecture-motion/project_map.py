"""Project public-domain Natural Earth 1:50m land to the same coordinates as the itinerary."""
import math,json,hashlib,sys
from pathlib import Path
src=Path(sys.argv[1])
raw=src.read_bytes()
def project(p):
    lon,lat=p[:2]
    return [round(605+(lon-12)*23,1),round(356-(lat-54)*39.4,1)]
parts=[]
for row in json.loads(raw)['features']:
    g=row['geometry']
    for poly in (g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]):
        for ring in poly:
            pts=[]
            for point in ring:
                x,y=project(point)
                x=max(-35,min(1315,x));y=max(-35,min(755,y))
                if pts and math.dist(pts[-1],(x,y))<1.4:continue
                if len(pts)>=2 and any(pts[-1][i]==pts[-2][i]==v and v in [-35,755,1315] for i,v in enumerate((x,y))):pts.pop()
                pts.append((x,y))
            if len(pts)>4:parts.append('M'+' '.join(f'{x:g},{y:g}' for x,y in pts)+'Z')
out=Path(__file__).with_name('land.js')
out.write_text('// Natural Earth 1:50m land, public domain. Source SHA256 '+hashlib.sha256(raw).hexdigest()+'\nwindow.EUROPE_LAND='+json.dumps(''.join(parts))+';\n',encoding='utf8')
print(out.stat().st_size)