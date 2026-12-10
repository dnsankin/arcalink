import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewRetention} from '../plugin/client-retention.mjs';

const doc=(id,children,deleted=false)=>({_id:id,_rev:'2-a',type:'newnote',size:5,path:id,children,deleted});
function fixture(docs,options={}){
 const calls=[],parts=[];
 const run=()=>reviewRetention({current:async()=>true,token:()=> 'a'.repeat(32),
  decode:async raw=>raw,seal:async()=>{throw Error('unexpected seal');},
  request:async command=>{
   calls.push(command);
   if(command.action==='start')return {sequence:'7-g',docs,candidates:['h:orphan','h:live'],next:null};
   if(command.action==='stage'){parts.push(command.payload);return {staged:command.part};}
   if(command.action==='commit')return JSON.parse(parts.join(''));
  },...options});
 return {calls,run};
}

test('shared chunks, inline references and repeated fragments survive',async()=>{
 const {run}=fixture([doc('old',['h:live','h:old','h:old','h:inline'],true),{...doc('new',['h:live']),eden:{'h:inline':{}}}]);
 assert.deepEqual(await run(),[['old','2-a',null,['h:old']],[null,null,null,['h:orphan']]]);
});
test('only sealed marker and unused IDs leave the device',async()=>{
 const raw={...doc('f:abc',[],true),path:'/\\:%=opaque',size:0};
 const {calls,run}=fixture([raw],{decode:async d=>({...d,path:'private.skp',size:20,children:['h:xyz']}),seal:async()=>'/\\:%=marker'});
 assert.deepEqual((await run())[0],['f:abc','2-a','/\\:%=marker',['h:xyz']]);
 assert.ok(!JSON.stringify(calls).includes('private.skp'));
});
test('missing key, partial snapshot and conflicts send no approval',async()=>{
 for(const docs of [[{...doc('x',[]),path:'/\\:%=opaque'}],[doc('x',null)],[doc('x',[]),doc('x',[])]]){
  const f=fixture(docs);await assert.rejects(f.run());assert.equal(f.calls.length,1);
 }
});
test('scope change between staging and commit aborts the batch',async()=>{
 const f=fixture([doc('x',['h:1'],true)],{current:async()=>!f.calls.some(c=>c.action==='stage')});
 await assert.rejects(f.run(),/scope-changed/);assert.equal(f.calls.at(-1).action,'stage');
});
test('a large model fits bounded requests without splitting unicode',async()=>{
 const chunks=Array.from({length:8000},(_,i)=>'h:'+i);
 const f=fixture([doc('Модель 🧊',chunks,true)]);
 assert.deepEqual((await f.run())[0],['Модель 🧊','2-a',null,chunks]);
 assert.ok(f.calls.length>3&&f.calls.every(c=>Buffer.byteLength(JSON.stringify(c))<65536));
});
test('a changed second page never reaches staging',async()=>{
 const f=fixture([],{request:async c=>c.action==='start'?{sequence:'a',docs:[doc('x',[])],next:1,candidates:[]}:{sequence:'b',docs:[],next:null}});
 await assert.rejects(f.run(),/snapshot-changed/);
});
