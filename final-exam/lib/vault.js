import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';

// Each document is authenticated against its purpose and cannot be swapped with a different user's record.
export function seal(value,key,label){
  const iv=randomBytes(12);
  const enc=createCipheriv('aes-256-gcm',key,iv);
  enc.setAAD(Buffer.from(label));
  const payload=Buffer.concat([enc.update(JSON.stringify(value),'utf8'),enc.final()]);
  return Buffer.concat([iv,enc.getAuthTag(),payload]).toString('base64');
}
export function unseal(raw,key,label){
  const data=Buffer.from(raw,'base64');
  const dec=createDecipheriv('aes-256-gcm',key,data.subarray(0,12));
  dec.setAAD(Buffer.from(label));
  dec.setAuthTag(data.subarray(12,28));
  return JSON.parse(Buffer.concat([dec.update(data.subarray(28)),dec.final()]).toString('utf8'));
}
export function namesKey(code){
  return createHash('sha256').update('class-names-v1:'+code).digest();
}
