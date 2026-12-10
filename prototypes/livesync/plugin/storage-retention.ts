import {requestUrl} from 'obsidian';
import {encrypt} from 'octagonal-wheels/encryption/hkdf';
import {resolveShared2Key} from './shared2-encryption.mjs';
import {decodeFolderMetadata} from './folder-crypto.mjs';
import {reviewRetention} from './client-retention.mjs';

export function installRetention(plugin:any,free:(settings:any)=>boolean){
 let active=true,running=false;
 const tick=async()=>{
  const settings=()=>plugin.core.services.setting.currentSettings();
  if(!active||running||!navigator.onLine||document.hidden||plugin.companionOwnership.blocksOrdinary)return;
  const s={...settings()},base=plugin.unifiedVault.base;
  if(!s.isConfigured||free(s)||!s.couchDB_USER||!s.couchDB_PASSWORD||!/^arcalink_p_[a-f0-9]{32}$/.test(s.couchDB_DBNAME))return;
  running=true;
  try{
   for(const entry of [null,...plugin.shared2.entries.values()]){
    if(entry&&(entry.profile.role!=='owner'||!entry.controller.ready||entry.closing))continue;
    const database=entry?.profile.database||s.couchDB_DBNAME;
    const current=async()=>active&&!document.hidden&&!free(settings())&&plugin.unifiedVault.base===base&&
     ['couchDB_USER','couchDB_PASSWORD','couchDB_DBNAME','encrypt','passphrase'].every(k=>settings()[k]===s[k])&&
     (!entry||!entry.closing&&entry.controller.ready&&await entry.checked());
    try{
     const key=entry?.profile.encrypted?await resolveShared2Key(entry.profile,(p:any)=>plugin.shared2.keys.get(p)):null;
     const cipher=entry?{encrypt:entry.profile.encrypted,passphrase:key?.passphrase}:s;
     const saltText=key?btoa(String.fromCharCode(...key.salt)):null;
     await reviewRetention({current,token:()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join(''),
      request:async(body:any)=>{
       if(body.action!=='start')await new Promise(resolve=>setTimeout(resolve,600));
       if(!await current())throw Error('retention-scope-changed');
       const response=await requestUrl({url:base+'/storage-retention',method:'POST',throw:false,
        headers:{Authorization:'Basic '+btoa(s.couchDB_USER+':'+s.couchDB_PASSWORD),'Content-Type':'application/json'},body:JSON.stringify({...body,database})});
       if(response.status!==200)throw Error('retention-unavailable');
       return response.json;
      },
      decode:(raw:any,salt:string)=>decodeFolderMetadata(raw,cipher,{pbkdf2salt:saltText||salt}),
      seal:async(doc:any,salt:string)=>{
       const bytes=key?.salt||Uint8Array.from(atob(salt),c=>c.charCodeAt(0));
       if(bytes.length!==32||!cipher.passphrase)throw Error('retention-missing-key');
       return '/\\:'+await encrypt(JSON.stringify({path:doc.path,mtime:doc.mtime,ctime:doc.ctime,size:0,children:[]}),cipher.passphrase,bytes);
      }});
    }catch{ /* Keep existing approvals scoped to their snapshot. Retry next tick. */ }
   }
  }finally{running=false;}
 };
 plugin.register(()=>{active=false;});
 plugin.app.workspace.onLayoutReady(()=>{
  if(!active)return;
  plugin.registerInterval(window.setInterval(()=>void tick(),60000));
 });
}
