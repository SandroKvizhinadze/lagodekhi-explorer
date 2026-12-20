import {DataArrayTexture,DataTexture,RedFormat,RGBAFormat,FloatType,Vector4} from './vendor/three.module.min.js';

// Mirror the active MapLibre 5.x terrain mesh. The forest catalogue uses a
// coarser DEM, so even depth-tested roots can otherwise float above a slope.
// Layers are keyed by the rendered tile and its source DEM, never by the view.
const SIZE=128, DIM=SIZE+1, LIMIT=64, GRID=128;
export function tileHeights(out,offset,tile,source){
  const {x,y,z}=tile.canonical,dem=source.dem;
  const step=dem.dim/2**(z-source.tileID.canonical.z);
  const x0=x*step%dem.dim, y0=y*step%dem.dim;
  for(let row=0;row<DIM;row++){
    const v=y0+row*step/SIZE,j=Math.floor(v),fy=v-j;
    for(let col=0;col<DIM;col++){
      const u=x0+col*step/SIZE,i=Math.floor(u),fx=u-i;
      let h=dem.get(i,j);
      if(fx)h+=(dem.get(i+1,j)-h)*fx;
      if(fy){
        let b=dem.get(i,j+1);
        if(fx)b+=(dem.get(i+1,j+1)-b)*fx;
        h+=(b-h)*fy;
      }
      out[offset++]=h;
    }
  }
}

export const surfaceShader=`
  uniform highp sampler2DArray elevationTiles;
  uniform highp sampler2D elevationIndex;
  uniform vec4 grid;
  float floorAt(vec2 pos,float fallback){
    vec2 address=(pos-grid.xy)*grid.z;
    if(any(lessThan(address,vec2(0.)))||any(greaterThanEqual(address,vec2(128.))))return fallback;
    vec4 tile=texelFetch(elevationIndex,ivec2(address),0);
    if(tile.z==0.)return fallback;
    vec2 uv=clamp((address-tile.xy)*tile.z,vec2(0.),vec2(128.));
    ivec3 cell=ivec3(min(floor(uv),vec2(127.)),tile.w);
    vec2 f=uv-vec2(cell.xy);
    // Same NW–SE diagonal as MapLibre's indexed terrain triangles.
    float a=texelFetch(elevationTiles,cell,0).r;
    float b=texelFetch(elevationTiles,cell+ivec3(1,1,0),0).r;
    float c=texelFetch(elevationTiles,cell+(f.x>f.y?ivec3(1,0,0):ivec3(0,1,0)),0).r;
    return grid.w*(a*(1.-max(f.x,f.y))+b*min(f.x,f.y)+c*abs(f.x-f.y));
  }
`;

export function terrainSurface(map,origin){
  const grid=new Vector4(0,0,0,1),unit=origin.meterInMercatorCoordinateUnits();
  const rows=new Float32Array(GRID*GRID*4),values=new Float32Array(DIM*DIM*LIMIT);
  const atlas=new DataArrayTexture(values,DIM,DIM,LIMIT);
  atlas.format=RedFormat;atlas.type=FloatType;
  const index=new DataTexture(rows,GRID,GRID,RGBAFormat,FloatType);
  index.needsUpdate=atlas.needsUpdate=true;
  const uniforms={elevationTiles:{value:atlas},elevationIndex:{value:index},grid:{value:grid}};
  let slots=new Map(),last=null,dirty=true,lastLevel=-1;
  const invalidate=e=>{if(e.sourceId==='relief')dirty=true};
  map.on?.('sourcedata',invalidate);
  function update(matrix){
    if(!dirty&&last===matrix)return;
    last=matrix;
    const terrain=map.terrain,tm=terrain?.tileManager;
    if(!tm?.getRenderableTiles||!tm.getSourceTile||terrain.meshSize!==SIZE)return;
    const rawTiles=tm.getRenderableTiles();
    let level=-1;
    for(let i=0;i<rawTiles.length;i++){
      const z=rawTiles[i].tileID.canonical.z;
      if(z>level)level=z;
    }
    if(level<0){dirty=false;grid.z=0;return}
    const factor=2**level,mid=maplibregl.MercatorCoordinate.fromLngLat(map.getCenter());
    const x0=Math.floor(mid.x*factor)-GRID/2,y0=Math.floor(mid.y*factor)-GRID/2;
    const changed=x0!==gridOriginX||y0!==gridOriginY||level!==lastLevel||grid.z!==factor*unit;
    if(!dirty&&!changed)return;
    dirty=false;
    const tiles=rawTiles.map(t=>t.tileID).sort((a,b)=>b.canonical.z-a.canonical.z);
    gridOriginX=x0;gridOriginY=y0;lastLevel=level;
    grid.set((x0/factor-origin.x)/unit,(y0/factor-origin.y)/unit,factor*unit,
      terrain.exaggeration*mid.meterInMercatorCoordinateUnits()/unit);
    const next=new Map(),vacant=new Set();
    for(let i=0;i<LIMIT;i++)vacant.add(i);
    const pending=[];
    for(const tile of tiles){
      const src=tm.getSourceTile(tile,true);
      if(!src?.dem)continue;
      const {x,y,z}=tile.canonical,span=2**(level-z),left=x*span-x0,top=y*span-y0;
      if(left>=GRID||top>=GRID||left+span<=0||top+span<=0)continue;
      const prev=slots.get(tile.key);
      if(prev&&prev.dem===src.dem){
        next.set(tile.key,prev);vacant.delete(prev.layer);
      }else pending.push({tile,src});
    }
    let uploaded=0;
    const limit=typeof map.getZoom==='function'?(map.isEasing?.()?3:6):pending.length;
    for(const {tile,src} of pending){
      if(!vacant.size)break;
      if(uploaded>=limit){dirty=true;break}
      const layer=vacant.values().next().value;vacant.delete(layer);
      tileHeights(values,layer*DIM*DIM,tile,src);
      atlas.addLayerUpdate(layer);uploaded++;
      next.set(tile.key,{layer,dem:src.dem,tile});
    }
    if(!uploaded&&!changed&&next.size===slots.size)return;
    if(uploaded)atlas.needsUpdate=true;
    slots=next;rows.fill(0);
    for(const {layer,tile} of slots.values()){
      const {x,y,z}=tile.canonical,span=2**(level-z),left=x*span-x0,top=y*span-y0;
      for(let j=Math.max(0,top);j<Math.min(GRID,top+span);j++){
        for(let i=Math.max(0,left);i<Math.min(GRID,left+span);i++){
          const k=4*(i+j*GRID);
          rows[k]=left;rows[k+1]=top;rows[k+2]=SIZE/span;rows[k+3]=layer;
        }
      }
    }
    index.needsUpdate=true;
  }
  let gridOriginX,gridOriginY;
  return {uniforms,update,dispose(){map.off?.('sourcedata',invalidate);atlas.dispose();index.dispose();slots.clear()}};
}
