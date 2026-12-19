# Bake georeferenced MapLibre overlays from lagodekhi.bin. No camera inputs.
import math,json,struct,gzip,numpy as np
from PIL import Image,ImageDraw,ImageFilter
from pathlib import Path
p=Path("dist")
world=gzip.decompress((p/'lagodekhi.bin').read_bytes())
left,top,cols,rows,n,m=struct.unpack_from('<ii4I',world,4)
H,W=rows*8+1,cols*8+1
dem=np.frombuffer(world,'<i2',H*W,28).reshape(H,W).cumsum(axis=1)/4
val=gzip.decompress((p/'valley.bin').read_bytes())
off=4+int.from_bytes(val[:4],'little')

codes=np.frombuffer(val,'u1',offset=off).reshape(rows*24,cols*24)
region=json.loads((p/'region.json').read_text('utf8'))
lng,lat=region['falls']
r=6371008.8*math.cos(math.radians(lat))
def xy(ll):return (math.radians(ll[0]-lng)*r,(math.asinh(math.tan(math.radians(lat)))-math.asinh(math.tan(math.radians(ll[1]))))*r)
def ll(x,y):return [lng+math.degrees(x/r),math.degrees(math.atan(math.sinh(math.asinh(math.tan(math.radians(lat)))-y/r)))]
places=json.loads((p/'treks.json').read_text('utf8'))+[dict(ll=region['falls'],elevation=946.145,trail=region['trail']['geometry']['coordinates'])]

rng=np.random.default_rng(41761)
sources={}
def save(name,x,y,width,height,rgba):
 image=Image.fromarray(np.uint8(np.clip(rgba,0,255)))
 # Quantising the colour/alpha field keeps the alpine atlas small.
 image.quantize(colors=128,method=Image.Quantize.FASTOCTREE).save(p/(name+'.png'),optimize=True)
 sources[name]=[ll(x,y),ll(x+width,y),ll(x+width,y+height),ll(x,y+height)]
def smooth(x):
 a=np.clip(x,0,1)
 return a*a*(3-2*a)
