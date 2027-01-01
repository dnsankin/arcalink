import {unsupportedVersionMessage} from './pilot-http.mjs';

export function folderSyncFailure(error) {
 const reason=error?.status===403&&error?.message===unsupportedVersionMessage?unsupportedVersionMessage
  :error?.status===401?'Повторно войдите в аккаунт в настройках ArcaLink.'
  :error?.status===403?'Нет доступа к синхронизации. Проверьте аккаунт в настройках ArcaLink. Если ошибка остаётся, обратитесь в поддержку.'
  :error?.status===429?'Сервер занят. Подождите немного и повторите синхронизацию.'
  :'Не удалось подготовить синхронизацию. Повторите попытку. Если ошибка остаётся, обратитесь в поддержку.';
 return 'Синхронизация приостановлена. Локальные заметки сохранены. '+reason;
}

// A confirmed preflight cause replaces only the engine's generic wrapper.
// Other modules' unresolved errors must remain visible.
export function syncUserMessages(errors,confirmed=[]) {
 const generic=new Set(['Replication has been cancelled by some module failure','Репликация отменена из-за сбоя модуля','Replicator.Message.SomeModuleFailed']);
 const withoutPrefix=message=>message.replace(/^(?:(?:\[[^\]\n]+\]\s*)|(?:\(\d+\):\s*)|(?:⚠️\s*))+/u,'').trim();
 return [...new Set([...confirmed,...errors.filter(message=>!confirmed.length||!generic.has(withoutPrefix(message)))])];
}

// A generic provider refusal is not evidence of a failed parameter request.
// Only the seed preflight may report parameterFailure; this reporter uses
// confirmed account/quota diagnostics and discards stale asynchronous results.
export function createSyncFeedback({diagnose,notify}) {
 let generation=0,message='',notice;
 return {
  get messages(){return message?[message]:[];},
  clear(){generation++;message='';notice?.hide();notice=undefined;},
  report(result,prominent=true){
   generation++;
   if(result!==message){notice?.hide();notice=undefined;message=result;}
   if(prominent&&!notice)notice=notify(result);
  },
  async failed(){
   const attempt=++generation,result=await diagnose();
   if(attempt!==generation||!result)return;
   this.report(result);
  }
 };
}
// A successful connection check does not mean a skipped upload was retried.
// Keep these display-only warnings separate from replication diagnostics.
export function createUploadDisplay() {
 const entries=new Map();
 return {
  record(key,path,size,warning){
   entries.set(path,{key,size,warning});
  },
  current(key,sizeOf,preparing,status){
   const warnings=[],files=[];
   for(const [path,item] of entries){
    if(item.key!==key||sizeOf(path)!==item.size)entries.delete(path);
    else if(item.warning)warnings.push(item.warning);
    else if(!preparing&&(status==='PAUSED'||status==='COMPLETED'))entries.delete(path);
    else files.push({path,size:item.size});
   }
   return {warnings,files};
  }
 };
}

export function syncLampState({errors,status,offline,paused,automaticOff,active=false,sharedActive=false,sharedReady=false,skipped=0,preparing=false}) {
 if(offline)return 'offline';
 if(skipped||/ERRORED|FAILED/.test(status))return 'error';
 if(preparing&&!paused)return 'active';
 if(sharedActive)return 'active';
 // LiveSync maps PouchDB's active event to CONNECTED and idle to PAUSED.
 // A large batch can take minutes without changing the document counters.
 const exchanging=status==='CONNECTED'||/STARTED|JOURNAL/.test(status);
 if(sharedReady)return active||(!paused&&exchanging)?'active':'ready';
 if(paused)return 'idle';
 if(active||exchanging)return 'active';
 if(automaticOff)return 'idle';
 if(status==='PAUSED'||status==='COMPLETED')return 'ready';
 if(errors.length)return 'error';
 return ['NOT_CONNECTED','CLOSED'].includes(status)?'offline':'idle';
}

// Estimate the current replication batch from observed sequence progress.
// Sequence numbers are neither file counts nor byte offsets.
export function createTransferEstimate(now=Date.now) {
 let baseline,previous,changedAt;
 return (key,state)=>{
  const {syncStatus,sent,arrived,lastSyncPushSeq:up,lastSyncPullSeq:down,maxPushSeq:upEnd,maxPullSeq:downEnd}=state;
  const time=now();
  if(syncStatus!=='CONNECTED'){
   previous=baseline=undefined;
   return {};
  }
  const sample={key,sent,arrived,up,down,upEnd,downEnd,time};
  if(!previous||key!==previous.key||
     sent<previous.sent||arrived<previous.arrived||up<previous.up||down<previous.down||time<previous.time){
   changedAt=time;
   baseline=undefined;
  }else if(upEnd!==previous.upEnd||downEnd!==previous.downEnd){
   changedAt=time;
   baseline=sent>previous.sent||arrived>previous.arrived?sample:undefined;
  }else if(sent>previous.sent||arrived>previous.arrived){
   changedAt=time;
   baseline??=sample;
  }
  previous=sample;
  const quiet=Math.floor((time-changedAt)/1000);
  // Large writes commonly take longer than 30 s between acknowledgements.
  if(quiet>=120){baseline=undefined;return {quiet};}
  if(!baseline||changedAt-baseline.time<10000)return {};
  const uploading=sent>baseline.sent,downloading=arrived>baseline.arrived;
  if(uploading===downloading)return {};
  const [start,current,end]=uploading?[baseline.up,up,upEnd]:[baseline.down,down,downEnd];
  if(![start,current,end].every(Number.isSafeInteger)||start<=0||current<=start||current>=end)return {};
  const remainingMs=(end-current)*(changedAt-baseline.time)/(current-start)-(time-changedAt);
  if(remainingMs<=0)return {};
  const minutes=Math.ceil(remainingMs/60000);
  return {minutes};
 };
}

