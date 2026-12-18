import {readFileSync as read,writeFileSync,mkdirSync,copyFileSync,readdirSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const types={mp3:'audio/mpeg',js:'text/javascript',css:'text/css',json:'application/json',html:'text/html',txt:'text/plain; charset=utf-8',svg:'image/svg+xml',woff2:'font/woff2',webmanifest:'application/manifest+json',png:'image/png',bin:'application/octet-stream'};
const assets={};
for(const f of readdirSync('dist',{recursive:true,withFileTypes:true})){
  if(!f.isFile())continue;
  const dir=f.parentPath.replaceAll('\\','/');
  if(!['dist','dist/vendor','dist/audio'].includes(dir))continue;
  const key=dir.slice(4)+'/'+f.name,type=types[f.name.split('.').pop()];
  if(type)assets[key]=[type,gzipSync(read('dist'+key)).toString('base64')];
}
if(!assets['/index.html']||!assets['/vendor/maplibre-gl.js'])throw Error('Missing assets');
for(const d of ['server','.openai'])mkdirSync('dist/'+d,{recursive:true});
copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
writeFileSync('dist/server/index.js', read('stories-worker.mjs','utf8')+'\nconst assets='+JSON.stringify(assets)+';\n'+`
export default {async fetch(req,env){
  const path=new URL(req.url).pathname;
  if(path.startsWith('/api/stories'))return stories(req,env.BUCKET);
  const asset=assets[path==='/'?'/index.html':path];
  if(!asset||!['GET','HEAD'].includes(req.method))return new Response('Not found',{status:404});
  const bytes=Uint8Array.from(atob(asset[1]),c=>c.charCodeAt(0));
  return new Response(req.method==='HEAD'?null:new Response(bytes).body.pipeThrough(new DecompressionStream('gzip')),
    {headers:{'content-type':asset[0],'cache-control':(path.startsWith('/vendor/')||path.startsWith('/audio/'))?'public, max-age=86400':'no-cache'}});
}};
`);
