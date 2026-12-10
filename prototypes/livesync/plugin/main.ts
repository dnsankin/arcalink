import {installRetention} from './storage-retention';
import type {FilePath,FilePathWithPrefix} from '@vrtmrz/livesync-commonlib/compat/common/types';
import {eventHub, EVENT_ON_UNRESOLVED_ERROR} from './common/events';
import {LocalBackups} from './local-backups';
import {Shared2} from './shared2';
import {shared2Message} from './shared2-messages.mjs';
import {chunkFetchCounts} from '@vrtmrz/livesync-commonlib/compat/mock_and_interop/stores';
import {NotePublications} from './publication';
import {CompanionBridge} from './companion-bridge';
import {CompanionSync} from './companion-sync';
import {CompanionOwnership} from './companion-ownership';
import {CompanionActions} from './companion-actions';
import {MobileAssistant} from './mobile-assistant';
import {settingsState,settingsStateLabel,capabilityHint} from './settings-state.mjs';
import {createPendingDeletionRecovery} from './recovery.mjs';
import {UnifiedVault} from './unified-vault';
import {VaultControls} from './vault-controls';
import {FreeRelay} from './free-relay';
import {isFreeRelayConnection as isFreeRelay} from './free-relay-settings.mjs';
import LiveSync from './upstream-main';
import {openObsidianSettings} from './common/obsidianSettings';
import {VIEW_TYPE_LOG} from './modules/features/Log/LogPaneView';
import { Modal, Notice, requestUrl, PluginSettingTab, Setting, Platform, setTooltip, setIcon } from 'obsidian';
import {diagnosticMessage,parameterFailure} from './diagnostic.mjs';
import {createSyncFeedback,syncLampState,syncUserMessages,createSyncActivityTracker} from './sync-feedback.mjs';
import {requestPilot,responseData,responseError,connectionFailure} from './pilot-http.mjs';
import {Logger,LOG_LEVEL_INFO} from 'octagonal-wheels/common/logger';
import { createRecoveryLoop,nativeConnectionReachable,desktopNetworkSignature,withConnectionTimeout } from './recovery.mjs';
import { createStorageWarning } from './storage-warning.mjs';
import {migratePersonalFileLimit,personalUploadWarning} from './personal-file-limit.mjs';
import { upsertRemoteConfigurationInPlace } from '@vrtmrz/livesync-commonlib/remote-configurations';
import {CollaborativeNotes,reserved} from './collaboration';
import {TelegramInbox} from './telegram';
import {SharedFolders} from './folders';
import {Workspaces} from './workspaces';
import {pluginSyncSettings} from './plugin-sync.mjs';
import {pluginEnvironment} from './environment.mjs';
import {FolderPolicies} from './folder-policies';
import {renderFolderExclusions} from './folder-exclusions';
import {localizeMessage,messageLanguage,messageInEnglish,setMessageLanguageSource,observeLocalizedUI,setStartupNoticeGate} from './localized-obsidian';
import {createMobileSyncStatus} from './mobile-sync-status';
import {mobileSyncState} from './mobile-sync-state.mjs';
import {createStartupNoticeGate} from './startup-notices.mjs';
import {renderLanguageSetting} from './language-settings';
import {getStoragePathFromUXFileInfo} from '@vrtmrz/livesync-commonlib/compat/common/typeUtils';
import {DesktopControls} from './desktop';
import {brandLogo} from './brand-logo';
const BASE='https://arcalink.ru';
async function api(path:string, body?:any, token?:string) {
  const response=await requestUrl({url:BASE+path,method:body===undefined?'GET':'POST',
    headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    ...(body===undefined?{}:{body:JSON.stringify(body)}),throw:false});
  if(response.status>=400)throw Error(response.json?.message||response.json?.error||'ArcaLink request failed');
  return response.json;
}