// The engine captures maxPushSeq when it connects. Newly added files can be
// beyond that snapshot. Sample only the local queue, once per moving batch.
export function createTransferSample(){
 let previous;
 /** @type {{end?:number, path?:string, pull?:boolean}} */
 let result={};
 return async (key,state,db)=>{
  if(state.syncStatus!=='CONNECTED'||!db){
   previous=undefined;
   result={};return result;
  }
  const {sent,arrived,lastSyncPushSeq:up}=state;
  const last=previous;
  previous={key,db,sent,arrived};
  if(!last||last.key!==key||last.db!==db||sent<last.sent||arrived<last.arrived){
   result={};return result;
  }
  if(sent===last.sent&&arrived===last.arrived)return result;
  result={};
  try{
   const pushed=sent>last.sent,pulled=arrived>last.arrived;
   if(pushed===pulled)return result;
   // Pull sequence IDs are remote. Never use them as local positions.
   const latest=await db.changes({descending:true,limit:1,include_docs:false});
   const tail=latest.results[0];
   if(!tail||!Number.isSafeInteger(tail.seq))return result;
   const file=async row=>{
    if(!row||row.deleted||/^(?:_|h:|syncinfo$)/.test(row.id))return;
    const doc=await db.get(row.id);
    if(!doc.deleted&&['plain','newnote'].includes(doc.type)&&typeof doc.path==='string')return doc;
   };
   if(pulled){
    result={pull:true,path:(await file(tail))?.path};
   }else if(Number.isSafeInteger(up)&&up>0&&tail.seq>=up){
    result={end:tail.seq};
    // A chunk ID is never a filename. Only use the name on its own manifest.
    const next=up===tail.seq?tail:(await db.changes({since:up,limit:1,include_docs:false})).results[0];
    if(next?.id.startsWith('h:')){
     const doc=await file(tail);
     if(doc?.children?.includes(next.id))result.path=doc.path;
    }else result.path=(await file(next))?.path;
   }
  }catch{ /* The local DB can close between samples. The lamp still works. */ }
  return result;
 };
}

const filename=path=>path.split(/[\\/]/).pop();

// Keep full diagnostics in notices and logs. A failed transfer gets one cause.
export function syncFailureReason(message,translate,format){
 if(!message)return '';
 const noSpace=message.match(/^Недостаточно места в облаке для файла (.+) \(\d+ МиБ\)\.$/);
 const waiting=message.match(/^Файл (.+) ожидает проверки свободного места в облаке\.$/);
 if(noSpace||waiting){
  const cause=noSpace?'Недостаточно места в облаке':'Не удалось проверить место в облаке';
  return translate(cause)+' · '+filename((noSpace||waiting)[1]);
 }
 if(message.startsWith('Синхронизация ограничена: хранилище заполнено'))return translate('Недостаточно места в облаке');
 if(message.startsWith('Сессия подключения недействительна'))return translate('Войдите в аккаунт повторно');
 if(message.startsWith('Сервер приостановил запись: недостаточно'))return translate('На сервере закончилось место');
 const text=format(message).split('\n')[0];
 if(/https?:\/\/|\b(?:TypeError|SyntaxError|ReferenceError|HTTP|Exception)\b|\[StackTrace\]/.test(text)||text.length>400)return '';
 return text.replace(/^(Синхронизация приостановлена\. Локальные заметки сохранены\. |Synchronisation paused\. Your local notes are preserved\. )/,'')
  .split(/(?<=\.)\s/)[0];
}

export function transferDisplay({kind,label,reason='',path='',minutes,translate}){
 const active=kind==='active',failed=kind==='error'||kind==='offline';
 const title=translate(failed?'Сбой синхронизации':label||(active?'Идёт синхронизация':'Синхронизация в ожидании'));
 const time=active&&!label?(Number.isSafeInteger(minutes)&&minutes>0
  ?translate('Осталось')+' ≈ '+minutes+' '+translate('мин'):translate('Оцениваем время…')):'';
 const detail=failed?reason||translate('Причину определить не удалось. Проверьте журнал ArcaLink.')
  :active?filename(path):'';
 return {kind,label:title,time,detail};
}

// Display-only samples. Cumulative counters establish a baseline, never activity by themselves.
export function createSyncActivityTracker({now=Date.now,holdMs=2000}={}) {
 let previous=null,until=0;
 return ({sent,arrived,counts=/** @type {number[]} */([])})=>{
  const stamp=now(),current=[sent,arrived];
  const changed=previous&&current.some((value,i)=>Number.isFinite(value)&&Number.isFinite(previous[i])&&value>previous[i]);
  if(changed||counts.some(value=>Number.isFinite(value)&&value>0))until=stamp+holdMs;
  previous=current;
  return stamp<until;
 };
}
