import {createNewVaultSettings as upstreamSettings} from '@vrtmrz/livesync-commonlib/settings';

export const personalFileLimitMiB = 2048;
export function createNewVaultSettings(){
  return {...upstreamSettings(), syncMaxSizeInMB:personalFileLimitMiB};
}

export async function migratePersonalFileLimit(setting){
  const key = 'arcalink-personal-file-limit-v2';
  if(setting.getSmallConfig(key))return;
  const limit = setting.currentSettings().syncMaxSizeInMB;
  if(limit === 50 || limit === 300){
    await setting.applyPartial({syncMaxSizeInMB:personalFileLimitMiB},true);
  }
  setting.setSmallConfig(key,'done');
}

export function personalUploadWarning(path,size,quota,key){
  if(!quota || quota.key!==key || !Number.isSafeInteger(quota.limit_bytes) || quota.limit_bytes<0 ||
    !Number.isSafeInteger(quota.used_bytes) || quota.used_bytes<0){
    return 'Файл '+path+' ожидает проверки свободного места в облаке.';
  }
  if(size>quota.limit_bytes-quota.used_bytes){
    return 'Недостаточно места в облаке для файла '+path+' ('+Math.ceil(size/1048576)+' МиБ).';
  }
  return '';
}
