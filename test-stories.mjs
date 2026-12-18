import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const code=readFileSync('stories-worker.mjs','utf8').replace(/const ownerDigest='.*?'/,"const ownerDigest='"+createHash('sha256').update('admin@example.org').digest('hex')+"'");
const {stories}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const store=new Map(),db={
 async get(key,opt){const v=store.get(key);return opt?.range?{...v,body:v.body.slice(opt.range.offset,opt.range.offset+opt.range.length)}:v},
 async head(key){return store.get(key)},async list(){return {objects:[...store.values()].filter(o=>o.key.startsWith('audio/'))}},
 async put(key,body,opts){if(opts.onlyIf.etagDoesNotMatch&&store.has(key))return null;
 const o={body,size:body.byteLength,key,httpMetadata:opts.httpMetadata,etag:'abc',httpEtag:'"abc"',json:()=>JSON.parse(body)};store.set(key,o);return o}
};
const studio={'oai-authenticated-user-email':'admin@example.org','oai-authenticated-user-id':'test','cf-connecting-ip':'192.0.2.1'};
const sample=Buffer.from('RIFF....WAVE'+'.'.repeat(120));
function call(method,who={},path='/lake',body){
 return stories(new Request('https://test.local/api/stories'+path,{method,body,headers:{origin:'https://test.local','x-story':'1',...who,'content-length':String(body?.length||0)}}),db)
}
const start=await call('POST',studio,'');
assert.equal((await start.json()).admin,true);
assert.equal((await call('PUT',{},'/lake',sample)).status,403);
assert.equal((await call('PUT',{...studio,'cf-connecting-ip':'192.0.2.2'},'/lake',sample)).status,403);
assert.equal((await call('PUT',studio,'/lake',sample)).status,200);
assert.equal((await call('PUT',studio,'/lake',sample)).status,409);
assert.equal((await call('PUT',studio,'/rocho',Buffer.alloc(100))).status,415);
assert.equal((await call('GET',{},'/rocho')).status,404);
const audio=await call('GET',{range:'bytes=8-11'});
assert.equal(audio.status,206);assert.equal(await audio.text(),'WAVE');
assert.deepEqual(Buffer.from(await (await call('GET')).arrayBuffer()),sample);
console.log('Pass: owner + IP, forbidden visitor, public playback, range, separate records, conflict, format.');
