import {safeCompanionPath} from './companion-proof.mjs';
import {actionHash} from './companion-action-outbox.mjs';

export const PRESENTATION_BLOCK_BYTES=65536;
export const isPresentationAttachment=(path,grant)=>safeCompanionPath(path)&&!/\.apk$/i.test(path)&&
 (safeCompanionPath(grant?.favoritesFolder)&&path.startsWith(grant.favoritesFolder+'/Вложения/')||
  safeCompanionPath(grant?.attachmentsFolder)&&path.startsWith(grant.attachmentsFolder+'/'));
const fail=()=>Object.assign(Error('action-presentation-block-invalid'),{code:'action-presentation-block-invalid'});
const token=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);

/** The action RPC retains its small authenticated frames. A read may explicitly
 * request one bounded block. Its digest and length travel in the signed RPC
 * result correlated with the full request, its offset, revision and peer. */
export function createPresentationBlocks(send){
 const waiting=new Map();
 function leave(peer){waiting.get(peer)?.finish(null);waiting.delete(peer);}
 function accept(message,peer){
  const pending=waiting.get(peer);
  if(!pending||pending.id!==message.id||Object.keys(message).sort().join(',')!=='data,id,wire'||
   typeof message.data!=='string'||!message.data.length||message.data.length>Math.ceil(PRESENTATION_BLOCK_BYTES/3)*4)return;
  pending.finish(message.data);
 }
 async function publish(peer,id,bytes){
  if(!token(id)||!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>PRESENTATION_BLOCK_BYTES)throw fail();
  let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  await send({wire:'presentation-block',id,data:btoa(binary)},peer);
 }
 async function read(peer,offset,request){
  if(waiting.has(peer))throw fail();
  const id=crypto.randomUUID();let finish;
  const arrived=new Promise(resolve=>{finish=resolve;});
  waiting.set(peer,{id,finish});
  let timer;
  try{
   const result=await request(id);
   if(result?.offset!==offset)throw fail();
   if(result.complete===true)return result;
   if(result.id!==id||!Number.isSafeInteger(result.size)||result.size<1||result.size>PRESENTATION_BLOCK_BYTES||
    typeof result.sha256!=='string'||!/^[a-f0-9]{64}$/.test(result.sha256))throw fail();
   timer=setTimeout(()=>finish(null),5000);
   const encoded=await arrived;
   if(typeof encoded!=='string'||encoded.length!==Math.ceil(result.size/3)*4)throw fail();
   const bytes=Uint8Array.from(atob(encoded),char=>char.charCodeAt(0));
   if(bytes.length!==result.size||await actionHash(bytes)!==result.sha256)throw fail();
   return {offset,bytes};
  }finally{clearTimeout(timer);if(waiting.get(peer)?.id===id)leave(peer);}
 }
 return {publish,read,accept,leave,close(){for(const peer of waiting.keys())leave(peer);}};
}
