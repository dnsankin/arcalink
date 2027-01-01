import {hashPublicationStream} from './publication-stream-hash.mjs';
import type {Menu} from 'obsidian';
import {Component,MarkdownRenderer,Modal,Notice,Setting,TFile,getLinkpath,requestUrl} from 'obsidian';
import {publicationHash,publicationEmbed,publicationTypes,replacePublicationLinks,publicationAttribute} from './publication-model.mjs';
import {bytesToBase64} from './folder-model.mjs';
import {isFreeRelayConnection} from './free-relay-settings.mjs';
import {responseError} from './pilot-http.mjs';
const publicationMimeTypes:Readonly<Partial<Record<string,string>>>=publicationTypes;
const BASE='https://arcalink.ru/sync/publish/api/';

type PublicationAsset={
 key:string;filename:string;size:number;source:string;localPath:string;mtime:number;
 bytes?:Uint8Array;hash?:string;
};

export class NotePublications {
 private activeIds=new Set<string>();
 get hasActivePublications(){return this.activeIds.size>0;}
 published(id:string){this.activeIds.add(id);this.invalidateMenu();}
 rememberPublications(pages:any[]){this.activeIds=new Set(pages.map(p=>p.id));}
 private indexQueue:Promise<any>=Promise.resolve();
 constructor(private plugin:any){}
 get indexPath(){return this.plugin.pilotDirectory+'/publication-index.json';}
 async index(){
  const adapter=this.plugin.app.vault.adapter;if(!await adapter.exists(this.indexPath))return {};
  try{const value=JSON.parse(await adapter.read(this.indexPath));if(!value||Array.isArray(value)||typeof value!=='object'||Object.values(value).some(v=>typeof v!=='string'||!/^[a-f0-9]{64}$/.test(v)))throw Error();return value;}
  catch{throw Error('Не удалось прочитать список публикаций. Файл сохранён; восстановите publication-index.json из резервной копии.');}
 }
 async sourceKey(workspace:string,path:string,remember=true){
  return this.indexQueue=this.indexQueue.catch(()=>{}).then(async()=>{
   const index=await this.index(),key=workspace+':'+path;
   if(index[key])return index[key];
   const hash=await publicationHash(new TextEncoder().encode(key));
   if(remember){index[key]=hash;await this.app.vault.adapter.write(this.indexPath,JSON.stringify(index));}
   return hash;
  });
 }
 async renamed(file:TFile,old:string){
  await (this.indexQueue=this.indexQueue.catch(()=>{}).then(async()=>{const index=await this.index();for(const key of Object.keys(index)){const path=key.slice(33);if(path===old||path.startsWith(old+'/')){index[key.slice(0,33)+file.path+path.slice(old.length)]=index[key];delete index[key];}}await this.plugin.app.vault.adapter.write(this.indexPath,JSON.stringify(index));}));
  for(const path of [...this.publishedPaths]){
   if(path===old||path.startsWith(old+'/')){
    this.publishedPaths.delete(path);this.publishedPaths.add(file.path+path.slice(old.length));
   }
  }
  this.menuRevision++;this.menuRefreshAt=0;
 }
 private publishedPaths=new Set<string>();
 private menuRefreshAt=0;
 private menuRevision=0;
 private async workspaceId(){
  const saved=await this.plugin.unifiedVault.saved();
  return saved?.workspaceId||(await this.plugin.workspaces.session()).workspaceId;
 }
 private invalidateMenu(){
  this.publishedPaths.clear();
  this.menuRefreshAt=0;
  void this.refreshMenu();
 }
 private async refreshMenu(){
  if(Date.now()<this.menuRefreshAt)return;
  this.menuRefreshAt=Date.now()+30000;
  const revision=++this.menuRevision;
  try{
   const workspace=await this.workspaceId();
   if(!workspace){if(revision===this.menuRevision)this.publishedPaths.clear();return;}
   const {publications}=await this.api('list',{});
   await this.indexQueue.catch(()=>{});
   const index=await this.index(),prefix=workspace+':';
   const keys=new Set(publications.filter((p:any)=>p.workspace===workspace).map((p:any)=>p.source_key));
   const paths=Object.entries(index).filter(([path,key])=>path.startsWith(prefix)&&keys.has(key)).map(([path])=>path.slice(prefix.length));
   if(revision===this.menuRevision)this.publishedPaths=new Set(paths);
  }catch{if(revision===this.menuRevision)this.publishedPaths.clear();}
 }
 init(translate:(text:string)=>string){
  this.plugin.registerEvent(this.plugin.app.vault.on('rename',(file:any,old:string)=>{void this.renamed(file,old).catch(e=>new Notice(e.message));}));
  this.plugin.addCommand({id:'publish-note',name:'Опубликовать заметку в интернете',callback:()=>this.open(this.plugin.app.workspace.getActiveFile())});
  this.plugin.addCommand({id:'manage-publications',name:'Управление публичными заметками',callback:()=>void this.manage().catch(e=>new Notice(e.message))});
  const addActions=(menu:Menu,file:TFile|null)=>{
   if(!(file instanceof TFile)||file.extension!=='md')return;
   void this.refreshMenu();
   if(this.publishedPaths.has(file.path)){
    menu.addItem(item=>item.setTitle(translate('Обновить публикацию')).setIcon('globe').onClick(()=>this.open(file)));
    menu.addItem(item=>item.setTitle(translate('Снять с публикации')).setIcon('link-2-off').onClick(async()=>{
     try{
      const {old}=await this.findPublication(file,false);
      if(old)this.confirmRemoval(old);
      else{this.invalidateMenu();new Notice('Эта заметка не опубликована');}
     }catch(e){new Notice((e as Error).message);}
    }));
   }else{
    menu.addItem(item=>item.setTitle(translate('Публикация в интернете…')).setIcon('globe').onClick(async()=>{
     try{
      const publication=await this.findPublication(file);
      if(!publication.old){await this.prepare(file,publication);return;}
      this.invalidateMenu();
      const actions=new Modal(this.app);
      actions.titleEl.setText(publication.old.title);
      new Setting(actions.contentEl)
       .addButton(b=>b.setButtonText('Обновить публикацию').onClick(()=>{actions.close();this.open(file);}))
       .addButton(b=>b.setButtonText('Снять с публикации').onClick(()=>{actions.close();this.confirmRemoval(publication.old);}));
      actions.open();
     }catch(e){new Notice((e as Error).message);}
    }));
   }
  };
  const workspace=this.app.workspace;
  workspace.onLayoutReady(()=>void this.refreshMenu());
  this.plugin.registerEvent(workspace.on('file-menu',addActions));
  this.plugin.registerEvent(workspace.on('editor-menu',(menu:Menu,_editor:unknown,view:{file:TFile|null})=>addActions(menu,view.file)));
 }
 open(file:TFile|null){if(!file||file.extension!=='md'){new Notice('Выберите Markdown-заметку');return;}return this.prepare(file).catch(e=>new Notice(e.message));}
 async update(p:any){
  const saved=await this.plugin.unifiedVault.saved(),session=await this.plugin.workspaces.session();
  if((saved?.workspaceId||session.workspaceId)!==p.workspace)throw Error('Переключитесь на хранилище исходной заметки, чтобы обновить публикацию');
  await this.indexQueue.catch(()=>{});
  const index=await this.index(),prefix=p.workspace+':';
  const entry=Object.entries(index).find(([path,key])=>path.startsWith(prefix)&&key===p.source_key);
  const file=entry?this.app.vault.getAbstractFileByPath(entry[0].slice(prefix.length)):null;
  if(!(file instanceof TFile)||file.extension!=='md')throw Error('Исходная заметка не найдена на этом устройстве. Обновите публикацию на устройстве, с которого она была создана.');
  await this.prepare(file);
 }
 updateButton(row:Setting,p:any){
  row.addButton(b=>b.setButtonText('Обновить публикацию').onClick(async()=>{
   b.setDisabled(true);try{await this.update(p);}catch(e){new Notice((e as Error).message);}finally{b.setDisabled(false);}
  }));
 }
 async api(action:string,body:any){
  // Reuse the normal account identity without changing transport settings or refreshing sync sessions.
  const auth=this.plugin.workspaces.auth();
  const saved=await this.plugin.unifiedVault.saved();const free=await this.plugin.freeRelay.session();
  const token=free?.accessToken||saved?.auth?.accessToken;
  const authorization=isFreeRelayConnection(this.plugin.core.services.setting.currentSettings())&&token?'Bearer '+token:auth;
  let r:any;
  for(let attempt=0;attempt<5;attempt++){
   r=await requestUrl({url:BASE+action,method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify(body),throw:false});
   if(r.status!==429)break;
   await new Promise(resolve=>setTimeout(resolve,Math.min(5000,750*(attempt+1))));
  }
  if(r.status!==200)throw Error(responseError(r,'Публикация временно недоступна'));
  return r.json;
 }
 private async findPublication(file:TFile,remember=true){
  const workspace=await this.workspaceId();
  if(!workspace)throw Error('Сначала подключите серверное хранилище');
  const source_key=await this.sourceKey(workspace,file.path,remember);
  const list=await this.api('list',{});
  const old=list.publications.find((p:any)=>p.workspace===workspace&&p.source_key===source_key);
  return {workspace,source_key,old};
 }
 async prepare(file:TFile,publication?:{workspace:string,source_key:string,old:any}){
  const app=this.app;
  const {workspace,source_key,old}=publication??await this.findPublication(file);
  const limits=await this.api('limits',{});
  const markdown=await app.vault.read(file),cache=app.metadataCache.getFileCache(file);
  if(!cache)throw Error('Дождитесь индексации заметки и повторите публикацию');
  const assets:PublicationAsset[]=[],byPath=new Map<string,PublicationAsset>(),replacements:any[]=[],warnings:string[]=[];
  for(const link of [...(cache.embeds||[]).map((v:any)=>({...v,embedded:true})),...(cache.links||[]).map((v:any)=>({...v,embedded:false}))]){
   const target=app.metadataCache.getFirstLinkpathDest(getLinkpath(link.link),file.path);
   if(!target||target.extension==='md'){
    if(link.embedded){replacements.push({start:link.position.start.offset,end:link.position.end.offset,original:link.original,html:'[Вложенная заметка или внешнее медиа не опубликованы]'});warnings.push(link.link);}
    continue;
   }
   let asset=byPath.get(target.path);
   if(!asset){
    const {size,mtime}=target.stat;
    const bytes=size<=2*1024*1024?new Uint8Array(await app.vault.readBinary(target)):undefined;
    asset={
     key:await publicationHash(new TextEncoder().encode(target.path)),filename:target.name,size,
     source:await this.plugin.core.services.path.path2id(target.path),localPath:target.path,mtime,
     bytes,hash:bytes?await publicationHash(bytes):undefined
    };
    assets.push(asset);byPath.set(target.path,asset);
   }
   replacements.push({start:link.position.start.offset,end:link.position.end.offset,original:link.original,html:publicationEmbed(asset,link.embedded,link.displayText||target.name)});
  }
  const component=new Component();component.load();
  try{
   const rendered=document.createElement('div');
   await MarkdownRenderer.render(app,replacePublicationLinks(markdown,replacements),rendered,file.path,component);
   // The server sanitizes again; local resource URLs and arbitrary plugin HTML are never trusted.
   const payload={source_key,workspace,title:old?.title||file.basename,html:rendered.innerHTML,indexed:!!old?.indexed,mode:this.plugin.core.services.setting.currentSettings().encrypt?'copy':old?.mode||'reference'};
   const withoutAttachments=document.createElement('div');
   await MarkdownRenderer.render(app,replacePublicationLinks(markdown,replacements.map(link=>({...link,html:''}))),withoutAttachments,file.path,component);
   new PublicationModal(this,assets,payload,old,warnings,!!this.plugin.core.services.setting.currentSettings().encrypt,withoutAttachments.innerHTML,limits.layout_preview===true).open();
  }finally{component.unload();}
 }
 render(el:HTMLElement){
  new Setting(el).setName('Публикации').setHeading();
  el.createEl('p',{text:'Общедоступные страницы вашего аккаунта. Изменения заметок публикуются только вручную.'});
  const summary=el.createEl('p',{text:'Обновите список, чтобы увидеть опубликованные заметки.'});
  const controls=new Setting(el).setName('Управление публикациями');
  let refresh:any,busy=false;
  controls.addButton(b=>{refresh=b;b.setButtonText('Обновить список').onClick(()=>void load());});
  const rows=el.createEl('div');
  const load=async()=>{
   if(busy)return;busy=true;refresh.setDisabled(true);summary.setText('Загрузка публикаций…');
   try{
    const {publications}=await this.api('list',{});this.rememberPublications(publications);rows.empty();summary.setText('Опубликовано заметок: '+publications.length);
    if(!publications.length)rows.createEl('p',{text:'Опубликованных заметок пока нет'});
    for(const p of publications){
     const row=new Setting(rows).setName(p.title).setDesc((p.mode==='copy'?'Независимая копия':'Исходные вложения')+' · '+(p.indexed?'Индексация разрешена':'Без индексации')+' · '+new Date(p.updated*1000).toLocaleString());
     row.descEl.createEl('br');row.descEl.createEl('a',{text:'Открыть страницу',href:p.url,attr:{target:'_blank',rel:'noopener noreferrer'}});
     row.addButton(b=>b.setButtonText('Скопировать ссылку').onClick(()=>void navigator.clipboard.writeText(p.url).catch(()=>new Notice(p.url))));
    }
   }catch(e){summary.setText((e as Error).message||'Не удалось загрузить публикации');}
   finally{busy=false;refresh.setDisabled(false);}
  };
  return load;
 }
 confirmRemoval(p:any,done?:()=>void){
  const confirm=new Modal(this.app);confirm.titleEl.setText('Снять с публикации?');
  confirm.contentEl.createEl('p',{text:p.title+' — страница и её вложения станут недоступны по публичным ссылкам.'});
  new Setting(confirm.contentEl).addButton(c=>c.setButtonText('Снять с публикации').setWarning().onClick(async()=>{
   c.setDisabled(true);try{await this.api('remove',{id:p.id});this.activeIds.delete(p.id);this.invalidateMenu();confirm.close();done?.();new Notice('Публикация удалена');}
   catch(e){c.setDisabled(false);new Notice((e as Error).message);}
  }));confirm.open();
 }
 checkAsset(asset:PublicationAsset){
  const file=this.app.vault.getAbstractFileByPath(asset.localPath);
  if(!(file instanceof TFile)||file.stat.size!==asset.size||file.stat.mtime!==asset.mtime||(asset.bytes&&asset.bytes.length!==asset.size))throw Error('Вложение изменилось. Откройте публикацию заново.');
 }
 async hashAsset(asset:PublicationAsset,current:()=>boolean){
  this.checkAsset(asset);
  if(asset.hash)return;
  const adapter=this.app.vault.adapter,load=typeof window!=='undefined'&&(window as any).require;
  // Desktop can stream straight from the vault. Mobile keeps the portable reader.
  const native=typeof adapter.getFullPath==='function'&&typeof load==='function';
  const hash=native?load('crypto').createHash('sha256'):null;
  const stream=native?load('fs').createReadStream(adapter.getFullPath(asset.localPath),{highWaterMark:256*1024}):await this.assetStream(asset.localPath);
  const proof=await hashPublicationStream(stream,hash,current);
  if(!proof||!current())return;
  this.checkAsset(asset);
  if(proof.size!==asset.size)throw Error('Вложение изменилось. Откройте публикацию заново.');
  asset.hash=proof.sha256;
 }
 async assetStream(path:string):Promise<ReadableStream<Uint8Array>>{
  const response=await fetch(this.app.vault.adapter.getResourcePath(path),{cache:'no-store'});
  if(!response.ok||!response.body)throw Error('Не удалось прочитать вложение');
  return response.body;
 }
 async upload(asset:any,workspace:string){
  const start=await this.api('upload-begin',{workspace,hash:asset.hash,size:asset.size});
  if(start.complete)return;
  const file=this.app.vault.getAbstractFileByPath(asset.localPath);
  if(!(file instanceof TFile))throw Error('Исходное вложение не найдено');
  const reader=(await this.assetStream(file.path)).getReader();
  let offset=0;
  try{
   for(;;){
    const {done,value}=await reader.read();if(done)break;
    for(let begin=0;begin<value.length;begin+=1024*1024){
     const part=value.subarray(begin,Math.min(begin+1024*1024,value.length)),end=offset+part.length;
     if(end>start.offset){
      const bytes=part.subarray(Math.max(0,start.offset-offset));
      const result=await this.api('upload-chunk',{upload:start.upload,offset:Math.max(offset,start.offset),data:bytesToBase64(bytes)});
      if(result.offset!==end)throw Error('Сервер вернул неверное смещение загрузки');
     }
     offset=end;
    }
   }
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  if(offset!==asset.size)throw Error('Вложение изменилось. Откройте публикацию заново.');
  await this.api('upload-finish',{upload:start.upload});
 }
 async manage(){
  const list=await this.api('list',{});this.rememberPublications(list.publications);const modal=new Modal(this.plugin.app);modal.titleEl.setText('Публичные заметки');
  if(!list.publications.length)modal.contentEl.createEl('p',{text:'Опубликованных заметок пока нет'});
  for(const p of list.publications){const row=new Setting(modal.contentEl).setName(p.title).setDesc(p.url);this.updateButton(row,p);row.addButton(b=>b.setButtonText('Скопировать ссылку').onClick(()=>void navigator.clipboard.writeText(p.url).catch(()=>new Notice(p.url)))).addButton(b=>b.setButtonText('Снять с публикации').onClick(()=>this.confirmRemoval(p,()=>modal.close())));}
  modal.open();
 }
 get app(){return this.plugin.app;}
}

class PublicationModal extends Modal {
 private previewVersion=0;
 private publishAttachments=true;
 private publicationPayload(){
  if(!this.publishAttachments)return {...this.payload,assets:[],html:this.withoutAttachments};
  const assets=this.assets.map(({key,hash,filename,size,source})=>({key,hash,filename,size,source}));
  return {...this.payload,assets};
 }