export type { LiveSyncCore } from './upstream-main';
export default class ArcaLinkPilot extends LiveSync {
  syncDisplay={label:'',detail:''};
  localBackups=new LocalBackups(this);
  pilotRecovery: any;
  pilotStorageWarning: any;
  async loadPilotStorageStatus(){
    const s=this.core.services.setting.currentSettings();
    if(isFreeRelay(s)||!s.isConfigured||!navigator.onLine)return null;
    const r=await requestUrl({url:this.unifiedVault.base+'/storage-status',headers:{Authorization:'Basic '+btoa(s.couchDB_USER+':'+s.couchDB_PASSWORD)},throw:false});
    return r.status===200?{...r.json,key:s.couchDB_USER+':'+s.couchDB_DBNAME}:null;
  }
  collaboration!: CollaborativeNotes;
  folders=new SharedFolders(this);
  shared2=new Shared2(this);
  telegram=new TelegramInbox(this);
  desktop=new DesktopControls(this);
  publications=new NotePublications(this);
  openDesktopSettings(){this.pilotSettingsTab='desktop';openObsidianSettings(this.app,this.manifest.id);}
  openDesktopHotkeys(){openObsidianSettings(this.app,'hotkeys');}
  pilotSettingsTab=this.manifest.id==='arcalink-free-lab'?'vaults':'account';
  override renderPilotSettings=(el:HTMLElement)=>{new PilotTab(this).renderInto(el);};
  get pilotDirectory(){return this.app.vault.configDir+'/plugins/'+this.manifest.id;}
  workspaces=new Workspaces(this);
  freeRelay=new FreeRelay(this);
  unifiedVault=new UnifiedVault(this);
  folderPolicies=new FolderPolicies(this);
  arcalinkP2P:any;
  logReplicationPreflight(reason:string){Logger("Replication preflight: "+reason,LOG_LEVEL_INFO);}
  async prepareFreeRelaySettings(settings:any,signal:AbortSignal){if(!isFreeRelay(settings))return null;if(!await this.folderPolicies.beforeExchange())throw Error('Применяются общие исключения папок. Дождитесь завершения.');return this.freeRelay.prepare(settings,signal);}
  cloudFeatures:Promise<void>|null=null;
  sharedFeatures:Promise<void>|null=null;
  async initializeCloudFeatures(){
    if(pluginEnvironment(this.manifest).lab)return;
    void this.shared2.init();
    const free=isFreeRelay(this.core.services.setting.currentSettings());
    // Existing shared files still need their cached CRDT and read-only binding on Free.
    if(free&&!this.folders.records.length&&!await this.app.vault.adapter.exists(this.collaboration.registry))return;
    this.sharedFeatures??=(async()=>{
      await this.folders.init();
      this.app.workspace.onLayoutReady(()=>{void this.collaboration.init().catch(e=>new Notice(e.message));});
    })();
    await this.sharedFeatures;
    if(free)return;
    this.cloudFeatures??=Promise.resolve().then(()=>{this.app.workspace.onLayoutReady(()=>this.telegram.init());});
    await this.cloudFeatures;
  }
  async connectPilot(email:string,password:string){return this.workspaces.login(email,password);}
  mobileSyncStatus: any;
  mobileAssistant=new MobileAssistant(this);
  companionOwnership=new CompanionOwnership(this);
  companionActions=new CompanionActions(this);
  openMobileSyncSettings(tab='sync'){this.pilotSettingsTab=tab;openObsidianSettings(this.app,this.manifest.id);}
  pilotSyncFeedback: any;
  startupSyncNotices: any;
  async startupSyncNoticeState(){
    const services=this.core.services;
    const errors=(await services.appLifecycle.getUnresolvedMessages()).flat().filter(Boolean);
    const settings=services.setting.currentSettings(),free=isFreeRelay(settings);
    return {configured:settings.isConfigured,enabled:free?settings.P2P_AutoStart:settings.liveSync||settings.syncOnStart,
      paused:services.appLifecycle.isSuspended(),online:navigator.onLine,free,
      connected:!!this.arcalinkP2P?.transportLifecycle.isConnected,ready:services.appLifecycle.isReady(),
      status:String(services.replicator.replicationStatics.value.syncStatus||''),errors};
  }
  async syncDiagnostic(){
    const s=this.core.services.setting.currentSettings();
    if(isFreeRelay(s)||!s.isConfigured||!s.couchDB_USER.startsWith('pilot_'))return null;
    try{const r=await requestUrl({url:this.unifiedVault.base+'/storage-status',headers:{Authorization:'Basic '+btoa(s.couchDB_USER+':'+s.couchDB_PASSWORD)},throw:false});return diagnosticMessage(r.status,r.json);}catch{return null;}
  }
  // Upstream currently declares onload as void even though Obsidian supports an async hook.
  // eslint-disable-next-line @typescript-eslint/no-misused-promises -- Upstream still declares this supported Obsidian lifecycle hook as void.
  override async onload() {
    await this.localBackups.init();
    await this.companionOwnership.load({publish:false});
    try{await this.companionOwnership.publishStartupCapabilities();}catch{/* Best-effort publication. */}
    this.companionOwnership.attachBeforeStart();
    this.startupSyncNotices=createStartupNoticeGate({enabled:Platform.isMobileApp,
      readState:()=>this.startupSyncNoticeState(),translate:messageInEnglish,
      notify:(message:string)=>new Notice(message,10000)});
    setStartupNoticeGate(message=>this.startupSyncNotices.defer(message));
    this.register(()=>{setStartupNoticeGate();this.startupSyncNotices.dispose();});
    setMessageLanguageSource(()=>this.core?.services?.setting?.currentSettings()?.displayLanguage);
    this.register(()=>setMessageLanguageSource());
    try{this.folders.records=JSON.parse(await this.app.vault.adapter.read(this.folders.registry));}catch{/* No registry exists on a fresh install. */}
    super.onload();
    this.publications.init(localizeMessage);
    void this.mobileAssistant.init();
    this.register(()=>this.mobileAssistant.dispose());

    const openVaultControls=()=>{this.pilotSettingsTab='vaults';openObsidianSettings(this.app,this.manifest.id);};
    window.addEventListener('arcalink-open-vault-controls',openVaultControls);
    this.register(()=>window.removeEventListener('arcalink-open-vault-controls',openVaultControls));
    this.app.workspace.onLayoutReady(()=>{for(const type of ['p2p-server-status','p2p-replicator'])for(const leaf of this.app.workspace.getLeavesOfType(type))leaf.detach();});
    const services = this.core.services;
    this.folderPolicies.attach();
    this.pilotSyncFeedback=createSyncFeedback({diagnose:()=>this.syncDiagnostic(),notify:(message:string)=>{Logger(message,LOG_LEVEL_INFO);return new Notice(message,10000);}});
    services.appLifecycle.getUnresolvedMessages.addHandler(async()=>[...this.pilotSyncFeedback.messages,...this.folders.syncFeedback.messages,...(this.shared2.enabled&&this.shared2.warning?[shared2Message(this.shared2.warning)]:[])]);
    // Preparation succeeded. Clear only our previous diagnostic, never other
    // modules' unresolved errors, and hide its still-visible notification.
    services.replication.onBeforeReplicate.addHandler(async()=>{this.pilotSyncFeedback.clear();return true;},-10);
    (services.vault as any).allowLargePersonalUpload=async(path:string,size:number)=>{
      const settings=services.setting.currentSettings();
      const endpoint=this.unifiedVault.base.replace(/\/api$/, '/couchdb');
      if(isFreeRelay(settings)||settings.couchDB_URI?.replace(/\/$/,'')!==endpoint)return true;
      let quota;
      try{quota=await withConnectionTimeout(()=>this.loadPilotStorageStatus());}catch{/* Retry at the next file event or scan. */}
      const current=services.setting.currentSettings();
      if(current.couchDB_USER!==settings.couchDB_USER || current.couchDB_DBNAME!==settings.couchDB_DBNAME || current.couchDB_URI!==settings.couchDB_URI)return false;
      const warning=personalUploadWarning(path,size,quota,settings.couchDB_USER+':'+settings.couchDB_DBNAME);
      if(!warning)return true;
      this.pilotSyncFeedback.report(warning,true);
      return false;
    };
    services.appLifecycle.onSettingLoaded.addHandler(async()=>{
      await migratePersonalFileLimit(services.setting);
      if(pluginEnvironment(this.manifest).lab){try{await this.folderPolicies.assertLabVault();}catch{return false;}if(!services.setting.currentSettings().additionalSuffixOfDatabaseName)await services.setting.applyPartial({additionalSuffixOfDatabaseName:'arcalink-folders-lab'},true);}
      await services.setting.applyPartial(pluginSyncSettings(services.setting.currentSettings().syncInternalFiles,this.app.vault.configDir,this.manifest.id));
      return true;
    },-20);
    services.appLifecycle.onSettingLoaded.addHandler(()=>this.workspaces.pauseUnfinishedMerge());
    // The initial scan finishes before upstream starts watching files. Catch
    // edits made in that gap after the priority-0 watcher has been registered.
    services.appLifecycle.onFirstInitialise.addHandler(async()=>{
      await services.vault.scanVault(false,false,true);
      return true;
    },500);
    installRetention(this,isFreeRelay);
    this.pilotStorageWarning=createStorageWarning({load:()=>this.loadPilotStorageStatus(),notify:(message:string)=>{new Notice(message,15000);}});
    services.appLifecycle.onLoaded.addHandler(async()=>{void this.pilotStorageWarning.tick();return true;},600);
    this.app.workspace.onLayoutReady(()=>{void this.pilotStorageWarning.tick();this.registerInterval(window.setInterval(()=>void this.pilotStorageWarning.tick(),5*60*1000));});
    const companionBridge=new CompanionBridge(this);
    this.register(()=>companionBridge.dispose());
    this.register(()=>this.companionActions.dispose());
    this.app.workspace.onLayoutReady(()=>{void this.companionActions.tick();this.registerInterval(window.setInterval(()=>void this.companionActions.tick(),5000));});
    if(Platform.isAndroidApp){
      const companionSync=new CompanionSync(this);
      this.register(()=>companionSync.dispose());
      const tick=()=>{if(!this.companionOwnership.blocksOrdinary)void companionSync.tick();};
      this.app.workspace.onLayoutReady(()=>{tick();this.registerInterval(window.setInterval(tick,5000));});
      this.registerDomEvent(document,'visibilitychange',()=>{if(!document.hidden)tick();});
    }
    this.app.workspace.onLayoutReady(()=>{void companionBridge.tick();this.registerInterval(window.setInterval(()=>void companionBridge.tick(),15000));
      void this.mobileAssistant.poll().catch(()=>{});this.registerInterval(window.setInterval(()=>void this.mobileAssistant.poll().catch(()=>{}),30000));});
    this.mobileSyncStatus=Platform.isMobileApp?createMobileSyncStatus(this):null;
    this.register(()=>this.mobileSyncStatus?.dispose());
    const lamp=this.addStatusBarItem();
    lamp.addClass('arcalink-sync-lamp');
    lamp.setText('●');
    lamp.setAttribute('role','button');
    lamp.tabIndex=0;
    const openPilotSettings=()=>openObsidianSettings(this.app,this.manifest.id);
    this.registerDomEvent(lamp,'click',openPilotSettings);
    this.registerDomEvent(lamp,'keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openPilotSettings();}});
    const syncActivity=createSyncActivityTracker();
    let lampBusy=false,lastMessage='',lastTooltip='';
    const showStatus=(kind:string,label:string,lines:string[]=[])=>{
      lamp.dataset.state=kind;
      const title=localizeMessage(label);
      if(title!==lastTooltip){setTooltip(lamp,title,{placement:'top'});lastTooltip=title;}
      this.syncDisplay={label:title,detail:lines.filter(Boolean).join('\n')};
    };
    showStatus('idle','Синхронизация запускается');
    // Conflict lookup can read the active note's database. Progress still updates every second.
    let diagnosticRevision=0, displayedRevision=-1, diagnosticKey='', checkedAt=0;
    let diagnosticMessages:string[]=[];
    const invalidateDiagnostics=()=>{diagnosticRevision++;};
    eventHub.onEvent(EVENT_ON_UNRESOLVED_ERROR,invalidateDiagnostics);
    this.register(()=>eventHub.off(EVENT_ON_UNRESOLVED_ERROR,invalidateDiagnostics));
    this.registerEvent(this.app.workspace.on('file-open',invalidateDiagnostics));
    const refreshLamp=async()=>{
      if(lampBusy)return;lampBusy=true;
      try {
        const maintenance=this.folderPolicies.maintenance;
        const maintenanceFailed=!services.appLifecycle.isReady()&&!!this.folderPolicies.error;
        if(maintenance||maintenanceFailed){
          const reason=this.folderPolicies.maintenanceError;
          const snapshot={maintenance,maintenanceFailed,errors:maintenanceFailed?
            [this.folderPolicies.error+(reason?' ('+reason+')':'')]:[]};
          const view=mobileSyncState(snapshot);
          this.mobileSyncStatus?.update(snapshot);
          const progress=maintenance?.done!=null?maintenance.done.toLocaleString():'';
          showStatus(view.kind,view.label,[progress,...snapshot.errors.map(localizeMessage)]);
          return;
        }
        const sharedErrors=this.shared2.errorMessages;
        const key=JSON.stringify([this.app.workspace.getActiveFile()?.path,this.pilotSyncFeedback.messages,
          this.folders.syncFeedback.messages,this.shared2.warning,this.shared2.enabled]);
        if(displayedRevision!==diagnosticRevision||key!==diagnosticKey||Date.now()-checkedAt>=30000){
          const revision=diagnosticRevision;
          diagnosticMessages=(await services.appLifecycle.getUnresolvedMessages()).flat().filter(Boolean).map(String);
          displayedRevision=revision;diagnosticKey=key;checkedAt=Date.now();
          if(revision!==diagnosticRevision)return;
        }
        const errors=[...diagnosticMessages,...sharedErrors];
        const state=services.replicator.replicationStatics.value;
        const status=String(state.syncStatus||'');
        const sharedEntries=[...this.shared2.entries.values()];
        const sharedProgress=sharedEntries.find(entry=>entry.state?.state==='syncing'&&entry.state.phase)?.state;
        const sharedBacklog=sharedEntries.reduce((sum,entry)=>{
          const queue=entry.controller.displayBacklog;
          return {outgoing:sum.outgoing+queue.outgoing,incoming:sum.incoming+queue.incoming};
        },{outgoing:0,incoming:0});
        const sharedActive=!!sharedProgress||!!sharedBacklog.incoming||!!sharedBacklog.outgoing;
        const sharedBlocked=this.shared2.hasBlockingError;
        const sharedReady=!sharedBlocked&&sharedEntries.some(entry=>entry.controller.ready&&entry.state?.state!=='error');
        const sharedStage=sharedProgress?({baseline:'Сверка исходных файлов',local:'Проверка локальных файлов',connection:'Подключение',exchange:'Загрузка в локальную базу',application:'Применение файлов',verification:'Проверка и догрузка изменений',remote:'Проверка серверных версий'} as Record<string,string>)[sharedProgress.phase]:'';
        const sharedCount=sharedProgress?.total?' '+sharedProgress.done+' / '+sharedProgress.total:'';
        const sharedDetail=sharedStage?localizeMessage(sharedStage)+sharedCount+(sharedProgress.path?'\n'+sharedProgress.path:''):'';
        const sharedQueue=sharedEntries.length?[localizeMessage('Ожидают отправки: события')+': '+sharedBacklog.outgoing,
          localizeMessage('Ожидают применения: записи базы')+': '+sharedBacklog.incoming].join(' · '):'';
        const sharedMetrics=sharedEntries.filter(entry=>entry.metrics).map(entry=>{const m=entry.metrics;return [entry.mount,localizeMessage('Обработано тел ответов за сеанс: декодированные байты')+': '+m.bytes,localizeMessage('Средняя скорость обработки за сеанс: байт/с')+': '+(m.bytesPerSecond===null?localizeMessage('Ожидание'):Math.round(m.bytesPerSecond)),localizeMessage('Подтверждено применений файлов за сеанс')+': '+m.applied,localizeMessage('Последнее продвижение за сеанс')+': '+(m.lastProgress===null?localizeMessage('Ожидание'):new Date(m.lastProgress).toLocaleTimeString())].join(' · ');});
        const activity=syncActivity({sent:state.sent,arrived:state.arrived,counts:[services.replication.databaseQueueCount.value,services.replication.storageApplyingCount.value,services.replication.replicationResultCount.value,chunkFetchCounts.value.initial,this.folders.transferCount,this.shared2.activity]});
        const editor=this.app.workspace.containerEl.querySelector('.livesync-status');
        const log=editor?.querySelector('.livesync-status-logmessage')?.textContent?.trim();
        if(log)lastMessage=log;
        // Missing editor status is not evidence of a disconnected replicator.
        const summary=editor?.querySelector('.livesync-status-statusline')?.textContent?.trim()||'';
        const offline=!navigator.onLine;
        const settings=services.setting.currentSettings();
        if(isFreeRelay(settings)){
          const connected=this.arcalinkP2P?.transportLifecycle.isConnected,peers=this.arcalinkP2P?.peerDirectory.getPeers()||[];
          const personal=localizeMessage(offline?'Free: нет интернета':!connected?'Free: нет подключения':!peers.length?'Free: ожидаем второе устройство':activity?'Синхронизация выполняется':'Free: второе устройство подключено; состояние передачи — в панели устройств');
          const kind=offline?'offline':sharedBlocked?'error':sharedActive?'active':sharedReady||connected&&peers.length?(activity?'active':'ready'):sharedErrors.length?'error':connected?'idle':'offline';
          this.mobileSyncStatus?.update({kind,free:true,sharedActive,sharedReady,offline,configured:settings.isConfigured,connected:!!connected,peers:peers.length,paused:services.appLifecycle.isSuspended(),errors:syncUserMessages(errors,this.folders.syncFeedback.messages)});
          const label=kind==='error'?'Ошибка синхронизации':kind==='active'?(sharedActive?'Обмен общей папки':'Синхронизация выполняется'):
            kind==='ready'?'Синхронизация подключена':personal;
          const personalDetail=sharedEntries.length?localizeMessage('Личное хранилище')+' · '+personal:localizeMessage(label)!==personal?personal:'';
          showStatus(kind,label,[personalDetail,sharedDetail,sharedQueue,...sharedErrors.map(message=>localizeMessage(message)),...sharedMetrics]);
          return;
        }
        const paused=services.appLifecycle.isSuspended(),automaticOff=settings.isConfigured&&!settings.liveSync;
        const kind=sharedBlocked?'error':syncLampState({errors,status,offline,paused,automaticOff,active:activity,sharedActive,sharedReady});
        this.mobileSyncStatus?.update({kind,status,offline,configured:settings.isConfigured,ready:services.appLifecycle.isReady(),paused,automaticOff,sharedActive,sharedReady,sent:state.sent,arrived:state.arrived,errors:syncUserMessages(errors,this.folders.syncFeedback.messages)});
        const label=kind==='idle'&&paused?'Синхронизация приостановлена':kind==='idle'&&automaticOff?'Автоматическая синхронизация выключена':{error:'Ошибка синхронизации',offline:offline?'Нет подключения к интернету':'Нет соединения для синхронизации',ready:'Синхронизация подключена',active:'Синхронизация выполняется',idle:'Синхронизация ожидает'}[kind];
        showStatus(kind,label,[localizeMessage('Передано за сеанс: записи базы')+': ↑ '+state.sent+' ↓ '+state.arrived,
          localizeMessage(summary),sharedDetail,sharedQueue,...sharedMetrics,...syncUserMessages([...errors,lastMessage].filter(Boolean),this.folders.syncFeedback.messages).map(localizeMessage)]);
      } catch {this.mobileSyncStatus?.update({ready:false,configured:true});showStatus('idle','Синхронизация запускается');}
      finally {lampBusy=false;}
    };
    this.app.workspace.onLayoutReady(()=>{void refreshLamp();this.registerInterval(window.setInterval(()=>void refreshLamp(),1000));});

    (services.API as any).pilotFailureMessage=async()=>await this.syncDiagnostic()||parameterFailure;
    (services.API as any).pilotReportParameterFailure=(message:string,prominent:boolean)=>this.pilotSyncFeedback.report(message,prominent);
    // Report before the engine's unattended recovery handler stops the chain.
    services.replication.onReplicationFailed.addHandler(async()=>{await this.pilotSyncFeedback.failed();return true;},-10);
    services.vault.isTargetFile.addHandler(async file=>{await this.folders.loadRegistry();return !reserved(getStoragePathFromUXFileInfo(file))&&!this.folders.contains(getStoragePathFromUXFileInfo(file));},0);
    this.collaboration=new CollaborativeNotes(this);
    services.replication.onBeforeReplicate.addHandler(async()=>pluginEnvironment(this.manifest).lab||isFreeRelay(services.setting.currentSettings())?true:this.folders.refreshBeforeSync(),0);
    services.appLifecycle.onLoaded.addHandler(async()=>{await this.initializeCloudFeatures();return true;},500);
    this.pilotRecovery = createRecoveryLoop({
      eligible: () => {
        const s = services.setting.currentSettings();
        return !this.companionOwnership.blocksOrdinary && !isFreeRelay(s) && s.isConfigured && s.liveSync && services.appLifecycle.isReady()
          && !services.appLifecycle.isSuspended() && services.API.isOnline;
      },
      reachable: async () => {
        const s = services.setting.currentSettings();
        return nativeConnectionReachable(services.API.nativeFetch.bind(services.API),s.couchDB_URI.replace(/\/$/, '') + '/' + encodeURIComponent(s.couchDB_DBNAME),{
          Authorization:'Basic '+btoa(unescape(encodeURIComponent(s.couchDB_USER+':'+s.couchDB_PASSWORD)))
        });
      },
      resume: () => services.control.applySettings(),
      start: () => services.replication.startContinuous({ trigger: 'resume', interaction: { kind: 'forbidden' } }),
    });
    const recoverLiveSync = () => {
      if (!navigator.onLine) this.pilotRecovery.markUnavailable();
      else void this.pilotRecovery.tick();
    };
    this.registerDomEvent(window, 'offline', () => this.pilotRecovery.markUnavailable());
    this.registerDomEvent(window, 'online', recoverLiveSync);
    this.registerDomEvent(window, 'focus', recoverLiveSync);
    this.registerDomEvent(document, 'visibilitychange', () => {
      if (document.visibilityState === 'visible') recoverLiveSync();
    });
    const readInterfaces = () => desktopNetworkSignature((window as any).require);
    let interfaces = Platform.isMobileApp ? undefined : readInterfaces();
    if (!navigator.onLine) this.pilotRecovery.markUnavailable();
    this.registerInterval(window.setInterval(() => {
      if (!Platform.isMobileApp) {
        const current = readInterfaces();
        if (interfaces !== undefined && current !== undefined && current !== interfaces) {
          this.pilotRecovery.markUnavailable();
          window.dispatchEvent(new Event('arcalink-network-changed'));
        }
        interfaces = current;
      }
      recoverLiveSync();
    }, 15000));
    this.addCommand({ id: 'pilot-recovery-status', name: 'Синхронизация: состояние восстановления', callback: () => {
      new Notice(JSON.stringify(this.pilotRecovery.status));
    }});
    const recoverDeletions=createPendingDeletionRecovery({
      eligible:()=>services.appLifecycle.isReady()&&!services.appLifecycle.isSuspended()&&!this.companionOwnership.blocksOrdinary,
      current:()=>services.database.localDatabase,
      files:()=>this.app.vault.getFiles().filter(file=>!this.folders.record(file.path)).map(file=>file.path),
      metadata:async(path:string)=>await services.vault.isTargetFile(path)?services.database.localDatabase.getDBEntryMeta(path as FilePathWithPrefix,{},true):null,
      apply:(path:string)=>this.core.serviceModules.fileHandler.dbToStorage(path as FilePathWithPrefix,path as FilePath,false),
      report:(error:any)=>Logger('Не удалось применить ожидающие удаления: '+String(error),LOG_LEVEL_INFO),
    });
    services.appLifecycle.onLoaded.addHandler(async()=>{void recoverDeletions();return true;},700);
    this.registerInterval(window.setInterval(()=>void recoverDeletions(),60000));
    const reconcileVault=()=>{if(!this.companionOwnership.blocksOrdinary)void this.unifiedVault.poll();};
    services.appLifecycle.onLoaded.addHandler(async()=>{reconcileVault();return true;},650);
    this.registerInterval(window.setInterval(reconcileVault,60000));
    window.addEventListener('online',reconcileVault);this.register(()=>window.removeEventListener('online',reconcileVault));
    const renewFree=()=>{if(!this.companionOwnership.blocksOrdinary)void this.freeRelay.renew().catch(()=>{});};
    this.registerInterval(window.setInterval(renewFree,15000));
    for(const name of ['online','focus','pageshow','arcalink-free-signal-change']){window.addEventListener(name,renewFree);this.register(()=>window.removeEventListener(name,renewFree));}
    document.addEventListener('visibilitychange',renewFree);this.register(()=>document.removeEventListener('visibilitychange',renewFree));
    await this.desktop.init();
  }
  override onunload() {
    this.companionOwnership.dispose();
    this.desktop.dispose();
    this.pilotSyncFeedback?.clear();
    this.telegram.dispose();
    void this.shared2.dispose().catch(()=>{});
    this.folders.dispose();
    this.workspaces.dispose();
    this.collaboration?.dispose();
    this.pilotRecovery?.dispose();
    this.pilotStorageWarning?.dispose();
    super.onunload();
  }
}

class PilotTab extends PluginSettingTab {
  pilot:ArcaLinkPilot;
  constructor(pilot:ArcaLinkPilot){super(pilot.app,pilot);this.pilot=pilot;}
  override display(){this.renderInto(this.containerEl);}
  renderInto(el:HTMLElement){
    (el as any).__arcalinkModeCleanup?.();
    let updateSectionStates=()=>{};
    let accountStatus:any=null,signedIn=!!this.pilot.workspaces.pending;
    const initialMode=this.pilot.core.services.setting.currentSettings()?.remoteType;
    let stopLocalization=()=>{};
    const networkListeners=new AbortController();
    const cleanup=()=>{window.clearInterval(modeTimer);stopLocalization();networkListeners.abort();};
    const modeTimer=window.setInterval(()=>{if(!el.isConnected){cleanup();return;}if(this.pilot.core.services.setting.currentSettings()?.remoteType!==initialMode){this.renderInto(el);return;}updateSectionStates();},1000);
    (el as any).__arcalinkModeCleanup=cleanup;this.pilot.register(cleanup);
    if(this.pilot.pilotSettingsTab==='free')this.pilot.pilotSettingsTab='vaults';
    el.empty();
    const heading=new Setting(el).setName('').setHeading();
    heading.settingEl.addClass('arcalink-settings-heading');
    const brand=heading.nameEl.createEl('a',{cls:'arcalink-brand-link',href:BASE,attr:{target:'_blank',rel:'noopener noreferrer','aria-label':'ArcaLink — перейти на сайт'}});
    brand.createEl('img',{attr:{src:brandLogo,alt:'',width:'36',height:'36'}});
    brand.createSpan({text:'ArcaLink'});setTooltip(brand,'Открыть сайт ArcaLink',{placement:'top'});
    const headerStatus=el.createDiv({cls:'arcalink-settings-sync-status'});
    const statusLabel=headerStatus.createEl('strong');
    const statusDetail=headerStatus.createDiv({cls:'arcalink-settings-sync-detail'});
    const updateHeaderStatus=()=>{
      const {label,detail}=this.pilot.syncDisplay;
      const title=label||localizeMessage('Синхронизация запускается');
      if(statusLabel.textContent!==title)statusLabel.setText(title);
      if(statusDetail.textContent!==detail)statusDetail.setText(detail);
      statusDetail.hidden=!detail;
    };
    renderLanguageSetting(el,this.pilot.core.services.setting,()=>this.renderInto(el));
    el.createEl('p',{text:'Синхронизация заметок между устройствами. На всех устройствах используйте один аккаунт. Не включайте одновременно другие плагины синхронизации.'});
    const tabs=[
      {id:'account',label:'Аккаунт',icon:'user-round'},
      {id:'vaults',label:'Хранилища',icon:'database'},
      {id:'sync',label:'Синхронизация',icon:'refresh-cw'},
      {id:'sharing',label:'Совместная работа',icon:'users-round'},
      {id:'telegram',label:'Telegram',icon:'send'},
      {id:'publications',label:'Публикации',icon:'globe'},
      {id:'assistant',label:'Мобильный помощник',icon:'smartphone'},
      {id:'desktop',label:'Трей и горячие клавиши',icon:'keyboard'},
      {id:'backups',label:'Резервные копии',icon:'archive-restore'},
      {id:'help',label:'Краткая инструкция',icon:'book-open'},
      {id:'changes',label:'История изменений',icon:'history'}
    ];
    const navigation=el.createDiv({cls:'arcalink-settings-tabs'});
    navigation.setAttribute('role','tablist');navigation.setAttribute('aria-label','Разделы настроек ArcaLink');
    const panels:Record<string,HTMLElement>={},buttons:HTMLButtonElement[]=[];
    let loadPublications:(()=>Promise<void>)|undefined;
    const select=(id:string)=>{
      this.pilot.pilotSettingsTab=id;
      tabs.forEach((tab,index)=>{const active=tab.id===id;buttons[index].setAttribute('aria-selected',String(active));buttons[index].tabIndex=active?0:-1;panels[tab.id].hidden=!active;});
      if(id==='publications')void loadPublications?.();
    };
    tabs.forEach((tab,index)=>{
      const button=navigation.createEl('button',{cls:'arcalink-settings-tab',attr:{type:'button',role:'tab',id:'arcalink-tab-'+tab.id,'aria-controls':'arcalink-panel-'+tab.id,'aria-label':tab.label}});
      button.hidden=pluginEnvironment(this.pilot.manifest).lab&&['sharing','telegram'].includes(tab.id)||this.pilot.manifest.id==='arcalink-free-lab'&&!['account','vaults','sync','sharing','telegram','desktop','help'].includes(tab.id);
      const icon=button.createSpan({cls:'arcalink-settings-tab-icon'});icon.setAttribute('aria-hidden','true');setIcon(icon,tab.icon);
      setTooltip(button,tab.label,{placement:'top'});
      const panel=el.createDiv({cls:'arcalink-settings-panel',attr:{role:'tabpanel',id:'arcalink-panel-'+tab.id,'aria-labelledby':button.id}});
      panels[tab.id]=panel;buttons.push(button);
      button.addEventListener('click',()=>select(tab.id));
      button.addEventListener('keydown',event=>{
        const visible=tabs.map((_,i)=>i).filter(i=>!buttons[i].hidden),position=visible.indexOf(index);
        const next=event.key==='ArrowRight'?visible[(position+1)%visible.length]:event.key==='ArrowLeft'?visible[(position+visible.length-1)%visible.length]:event.key==='Home'?visible[0]:event.key==='End'?visible[visible.length-1]:-1;
        if(next<0)return;event.preventDefault();select(tabs[next].id);buttons[next].focus();
      });
    });
    select(tabs.some((tab,index)=>tab.id===this.pilot.pilotSettingsTab&&!buttons[index].hidden)?this.pilot.pilotSettingsTab:'account');
    const settings=this.pilot.core.services.setting.currentSettings(),pending=this.pilot.workspaces.pending;
    const tariffGate=(control:HTMLElement,capability:string)=>{
      const gate=document.createElement('fieldset');gate.className='arcalink-tariff-gate';gate.setAttribute('data-arcalink-capability',capability);
      control.replaceWith(gate);gate.append(control);
      for(const event of ['click','keydown'])gate.addEventListener(event,e=>{if(gate.disabled){e.preventDefault();e.stopImmediatePropagation();}},true);
      return gate;
    };
    const hints:Record<string,HTMLElement>={};
    for(const id of ['sharing','telegram'])hints[id]=panels[id].createEl('p',{cls:'arcalink-tariff-hint',text:capabilityHint(id==='sharing'?'collaboration':'cloud')});
    updateSectionStates=()=>{
      updateHeaderStatus();
      const current=this.pilot.core.services.setting.currentSettings();
      const state=settingsState({settings:current,policy:this.pilot.unifiedVault.state,account:accountStatus,signedIn,telegram:this.pilot.telegram.configured,desktop:this.pilot.desktop.settings,shared:!!(this.pilot.collaboration.records.length||this.pilot.folders.records.length),publications:this.pilot.publications.hasActivePublications,backups:this.pilot.localBackups.enabled});
      tabs.forEach((tab,index)=>{
        const value=state.sections[tab.id]||'unconfigured',button=buttons[index];
        if(button.getAttribute('data-state')!==value){
          button.setAttribute('data-state',value);
          const label=localizeMessage(tab.label)+(settingsStateLabel(value)?' — '+localizeMessage(settingsStateLabel(value)):'');
          button.setAttribute('aria-label',label);setTooltip(button,label,{placement:'top'});
        }
      });
      for(const id of ['sharing','telegram'])hints[id].hidden=state.sections[id]!=='unavailable';
      el.querySelectorAll<HTMLElement>('[data-arcalink-capability]').forEach(control=>{
        const unavailable=state.capabilities[control.getAttribute('data-arcalink-capability')!]===false;
        control.classList.toggle('arcalink-setting-unavailable',unavailable);
        if(control instanceof HTMLFieldSetElement)control.disabled=unavailable;
      });
    };

    const linked=new Setting(panels.vaults).setName('Хранилище').setDesc('Хранилище не подключено. Для скачивания заметок выберите то же серверное хранилище, что и на первом устройстве.');
    const storage=new Setting(panels.vaults).setName('Место в хранилище').setDesc('Данные пока не загружены');
    const meter=panels.vaults.createEl('progress',{cls:'arcalink-storage-meter'});meter.max=100;meter.value=0;meter.setAttribute('aria-label','Заполнение хранилища');meter.hidden=true;storage.settingEl.setAttribute('data-arcalink-capability','cloud');
    const encryption=new Setting(panels.vaults).setName('Шифрование личных заметок').setDesc(isFreeRelay(settings)?'Настройка шифрования сохранена. Изменить её можно после подключения облачного хранилища.':settings.encrypt?'Включено. Смена режима переносит заметки в новое серверное хранилище.':'Выключено. Сервер может читать личные заметки. Смена режима переносит данные в новое хранилище.').addToggle(t=>t.setValue(!!settings.encrypt).setDisabled(!settings.isConfigured).onChange(value=>{t.setValue(!!settings.encrypt);this.pilot.workspaces.encryptionDialog(value);}));
    tariffGate(encryption.controlEl,'cloud');encryption.settingEl.setAttribute('data-arcalink-capability','cloud');
    this.pilot.unifiedVault.render(panels.vaults);
    const catalog=panels.vaults.createDiv();
    const loadCatalog=()=>{catalog.empty();if(isFreeRelay(settings))return;else if(settings.isConfigured||pending)void this.pilot.workspaces.renderCatalog(catalog);else catalog.createEl('p',{text:'Сначала войдите в аккаунт на вкладке «Аккаунт». Затем выберите серверное хранилище и нажмите «Подключить».'});};
    new Setting(panels.vaults).setName('Серверные хранилища').setDesc('Выберите серверное хранилище и подтвердите действие кнопкой «Подключить». Создание хранилища не меняет текущее подключение.').addButton(b=>{b.setButtonText('Обновить список').setDisabled(!settings.isConfigured&&!pending).onClick(loadCatalog);tariffGate(b.buttonEl,'cloud');}).settingEl.setAttribute('data-arcalink-capability','cloud');
    panels.vaults.append(catalog);tariffGate(catalog,'cloud');loadCatalog();
    panels.account.createEl('a',{text:'Регистрация и скачивание',href:BASE+'/register'});
    this.pilot.workspaces.renderRecovery(panels.vaults);
    this.pilot.folders.render(panels.sharing,button=>tariffGate(button,'collaboration'));
    if(isFreeRelay(settings))new VaultControls(this.pilot).render(panels.vaults);
    this.pilot.desktop.render(panels.desktop);
    this.pilot.mobileAssistant.render(panels.assistant);
    this.pilot.publications.rememberPublications([]);
    loadPublications=this.pilot.publications.render(panels.publications);
    void loadPublications();
    const telegramControls=panels.telegram.createDiv();tariffGate(telegramControls,'cloud');
    this.pilot.telegram.render(telegramControls);
    const telegramSection=panels.telegram.querySelector('details');if(telegramSection)telegramSection.open=true;
    const account=new Setting(panels.account).setName('Аккаунт').setDesc(settings.isConfigured?'Проверяем вход в аккаунт…':pending?'Вход выполнен: '+pending.email:'Вход не выполнен');
    const subscription=new Setting(panels.account).setName('Подписка').setDesc('Данные пока не загружены');
    let email=pending?.email||'',authenticatedEmail=email,password='',emailEdited=false;
    let emailInput:any;
    let accountBusy=false,recheckAccount=false,retryAccount:any,retryStorage:any;
    const refreshAccount=async()=>{
      if(accountBusy)return;accountBusy=true;retryAccount?.setDisabled(true);retryStorage?.setDisabled(true);
      try{
      const settings=this.pilot.core.services.setting.currentSettings();
      const sessionPath=this.pilot.pilotDirectory+'/pilot-session.json';
      let saved:any={};
      try{if(await this.pilot.app.vault.adapter.exists(sessionPath)){saved=JSON.parse(await this.pilot.app.vault.adapter.read(sessionPath));authenticatedEmail=pending?.email||(typeof saved.email==='string'?saved.email:'');if(!emailEdited){email=authenticatedEmail;emailInput?.setValue(email);}}}catch{/* A damaged optional session is handled as signed out. */}
      if(isFreeRelay(settings)){const session=await this.pilot.freeRelay.session();signedIn=!!session;account.setDesc(session?'Вход выполнен: '+session.email:'Войдите в настройках хранилища');subscription.setDesc('Free: ретрансляция без облачной копии');storage.setDesc('Файлы хранятся только на устройствах');linked.setDesc('Оба устройства должны быть открыты');return;}
      if(!settings.isConfigured){subscription.setDesc(pending?'Подключите хранилище для просмотра подписки':'Войдите в аккаунт для просмотра подписки');storage.setDesc('Подключите хранилище для просмотра свободного места');return;}
      const describeConnection=(title:string)=>linked.setDesc('Локальное хранилище «'+this.pilot.app.vault.getName()+'» подключено к серверному «'+title+'». Для обмена заметками на всех устройствах выберите одно и то же серверное хранилище.');
      if(saved.workspaceTitle)describeConnection(saved.workspaceTitle);
      else linked.setDesc('Подключение сохранено. Проверяем название серверного хранилища…');
      account.setDesc('Проверяем вход в аккаунт…');meter.hidden=true;
      const headers={Authorization:'Basic '+btoa(settings.couchDB_USER+':'+settings.couchDB_PASSWORD)};
      const outcomes=await Promise.allSettled([
        withConnectionTimeout(()=>requestPilot(requestUrl,{url:this.pilot.unifiedVault.base+'/account-status',headers,throw:false})),
        withConnectionTimeout(()=>requestPilot(requestUrl,{url:this.pilot.unifiedVault.base+'/storage-status',headers:{...headers,'X-ArcaLink-Storage':'2'},throw:false})),
        withConnectionTimeout(()=>this.pilot.workspaces.api('list'))
      ]);
      if(!el.isConnected)return;
      const catalog=outcomes[2];
      const selected=catalog.status==='fulfilled'?catalog.value?.workspaces?.find((w:any)=>w.database===settings.couchDB_DBNAME):null;
      if(selected)describeConnection(selected.title);
      else if(!saved.workspaceTitle)linked.setDesc('Подключение сохранено, но название сервера проверить не удалось. На вкладке «Хранилища» проверьте, что выбран тот же сервер, что и на первом устройстве.');
      const me=outcomes[0];
      if(me.status==='fulfilled'&&me.value.status===200&&responseData(me.value)){const user=responseData(me.value);accountStatus=user;signedIn=true;authenticatedEmail=user.email||authenticatedEmail;if(!emailEdited){email=authenticatedEmail;emailInput?.setValue(email);}account.setDesc('Вход выполнен: '+authenticatedEmail);
        const plans:any={free:'Free',begin:'Begin',solo:'Pro',team:'Pro',personal_cloud:'Pro',pro:'Pro'};const states:any={active:'активна',grace:'льготный период',past_due:'ожидается оплата',suspended:'приостановлена',canceled:'отменена',cancelled:'отменена'};
        subscription.setDesc('Тариф: '+localizeMessage(plans[user.plan]||user.plan||'не указан')+'. Статус: '+localizeMessage(states[user.billing_status]||'не определён')+'.');
      }else{const reason=me.status==='fulfilled'?responseError(me.value):connectionFailure(me.reason);account.setDesc('Не удалось проверить вход'+(authenticatedEmail?': '+authenticatedEmail:'')+'. '+reason);subscription.setDesc('Не удалось загрузить подписку. Повторите проверку позже.');}
      const space=outcomes[1];
      if(space.status==='fulfilled'&&space.value.status===200&&responseData(space.value)){const {used_bytes:used,limit_bytes:limit}=responseData(space.value);if(Number.isFinite(used)&&used>=0&&limit===0){storage.setDesc('Free не хранит файлы на сервере. Облачная синхронизация отключена. Срок хранения прежней копии указан в настройках хранилища. Для облачной синхронизации продлите Begin или Pro.');meter.hidden=true;}else if(Number.isFinite(used)&&used>=0&&Number.isFinite(limit)&&limit>0){const size=(n:number)=>(n/1024/1024).toLocaleString(messageLanguage()==='ru'?'ru-RU':'en-US',{maximumFractionDigits:1})+' '+localizeMessage('МБ');
        const parts=responseData(space.value).breakdown;
        const summary='Занято '+size(used)+' из '+size(limit)+'. Свободно '+size(Math.max(0,limit-used))+'.';
        if(parts && ['personal','shared','publications','uploads','retained'].every(k=>Number.isSafeInteger(parts[k])&&parts[k]>=0)){
          const ru=messageLanguage()==='ru';
          const labels=ru?['Личные файлы','Общие папки и заметки','Публикации','Загрузки и резервы']:['Personal files','Shared folders and notes','Publications','Uploads and reservations'];
          const details=[parts.personal,parts.shared,parts.publications,parts.uploads].map((value,i)=>labels[i]+' '+size(value));
          const history=ru?'Удалённые файлы вне квоты (30 дней)':'Deleted files outside quota (30 days)';
          storage.setDesc([localizeMessage(summary),...details,history+' '+size(parts.retained)].join(' · '));
        }else storage.setDesc(summary);
        meter.value=Math.min(100,used/limit*100);meter.hidden=false;meter.setAttribute('aria-valuetext',Math.round(used/limit*100)+'% занято');}else storage.setDesc('Сервер вернул некорректные данные о хранилище');}
      else storage.setDesc('Не удалось загрузить данные о свободном месте.');
      }finally{
        updateSectionStates();accountBusy=false;retryAccount?.setDisabled(false);retryStorage?.setDisabled(false);
        if(recheckAccount&&!networkListeners.signal.aborted&&el.isConnected){recheckAccount=false;void refreshAccount();}
      }
    };
    new Setting(panels.account).setName('Проверка аккаунта').setDesc('Повторить загрузку статуса входа и подписки.').addButton(b=>{retryAccount=b;b.setButtonText('Повторить проверку').onClick(refreshAccount);});
    new Setting(panels.vaults).setName('Проверка хранилища').setDesc('Обновить сведения о подключении и свободном месте.').addButton(b=>{retryStorage=b;b.setButtonText('Обновить данные').onClick(refreshAccount);tariffGate(b.buttonEl,'cloud');}).settingEl.setAttribute('data-arcalink-capability','cloud');
    const recheckConnection=()=>{
      if(!el.isConnected||!navigator.onLine)return;
      if(accountBusy)recheckAccount=true;
      else void refreshAccount();
    };
    for(const event of ['online','arcalink-network-changed'])window.addEventListener(event,recheckConnection,{signal:networkListeners.signal});
    void refreshAccount();
    new Setting(panels.account).setName('Электронная почта').addText(t=>{emailInput=t;t.setPlaceholder('Почта аккаунта').setValue(email).onChange(v=>{emailEdited=true;email=v.trim().toLowerCase();});});
    new Setting(panels.account).setName('Пароль').addText(t=>{t.inputEl.type='password';t.onChange(v=>password=v);});
    new Setting(panels.account).setName('Вход в ArcaLink').setDesc('Вход не подключает хранилище. Выберите его на вкладке «Хранилища» и нажмите «Подключить». Если вход уже выполнен, пароль можно не вводить.')
      .addButton(b=>b.setButtonText('Войти').setCta().onClick(async()=>{
        b.setDisabled(true);try{await this.pilot.connectPilot(email,password);password='';new Notice('Вход выполнен: '+email+'. Для подключения выберите хранилище на вкладке «Хранилища».');this.renderInto(el);}
        catch(e:any){new Notice(e.message||'Не удалось войти в аккаунт');}finally{b.setDisabled(false);}
      }));
    new Setting(panels.account).setName('Восстановление пароля').setDesc('Получите код на почту и задайте новый пароль на сайте ArcaLink. Затем войдите здесь с новым паролем.').addButton(b=>b.setButtonText('Восстановить пароль').onClick(()=>window.open(BASE+'/recovery','_blank','noopener,noreferrer')));
    new Setting(panels.help).setName('Краткая инструкция').setHeading();
    const steps=panels.help.createEl('ol');
    for(const text of [
      'На вкладке «Аккаунт» войдите в ArcaLink. Если аккаунта ещё нет, откройте «Регистрация и скачивание». Забыли пароль — нажмите «Восстановить пароль».',
      'На вкладке «Хранилища» выберите серверное хранилище и нажмите «Подключить». Создать новое можно отдельно: создание не меняет текущее подключение.',
      'При подключении или смене серверного хранилища локальные и серверные заметки объединяются. Прочитайте предупреждение и подтвердите слияние. Перед первым подключением сохраните резервную копию важных заметок.',
      'На втором устройстве войдите в тот же аккаунт и подключите то же серверное хранилище. Дождитесь завершения слияния и загрузки заметок.',
      'На вкладке «Синхронизация» включите автоматическую синхронизацию. При необходимости включите «Синхронизировать плагины» на каждом устройстве; новые плагины активируйте вручную, после обновления их файлов перезапустите Obsidian.',
      'Лампочка внизу показывает состояние синхронизации. Наведите мышь, чтобы прочитать сообщения; нажмите, чтобы открыть настройки. Подробный журнал доступен через «Синхронизация» → «Показать лог».',
      'Режим шифрования, свободное место и управление серверными хранилищами находятся во «Хранилищах». Общие папки и управление доступом — в «Совместной работе», бот — в «Telegram». Обновления устанавливаются через каталог плагинов Obsidian.'
    ])steps.createEl('li',{text});
    void this.pilot.localBackups.render(panels.backups);
    new Setting(panels.changes).setName('История изменений').setHeading();
    panels.changes.createEl('p',{text:'Установлена версия '+this.pilot.manifest.version+'. Здесь перечислены последние изменения плагина ArcaLink.'});
    for(const [version,items] of [
      ['1.0.0',['Первый публичный выпуск ArcaLink Sync для каталога сообщества Obsidian.','Синхронизация личных хранилищ между устройствами, общие папки, совместное редактирование и получение заметок из Telegram.']]
    ] as [string,string[]][]){new Setting(panels.changes).setName('Версия '+version).setHeading();const list=panels.changes.createEl('ul');for(const text of items)list.createEl('li',{text});}
    new Setting(panels.sync).setName('Автоматическая синхронизация').setDesc('Синхронизировать заметки при изменениях и запуске приложения.').addToggle(t=>t.setValue(!!settings.liveSync).onChange(async value=>{
      try{if(value&&(this.pilot.workspaces.busy||await this.pilot.workspaces.pendingMerge())){new Notice('Сначала завершите слияние хранилищ');this.renderInto(el);return;}await this.pilot.core.services.setting.applyPartial({liveSync:value,syncOnSave:value,syncOnStart:value} as any,true);await this.pilot.core.services.control.applySettings();}
      catch{new Notice('Не удалось изменить режим синхронизации. Проверьте подключение и повторите попытку.');this.renderInto(el);}
    }));
    if(Platform.isAndroidApp){
      const local=this.pilot.core.services.setting;
      const key='arcalink-android-background-sync';
      const allowed=local.getSmallConfig(key)==='allowed';
      new Setting(panels.sync).setName('Фоновый режим на Android')
        .setDesc(allowed?'Плагину разрешено продолжать обмен после сворачивания Obsidian. Android может остановить приложение.':
          'Разрешите плагину продолжать обмен после сворачивания Obsidian. Разрешение действует только в этом хранилище на этом устройстве.')
        .addButton(button=>button.setButtonText(allowed?'Отключить':'Разрешить работу в фоне').onClick(()=>{
          if(allowed){local.deleteSmallConfig(key);this.renderInto(el);return;}
          const consent=new Modal(this.pilot.app);
          consent.titleEl.setText(localizeMessage('Разрешить работу в фоне'));
          consent.contentEl.createEl('p',{text:localizeMessage('Плагин сможет продолжать автоматическую синхронизацию, пока Obsidian работает в фоне. Это может расходовать заряд и мобильный трафик.')});
          consent.contentEl.createEl('p',{text:localizeMessage('В настройках Android откройте «Приложения → Obsidian → Батарея» и разрешите работу в фоне. Если Android остановит Obsidian, обмен продолжится после открытия приложения.')});
          new Setting(consent.contentEl).addButton(confirm=>confirm.setCta().setButtonText(localizeMessage('Разрешить')).onClick(()=>{
            local.setSmallConfig(key,'allowed');
            consent.close();this.renderInto(el);
          }));
          consent.open();
        }));
    }
    const fileSizeLimit=settings.syncMaxSizeInMB;
    new Setting(panels.sync).setName('Размер синхронизируемого файла').setDesc(
      Number.isFinite(fileSizeLimit)&&fileSizeLimit>0
        ? 'До '+fileSizeLimit+' МиБ на один файл. Более крупные файлы не синхронизируются. Этот предел действует на данном устройстве отдельно от общей квоты хранилища. Для общих папок и Telegram действуют отдельные ограничения.'
        : fileSizeLimit===0
          ? 'Ограничение размера одного файла в плагине отключено. Общая квота хранилища и отдельные ограничения общих папок и Telegram сохраняются. Возможность передачи крупных файлов зависит от устройства и подключения.'
          : 'Не удалось определить ограничение размера файла. Общая квота хранилища и отдельные ограничения общих папок и Telegram сохраняются.');
    renderFolderExclusions(panels.sync,this.pilot);
    new Setting(panels.sync).setName('Синхронизировать плагины').setDesc('Передавать файлы и настройки сторонних плагинов между устройствами. Включите на каждом устройстве. Настройки подключения и служебные файлы ArcaLink не передаются. Новые плагины включайте вручную; после обновления файлов перезапустите Obsidian.').addToggle(t=>t.setValue(!!settings.syncInternalFiles).onChange(async value=>{
      t.setDisabled(true);
      try{
        if(value&&(this.pilot.workspaces.busy||await this.pilot.workspaces.pendingMerge()))throw Error('Сначала завершите слияние хранилищ');
        await this.pilot.core.services.setting.applyPartial(pluginSyncSettings(value,this.pilot.app.vault.configDir,this.pilot.manifest.id),true);
        if(this.pilot.core.services.appLifecycle.isReady())await this.pilot.core.services.control.applySettings();
      }catch(e:any){new Notice(e.message==='Сначала завершите слияние хранилищ'?e.message:'Не удалось изменить синхронизацию плагинов. Повторите попытку.');this.renderInto(el);}
      finally{t.setDisabled(false);}
    }));
    new Setting(panels.vaults).setName('Предупреждение о заполнении').setDesc('Автоматическое уведомление при заполнении 95% квоты аккаунта. Проверка при запуске и каждые 5 минут.').settingEl.setAttribute('data-arcalink-capability','cloud');
    new Setting(panels.sync).setName('Журнал синхронизации').addButton(b=>b.setButtonText('Показать лог').onClick(async()=>{
      (this.pilot.app as typeof this.pilot.app & {setting:{close():void}}).setting.close();
      await this.pilot.core.services.API.showWindow(VIEW_TYPE_LOG);
    }));
    const diagnostic=new Setting(panels.sync).setName('Диагностика подключения').setDesc('Проверить доступ к серверу и свободное место.').addButton(b=>b.setButtonText('Проверить подключение').onClick(async()=>{
      const settings=this.pilot.core.services.setting.currentSettings();
      if(!settings.isConfigured){new Notice('Сначала войдите в аккаунт ArcaLink.');return;}
      b.setDisabled(true);try{const r=await requestUrl({url:this.pilot.unifiedVault.base+'/storage-status',headers:{Authorization:'Basic '+btoa(settings.couchDB_USER+':'+settings.couchDB_PASSWORD)},throw:false});const error=diagnosticMessage(r.status,r.json);new Notice(error||(r.status===200?'Подключение к серверу работает.':'Сервер временно недоступен. Повторите попытку позже.'));}catch{new Notice('Не удалось связаться с сервером. Проверьте подключение к интернету.');}finally{b.setDisabled(false);}
    }));
    tariffGate(diagnostic.controlEl,'cloud');diagnostic.settingEl.setAttribute('data-arcalink-capability','cloud');
    updateSectionStates();
    stopLocalization=observeLocalizedUI(el);
  }
}
