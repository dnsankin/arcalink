import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {createSyncFeedback,syncLampState,folderSyncFailure,syncUserMessages} from '../plugin/sync-feedback.mjs';
import {unsupportedVersionMessage} from '../plugin/pilot-http.mjs';
import {createMessageTranslator} from '../plugin/message-language.mjs';
import {createNoticeFormatter} from '../plugin/notice-message.mjs';
import catalog from '../plugin/message-catalog.mjs';

test('preflight notices explain the next action in both languages without server details',()=>{
 const notice=createNoticeFormatter(createMessageTranslator(catalog));
 for(const error of [Object.assign(Error(unsupportedVersionMessage),{status:403}),{status:401},{status:403},{status:429},Error('HTTP 502 https://user:secret@private/path TypeError')]){
  const message=folderSyncFailure(error),ru=notice(message,'ru'),en=notice(message,'en');
  assert.match(ru,/Синхронизация приостановлена\. Локальные заметки сохранены\./);
  assert.match(en,/Synchronisation paused\. Your local notes are preserved\./);
  assert.doesNotMatch(en,/[А-Яа-яЁё]/);assert.doesNotMatch(ru,/Synchronisation|Update|sign in|HTTP|TypeError|secret|private|502/);
  assert.equal(notice(ru,'en'),en);assert.equal(notice(en,'ru'),ru);
 }
 assert.doesNotMatch(folderSyncFailure({status:403,message:'Forbidden'}),/эту версию/);
});
test('lamp prefers the confirmed preflight reason and preserves unrelated module errors',()=>{
 const specific='Подтверждённая причина',other='Другая ошибка';
 for(const generic of ['Replication has been cancelled by some module failure','Репликация отменена из-за сбоя модуля','Replicator.Message.SomeModuleFailed']){
  assert.deepEqual(syncUserMessages([generic,specific,other],[specific]),[specific,other]);
  assert.deepEqual(syncUserMessages(['[UnresolvedErrorManager] (3): '+generic,specific,other],[specific]),[specific,other]);
  assert.deepEqual(syncUserMessages([generic,other]),[generic,other]);
 }
});
import {patchPouchNextTick,patchReplicationBusy} from '../scripts/patch-replication.mjs';

test('PouchDB nextTick keeps the browser receiver when called through exports',async()=>{
 const scheduler=`const nextTick = typeof queueMicrotask === "function"
  ? queueMicrotask
  : function nextTick(fn) {
    Promise.resolve().then(fn);
  };`;
 const browser=`"use strict";
 globalThis.queueMicrotask=function(fn){
  if(this!==globalThis)throw new TypeError('Illegal invocation');
  Promise.resolve().then(fn);
 };`;
 const load=(prefix,source)=>vm.runInNewContext(prefix+'\n'+source+'\n({nextTick})');
 assert.throws(()=>load(browser,scheduler).nextTick(()=>{}),{message:'Illegal invocation'});
 for(const prefix of [browser,'']){
  const utils=load(prefix,patchPouchNextTick(scheduler));
  await new Promise(resolve=>utils.nextTick(resolve));
 }
});

