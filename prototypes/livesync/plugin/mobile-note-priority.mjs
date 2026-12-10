// Copy a pinned revision through the existing CouchDB connection. The normal
// replicator still owns its checkpoint and will skip revisions already present.
export async function pushActiveNote(local, remote, id, current) {
  const note = await local.get(id, {revs:true, conflicts:true});
  if (note.type !== 'plain' || note.deleted || note._conflicts?.length ||
      !note.path?.toLowerCase().endsWith('.md') || note.size > 256 * 1024 ||
      !Array.isArray(note.children) || note.children.length > 128 || !current()) return;
  const head = await remote.get(id, {conflicts:true});
  if (head.deleted || head._conflicts?.length) return;
  if (head._rev === note._rev) return true;
  const history = note._revisions;
  if (!history?.ids.some((hash, index) => (history.start - index) + '-' + hash === head._rev)) return;

  const keys = [...new Set(note.children)];
  if (keys.some(key => !key.startsWith('h:')) || !current()) return;
  const rows = keys.length ? (await local.allDocs({keys})).rows : [];
  if (rows.some(row => !row.value || row.value.deleted) || !current()) return;
  const missing = rows.length ? await remote.revsDiff(Object.fromEntries(
    rows.map(row => [row.id, [row.value.rev]]))) : {};
  const chunks = [];
  let bytes = 0;
  for (const row of rows) {
    if (!missing[row.id]) continue;
    if (!current()) return;
    const chunk = await local.get(row.id, {rev:row.value.rev, revs:true});
    if (chunk.type !== 'leaf' || typeof chunk.data !== 'string') return;
    bytes += chunk.data.length;
    if (bytes > 512 * 1024) return;
    chunks.push(chunk);
  }
  if (!current()) return;
  if (chunks.length) {
    const result = await remote.bulkDocs(chunks, {new_edits:false});
    if (result.some(row => row.error)) return;
  }
  const latest = await local.get(id, {conflicts:true});
  if (latest._rev !== note._rev || latest._conflicts?.length || !current()) return;
  const check = await remote.get(id, {conflicts:true});
  if (check._rev !== head._rev || check._conflicts?.length || !current()) return;
  const result = await remote.bulkDocs([note], {new_edits:false});
  return !result.some(row => row.error);
}

export function watchMobileNote(owner, local, remote, signal) {
  const services = owner.env.services;
  let timer;
  let confirmed;
  const current = () => !signal.aborted && !owner.continuousStopRequested && !owner.remoteLocked &&
    !services.appLifecycle.isSuspended() && services.appLifecycle.isReady();
  async function check() {
    try {
      const path = services.vault.getActiveFilePath();
      if (path?.toLowerCase().endsWith('.md') && current() && owner.maxPushSeq > owner.lastSyncPushSeq) {
        const id = await services.path.path2id(path);
        const database = services.database.localDatabaseDirect;
        const rev = (await local.get(id))._rev;
        const stillActive = () => current() && services.vault.getActiveFilePath() === path &&
          services.database.localDatabaseDirect === database;
        if ((confirmed?.id !== id || confirmed.rev !== rev) && stillActive() &&
            await database.isTargetFile(path) && await pushActiveNote(local, remote, id, stillActive)) {
          confirmed = {id, rev};
        }
      }
    } catch {
      // Missing, offline or unsupported documents stay in normal replication.
    } finally {
      if (!signal.aborted) timer = setTimeout(check, 60000);
    }
  }
  timer = setTimeout(check, 15000);
  signal.addEventListener('abort', () => clearTimeout(timer), {once:true});
}
