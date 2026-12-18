"""Bake the extra valley layer from the same z14 OSM and Terrarium cache as prepare-landscape.py.
Uses local coordinates in metres. Infill homes, vineyards and vehicle paths are scenery,
not addresses or routing information. Run after prepare-landscape.py.
"""
import runpy, random
globals().update(runpy.run_path('prepare-landscape.py'))
from PIL import ImageFilter
rng=random.Random(461282)
# 8m habitat atlas. One non-overlapping category per cell.
Y,X=rows*24,cols*24
def here(x,y):return (round((x-left)/8),round((y-top)/8))
def atlas():return Image.new('L',(X,Y))
hab=atlas()
channel=atlas()
riverMask=ImageDraw.Draw(channel)
insideMap=bounds.resize((X,Y),Image.Resampling.NEAREST)
dem=terrain()
elevation=np.asarray(Image.fromarray(dem.astype('f')*.25).resize((X,Y),Image.Resampling.BILINEAR))
hab.paste(1,mask=Image.fromarray(((elevation<830)*255).astype('u1')))
h=ImageDraw.Draw(hab)
ways=[];roads=[];streams=[];layers=[];lanes=[];towns=set()
for z,i,j in cover(14):
 t=data((z,i,j))
 for name in ['landcover','water','transportation','waterway','building','place','landuse']:
  if name not in t:continue
  extent=t[name]['extent']
  def loc(p):return (round((i-ax+p[0]/extent)*M),round((j-ay+p[1]/extent)*M))
  def keep(p):return i<=ax+p[0]/M<i+1 and j<=ay+p[1]/M<j+1
  for ft in t[name]['features']:
   g=ft['geometry'];cls=ft['properties'].get('class');pts=g['coordinates']
   if name=='place' and cls in ('town','village','hamlet') and g['type']=='Point' and keep(loc(pts)):towns.add(loc(pts))
   for polygon in polys(g):
    ring=[here(*loc(p)) for p in polygon[0]]
    if len(ring)<3:continue
    code=({'wood':2,'grass':1,'farmland':3,'wetland':5}.get(cls,0) if name=='landcover'
          else (4 if cls=='residential' else 8) if name=='landuse' else 5 if name=='water' else 8)
    if name=='water' and cls=='river':
     riverMask.polygon(ring,fill=1)
     for hole in polygon[1:]:
      if len(hole)>2:riverMask.polygon([here(*loc(p)) for p in hole],fill=0)
    layers.append((code,ring))
   if name not in ['transportation','waterway']:continue
   for ln in pts if g['type']=='MultiLineString' else [pts] if g['type']=='LineString' else []:
    path=[loc(p) for p in ln]
    if len(path)<2:continue
    water=name=='waterway'
    ways.append(([here(*p) for p in path],5 if water else 7,2 if cls in ('trunk','primary','river','secondary') else 1))
    dist=0
    for (x,y),(u,v) in zip(path,path[1:]):
     l=math.hypot(u-x,v-y)
     if not l:continue
     mid=((x+u)/2,(y+v)/2)
     if keep(mid) and inside(*mid):
      if water and cls in ('river','stream','canal'):
       streams.append([x,y,u,v,round(dist),int(cls=='river')])
      if not water and cls in ('minor','tertiary','secondary','service','residential'):
       roads.append((x,y,u,v,l))
     dist+=l
for x,y in sorted(towns):
 u,v=here(x,y);h.ellipse((u-17,v-17,u+17,v+17),fill=4)
for code,ring in sorted(layers,key=lambda p:{4:1,1:2,3:3,2:4,5:5,8:6}.get(p[0],0)):h.polygon(ring,fill=code)
for pts,c,w in ways:h.line(pts,fill=c,width=w)
h.line([here(*ll(p)) for p in region['trail']['geometry']['coordinates']],fill=7,width=2)
for p in [(46.27280244594566,41.825910436004946),region['falls']]+[q['ll'] for q in json.load(open('dist/treks.json',encoding='utf8'))]:
 x,y=here(*ll(p));h.ellipse((x-4,y-4,x+4,y+4),fill=8)
grid=np.array(hab)
grid[np.asarray(insideMap)==0]=0
grid[(grid==5)&(np.asarray(channel)==1)]=10
# Place additional homes only on empty verges inside settlements. Trees in
# orchards and hedges avoid roads, buildings, water, dense woods and the plaza.
houses=[];trees=[];fields=[]
rng.shuffle(roads)
for x,y,u,v,length in roads:
 angle=math.atan2(v-y,u-x);dx=(u-x)/length;dy=(v-y)/length
 for side in (-1,1):
  t=rng.uniform(5,31)
  while t<length:
   gap=side*rng.uniform(15,24);a=round(x+dx*t-dy*gap);b=round(y+dy*t+dx*gap)
   t+=rng.uniform(25,49)
   i,j=here(a,b)
   if i<2 or j<2 or i>=X-2 or j>=Y-2:continue
   patch=grid[j-1:j+2,i-1:i+2]
   if grid[j,i]==4 and np.all((patch==4)|(patch==1)) and rng.random()>.22:
    houses.append([a,b,rng.randint(8,13),rng.randint(6,9),round(angle,3)])
    patch[:]=8
   if grid[j,i] in (1,3,4) and rng.random()<.53:
    trees.append([a,b,rng.randint(6,13)])
    grid[j,i]=9