test('generic provider failure never invents a parameter error; confirmed diagnostic reaches lamp and clears its notice',async()=>{
 let diagnostic=null,shown=0,hidden=0;
 const feedback=createSyncFeedback({diagnose:async()=>diagnostic,notify:()=>{shown++;return {hide:()=>hidden++};}});
 await feedback.failed();assert.equal(shown,0);assert.deepEqual(feedback.messages,[]);
 diagnostic='Сервер запретил доступ';await feedback.failed();await feedback.failed();
 assert.equal(shown,1);assert.deepEqual(feedback.messages,[diagnostic]);
 assert.equal(syncLampState({errors:feedback.messages,status:'NOT_CONNECTED'}),'error');
 feedback.clear();assert.equal(hidden,1);assert.deepEqual(feedback.messages,[]);
 assert.equal(syncLampState({errors:feedback.messages,status:'CONNECTED'}),'active');
 assert.equal(syncLampState({errors:feedback.messages,status:'PAUSED'}),'ready');
});
test('late diagnostic after recovery or unload cannot resurrect a notice',async()=>{
 let resolve,shown=0;
 const feedback=createSyncFeedback({diagnose:()=>new Promise(r=>resolve=r),notify:()=>shown++});
 const failed=feedback.failed();feedback.clear();resolve('Старая ошибка');await failed;
 assert.equal(shown,0);assert.deepEqual(feedback.messages,[]);
});
test('automatic seed failure updates error state quietly; manual failure shows one notice which recovery hides',()=>{
 let shown=0,hidden=0;
 const feedback=createSyncFeedback({diagnose:async()=>null,notify:()=>{shown++;return {hide:()=>hidden++};}});
 feedback.report('Не удалось получить параметры',false);assert.equal(shown,0);
 assert.equal(syncLampState({errors:feedback.messages,status:'NOT_CONNECTED'}),'error');
 feedback.report('Не удалось получить параметры',true);feedback.report('Не удалось получить параметры',true);
 assert.equal(shown,1);feedback.clear();assert.equal(hidden,1);
});
test('transport failure cannot show green even without an unresolved preflight message',()=>{
 assert.equal(syncLampState({errors:[],status:'ERRORED'}),'error');
 assert.equal(syncLampState({errors:[],status:'CONNECTED',offline:true}),'offline');
 assert.equal(syncLampState({errors:[],status:'COMPLETED',automaticOff:true}),'idle');
});
test('built seed preflight reports its real failure once and removes it after a valid read',async()=>{
 const require=createRequire(new URL('../.cache/source/esbuild.config.mjs',import.meta.url));
 const {transformSync}=require('esbuild');
 const source=await readFile(new URL('../.cache/source/src/serviceFeatures/replication/preflight.ts',import.meta.url),'utf8');
 const module={exports:{}};
 vm.runInNewContext(transformSync(source,{loader:'ts',format:'cjs'}).code,{module,exports:module.exports,require:name=>{
  if(name.includes('translation'))return {$msg:key=>key};
  if(name.includes('ownedRemoteResource'))return {withOwnedRemoteResource:async(resource,read)=>{try{return await read(resource);}finally{await resource.dispose();}}};
  if(name.includes('logger'))return {Logger:()=>{},LOG_LEVEL_INFO:0,LOG_LEVEL_NOTICE:1,LOG_LEVEL_VERBOSE:2};
  if(name.includes('logUtils'))return {MARK_LOG_NETWORK_ERROR:'network-error'};
  if(name.endsWith('/replication'))return {REMOTE_RESOURCE_KINDS:{SECURITY_SEED:'security-seed'}};
  throw Error('Unexpected dependency '+name);
 }});
 let fails=true,shown=0,hidden=0,disposed=0;
 const feedback=createSyncFeedback({diagnose:async()=>null,notify:()=>{shown++;return {hide:()=>hidden++};}});
 const errors=new Set(),levels=[];
 const errorManager={showError:(message,level)=>{errors.add(message);levels.push(level);},clearError:message=>errors.delete(message)};
 const preflight=module.exports.createSecuritySeedPreflight(errorManager,{services:{
  setting:{currentSettings:()=>({})},
  API:{pilotFailureMessage:async()=>'Настоящая ошибка параметров',pilotReportParameterFailure:(message,prominent)=>feedback.report(message,prominent)},
  replicator:{createRemoteResource:async()=>({read:async()=>{if(fails)throw Error('timeout');return Uint8Array.of(1);},dispose:async()=>disposed++})}
 }});
 assert.equal(await preflight(true),false);assert.equal(await preflight(true),false);
 assert.equal(shown,1);assert.equal(errors.size,1);assert.deepEqual(levels,[0,0]);
 assert.equal(syncLampState({errors:[...errors,...feedback.messages],status:'NOT_CONNECTED'}),'error');
 fails=false;assert.equal(await preflight(true),true);assert.equal(errors.size,0);
 // The host's onBeforeReplicate runs after successful central preparation.
 feedback.clear();assert.equal(hidden,1);assert.equal(disposed,3);
 assert.equal(syncLampState({errors:feedback.messages,status:'CONNECTED'}),'active');
 assert.equal(syncLampState({errors:feedback.messages,status:'PAUSED'}),'ready');
});
test('real upstream finite attempt with a live controller returns blocked, while transfer failure remains failed',async()=>{
 const source=await readFile(new URL('../.cache/source/node_modules/@vrtmrz/livesync-commonlib/dist/replication/couchdb/LiveSyncReplicator.js',import.meta.url),'utf8');
 // Build has already patched it. Reverse only our two changes to exercise the
 // maintained patch on the pinned original implementation, then execute it.
 const original=source.replace('          return ONE_SHOT_REPLICATION_ALREADY_RUNNING;\n        }\n        const localDB','          return false;\n        }\n        const localDB').replace('    if (typeof next === "boolean" || next === ONE_SHOT_REPLICATION_ALREADY_RUNNING) {','    if (typeof next === "boolean") {');
 const patched=patchReplicationBusy(original);
 const outcome=patched.slice(patched.indexOf('  async runOneShotReplicationWithOutcome('),patched.indexOf('  replicationActivated('));
 const attempt=patched.slice(patched.indexOf('  async runOneShotReplication('),patched.indexOf('  async checkOneShotReplicationConnectivity('));
 const Replicator=vm.runInNewContext('class Replicator {'+outcome+attempt+'}; Replicator',{
  ONE_SHOT_REPLICATION_ALREADY_RUNNING:Symbol('busy'),CENTRAL_COMPATIBILITY_NOT_ASSESSED:{},
  shareRunningResult:async(_key,fn)=>fn(),Logger:()=>{},LOG_LEVEL_NOTICE:1,LOG_LEVEL_INFO:0,
  centralCompatibilityRecoveryHint:()=>undefined,replicationBlocked:reason=>({status:'blocked',reason}),
  outcomeFromFiniteOpenReplication:result=>({status:result===true?'completed':'failed'}),replicationFailed:error=>({status:'failed',error})
 });
 const r=new Replicator();r.translate=x=>x;r.ensurePBKDF2Salt=async()=>true;r.controller={};
 const busy=await r.runOneShotReplicationWithOutcome({},true,'sync');
 assert.equal(busy.status,'blocked');assert.equal(busy.reason,'replication-in-progress');
 r.controller=null;r.checkOneShotReplicationConnectivity=async()=>false;
 assert.equal((await r.runOneShotReplicationWithOutcome({},true,'sync')).status,'failed');
 r.ensurePBKDF2Salt=async()=>{throw Error('Actual seed request failed');};
 assert.equal((await r.runOneShotReplicationWithOutcome({},true,'sync')).status,'failed');
});