def noise(shape,scale):
 h,w=shape
 return np.asarray(Image.fromarray(rng.normal(size=(max(3,h//scale),max(3,w//scale))).astype('f')).resize((w,h),Image.Resampling.BICUBIC))
# Mask real canopy with a soft edge, including trees on the north-facing slopes.
index=28+H*W*2
ids=np.frombuffer(world,'<u2',n,index)
packed=np.frombuffer(world,'u1',576*n,index+n*2).reshape(n,48,12)
wood=(((packed[...,None]>>np.arange(0,8,2))&3)==2).reshape(n,48,48)
canopy=np.zeros((H,W),'f')
for ix,idx in enumerate(ids):
 a,b=(int(idx)%cols)*8,(int(idx)//cols)*8
 canopy[b:b+8,a:a+8]=wood[ix].reshape(8,6,8,6).mean(axis=(1,3))
# Crop to the occupied alpine DEM. Cloud-free snow is a seasonal rendering.
j,i=np.where(dem>1500)
j0,j1=max(0,j.min()-5),min(H,j.max()+6)
i0,i1=max(0,i.min()-5),min(W,i.max()+6)
z=dem[j0:j1,i0:i1]
dy,dx=np.gradient(z,24)
drift=noise(z.shape,7)*36+noise(z.shape,2)*18+noise(z.shape,1)*6
snow=smooth((z-2010+drift+np.clip(dy*95,-85,66))/285)
snow*=1-smooth((canopy[j0:j1,i0:i1]-.015)/.23)
slope=np.hypot(dx,dy)
ice=np.clip(.96-.29*smooth((slope-.54)/.68),.68,1.)
lum=np.clip(197+dx*29+dy*14+noise(z.shape,2)*5-30*smooth((slope-.64)/.55),141,233)
grass=smooth((z-1500)/310)*(1-smooth(canopy[j0:j1,i0:i1]*4))*.72
tone=np.clip(1+dx*.09+dy*.04+noise(z.shape,5)*.052-.2*slope,.62,1.16)
weight=snow*ice
opacity=weight+grass*(1-weight)
blend=weight/np.maximum(opacity,.01)
save('snowpack',left+(i0-.5)*24,top+(j0-.5)*24,z.shape[1]*24,z.shape[0]*24,
 np.stack([lum*blend+tone*115*(1-blend),(lum+16)*blend+tone*132*(1-blend),(lum+28)*blend+tone*79*(1-blend),255*opacity],-1))
# Soft ground contact, rock outcrops and paths are draped by the terrain
# renderer below the mapped rivers, roads and optional navigation line.
def patch(k,geo,size):
 cx,cy=xy(geo)
 u,v=np.meshgrid(np.linspace(-size,size,256),np.linspace(-size,size,256))
 speck=noise(u.shape,2);grain=noise(u.shape,1);cloud=noise(u.shape,24)
 alpha=np.zeros_like(u)
 rgb=np.zeros((*u.shape,3))
 def layer(c,a,light=1):
  color=np.array(c)*np.broadcast_to(light,u.shape)[...,None]
  a=np.clip(a,0,1)
  rgb[:]=rgb*(1-a[...,None])+color*a[...,None]
  alpha[:]=alpha*(1-a)+a
 def stain(x,y,w,h,c,intensity,hard=.2):
  d=np.hypot((u-x)/w,(v-y)/h)+.038*speck+.074*cloud
  layer(c,intensity*smooth((1-d)/(1-hard)),1+.035*grain+.055*cloud)
 def line(points,w,c,f):
  d=np.full_like(u,999)
  for (x,y),(a,b) in zip(points,points[1:]):
   t=np.clip(((u-x)*(a-x)+(v-y)*(b-y))/((a-x)**2+(b-y)**2),0,1)
   d=np.minimum(d,np.hypot(u-x-t*(a-x),v-y-t*(b-y)))
  layer(c,f*smooth((1.25-d/w+.14*speck)/.75)*smooth((size-np.maximum(abs(u),abs(v)))/(.21*size)),1+.052*speck+.035*grain)
 if k==6:
  stain(0,0,14,14,[227,242,251],1,.61)
  stain(0,0,4.7,4.7,[93,127,147],.8)
 elif k in (1,5):
  big=k==5
  stain(0,0,size*.8,size*.84,[55,79,64],.73)
  path=[(0,1),(-5,9),(-14,15),(-25,23),(-38,23),(-59,11)] if big else [(0,2),(-3.7,4.4),(-9,4.5),(-14,4),(-24,23)]
  line(path,7 if big else 2,[86,106,93],.91)
  line(path,3.5 if big else 1.22,[28,145,154],.99)
  line(path,1.4 if big else .52,[67,204,199],.67)
  if not big:line([(-4,-1),(-11,-2),(-24,-7)],1.1,[151,136,103],.68)
 else:
  path={2:[(-.7,1),(-1.4,4),(1,8),(5,13),(8,19)],
    3:[(-4.7,2),(-3.6,5),(1,6),(3,4),(1,1),(1,-5),(10,-10),(12,-12)],
    4:[(0,-3),(0,9),(-2,14),(-7,21),(-17,29),(-33,37)]}[k]
  if k!=3:stain(0,0,size*.62,size*.59,[94,123,70],.74)
  else:stain(0,0,23,19,[209,227,239],.8)
  line(path,2.7 if k==4 else 1.3,[177,150,101] if k!=3 else [134,144,151],.84)
  for x,y,w,h in {2:[(-1,-1.8,7,5),(9,16,5.5,4.5),(3.9,3.5,1.7,1.7)],3:[(-5,-1,7,6),(12,-16,6,5),(6,0,6,6)],4:[(0,-5,11,7),(6,6,3,3)]}[k]:
   stain(x,y,w,h,[45,52,53],.79,.41)
 a=alpha[...,None]
 rgba=np.concatenate((rgb/np.maximum(.001,a),a*255),axis=2)
 save('ground'+str(k),cx-size,cy-size,size*2,size*2,rgba)
for k in range(1,6):patch(k,places[k]['ll'],[0,26,42,44,44,77][k])
patch(6,[46.27280244594566,41.825910436004946],23)
(p/'winter.js').write_text('export const surfaces='+json.dumps(sources,indent=1)+';\n',encoding='utf8')
