"""Refresh dist/lagodekhi.bin from OpenFreeMap and AWS Terrarium elevation tiles.
Run from the project root with requests, Pillow, numpy and mapbox-vector-tile.
Use the cached tiles to reproduce the same snapshot if the upstream version expires.
The binary is committed so this step isn't needed to run the site or the tests.
"""
from pathlib import Path
import json,requests,math,concurrent.futures,threading,time
from PIL import Image,ImageDraw
cache=Path('../geo-cache')
cache.mkdir(exist_ok=True)
region=json.loads(Path('dist/region.json').read_text(encoding='utf8'))
def xy(p,z):
 return ((p[0]+180)/360*2**z,(1-math.asinh(math.tan(math.radians(p[1])))/math.pi)*.5*2**z)
def cover(z):
 pts=[xy(p,z) for p in region['boundary']['geometry']['coordinates'][0]]
 a,b=[int(min(v)) for v in zip(*pts)]
 w,h=[int(max(v))+1-c for c,v in zip([a,b],zip(*pts))]
 im=Image.new('1',(w*128,h*128))
 ImageDraw.Draw(im).polygon([((x-a)*128,(y-b)*128) for x,y in pts],1,1)
 for i in range(w):
  for j in range(h):
   if im.crop((i*128,j*128,(i+1)*128,(j+1)*128)).getbbox():yield z,a+i,b+j
def filename(z,x,y):
 return cache/f'{z}-{x}-{y}.{"pbf" if z==14 else "png"}'
local=threading.local()
def download(tile):
 z,x,y=tile
 f=filename(*tile)
 if f.exists():return
 if not hasattr(local,'http'):local.http=requests.Session()
 url=f'https://tiles.openfreemap.org/planet/20261214_190122_pt/{z}/{x}/{y}.pbf' if z==14 else f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
 for i in range(4):
  try:
   r=local.http.get(url,timeout=18)
   if r.status_code==200 and len(r.content)>0:
    f.write_bytes(r.content);return
   err=r.status_code
  except Exception as e:err=str(e)
  time.sleep(1.5*(i+1))
 raise RuntimeError((tile,err))
if __name__=='__main__':
 tiles=[*cover(12),*cover(14)]
 print(len(tiles),flush=True)
 with concurrent.futures.ThreadPoolExecutor(5) as pool:
  for i,_ in enumerate(pool.map(download,tiles)):
   if i%50==0:print(i,flush=True)

import numpy as np,struct,gzip
from mapbox_vector_tile.decoder import TileData
def data(tile):
 d=TileData(filename(*tile).read_bytes(),default_options={'y_coord_down':True})
 return d.get_message()

dest=Path('dist')
R=6371008.8
unit=(math.cos(math.radians(region['falls'][1]))*2*math.pi*R)
ax,ay=xy(region['falls'],14)
M=unit/16384
# Coordinates are metres relative to the same anchor as the runtime.
ll=lambda p: tuple((v-a)*M for v,a in zip(xy(p,14),(ax,ay)))
left,top=-30720,-13824
cols,rows=240,232
B=192
S=4
def px(p):return ((p[0]-left)/S,(p[1]-top)/S)
def inside(x,y):
 u,v=px((x,y))
 return 0<=round(u)<W and 0<=round(v)<H and bounds.getpixel((round(u),round(v)))
W,H=cols*48,rows*48
bounds=Image.new('1',(W,H))
ImageDraw.Draw(bounds).polygon([px(ll(p)) for p in region['boundary']['geometry']['coordinates'][0]],1)
def polys(g):
 if g['type']=='MultiPolygon':return g['coordinates']
 if g['type']=='Polygon':return [g['coordinates']]
 return []
def getHome(points):
 delta=[(x-a,y-b) for (x,y),(a,b) in zip(points,points[1:])]
 if not delta:return
 dx,dy=max(delta,key=lambda d:d[0]**2+d[1]**2)
 angle=math.atan2(dy,dx)
 c=math.cos(angle);s=math.sin(angle)
 u,v=zip(*[(c*x+s*y,c*y-s*x) for x,y in points])
 w,h=(max(u)-min(u)),(max(v)-min(v))
 if w<2 or h<2 or w>150 or h>150:return
 a=(max(u)+min(u))*.5;b=(max(v)+min(v))*.5
 return (a*c-b*s,a*s+b*c,w*.88,h*.88,angle)