import {createSyncActivityTracker,createTransferEstimate,createTransferSample,createUploadDisplay,transferDisplay,syncFailureReason} from '../plugin/sync-feedback.mjs';
test('desktop activity uses live queues and counter increments, not historical totals',()=>{
 let now=100;const read=createSyncActivityTracker({now:()=>now,holdMs:2000});
 assert.equal(read({sent:80,arrived:200}),false);
 assert.equal(read({sent:80,arrived:200,counts:[1]}),true);
 assert.equal(syncLampState({errors:[],status:'CONNECTED',active:true}),'active');
 now+=2001;assert.equal(read({sent:80,arrived:200,counts:[0]}),false);
 assert.equal(read({sent:80,arrived:201}),true);
 now+=2001;assert.equal(read({sent:0,arrived:0}),false);
 for(const extra of [{offline:true},{paused:true}])assert.notEqual(syncLampState({errors:[],status:'CONNECTED',active:true,...extra}),'active');
});

test('a long cloud transfer stays blue between batches even with an idle shared folder',()=>{
 for(const sharedReady of [false,true]){
  let now=0;
  const activity=createSyncActivityTracker({now:()=>now});
  const lamp=(status,sent)=>syncLampState({status,errors:[],sharedReady,active:activity({sent,arrived:20,counts:[0]})});
  assert.equal(lamp('PAUSED',1174),'ready');
  assert.equal(lamp('STARTED',1174),'active');
  assert.equal(lamp('CONNECTED',1175),'active');
  now+=60000;
  assert.equal(lamp('CONNECTED',1175),'active');
  assert.equal(lamp('CONNECTED',1264),'active');
  now+=2001;
  assert.equal(lamp('PAUSED',1264),'ready');
  assert.equal(lamp('COMPLETED',1264),'ready');
 }
});

