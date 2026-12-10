// The snapshot is remote. A local replica can be partial, paused or offline.
export async function reviewRetention({request,decode,seal,current,token}) {
 const check=async()=>{if(!await current())throw Error('retention-scope-changed');};
 await check();
 let page=await request({action:'start'});
 if(page.unchanged===true)return;
 const {sequence,candidates,salt}=page;
 if(typeof sequence!=='string'||!Array.isArray(candidates))throw Error('retention-invalid-snapshot');
 const seen=new Set(),live=new Set(),deleted=[],protectedIds=new Set();
 let offset=0;
 for(;;){
  await check();
  if(page.sequence!==sequence||!Array.isArray(page.docs))throw Error('retention-snapshot-changed');
  for(const raw of page.docs){
   if(!raw._id||!raw._rev||seen.has(raw._id)||!['plain','newnote'].includes(raw.type))throw Error('retention-conflict');
   seen.add(raw._id);
   const doc=await decode(raw,salt);
   if(doc._id!==raw._id||doc._rev!==raw._rev||doc.deleted!==raw.deleted||typeof doc.path!=='string'||doc.path.startsWith('/\\:')||
      !Number.isSafeInteger(doc.size)||doc.size<0||!Array.isArray(doc.children)||doc.children.some(k=>typeof k!=='string'||!k.startsWith('h:')))throw Error('retention-incomplete-metadata');
   const chunks=new Set([...doc.children,...Object.keys(doc.eden||{})]);
   for(const k of chunks)protectedIds.add(k);
   if(doc.deleted===true){
    if(chunks.size||doc.size)deleted.push([doc,raw.path.startsWith('/\\:'),chunks]);
   }else for(const k of chunks)live.add(k);
  }
  if(page.next===null)break;
  if(!Number.isSafeInteger(page.next)||page.next!==offset+page.docs.length||page.next<=offset)throw Error('retention-missing-page');
  offset=page.next;
  page=await request({action:'page',sequence,offset});
 }
 const commands=[];
 for(const [doc,hidden,chunks] of deleted){
  const marker=hidden?await seal(doc,salt):null;
  commands.push([doc._id,doc._rev,marker,[...chunks].filter(k=>!live.has(k))]);
 }
 const released=candidates.filter(k=>!protectedIds.has(k));
 if(released.length)commands.push([null,null,null,released]);
 // ASCII escape first so a page boundary cannot split a UTF-16 surrogate.
 const data=JSON.stringify(commands).replace(/[^ -~]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
 const batch=token();
 let part=0;
 for(let pos=0;pos<data.length;pos+=30000){
  await check();
  const result=await request({action:'stage',sequence,token:batch,part,payload:data.slice(pos,pos+30000)});
  if(result.staged!==part++)throw Error('retention-stage-rejected');
 }
 await check();
 return request({action:'commit',sequence,token:batch,part});
}
