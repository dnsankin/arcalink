import {safeCompanionPath} from './companion-proof.mjs';
import {canonicalOwnership} from './companion-ownership-model.mjs';
import {PRESENTATION_BLOCK_BYTES,isPresentationAttachment} from './companion-peer-presentation-blocks.mjs';
import {folderContains} from './folder-exclusions.mjs';
import {actionHash} from './companion-action-outbox.mjs';
import {validateWidgetScopes,widgetScopeMatches,widgetCandidateId} from './companion-widget-scopes.mjs';

const fail=code=>Object.assign(Error(code),{code});
const frameSize=4096, maxChunk=8*1024*1024, noteLimit=4*1024*1024, bodyLimit=256*1024*1024;
const revision=value=>typeof value==='string'&&value.length<=128&&/^[1-9][0-9]*-[A-Za-z0-9]+$/.test(value);
const count=value=>Number.isSafeInteger(value)&&value>=0;
const exact=(value,fields)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join(',')===fields;
const encoder=new TextEncoder();
const matchesRead=(path,kind,grant)=>safeCompanionPath(path)&&(kind==='note'?/\.md$/i.test(path):kind==='attachment'?isPresentationAttachment(path,grant):kind==='body'&&path.startsWith(grant.exchangeFolder+'/'));

/** Only signed action-session frames reach this receiver. Reads target one
 * canonical local DB and never invoke replication, write metadata or read a
 * filesystem path. Chunk IDs and the private DB identifier stay on the host. */