test('skipped files stay visible across successful connection checks and clear independently',()=>{
 const pending=createUploadDisplay();
 const sizes=new Map([['Exchange/a.zip',900],['Exchange/b.dmg',800]]);
 const read=()=>pending.current('vault',path=>sizes.get(path),false,'PAUSED').warnings;
 pending.record('vault','Exchange/a.zip',900,'insufficient space');
 pending.record('vault','Exchange/b.dmg',800,'quota unknown');
 for(const status of ['PAUSED','CONNECTED','COMPLETED']){
  assert.deepEqual(read(),['insufficient space','quota unknown']);
  assert.equal(syncLampState({status,errors:[],sharedReady:true,skipped:read().length}),'error');
 }
 pending.record('vault','Exchange/a.zip',900,'');
 assert.deepEqual(read(),['quota unknown']);
 sizes.delete('Exchange/b.dmg');
 assert.deepEqual(read(),[]);
 pending.record('vault','Exchange/a.zip',900,'old vault');
 assert.deepEqual(pending.current('another',()=>900,false,'PAUSED'),{warnings:[],files:[]});
 assert.deepEqual(read(),[]);
});

test('estimates require measured progress in one direction and disappear on stalls or reconnects',()=>{
 let now=0;
 const estimate=createTransferEstimate(()=>now);
 const sample={syncStatus:'CONNECTED',sent:10,arrived:4,lastSyncPushSeq:100,maxPushSeq:500,lastSyncPullSeq:5,maxPullSeq:180};
 const update=(changes={})=>estimate('a',Object.assign(sample,changes));
 assert.deepEqual(update(),{});
 now+=5000;
 assert.deepEqual(update({sent:20,lastSyncPushSeq:110}),{});
 now+=15000;
 assert.deepEqual(update({sent:50,lastSyncPushSeq:140}),{minutes:3});
 now+=45000;
 assert.deepEqual(update(),{minutes:3});
 now+=75000;
 assert.deepEqual(update(),{quiet:120});
 assert.deepEqual(update({syncStatus:'PAUSED'}),{});
 assert.deepEqual(update({syncStatus:'CONNECTED'}),{});
 now+=5000;
 assert.deepEqual(update({arrived:9,lastSyncPullSeq:10}),{});
 now+=10000;
 assert.deepEqual(update({arrived:19,lastSyncPullSeq:20}),{minutes:3});
 assert.deepEqual(update({sent:60,lastSyncPushSeq:150}),{});
 assert.deepEqual(estimate('b',sample),{});
});

test('local preparation precedes idle shared folders and lists only current large file paths',()=>{
 const pending=createUploadDisplay(),path='Exchange/model.zip',size=800*1048576;
 pending.record('vault',path,size,'');
 const kind=syncLampState({status:'NOT_CONNECTED',errors:[],sharedReady:true,preparing:true});
 assert.equal(kind,'active');
 const read=(preparing,status)=>pending.current('vault',()=>size,preparing,status).files;
 const files=read(true,'PAUSED');
 assert.deepEqual(files,[{path,size}]);
 const display=transferDisplay({kind,path:files[0].path,translate:s=>s});
 assert.deepEqual(display,{kind,label:'Идёт синхронизация',time:'Оцениваем время…',detail:'model.zip'});
 assert.deepEqual(read(false,'CONNECTED'),files);
 assert.deepEqual(read(false,'PAUSED'),[]);
});

test('the header has one current filename, a duration and no session history in either language',()=>{
 const tr=createMessageTranslator(catalog);
 const input={kind:'active',path:'Exchange/Новый файл.zip',minutes:28,translate:s=>tr(s,'en')};
 assert.deepEqual(transferDisplay(input),{kind:'active',label:'Syncing',time:'Remaining ≈ 28 min',detail:'Новый файл.zip'});
 const ru={...input,translate:s=>tr(s,'ru')};
 assert.deepEqual(transferDisplay(ru),{kind:'active',label:'Идёт синхронизация',time:'Осталось ≈ 28 мин',detail:'Новый файл.zip'});
 for(const kind of ['ready','idle']){
  assert.deepEqual(transferDisplay({...ru,kind}),{kind,label:'Синхронизация в ожидании',time:'',detail:''});
  assert.equal(transferDisplay({...input,kind}).label,'Sync is waiting');
 }
 for(const kind of ['error','offline']){
  assert.deepEqual(transferDisplay({...input,kind,reason:'No internet'}),{kind,label:'Sync failed',time:'',detail:'No internet'});
 }
 assert.equal(transferDisplay({...input,kind:'error'}).detail,'Cause unknown. Check the ArcaLink log.');
 assert.equal(transferDisplay({...input,minutes:undefined}).time,'Estimating time…');
 assert.equal(transferDisplay({...input,path:undefined}).detail,'');
});

