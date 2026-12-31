import { get, put } from '@vercel/blob';
import { api } from '../lib/handler.js';
import {seal,unseal,namesKey} from '../lib/vault.js';
import {createHmac} from 'node:crypto';
const key=Buffer.from(process.env.IT_STORE_KEY||'','base64');
const pathFor = uid => 'it115/'+createHmac('sha256',key).update('IT115-'+uid).digest('hex')+'.json';
async function read(uid){
  const r=await get(pathFor(uid),{access:'private',useCache:false});
  if(!r)return null;
  if(r.statusCode!==200 || !r.blob.etag)throw Error('Missing data or etag');
  // A compressed GET can mark the same storage ETag as weak. Conditional writes expect the original quoted token.
  return {data:unseal(await new Response(r.stream).text(),key,uid),etag:r.blob.etag.replace(/^W\//,'')};
}
async function write(uid,data,etag){
  try {
    await put(pathFor(uid),seal(data,key,uid),{access:'private',addRandomSuffix:false,
      contentType:'application/octet-stream',allowOverwrite:!!etag,...(etag?{ifMatch:etag}:{})});
  } catch(e) {
    if(e.name==='BlobPreconditionFailedError'||e.constructor.name==='BlobPreconditionFailedError'||/precondition|already exists|etag mismatch/i.test(e.message))throw Object.assign(Error('Conflict'),{conflict:true});
    throw e;
  }
}
let handler;
export default async function main(req,res){
  try {
    handler??=api({read,write,roster:unseal(process.env.IT_ROSTER,key,'roster'),activate:code=>unseal(process.env.IT_NAMES,namesKey(code),'names'),initialHash:process.env.IT_INITIAL_HASH,setupHash:process.env.IT_SETUP_SHA});
    return await handler(req,res);
  } catch(e){
    console.error('Exam setup incomplete',e.name);
    res.setHeader('Cache-Control','no-store');
    res.statusCode=503;res.end(JSON.stringify({detail:'考試系統尚未完成設定。'}));
  }
}