export function createPeerPresentation({plugin,db,decodeBinary,privateId}){
 const peers=new Map(),services=plugin.core.services;
 function leave(peer){clearTimeout(peers.get(peer)?.timer);peers.delete(peer);}
 function check(input){
  if(input.signal.aborted||plugin.core.services!==services||services.database.localDatabase.localDatabase!==db||
   input.grant.presentation!==1||!safeCompanionPath(input.grant.exchangeFolder))throw fail('action-grant-not-admitted');
 }
 async function admitted(path,input){
  check(input);
  const policies=plugin.folderPolicies,folders=plugin.folders;
  const roots=['ArcaLink Shared',...(policies.protectedPaths??[]),...(policies.state?.policy?.folders??[])];
  if(!safeCompanionPath(path)||roots.some(root=>folderContains(root,path,false))||policies.excludes(path)||
   await folders.contains(path)||await services.vault.isTargetFile(path)!==true)throw fail('action-outside-scope');
  check(input);
 }
 async function leaves(id){
  try{return await db.get(id,{open_revs:'all'});}
  catch(error){if(error.status===404)return [];throw error;}
 }
 async function metadata(path,input){
  await admitted(path,input);
  const id=await services.path.path2id(path),rows=await leaves(id);
  if(!rows.length)return null;
  if(rows.length!==1||!rows[0].ok)throw fail('action-base-conflict');
  const doc=rows[0].ok;
  if(doc._deleted&&!doc.path)return null;
  if(doc.path!==path||doc._id!==id)throw fail('action-path-mismatch');
  if(doc._deleted||doc.deleted)return null;
  if(!['plain','newnote'].includes(doc.type)||!revision(doc._rev)||!count(doc.size)||!count(doc.mtime))throw fail('action-content-invalid');
  return doc;
 }
 const response=meta=>meta?{revision:meta._rev,size:meta.size,mtime:meta.mtime,blockBytes:PRESENTATION_BLOCK_BYTES}:null;
 async function snapshot(id){
  const rows=await leaves(id),chunk=rows[0]?.ok;
  if(rows.length!==1||!chunk||chunk.type!=='leaf'||chunk._deleted||!revision(chunk._rev)||typeof chunk.data!=='string'||chunk.data.length>maxChunk)
   throw fail('action-content-unavailable');
  return chunk;
 }
 async function next(input,state){
  const {path,kind,offset}=input.body,rev=input.body.revision;
  await admitted(path,input);
  let stream=state.stream;
  if(offset===0&&!stream){
   const meta=await metadata(path,input);
   if(!meta||meta._rev!==rev||meta.size>(kind==='note'?noteLimit:bodyLimit)||!Array.isArray(meta.children)||meta.children.length>100000)
    throw fail('action-exchange-stale');
   stream=state.stream={path,rev,kind,meta,offset:0,index:0,chunk:null,used:0,snapshots:new Map()};
  }
  if(!stream||stream.path!==path||stream.rev!==rev||stream.kind!==kind||offset!==stream.offset)throw fail('action-exchange-stale');
  const meta=stream.meta;
  if(services.vault.isFileSizeTooLarge(meta.size))throw fail('action-size-limit');
  const capacity=input.body.blockId?PRESENTATION_BLOCK_BYTES:frameSize;
  const output=new Uint8Array(Math.min(capacity,meta.size-offset));let used=0,loaded=0;
  while(used<output.length||!output.length&&stream.index<meta.children.length){
   if(!stream.chunk||stream.used===stream.chunk.length){
    if(stream.index===meta.children.length)break;
    if(++loaded>64){
     if(!used)throw fail('action-content-invalid');
     break;
    }
    const id=meta.children[stream.index];
    if(typeof id!=='string'||!id.startsWith('h:')||id.length>512)throw fail('action-content-invalid');
    let encoded;
    if(Object.hasOwn(meta.eden??{},id))encoded=meta.eden[id]?.data;
    else{
     const leaf=await snapshot(id),previous=stream.snapshots.get(id);
     if(previous&&previous!==leaf._rev)throw fail('action-exchange-stale');
     stream.snapshots.set(id,leaf._rev);encoded=leaf.data;
    }
    if(typeof encoded!=='string'||encoded.length>maxChunk)throw fail('action-content-invalid');
    if(stream.index===0)stream.legacy=encoded.startsWith('%');
    stream.chunk=meta.type==='plain'?encoder.encode(encoded):new Uint8Array(decodeBinary(stream.legacy&&stream.index>0?'%'+encoded:encoded));
    if(offset+used+stream.chunk.length>meta.size)throw fail('action-content-invalid');
    stream.used=0;stream.index++;
   }
   const part=stream.chunk.subarray(stream.used,stream.used+output.length-used);
   output.set(part,used);used+=part.length;stream.used+=part.length;
  }
  if(!used){
   if(offset!==meta.size)throw fail('action-content-invalid');
   for(const [id,rev] of stream.snapshots){check(input);if((await snapshot(id))._rev!==rev)throw fail('action-exchange-stale');}
   if((await metadata(path,input))?._rev!==rev)throw fail('action-exchange-stale');
   state.stream=null;return {offset,complete:true};
  }
  await admitted(path,input);stream.offset+=used;
  const bytes=output.subarray(0,used);
  if(input.body.blockId)return {offset,bytes};
  return {offset,data:btoa(String.fromCharCode(...bytes))};
 }
 async function page(input,state){
  const {kind,since,limit}=input.body;
  if(!['exchange','widgets'].includes(kind)||!count(since)||!Number.isInteger(limit)||limit<1||limit>32||
   kind==='widgets'&&(!state.scopes||input.body.scopeHash!==state.hash))throw fail('action-exchange-page-invalid');
  const exchangeRoot=input.grant.exchangeFolder.toLowerCase()+'/';
  const candidate=kind==='widgets'?widgetCandidateId(state.scopes):id=>
   id.startsWith('f:')||!id.includes(':')&&(id.startsWith('/_')?id.slice(1):id).toLowerCase().startsWith(exchangeRoot);
  const feed=await db.changes({since,include_docs:false,style:'all_docs',limit:64,return_docs:true});
  if(!Array.isArray(feed.results)||!count(feed.last_seq)||feed.results.length>64)throw fail('action-exchange-page-invalid');
  const entries=[];let cursor=since,stopped=false;
  for(const row of feed.results){
   check(input);
   if(!count(row.seq)||row.seq<=cursor||typeof row.id!=='string'||row.id.length>4096)throw fail('action-exchange-page-invalid');
   let entry;
   if(candidate(row.id)){
    if(!Array.isArray(row.changes)||!row.changes.length||row.changes.some(change=>!revision(change?.rev))||
     row.deleted!==undefined&&typeof row.deleted!=='boolean')throw fail('action-exchange-page-invalid');
    // A tombstone may contain only an ID. A receiver-private salt makes its
    // presentation key opaque even for unobfuscated LiveSync document IDs.
    const id=await actionHash(JSON.stringify([privateId,input.grant.grantId,row.id]));
    if(row.deleted)entry={id,deleted:true};
    else{
     let doc;
     try{doc=await db.get(row.id,{conflicts:true,deleted_conflicts:true});}catch(error){if(error.status!==404)throw error;}
     const path=doc?.path;
     if(!doc||doc._id!==row.id||!row.changes?.some(change=>change.rev===doc._rev))throw fail('action-exchange-stale');
     if(doc.deleted!==undefined&&typeof doc.deleted!=='boolean')throw fail('action-content-invalid');
     if((doc.deleted||doc._deleted)&&!doc._conflicts?.length)entry={id,deleted:true};
     else if(safeCompanionPath(path)&&(kind==='exchange'?path.startsWith(input.grant.exchangeFolder+'/'):/\.md$/i.test(path)&&widgetScopeMatches(path,state.scopes))){
      if(await services.path.path2id(path)!==row.id)throw fail('action-path-mismatch');
      try{await admitted(path,input);}
      catch(error){if(error.code!=='action-outside-scope')throw error;entry={id,excluded:true};}
      if(!entry){
       if(!['plain','newnote'].includes(doc.type)||!revision(doc._rev)||!count(doc.size)||!count(doc.mtime))throw fail('action-content-invalid');
       entry={id,path,revision:doc._rev,size:doc.size,mtime:doc.mtime,conflict:!!(doc._conflicts?.length||doc._deleted_conflicts?.length)};
      }
     }else entry={id,excluded:true};
    }
   }
   if(entry&&entries.length&&(entries.length>=limit||canonicalOwnership([...entries,entry]).length>6500)){stopped=true;break;}
   if(entry)entries.push(entry);
   cursor=row.seq;
  }
  for(const entry of entries)if(entry.path)await admitted(entry.path,input);
  return {entries,cursor:stopped?cursor:feed.last_seq,complete:!stopped&&feed.results.length<64};
 }
 async function execute(input){
  check(input);const {peerId,method,body,grant}=input;
  let state=peers.get(peerId);
  if(!state||state.grantId!==grant.grantId){leave(peerId);state={grantId:grant.grantId};peers.set(peerId,state);}
  clearTimeout(state.timer);state.timer=setTimeout(()=>leave(peerId),60000);
  if(method==='presentation-scopes'){
   if(!exact(body,'hash,last,offset,text')||!/^[a-f0-9]{64}$/.test(body.hash)||!count(body.offset)||typeof body.last!=='boolean'||typeof body.text!=='string'||!body.text.length||body.text.length>1024)throw fail('action-scope-invalid');
   if(!body.offset){state.pending='';state.hash=null;state.scopes=null;}
   if(typeof state.pending!=='string'||state.pending.length!==body.offset||body.offset+body.text.length>256*1024)throw fail('action-scope-invalid');
   state.pending+=body.text;
   if(body.last){
    if(await actionHash(state.pending)!==body.hash)throw fail('action-scope-invalid');
    const scopes=JSON.parse(state.pending);validateWidgetScopes(scopes);
    state.hash=body.hash;state.scopes=scopes;delete state.pending;
   }
   return {accepted:true};
  }
  if(method==='presentation-page'&&(exact(body,'kind,limit,since')||exact(body,'kind,limit,scopeHash,since')))return page(input,state);
  if(method==='presentation-meta'&&exact(body,'kind,path')&&matchesRead(body.path,body.kind,grant)){
   state.stream=null;const meta=await metadata(body.path,input);await admitted(body.path,input);return {meta:response(meta)};
  }
  if(method==='presentation-next'&&(exact(body,'kind,offset,path,revision')||exact(body,'blockId,kind,offset,path,revision')&&typeof body.blockId==='string'&&/^[a-f0-9-]{36}$/.test(body.blockId))&&matchesRead(body.path,body.kind,grant)&&revision(body.revision)&&count(body.offset))return next(input,state);
  throw fail('action-method-invalid');
 }
 return {execute,leave};
}