test('the failure summary keeps the cause and filename without paths, sizes or logs',()=>{
 const tr=createMessageTranslator(catalog),format=createNoticeFormatter(tr);
 const reason=(message,language='ru')=>syncFailureReason(message,s=>tr(s,language),s=>format(s,language));
 const full='Недостаточно места в облаке для файла Exchange/Установка.zip (830 МиБ).';
 assert.equal(reason(full),'Недостаточно места в облаке · Установка.zip');
 assert.equal(reason(full,'en'),'Not enough cloud space · Установка.zip');
 assert.equal(reason('Файл Мои проекты/a.dat ожидает проверки свободного места в облаке.'),'Не удалось проверить место в облаке · a.dat');
 assert.equal(reason('Сессия подключения недействительна или отозвана.'),'Войдите в аккаунт повторно');
 assert.equal(reason('Could not connect to the remote database'),'Не удалось подключиться к серверной базе.');
 assert.doesNotMatch(reason('Network Error: https://user:secret@private/account'),/secret|private|HTTP/);
 assert.equal(reason(''), '');
});

test('a live upload beyond the original end gets an ETA from the local queue, without altering replication',async()=>{
 const sample=createTransferSample();
 let now=0,reads=0;
 const estimate=createTransferEstimate(()=>now);
 const db={
  async changes(options){
   assert.equal(options.limit,1);assert.equal(options.include_docs,false);reads++;
   return {results:[options.descending?{seq:701,id:'exchange/build.zip'}:{seq:options.since+1,id:'h:part'}]};
  },
  async get(id){assert.equal(id,'exchange/build.zip');return {type:'newnote',path:'Exchange/Build.zip',children:['h:part']};}
 };
 const state=Object.freeze({syncStatus:'CONNECTED',sent:500,arrived:0,lastSyncPushSeq:500,maxPushSeq:400});
 async function tick(sent){
  const next=Object.freeze({...state,sent,lastSyncPushSeq:sent});
  const data=await sample('a',next,db);
  return {...estimate('a',{...next,maxPushSeq:data.end??state.maxPushSeq}),...data};
 }
 assert.deepEqual(await tick(500),{});
 now=20000;
 assert.deepEqual(await tick(525),{path:'Exchange/Build.zip',end:701});
 now+=30000;
 assert.deepEqual(await tick(550),{path:'Exchange/Build.zip',minutes:4,end:701});
 now+=60000;
 assert.equal((await tick(550)).minutes,3);
 assert.equal(reads,4);
 assert.deepEqual(await sample('b',state,db),{});
 assert.deepEqual(await sample('b',{syncStatus:'PAUSED'},db),{});
});

test('names come from file metadata, never a chunk identifier or an unrelated file',async()=>{
 const sample=createTransferSample();
 let tail={seq:400,id:'note.md'},closed=false;
 const db={changes:async opts=>{
  if(closed)throw Error('closed');
  return {results:[opts.descending?tail:{id:'h:unrelated',seq:101}]};
 },get:async()=>({path:'Folder/Note.md',type:'plain',children:['h:part']})};
 const next=(sent,arrived)=>sample('key',{syncStatus:'CONNECTED',sent,arrived,lastSyncPushSeq:100},db);
 await next(0,0);
 assert.equal((await next(10,0)).path,undefined);
 assert.deepEqual(await next(10,1),{pull:true,path:'Folder/Note.md'});
 tail={id:'h:chunk',seq:401};
 assert.equal((await next(10,2)).path,undefined);
 assert.deepEqual(await next(11,3),{});
 closed=true;
 assert.deepEqual(await next(12,3),{});
});

test('a confirmed failure overrides healthy shared folders, a warning alone does not',()=>{
 const errors=['Shared folder has conflicting versions'];
 assert.equal(syncLampState({errors,status:'PAUSED'}),'ready');
 assert.equal(syncLampState({errors,status:'CONNECTED',active:true}),'active');
 assert.equal(syncLampState({errors,status:'ERRORED',sharedReady:true}),'error');
 assert.equal(syncLampState({errors,status:'ERRORED',sharedActive:true}),'error');
 assert.equal(syncLampState({errors,status:'ERRORED'}),'error');
});