 constructor(private owner:NotePublications,private assets:PublicationAsset[],private payload:any,private old:any,private warnings:string[],private encrypted:boolean,private withoutAttachments:string,private layoutPreview:boolean){super(owner.app);}
 override onOpen(){
  this.titleEl.setText(this.old?'Обновить публичную заметку':'Опубликовать заметку');
  this.contentEl.createEl('p',{text:'Содержимое и перечисленные вложения будут доступны всем, у кого есть ссылка. Обновление — только вручную. Для видео нужен поддерживаемый браузером кодек.'});
  new Setting(this.contentEl).setName('Заголовок страницы').addText(t=>t.setValue(this.payload.title).onChange(v=>{this.payload.title=v;invalidate();}));
  new Setting(this.contentEl).setName('Публиковать вложения').addToggle(t=>t.setValue(this.publishAttachments).onChange(value=>{this.publishAttachments=value;invalidate();}));
  const info=this.contentEl.createEl('p');
  const explain=()=>info.setText(this.payload.mode==='reference'?'Без отдельной копии. Изменение, удаление исходника или окончание хранения облачной копии сделает вложение недоступным до обновления публикации.':'Отдельный публичный оригинал. Одинаковые файлы в ваших публикациях хранятся один раз. Снятие публикации не удаляет исходники.');
  new Setting(this.contentEl).setName('Хранение вложений').setDesc(this.encrypted?'Зашифрованное хранилище: нужна отдельная открытая копия.':'Выберите зависимость от исходного хранилища.').addDropdown(d=>{if(!this.encrypted)d.addOption('reference','Использовать исходные вложения');d.addOption('copy','Создать независимую копию').setValue(this.payload.mode).onChange(v=>{this.payload.mode=v;explain();invalidate();});});explain();
  new Setting(this.contentEl).setName('Разрешить индексацию поисковиками').setDesc('Отключение индексации не ограничивает доступ по ссылке.').addToggle(t=>t.setValue(this.payload.indexed).onChange(v=>{this.payload.indexed=v;}));
  this.contentEl.createEl('h3',{text:'Публикуемые вложения'});
  const ul=this.contentEl.createEl('ul');for(const a of this.assets)ul.createEl('li',{text:a.filename+' · '+(a.size/1024/1024).toFixed(2)+' МиБ'});
  if(!this.assets.length)this.contentEl.createEl('p',{text:'Нет вложений'});
  if(this.assets.some(a=>!a.bytes))this.contentEl.createEl('p',{text:'Крупные вложения перечислены выше; их локальный предпросмотр отключён, чтобы не перегружать память. После публикации они доступны на странице.'});
  if(this.warnings.length)this.contentEl.createEl('p',{text:'Не включены в публикацию: '+this.warnings.join(', ')});
  this.contentEl.createEl('p',{text:'Ссылки на другие заметки не публикуют эти заметки. Внешние iframe и произвольный HTML отключены.'});
  const frame=this.contentEl.createEl('iframe',{cls:'arcalink-publication-preview',attr:{sandbox:'',title:'Предпросмотр публичной заметки'}});
  let preview:any,publish:any,saving=false;
  const controls=new Setting(this.contentEl);
  const resetPreview=()=>preview.setButtonText('Предпросмотр').setDisabled(false);
  const invalidate=()=>{
   this.previewVersion++;
   frame.removeAttribute('srcdoc');
   publish.setDisabled(true);
   if(!saving)resetPreview();
  };
  const showPreview=(result:any)=>{
   let html=result.html;
   if(this.publishAttachments)for(const a of this.assets){
    const path='/p/'+result.id+'/assets/'+a.key;
    const extension=(a.filename.split('.').pop()||'').toLowerCase();
    const mime=publicationMimeTypes[extension]||'application/octet-stream';
    const url=a.bytes?'data:'+mime+';base64,'+bytesToBase64(a.bytes):'';
    html=html.split(path).join(url);
   }
   frame.srcdoc='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; media-src data:; style-src \'unsafe-inline\'"><style>body{font:16px system-ui;line-height:1.65;padding:20px;color:#eee;background:#202027}img,video{max-width:100%}pre{white-space:pre-wrap}</style><h1>'+publicationAttribute(this.payload.title)+'</h1>'+html;
  };
  controls.addButton(b=>{preview=b;b.setButtonText('Предпросмотр').onClick(async()=>{
   b.setDisabled(true).setButtonText('Готовим предпросмотр…');publish.setDisabled(true);
   const version=++this.previewVersion,current=()=>version===this.previewVersion;
   try{
    const selected=this.publishAttachments?this.assets:[];
    const large=selected.some(a=>!a.bytes);
    const early=large&&this.layoutPreview;
    if(early){
     const layout=await this.owner.api('preview',{...this.publicationPayload(),layout_only:true});
     if(!current())return;
     showPreview(layout);
    }
    if(large)b.setButtonText('Проверяем файлы на устройстве…');
    for(const a of selected){
     await this.owner.hashAsset(a,current);
     if(!current())return;
    }
    if(large&&this.payload.mode==='reference')b.setButtonText('Проверяем файлы на сервере…');
    const result=await this.owner.api('preview',this.publicationPayload());
    if(!current())return;
    for(const a of selected)this.owner.checkAsset(a);
    if(!early)showPreview(result);
    publish.setDisabled(false);
   }catch(e){if(current())new Notice((e as Error).message);}
   finally{if(current())resetPreview();}
  });});
  controls.addButton(b=>{publish=b;b.setButtonText(this.old?'Обновить публикацию':'Опубликовать').setCta().setDisabled(true).onClick(async()=>{
   saving=true;preview.setDisabled(true);b.setDisabled(true).setButtonText('Публикуется…');
   const version=this.previewVersion;
   try{
    const snapshot=this.publicationPayload(),selected=this.publishAttachments?this.assets:[];
    const checkFiles=()=>{
     try{for(const a of selected)this.owner.checkAsset(a);}
     catch(e){invalidate();throw e;}
    };
    checkFiles();
    if(snapshot.mode==='copy'&&selected.length){
     const {missing}=await this.owner.api('check',{hashes:selected.map(a=>a.hash)});
     for(const a of selected){
      if(version!==this.previewVersion)break;
      if(missing.includes(a.hash))await this.owner.upload(a,snapshot.workspace);
     }
     if(version!==this.previewVersion)throw Error('Повторите предпросмотр.');
     checkFiles();
    }
    const result=await this.owner.api('save',snapshot);this.old=result;
    this.owner.published(result.id);
    this.titleEl.setText('Страница опубликована');this.contentEl.empty();this.contentEl.scrollTop=0;
    this.contentEl.createEl('p',{text:'Публичная страница сохранена. Откройте её по ссылке:'});
    this.contentEl.createEl('a',{text:result.url,href:result.url,attr:{target:'_blank',rel:'noopener noreferrer'}});
    const done=new Setting(this.contentEl);done.addButton(c=>c.setButtonText('Скопировать ссылку').onClick(()=>void navigator.clipboard.writeText(result.url).catch(()=>new Notice(result.url))));
    done.addButton(c=>c.setButtonText('Закрыть').setCta().onClick(()=>this.close()));
    new Notice('Публичная страница сохранена');
   }catch(e){
    saving=false;resetPreview();
    b.setButtonText(this.old?'Обновить публикацию':'Опубликовать').setDisabled(version!==this.previewVersion);
    new Notice((e as Error).message);
   }
  });});
 }
 override onClose(){this.previewVersion++;this.contentEl.empty();}
}