# Parcels follow the valley's long axis. Accept a full padded rectangle or
# skip it. No field or tractor runs through a road, house or stream.
for j in range(7,Y-9,12):
 for i in range(9,X-11,18):
  if grid[j,i] not in (1,3) or elevation[j,i]>695:continue
  if rng.random()>(.86 if grid[j,i]==3 else .49):continue
  a=i+rng.randint(-1,1);b=j+rng.randint(-1,1)
  patch=grid[b-5:b+6,a-8:a+9]
  if not np.all((patch==3)|(patch==1)):continue
  ex=elevation[b-5:b+6,a-8:a+9]
  if np.ptp(ex)>11:continue
  vine=int(rng.random()<.46)
  fields.append([left+a*8,top+b*8,rng.randrange(46,60),rng.randrange(24,33),round(rng.uniform(-.13,.13),3),vine,rng.randint(0,255)])
  patch[:]=6 if vine else 3
# Grove silhouettes for rural yards. Occupied pixels stay excluded from grass.
for j in range(2,Y-2,3):
 for i in range(2,X-2,4):
  k=grid[j,i]
  if (k==4 and rng.random()<.47) or (k==1 and elevation[j,i]<735 and rng.random()<.023):
   trees.append([left+i*8,top+j*8,rng.randint(5,14)]);grid[j,i]=9
# Atlas is compressed with prop catalogues, decompressed in the landscape worker.
# The broad river surface follows a 3x3 coverage mask per 16 m patch.
rivers=[]
for b,a in zip(*np.where(grid==10)):
 if b%2 or a%2 or a<2 or b<2 or a+2>=X or b+2>=Y:continue
 if np.any(grid[b-2:b+3,a-2:a+3]==7):continue
 bits=sum(1<<k for k,v in enumerate(grid[b-1:b+2,a-1:a+2].flat) if v==10)
 rivers.append([left+int(a)*8,top+int(b)*8,bits])
meta=json.dumps(dict(houses=houses,trees=trees,fields=fields,streams=streams,rivers=rivers),separators=(',',':')).encode()
out=gzip.compress(struct.pack('<I',len(meta))+meta+grid.tobytes(),compresslevel=6,mtime=0)
(dest/'valley.bin').write_bytes(out)
print('infill,trees,parcels,streams,bytes',len(houses),len(trees),len(fields),len(streams),len(out))
print('nearby plots',sorted(fields,key=lambda a:math.hypot(a[0]-411,a[1]-7972))[:3])
print('nearest village',sorted(houses,key=lambda a:math.hypot(a[0]-411,a[1]-7972))[:3])
# A georeferenced ground colour raster at 16 m, not a repeated screen texture.
# Leave high rock, forest and water to the existing vector and DEM layers.
a=grid[::2,::2]
base=np.zeros((*a.shape,4),dtype='u1')
for k,col in [(1,[93,133,65,225]),(3,[132,149,71,231]),(4,[94,128,72,231]),(6,[105,134,57,231]),(9,[74,121,60,228])]:
 base[a==k]=col
blend=Image.fromarray(base).filter(ImageFilter.GaussianBlur(1.15))
blend.quantize(96).save(dest/'valley.png',optimize=True)

# Ground polygons use MapLibre's own terrain pass. No coplanar soil meshes.
def geographic(x,y):
 lon=(ax+x/M)*360/16384-180
 lat=math.degrees(math.atan(math.sinh((.5-(ay+y/M)/16384)*2*math.pi)))
 return [round(lon,6),round(lat,6)]
by_color=[[] for _ in range(5)]
for x,y,w,h,angle,vine,style in fields:
 c,s=math.cos(angle),math.sin(angle)
 ring=[geographic(x+u*c-v*s,y+u*s+v*c) for u,v in [(-w-2,-h),(w+2,-h),(w+2,h),(-w-2,h),(-w-2,-h)]]
 by_color[style%2 if vine else 2+style%3].append([ring])
features=[dict(type="Feature",properties=dict(shade=i),geometry=dict(type="MultiPolygon",coordinates=rings))
          for i,rings in enumerate(by_color)]
(dest/'parcels.json').write_text(json.dumps(dict(type="FeatureCollection",features=features),separators=(',',':')),encoding="utf8")
