const ownerDigest='26d76245cb94beee41c3a0863d0174939f48592556b1d4acb7c6d29177d793bb';
const ids=new Set(['ninoskhevi','lake','rocho','meteo','demidov','reserve']);
const cache={'cache-control':'private, no-store','x-content-type-options':'nosniff'};
const json=(data,status=200,headers={})=>Response.json(data,{status,headers:{...cache,...headers}});
async function hash(value){
  const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
}
async function auth(req,bucket,init){
  const get=name=>req.headers.get(name);
  const user=get('oai-authenticated-user-id');
  const owner=user&&await hash((get('oai-authenticated-user-email')||'').trim().toLowerCase())===ownerDigest;
  const cookie=get('cookie')?.match(/(?:^|;\s*)__Host-story=([a-f0-9-]{36})(?:;|$)/)?.[1];
  if(!owner&&(user||!cookie))return {};
  const ip=get('cf-connecting-ip');
  const key='private/studio-v1';
  let record=await bucket.get(key);
  if(!record&&init&&owner){
    const salt=crypto.randomUUID();
    const lock={salt,uid:await hash(user),ip:ip?await hash(salt+ip):null,token:crypto.randomUUID()};
    await bucket.put(key,JSON.stringify(lock),{onlyIf:{etagDoesNotMatch:'*'}});
    record=await bucket.get(key);
  }
  if(!record)return {};
  const lock=await record.json();
  if(lock.ip&&(!ip||lock.ip!==await hash(lock.salt+ip)))return {};
  if(owner?await hash(user)!==lock.uid:cookie!==lock.token)return {};
  const headers=init&&owner?{'set-cookie':'__Host-story='+lock.token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000'}:{};
  return {admin:true,ipLocked:!!lock.ip,headers};
}
function mediaType(b){
  const str=(s,n=0)=>s.split('').every((c,i)=>b[n+i]===c.charCodeAt(0));
  if(str('RIFF')&&str('WAVE',8))return 'audio/wav';
  if(str('ftyp',4))return 'audio/mp4';
  if(str('OggS'))return 'audio/ogg';
  if(str('fLaC'))return 'audio/flac';
  if(str('ID3')||b[0]===255&&(b[1]&224)===224)return 'audio/mpeg';
  if(b[0]===26&&b[1]===69&&b[2]===223&&b[3]===163)return 'audio/webm';
}
export async function stories(req,bucket){
  const url=new URL(req.url),method=req.method;
  const id=url.pathname.slice('/api/stories/'.length);
  if(method==='POST'||method==='PUT'){
    if(req.headers.get('x-story')!=='1'||req.headers.get('origin')!==url.origin)return json({},403);
    const init=method==='POST'&&url.pathname==='/api/stories';
    const role=await auth(req,bucket,init);
    if(init){
      const {objects}=await bucket.list({prefix:'audio/'});
      return json({admin:!!role.admin,ipLocked:role.ipLocked,files:Object.fromEntries(objects.map(o=>[o.key.slice(6),o.etag]))},200,role.headers);
    }
    if(!role.admin)return json({},403);
  }
  if(!ids.has(id))return json({},404);
  const key='audio/'+id;
  if(method==='PUT'){
    const size=Number(req.headers.get('content-length'));
    if(size<32||size>25*1024*1024||!Number.isSafeInteger(size))return json({},413);
    const data=await req.arrayBuffer();
    const type=mediaType(new Uint8Array(data,0,Math.min(data.byteLength,16)));
    if(!type||size!==data.byteLength)return json({},415);
    const prior=req.headers.get('x-replace');
    const saved=await bucket.put(key,data,{httpMetadata:{contentType:type},
      onlyIf:prior?{etagMatches:prior}:{etagDoesNotMatch:'*'}});
    return saved?json({etag:saved.etag}):json({},409);
  }
  if(method!=='GET'&&method!=='HEAD')return json({},405);
  const file=await bucket.head(key);
  if(!file)return json({},404);
  const headers={...cache,'accept-ranges':'bytes','content-type':file.httpMetadata.contentType,
    'content-length':String(file.size),etag:file.httpEtag,'content-security-policy':"default-src 'none'; sandbox"};
  if(method==='HEAD')return new Response(null,{headers});
  const range=req.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/);
  const start=range?(range[1]?Number(range[1]):Math.max(0,file.size-Number(range[2]))):0;
  const end=range?.[1]&&range[2]?Math.min(Number(range[2]),file.size-1):file.size-1;
  if(start>end)return new Response(null,{status:416,headers:{'content-range':'bytes */'+file.size}});
  const length=end-start+1;
  const object=await bucket.get(key,{onlyIf:{etagMatches:file.etag},range:{offset:start,length}});
  if(!object?.body)return json({},409);
  if(range)headers['content-range']='bytes '+start+'-'+end+'/'+file.size;
  headers['content-length']=String(length);
  return new Response(object.body,{headers,status:range?206:200});
}
