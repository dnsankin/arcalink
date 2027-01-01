import test from 'node:test';
import assert from 'node:assert/strict';
import {publicationEmbed,publicationHash,replacePublicationLinks} from '../plugin/publication-model.mjs';

test('embed formats support photos, playable video, and attachment downloads',()=>{
 const asset={key:'a'.repeat(64),filename:'photo.png'};
 assert.match(publicationEmbed(asset,true,'<private>'),/<img.*alt="&lt;private&gt;"/);
 assert.match(publicationEmbed({...asset,filename:'movie.mp4'},true),/<video.*controls/);
 assert.match(publicationEmbed({...asset,filename:'sound.mp3'},true),/<audio.*controls/);
 assert.match(publicationEmbed({...asset,filename:'file.pdf'},true),/<a href=/);
 assert.match(publicationEmbed(asset,false),/<a href=/);
});
test('replacements preserve offsets, code text, and reject stale metadata',()=>{
 const source='first ![[photo.png]] and ![[secret.md]]';
 const replacements=[{start:6,end:20,original:'![[photo.png]]',html:'PHOTO'},{start:25,end:39,original:'![[secret.md]]',html:'OMITTED'}];
 assert.equal(replacePublicationLinks(source,replacements),'first PHOTO and OMITTED');
 assert.throws(()=>replacePublicationLinks('changed',replacements),/изменилась/);
});
test('content identity deduplicates by exact bytes',async()=>{
 assert.equal(await publicationHash(new TextEncoder().encode('abc')),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

import vm from 'node:vm';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {webcrypto} from 'node:crypto';
class Element {
 constructor(){this.children=[];this.style={};this.innerHTML='';}
 createEl(tag,options={}){const el=new Element();el.tag=tag;el.href=options.href;el.text=options.text||'';el.attrs=options.attr||{};this.children.push(el);return el;}
 setText(value){this.text=value;}
 empty(){this.children=[];}
 removeAttribute(key){delete this.attrs[key];}
}
class Control {
 disabled=false;options={};
 setButtonText(value){this.text=value;return this;}setCta(){return this;}setWarning(){return this;}
 setDisabled(value){this.disabled=value;return this;}setValue(value){this.value=value;return this;}
 addOption(key,value){this.options[key]=value;return this;}onClick(cb){this.click=cb;return this;}onChange(cb){this.change=cb;return this;}
}
async function componentFixture({encrypted=false}={}){
 const require=createRequire(new URL('../.cache/source/esbuild.config.mjs',import.meta.url));
 const compiled=require('esbuild').buildSync({entryPoints:[fileURLToPath(new URL('../plugin/publication.ts',import.meta.url))],bundle:true,format:'cjs',platform:'node',write:false,external:['obsidian'],nodePaths:[fileURLToPath(new URL('../.cache/source/node_modules',import.meta.url))]}).outputFiles[0].text;
 const settings=[],modals=[],calls=[],writes=new Map(),rendered=[];
 class Setting {
  constructor(parent){this.parent=parent;this.buttons=[];this.descEl=new Element();settings.push(this);}
  setHeading(){return this;}setName(value){this.name=value;return this;}setDesc(value){this.desc=value;return this;}
  addButton(cb){const c=new Control();this.buttons.push(c);cb(c);return this;}
  addText(cb){this.text=new Control();cb(this.text);return this;}
  addDropdown(cb){this.dropdown=new Control();cb(this.dropdown);return this;}
  addToggle(cb){this.toggle=new Control();cb(this.toggle);return this;}
 }
 class Modal {titleEl=new Element();contentEl=new Element();constructor(){modals.push(this);}open(){this.onOpen?.();}close(){this.onClose?.();}}
 class TFile {constructor(path){this.path=path;this.name=path.split('/').pop();this.extension=path.split('.').pop();this.basename=this.name.slice(0,-this.extension.length-1);this.stat={size:3};}}
 const note=new TFile('note.md'),photo=new TFile('photo.png');
 const markdown='![[photo.png]] ![[secret.md]]',events={},commands=[];
 const app={vault:{on:(event,fn)=>{events[event]=fn;},getAbstractFileByPath:path=>path===note.path?note:path===photo.path?photo:null,read:async()=>markdown,readBinary:async()=>new Uint8Array([1,2,3]).buffer,adapter:{exists:async path=>writes.has(path),read:async path=>{if(!writes.has(path))throw Error();return writes.get(path);},write:async(path,value)=>writes.set(path,value)}},workspace:{onLayoutReady:fn=>{events.ready=fn;},on:(event,fn)=>{events[event]=fn;},getActiveFile:()=>note},metadataCache:{getFirstLinkpathDest:path=>path==='photo.png'?photo:new TFile('secret.md'),getFileCache:()=>({embeds:[{link:'photo.png',original:'![[photo.png]]',position:{start:{offset:0},end:{offset:14}}},{link:'secret.md',original:'![[secret.md]]',position:{start:{offset:15},end:{offset:29}}}]})}};
 const plugin={app,pilotDirectory:'config/plugin',addCommand:c=>commands.push(c),registerEvent:()=>{},workspaces:{auth:()=> 'Basic fake',session:async()=>({workspaceId:'1'.repeat(32)})},unifiedVault:{saved:async()=>({workspaceId:'1'.repeat(32)})},freeRelay:{session:async()=>null},core:{services:{setting:{currentSettings:()=>({encrypt:encrypted})},path:{path2id:async path=>path}}}};
 const module={exports:{}};
 vm.runInNewContext(compiled,{module,exports:module.exports,require:()=>({Modal,Setting,TFile,getLinkpath:s=>s.split('#')[0],Notice:class{},Component:class{load(){}unload(){}},MarkdownRenderer:{render:async(app,md,el)=>{rendered.push(md);el.innerHTML=md;}},requestUrl:()=>{throw Error('Real transport forbidden');}}),crypto:webcrypto,TextEncoder,Uint8Array,document:{createElement:()=>new Element()},URL:{createObjectURL:()=> 'blob:fake',revokeObjectURL:()=>{}},Blob:class{},navigator:{clipboard:{writeText:async()=>{}}},btoa:s=>Buffer.from(s,'binary').toString('base64')});
 const publications=new module.exports.NotePublications(plugin);
 publications.assetStream=async()=>new ReadableStream({start(controller){controller.enqueue(new Uint8Array([1,2,3]));controller.close();}});
 publications.api=async(action,body)=>{calls.push({action,body});if(action==='limits')return {limit_bytes:1024*1024*1024};if(action==='list')return {publications:[]};if(action==='preview')return {id:'2'.repeat(32),html:body.html};if(action==='check')return {missing:[]};if(action==='save')return {id:'2'.repeat(32),url:'https://arcalink.ru/p/example'};return {};};
 return {publications,settings,modals,calls,writes,rendered,note,photo,events,commands,app,TFile,plugin};
}

test('publication UI requires preview, excludes embedded notes, and offers storage choice',async()=>{
 const f=await componentFixture();await f.publications.prepare(f.note);
 assert.ok(f.rendered[0].includes('<img '));assert.ok(!f.rendered[0].includes('![[secret.md]]'));
 const dropdown=f.settings.find(s=>s.dropdown).dropdown;
 assert.equal(dropdown.value,'reference');assert.deepEqual(Object.keys(dropdown.options),['reference','copy']);
 const buttons=f.settings.flatMap(s=>s.buttons),preview=buttons.find(b=>b.text==='Предпросмотр'),publish=buttons.find(b=>b.text==='Опубликовать');
 assert.equal(publish.disabled,true);await preview.click();assert.equal(publish.disabled,false);
 dropdown.change('copy');assert.equal(publish.disabled,true);await preview.click();await publish.click();
 const saved=f.calls.find(c=>c.action==='save').body;
 assert.equal(saved.mode,'copy');assert.equal(saved.assets[0].data,undefined,'Known hash must not be uploaded again');
 assert.equal(saved.assets[0].source,'photo.png');
});
test('encrypted vault UI exposes only independent copies',async()=>{
 const f=await componentFixture({encrypted:true});await f.publications.prepare(f.note);
 assert.deepEqual(Object.keys(f.settings.find(s=>s.dropdown).dropdown.options),['copy']);
});
test('renaming notes and folders preserves publication identity without editing source files',async()=>{
 const f=await componentFixture();const first=await f.publications.sourceKey('1'.repeat(32),'folder/note.md');
 await f.publications.renamed({path:'renamed'},'folder');
 assert.equal(await f.publications.sourceKey('1'.repeat(32),'renamed/note.md'),first);
 for(const path of f.writes.keys())assert.equal(path,'config/plugin/publication-index.json');
});

test('failed in-flight upload cannot re-enable publishing after storage choice invalidates preview',async()=>{
 const f=await componentFixture({encrypted:true});await f.publications.prepare(f.note);
 const controls=f.settings.flatMap(s=>s.buttons),preview=controls.find(b=>b.text==='Предпросмотр'),publish=controls.find(b=>b.text==='Опубликовать');
 await preview.click();let fail;
 const original=f.publications.api;
 f.publications.api=(action,body)=>action==='check'?new Promise((_,reject)=>{fail=reject;}):original(action,body);
 const upload=publish.click();await Promise.resolve();
 f.settings.find(s=>s.dropdown).dropdown.change('copy');
 fail(Error('Network failed'));await upload;
 assert.equal(publish.disabled,true,'A new preview is required after the selection changes');
});
test('corrupt publication index is preserved and reported instead of silently replacing stable IDs',async()=>{
 const f=await componentFixture();f.writes.set('config/plugin/publication-index.json','{broken');
 await assert.rejects(f.publications.sourceKey('1'.repeat(32),'note.md'));
 assert.equal(f.writes.get('config/plugin/publication-index.json'),'{broken');
});

function contextActions(f,file,event='file-menu'){
 const items=[];
 const menu={addItem(build){const item=new Control();item.setTitle=item.setButtonText;item.setIcon=()=>item;build(item);items.push(item);}};
 if(event==='editor-menu')f.events[event](menu,{}, {file});
 else f.events[event](menu,file);
 return items;
}

test('settings list retains links and the command palette retains account-wide management',async()=>{
 const f=await componentFixture(),root=new Element(),url='https://arcalink.ru/p/example';
 f.publications.api=async(action)=>{assert.equal(action,'list');return {publications:[{title:'Published note',url,mode:'copy',indexed:false,updated:1700000000}]};};
 await f.publications.render(root)();
 assert.ok(root.children.some(c=>c.text==='Опубликовано заметок: 1'));
 const row=f.settings.find(s=>s.name==='Published note');assert.match(row.desc,/Независимая копия.*Без индексации/);
 assert.equal(row.descEl.children.find(c=>c.tag==='a').href,url);
 assert.deepEqual(f.settings.flatMap(s=>s.buttons.map(b=>b.text)),['Обновить список','Скопировать ссылку']);
 f.publications.init(s=>s);assert.ok(f.commands.some(c=>c.id==='manage-publications'));
});

test('file and editor menus revoke only the selected Markdown note after confirmation',async()=>{
 const f=await componentFixture(),workspace='1'.repeat(32),file=new f.TFile('other/note.md');
 const key=await f.publications.sourceKey(workspace,file.path);
 const entries=[{workspace,source_key:await f.publications.sourceKey(workspace,f.note.path),id:'active'},
  {workspace:'elsewhere',source_key:key,id:'unrelated'},{workspace,source_key:key,id:'selected',title:'Selected'}];
 f.publications.api=async(action,body)=>{f.calls.push({action,body});return {publications:entries};};
 f.publications.init(s=>s);
 // Native macOS callbacks may supply no DOM event. Before the index loads, the
 // fallback must still resolve the selected note and offer the existing page.
 const cold=contextActions(f,file);
 await cold[0].click();
 const fallback=f.settings.find(s=>s.parent===f.modals.at(-1).contentEl);
 assert.deepEqual(fallback.buttons.map(b=>b.text),['Обновить публикацию','Снять с публикации']);
 await new Promise(resolve=>setImmediate(resolve));
 for(const event of ['file-menu','editor-menu']){
  assert.equal(contextActions(f,new f.TFile('photo.png'),event).length,0);
  assert.equal(contextActions(f,null,event).length,0);
  const items=contextActions(f,file,event);
  assert.deepEqual(items.map(i=>i.text),['Обновить публикацию','Снять с публикации']);
  await items[1].click();
  assert.match(f.modals.at(-1).contentEl.children[0].text,/Selected/);
  assert.deepEqual(contextActions(f,new f.TFile('private.md'),event).map(i=>i.text),['Публикация в интернете…']);
 }
 const confirm=f.settings.find(s=>s.parent===f.modals.at(-1).contentEl);
 entries.pop();await confirm.buttons[0].click();
 assert.equal(f.calls.find(c=>c.action==='remove').body.id,'selected');
 assert.deepEqual(contextActions(f,file).map(i=>i.text),['Публикация в интернете…']);
});
test('settings summary reports failed loading and supports retry without claiming an empty account',async()=>{
 const f=await componentFixture(),root=new Element();let failed=true;
 f.publications.api=async()=>{if(failed)throw Error('Offline');return {publications:[]};};
 const load=f.publications.render(root);await load();assert.ok(root.children.some(c=>c.text==='Offline'));
 failed=false;await load();assert.ok(root.children.some(c=>c.text==='Опубликовано заметок: 0'));
});

test('publication preparation and save accept 150 attachments',async()=>{
 const f=await componentFixture(),links=[];let markdown='';
 for(let i=0;i<150;i++){const original='![[photo'+i+'.png]]',start=markdown.length;markdown+=original+'\n';links.push({link:'photo'+i+'.png',original,position:{start:{offset:start},end:{offset:start+original.length}}});}
 f.app.vault.read=async()=>markdown;
 f.app.metadataCache.getFileCache=()=>({embeds:links});
 f.app.vault.getAbstractFileByPath=f.app.metadataCache.getFirstLinkpathDest=path=>new f.TFile(path);
 await f.publications.prepare(f.note);
 const buttons=f.settings.flatMap(s=>s.buttons);
 await buttons.find(b=>b.text==='Предпросмотр').click();
 const publish=buttons.find(b=>b.text==='Опубликовать');assert.equal(publish.disabled,false);await publish.click();
 const saved=f.calls.find(c=>c.action==='save').body;assert.equal(saved.assets.length,150);assert.equal(new Set(saved.assets.map(a=>a.key)).size,150);
});

test('successful publication replaces long form with visible result and close action',async()=>{
 const f=await componentFixture();await f.publications.prepare(f.note);
 const modal=f.modals[0],buttons=f.settings.flatMap(s=>s.buttons);
 await buttons.find(b=>b.text==='Предпросмотр').click();
 await buttons.find(b=>b.text==='Опубликовать').click();
 assert.equal(modal.titleEl.text,'Страница опубликована');
 assert.equal(modal.contentEl.children.some(c=>c.tag==='iframe'||c.tag==='ul'),false);
 assert.equal(modal.contentEl.scrollTop,0);
 assert.equal(modal.contentEl.children.find(c=>c.tag==='a').attrs.target,'_blank');
 const close=f.settings.flatMap(s=>s.buttons).find(b=>b.text==='Закрыть');assert.ok(close);close.click();assert.equal(modal.contentEl.children.length,0);
});

test('publishing status is visible while save is pending and failure allows retry',async()=>{
 const f=await componentFixture();await f.publications.prepare(f.note);
 const buttons=f.settings.flatMap(s=>s.buttons);await buttons.find(b=>b.text==='Предпросмотр').click();
 const publish=buttons.find(b=>b.text==='Опубликовать');let reject;
 f.publications.api=async action=>{if(action==='save')return new Promise((ok,no)=>{reject=no;});throw Error('Unexpected action');};
 const pending=publish.click();assert.equal(publish.text,'Публикуется…');assert.equal(publish.disabled,true);
 reject(Error('Synthetic failure'));await pending;
 assert.equal(publish.text,'Опубликовать');assert.equal(publish.disabled,false);
 assert.equal(f.modals[0].contentEl.children.some(c=>c.tag==='iframe'),true);
});

test('context menu update opens matching source, preserves ID and requires preview before save',async()=>{
 const f=await componentFixture(),workspace='1'.repeat(32),key=await f.publications.sourceKey(workspace,f.note.path);
 const p={id:'3'.repeat(32),workspace,source_key:key,title:'Published',url:'https://arcalink.ru/p/id',mode:'reference',updated:1};
 const api=f.publications.api;f.publications.api=async(action,body)=>action==='list'?{publications:[p]}:api(action,body);
 f.publications.init(s=>s);
 await f.publications.refreshMenu();
 await contextActions(f,f.note).find(item=>item.text==='Обновить публикацию').click();
 assert.equal(f.modals.at(-1).titleEl.text,'Обновить публичную заметку');
 const buttons=f.settings.flatMap(s=>s.buttons),save=buttons.find(b=>b.text==='Обновить публикацию');
 assert.equal(save.disabled,true);assert.equal(f.calls.some(c=>c.action==='save'),false);
 await buttons.find(b=>b.text==='Предпросмотр').click();await save.click();
 assert.equal(f.calls.find(c=>c.action==='save').body.source_key,key);
});

test('updating cannot substitute active note when source is missing or workspace differs',async()=>{
 const f=await componentFixture(),workspace='1'.repeat(32),p={workspace,source_key:'9'.repeat(64)};
 await assert.rejects(f.publications.update(p),/Исходная заметка не найдена/);
 const key=await f.publications.sourceKey(workspace,f.note.path);p.source_key=key;
 await f.publications.renamed({path:'renamed.md'},f.note.path);
 f.app.vault.getAbstractFileByPath=path=>path==='renamed.md'?new f.TFile(path):null;
 let prepared;f.publications.prepare=async file=>{prepared=file.path;};await f.publications.update(p);assert.equal(prepared,'renamed.md');
 await assert.rejects(f.publications.update({...p,workspace:'2'.repeat(32)}),/Переключитесь/);
});

test('publication indicator stays active until the last confirmed removal',async()=>{
 const f=await componentFixture();assert.equal(f.publications.hasActivePublications,false);
 f.publications.rememberPublications([{id:'one'},{id:'two'}]);assert.equal(f.publications.hasActivePublications,true);
 f.publications.published('one');
 for(const id of ['one','two']){
  f.publications.api=async()=>({removed:true});f.publications.confirmRemoval({id,title:id},()=>{});
  const modal=f.modals.at(-1);await f.settings.find(s=>s.parent===modal.contentEl).buttons[0].click();
  assert.equal(f.publications.hasActivePublications,id==='one');
 }
 f.publications.published('new');assert.equal(f.publications.hasActivePublications,true);
 f.publications.rememberPublications([]);assert.equal(f.publications.hasActivePublications,false);
});

test('arbitrary attachment extensions render as download links',()=>{
 for(const filename of ['archive.zip','drawing.dwg','unknown','active.html']){const html=publicationEmbed({key:'a'.repeat(64),filename},true);assert.match(html,/<a href=/);assert.ok(html.includes(filename));}
});

test('attachment checkbox removes attachment content and assets from preview and save',async()=>{
 const f=await componentFixture();await f.publications.prepare(f.note);
 const toggle=f.settings.find(s=>s.name==='Публиковать вложения').toggle;
 toggle.change(false);
 const buttons=f.settings.flatMap(s=>s.buttons);
 await buttons.find(b=>b.text==='Предпросмотр').click();
 const preview=f.calls.find(c=>c.action==='preview').body;
 assert.deepEqual(Array.from(preview.assets),[]);
 assert.ok(!preview.html.includes('pending-publication-assets'));
 await buttons.find(b=>b.text==='Опубликовать').click();
 const save=f.calls.find(c=>c.action==='save').body;
 assert.equal(save.assets.length,0);
 assert.ok(!save.html.includes('pending-publication-assets'));
});

async function largeAttachmentFixture(layout=true){
 const f=await componentFixture(),data=new Uint8Array(2*1024*1024+1).fill(61);
 f.photo.stat={size:data.length,mtime:10};
 f.app.vault.readBinary=async()=>assert.fail('Must never load a large file into a single buffer');
 const original=f.publications.api;
 f.publications.api=(action,body)=>action==='limits'?{layout_preview:layout}:original(action,body);
 let reads=0;
 f.publications.assetStream=async()=>{reads++;return (async function*(){yield data;})();};
 await f.publications.prepare(f.note);
 const buttons=f.settings.flatMap(s=>s.buttons);
 return {...f,data,reads:()=>reads,preview:buttons.find(b=>b.text==='Предпросмотр'),publish:buttons.find(b=>b.text==='Опубликовать'),frame:f.modals[0].contentEl.children.find(c=>c.tag==='iframe')};
}

test('large attachment layout is visible before a single streamed check, save waits and sends only the verified metadata',async()=>{
 const f=await largeAttachmentFixture();
 assert.equal(f.reads(),0);
 const stream=f.publications.assetStream;
 f.publications.assetStream=async()=>{
  assert.match(f.frame.srcdoc,/Content-Security-Policy/);
  assert.equal(f.publish.disabled,true);
  return stream();
 };
 await f.preview.click();
 assert.equal(f.publish.disabled,false);
 const previews=f.calls.filter(c=>c.action==='preview').map(c=>c.body);
 assert.equal(previews.length,2);
 assert.equal(previews[0].layout_only,true);
 assert.equal(previews[0].assets[0].hash,undefined);
 assert.equal(previews[1].layout_only,undefined);
 assert.equal(previews[1].assets[0].hash,await publicationHash(f.data));
 await f.preview.click();await f.publish.click();
 assert.equal(f.reads(),1);
 const saved=f.calls.find(c=>c.action==='save').body;
 assert.deepEqual(saved.assets,previews[1].assets);
 assert.deepEqual(Object.keys(saved.assets[0]).sort(),['filename','hash','key','size','source']);
 assert.equal(saved.layout_only,undefined);
});

test('older servers receive only complete previews and changed files cannot be saved',async()=>{
 const f=await largeAttachmentFixture(false);
 await f.preview.click();
 assert.equal(f.publish.disabled,false);
 assert.equal(f.calls.filter(c=>c.action==='preview').length,1);
 assert.equal(f.calls.find(c=>c.action==='preview').body.assets[0].hash,await publicationHash(f.data));
 f.photo.stat.mtime++;
 await f.publish.click();
 assert.equal(f.publish.disabled,true);
 assert.equal(f.calls.some(c=>c.action==='save'),false);
});

test('an unchecked large file is never read, stale stream completion never enables publishing',async()=>{
 const f=await largeAttachmentFixture(),toggle=f.settings.find(s=>s.name==='Публиковать вложения').toggle;
 toggle.change(false);await f.preview.click();
 assert.equal(f.reads(),0);
 toggle.change(true);
 let closed=false;
 f.publications.assetStream=async()=> (async function*(){
  try{yield f.data.subarray(0,1);toggle.change(false);yield f.data.subarray(1);}
  finally{closed=true;}
 })();
 await f.preview.click();
 assert.ok(closed);
 assert.equal(f.publish.disabled,true);
 assert.equal(f.calls.filter(c=>c.action==='preview'&&!c.body.layout_only&&c.body.assets.length).length,0);
});

test('early layout does not authorize publication on failed server verification or truncated local input',async()=>{
 const f=await largeAttachmentFixture(),api=f.publications.api;
 f.publications.api=async(action,body)=>{
  if(action==='preview'&&!body.layout_only)throw Error('Missing on server');
  return api(action,body);
 };
 await f.preview.click();
 assert.equal(f.publish.disabled,true);
 assert.equal(f.reads(),1);
 const other=await largeAttachmentFixture();
 other.publications.assetStream=async()=> (async function*(){yield other.data.subarray(1);})();
 await other.preview.click();
 assert.equal(other.publish.disabled,true);
 assert.equal(other.calls.filter(c=>c.action==='preview').length,1);
});

test('changing attachment selection while the server checks a layout allows a new preview and ignores late replies',async()=>{
 const f=await largeAttachmentFixture(),original=f.publications.api;
 let complete,checking;
 const started=new Promise(resolve=>{checking=resolve;});
 f.publications.api=(action,body)=>{
  if(action==='preview'&&!body.layout_only&&body.assets.length){
   checking();
   return new Promise(resolve=>{complete=resolve;});
  }
  return original(action,body);
 };
 const pending=f.preview.click();await started;
 assert.equal(f.preview.disabled,true);
 f.settings.find(s=>s.name==='Публиковать вложения').toggle.change(false);
 assert.equal(f.preview.disabled,false);
 await f.preview.click();
 assert.equal(f.publish.disabled,false);
 const approved=f.frame.srcdoc;
 complete({html:'stale',id:'stale'});await pending;
 assert.equal(f.frame.srcdoc,approved);
 await f.publish.click();
 assert.equal(f.calls.find(c=>c.action==='save').body.assets.length,0);
});
