import test from 'node:test';
import assert from 'node:assert/strict';
import {writeWithRestoredChunks,patchRestoreChunks} from '../scripts/patch-restore-chunks.mjs';

const file={type:'newnote',_id:'f:1',children:['h:a','h:b','h:a']};
const chunk=key=>({_id:key,_rev:'1-c',type:'leaf',data:'Zg=='});
function fixture(){
 const live=new Set(['h:b']),calls=[];
 const src={async get(key,options){assert.equal(options.revs,true);return chunk(key)}};
 const target={name:'https://test.invalid/couchdb/arcalink_p_'+'a'.repeat(32),_remote:true,
  async allDocs({keys}){calls.push(['check',...keys]);return {rows:keys.map(key=>live.has(key)?{id:key,key,value:{rev:'1-c'}}:{key,error:'not_found'})}},
  async bulkDocs({docs,new_edits}){assert.equal(new_edits,false);calls.push(['write',...docs.map(d=>d._id)]);for(const doc of docs)live.add(doc._id);return []}};
 const run=(docs=[file],cancelled=()=>false)=>writeWithRestoredChunks(src,target,docs,{},cancelled);
 return {src,target,calls,live,run};
}
test('a checkpointed leaf is restored and confirmed before metadata',async()=>{
 const f=fixture();await f.run();
 assert.deepEqual(f.calls,[['check','h:a','h:b'],['write','h:a'],['check','h:a'],['write','f:1']]);
});
test('shared folder uploads in-batch fragments once, preserving other docs',async()=>{
 const f=fixture();f.target.name=f.target.name.replace('_p_','_s_');f.src.get=()=>assert.fail();
 await f.run([file,chunk('h:a'),chunk('h:z')]);assert.deepEqual(f.calls.at(-1),['write','f:1','h:z']);
});
test('missing local block, incomplete response, denial or silent drop prevent metadata',async()=>{
 for(const fault of ['absent','partial','denied','lost','wrong']){
  const f=fixture();
  if(fault==='absent')f.src.get=async()=>{throw {status:404}};
  if(fault==='partial')f.target.allDocs=async()=>({rows:[]});
  if(fault==='wrong')f.src.get=async()=>chunk('h:other');
  if(['denied','lost'].includes(fault))f.target.bulkDocs=async({docs})=>{assert.equal(docs[0].type,'leaf');return fault==='lost'?[]:[{error:'forbidden'}]};
  await assert.rejects(f.run(),/restore-/);assert(!f.live.has(file._id));
 }
});
test('cancellation after repair does not push a file',async()=>{
 const f=fixture();await assert.rejects(f.run([file],()=>f.live.has('h:a')),/cancelled/);assert(!f.live.has(file._id));
});
test('skip pull, local peers, foreign databases, inline content and deletions',async()=>{
 for(const change of [f=>f.src._remote=true,f=>f.target._remote=false,f=>f.target.name='https://example.org/db']){
  const f=fixture();change(f);await f.run();assert.deepEqual(f.calls,[['write','f:1']]);
 }
 const f=fixture();await f.run([{...file,deleted:true},{...file,children:['h:a'],eden:{'h:a':{data:'embedded'}}}]);
 assert.deepEqual(f.calls,[['write','f:1','f:1']]);
});
test('large graphs are bounded and checked before publishing',async()=>{
 const f=fixture();await f.run([{...file,children:Array.from({length:260},(_,i)=>'h:'+i)}]);
 assert(f.calls.every(([op,...keys])=>keys.length<=(op==='check'?128:4)));assert.deepEqual(f.calls.at(-1),['write','f:1']);
});
test('build refuses drift in the PouchDB write boundary',()=>assert.throws(()=>patchRestoreChunks('upstream changed'),/Unexpected/));
