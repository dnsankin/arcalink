// Injected into both builds of the pinned PouchDB replicator. The source
// checkpoint can outlive a purged remote leaf. Check before target transforms
// hide children, using the same scoped database and encryption as replication.
export async function writeWithRestoredChunks(src,target,docs,options,cancelled){
 const write=batch=>target.bulkDocs({docs:batch,new_edits:false},options);
 if(src._remote||!target._remote||!/^https?:\/\/[^?#]+\/arcalink_[ps]_[a-f0-9]{32}\/?$/.test(target.name))return write(docs);
 const required=new Set(),batchLeaves=new Map();
 for(const doc of docs){
  if(doc._deleted||doc.deleted===true)continue;
  if(doc.type==='leaf'){batchLeaves.set(doc._id,doc);continue;}
  if(doc.type!=='newnote'&&doc.type!=='plain')continue;
  if(!Array.isArray(doc.children)||doc.path?.startsWith('/\\:'))throw Error('restore-invalid-metadata');
  for(const key of doc.children){
   if(typeof key!=='string'||!key.startsWith('h:'))throw Error('restore-invalid-chunk');
   if(typeof doc.eden?.[key]?.data!=='string')required.add(key);
  }
 }
 if(!required.size)return write(docs);
 const check=()=>{if(cancelled())throw Error('cancelled');};
 const missing=async keys=>{
  check();
  const {rows}=await target.allDocs({keys});
  if(!Array.isArray(rows)||rows.length!==keys.length)throw Error('restore-incomplete-check');
  return keys.filter((key,i)=>{
   const row=rows[i];
   if(row?.key!==key)throw Error('restore-unexpected-key');
   if(row.error==='not_found')return true;
   if(row.error||row.id!==key||!row.value?.rev||row.value.deleted)throw Error('restore-unavailable-chunk');
   return false;
  });
 };
 const keys=[...required],sent=new Set();
 for(let i=0;i<keys.length;i+=128){
  const absent=await missing(keys.slice(i,i+128));
  for(let pos=0;pos<absent.length;pos+=4){
   check();
   const blocks=await Promise.all(absent.slice(pos,pos+4).map(async key=>{
    let leaf=batchLeaves.get(key);
    if(!leaf){
     try{leaf=await src.get(key,{revs:true,conflicts:true});}
     catch(error){if(error.status===404)throw Error('restore-local-chunk-missing');throw error;}
    }
    if(leaf._id!==key||!leaf._rev||leaf._deleted||leaf._conflicts?.length||leaf.type!=='leaf'||typeof leaf.data!=='string')throw Error('restore-invalid-local-chunk');
    sent.add(leaf);
    return leaf;
   }));
   check();
   const result=await write(blocks);
   if(!Array.isArray(result)||result.some(row=>row.error||row.ok===false))throw Error('restore-chunk-write-failed');
  }
  if(absent.length&&(await missing(absent)).length)throw Error('restore-unconfirmed-chunk');
 }
 check();
 return write(docs.filter(doc=>!sent.has(doc)));
}

export function patchRestoreChunks(source){
 const marker='return target.bulkDocs({docs, new_edits: false}, bulkOpts).then(function (res) {';
 if(source.split(marker).length!==2)throw Error('Unexpected PouchDB replication write boundary');
 return source.replace(marker,'return writeWithRestoredChunks(src,target,docs,bulkOpts,()=>returnValue.cancelled).then(function (res) {')
  +'\n'+writeWithRestoredChunks.toString()+'\n';
}