def makeMap():
 mask=Image.new('L',(W,H))
 draw=ImageDraw.Draw(mask)
 homes={}
 other=[]
 for z,i,j in cover(14):
  t=data((z,i,j))
  for name in ['landcover','building','water','transportation','waterway']:
   if name not in t:continue
   layer=t[name];extent=layer['extent']
   def local(p):return ((i-ax+p[0]/extent)*M,(j-ay+p[1]/extent)*M)
   for ft in layer['features']:
    g=ft['geometry'];cls=ft['properties'].get('class')
    if name=='landcover' and cls not in ('wood','forest','grass','meadow','farmland','scrub','heath','rock','bare_rock'):continue
    for polygon in polys(g):
     ring=[local(p) for p in polygon[0]]
     if len(ring)<3:continue
     if name=='landcover':
      fill=2 if cls in ('wood','forest') else 1
      draw.polygon([px(p) for p in ring],fill)
      for hole in polygon[1:]:
       if len(hole)>2:draw.polygon([px(local(p)) for p in hole],0)
     else:
      other.append(([px(p) for p in ring],0))
      if name=='building':
       h=getHome(ring)
       if h and inside(*h[:2]) and i<=ax+h[0]/M<i+1 and j<=ay+h[1]/M<j+1:
        homes[(round(h[0]),round(h[1]))]=h
    if name in ('transportation','waterway'):
     lines=g['coordinates'] if g['type']=='MultiLineString' else [g['coordinates']] if g['type']=='LineString' else []
     for ln in lines:
      pts=[px(local(p)) for p in ln]
      if len(pts)>1:other.append((pts,3 if cls not in ('path','track','footway') else 2))
 for pts,wide in other:
  if wide:draw.line(pts,0,wide)
  else:draw.polygon(pts,0)
 draw.line([px(ll(p)) for p in region['trail']['geometry']['coordinates']],0,2)
 u,v=px((7,-26));draw.ellipse((u-9,v-9,u+9,v+9),fill=0)
 print('homes',len(homes),flush=True)
 a=np.asarray(mask)*np.asarray(bounds)
 # Pack 4 ground classifications per byte, in fixed 192 m patches.
 bits=a[:,0::4]|(a[:,1::4]<<2)|(a[:,2::4]<<4)|(a[:,3::4]<<6)
 blocks=bits.reshape(rows,48,cols,12).transpose(0,2,1,3).reshape(-1,576)
 print('occupied',np.count_nonzero(np.any(blocks,axis=1)),'forest ha',np.count_nonzero(a==2)*16/10000,flush=True)
 return blocks,homes
def terrain():
 tiles=list(cover(12))
 x0=min(x for z,x,y in tiles);y0=min(y for z,x,y in tiles)
 w=max(x for z,x,y in tiles)+1-x0;h=max(y for z,x,y in tiles)+1-y0
 dem=np.zeros((256*h,256*w),dtype=np.float32)
 for tile in tiles:
  z,x,y=tile
  a=np.asarray(Image.open(filename(*tile)),dtype=np.float32)
  k=(x-x0)*256;l=(y-y0)*256
  dem[l:l+256,k:k+256]=a[:,:,0]*256+a[:,:,1]+a[:,:,2]/256-32768
 xs=left+np.arange(cols*8+1)*24
 ys=top+np.arange(rows*8+1)*24
 x=np.clip((ax/4-x0)*256+xs*64/M-.5,0,256*w-1.001)
 y=np.clip((ay/4-y0)*256+ys*64/M-.5,0,256*h-1.001)
 i=x.astype(int);j=y.astype(int);a=x-i;b=y-j
 def hor(j):return dem[j[:,None],i]*(1-a)+dem[j[:,None],i+1]*a
 grid=hor(j)*(1-b[:,None])+hor(j+1)*b[:,None]
 grid*=np.cosh((.5-(ay+ys/M)/16384)*2*math.pi)[:,None]*math.cos(math.radians(region['falls'][1]))
 print('elevations',grid.min(),grid.max(),grid[-top//24,-left//24],flush=True)
 return np.round(grid*4).astype('<i2')
if __name__=='__main__':
 grid=terrain()
 blocks,homes=makeMap()
 ids=np.flatnonzero(blocks.any(axis=1)).astype('<u2')
 heights=grid.copy();heights[:,1:]=np.diff(grid,axis=1)
 data=bytearray(struct.pack('<4siiIIII',b'LAG1',left,top,cols,rows,len(ids),len(homes)))
 data+=heights.tobytes()
 data+=ids.tobytes()
 data+=blocks[ids].tobytes()
 for x,y,w,h,a in homes.values():
  data+=struct.pack('<iihhh',round(x*10),round(y*10),round(w*20),round(h*20),round(a*10000))
 encoded=gzip.compress(bytes(data),compresslevel=6,mtime=0)
 (dest/'lagodekhi.bin').write_bytes(encoded)
 print('bytes',len(data),len(encoded),flush=True)
