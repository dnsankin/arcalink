import test from 'node:test';
import assert from 'node:assert/strict';
import {createNewVaultSettings,migratePersonalFileLimit,personalUploadWarning} from '../.cache/source/src/personal-file-limit.mjs';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';

const require=createRequire(new URL('../.cache/source/package.json',import.meta.url));
const {ServiceFileHandlerBase}=await import(pathToFileURL(require.resolve('@vrtmrz/livesync-commonlib/compat/serviceModules/ServiceFileHandlerBase')));
const {VaultService}=await import(new URL('../.cache/source/node_modules/@vrtmrz/livesync-commonlib/dist/services/base/VaultService.js',import.meta.url));
const MiB=1024**2;
test('ordinary file selection includes exactly 2 GiB and excludes the next byte',()=>{
 const vault={settings:createNewVaultSettings()};
 assert.equal(VaultService.prototype.isFileSizeTooLarge.call(vault,2048*MiB),false);
 assert.equal(VaultService.prototype.isFileSizeTooLarge.call(vault,2048*MiB+1),true);
});

test('new and existing personal vaults receive the new default once',async()=>{
 assert.equal(createNewVaultSettings().syncMaxSizeInMB,2048);
 for(const [old,expected] of [[50,2048],[300,2048],[42,42],[0,0],[2048,2048]]){
  let limit=old,marker='';
  const setting={getSmallConfig:()=>marker,setSmallConfig:(_,v)=>{marker=v;},currentSettings:()=>({syncMaxSizeInMB:limit}),applyPartial:async(s,save)=>{assert.equal(save,true);limit=s.syncMaxSizeInMB;}};
  await migratePersonalFileLimit(setting);assert.equal(limit,expected);
  limit=300;await migratePersonalFileLimit(setting);assert.equal(limit,300);
 }
});

test('1.5 GiB on a 1 GiB account is deferred before even the first chunk read',async()=>{
 const size=1536*MiB,file={path:'Exchange/model.skp',stat:{size}};
 const snapshot={key:'owner:db',used_bytes:0,limit_bytes:1024*MiB};
 const host={infoToStub:async()=>file,vault:{allowLargePersonalUpload:async(path,bytes)=>!personalUploadWarning(path,bytes,snapshot,snapshot.key)}};
 for(const onlyChunks of [true,false])assert.equal(await ServiceFileHandlerBase.prototype.storeFileToDBFromRevision.call(host,file,false,onlyChunks),false);
 assert.ok(personalUploadWarning(file.path,size,null,snapshot.key));
 assert.ok(personalUploadWarning(file.path,size,snapshot,'different:db'));
 const available={...snapshot,limit_bytes:2048*MiB,used_bytes:512*MiB};
 assert.equal(personalUploadWarning(file.path,size,available,snapshot.key),'');
 assert.ok(personalUploadWarning(file.path,size+1,available,snapshot.key));
});
