import test from 'node:test';
import assert from 'node:assert/strict';
import {pushActiveNote, watchMobileNote} from '../plugin/mobile-note-priority.mjs';

function fixture() {
  const note = {_id:'note.md', path:'Note.md', type:'plain', size:10, _rev:'2-b',
    _revisions:{start:2,ids:['b','a']}, children:['h:1','h:2']};
  const head = {_rev:'1-a'};
  const writes = [];
  const local = {
    get:async id => id === note._id ? {...note} : {_id:id,type:'leaf',data:'text'},
    allDocs:async ({keys}) => ({rows:keys.map(id => ({id,value:{rev:'1-c'}}))})
  };
  const remote = {
    get:async () => ({...head}),
    revsDiff:async () => ({'h:2':{missing:['1-c']}}),
    bulkDocs:async (docs,options) => {
      assert.equal(options.new_edits,false);
      writes.push(docs.map(doc=>doc._id));
      return [];
    }
  };
  return {local,remote,note,head,writes,run:()=>pushActiveNote(local,remote,note._id,()=>true)};
}

test('sends missing chunks before their pinned Markdown revision', async () => {
  const f = fixture();
  assert.equal(await f.run(),true);
  assert.deepEqual(f.writes,[['h:2'],['note.md']]);
});
test('skips conflicts, unrelated revisions, deletions and oversized notes', async () => {
  for (const patch of [{_rev:'1-z'},{_conflicts:['2-z']},{deleted:true}]) {
    const f = fixture();
    Object.assign(f.head,patch);
    await f.run();
    assert.deepEqual(f.writes,[]);
  }
  for (const patch of [{size:300000},{_conflicts:['2-z']},{deleted:true},{path:'file.mp4'}]) {
    const f = fixture();
    Object.assign(f.note,patch);
    await f.run();
    assert.deepEqual(f.writes,[]);
  }
});
test('remote changes, cancellation and failed chunks prevent metadata writes', async () => {
  for (const failure of ['race','stop','denied','edited']) {
    const f = fixture();
    let active = true;
    f.remote.bulkDocs = async docs => {
      assert.equal(docs[0].type,'leaf');
      if (failure === 'race') f.head._rev = '2-z';
      if (failure === 'stop') active = false;
      if (failure === 'edited') f.note._rev = '3-z';
      return failure === 'denied' ? [{error:'forbidden'}] : [];
    };
    assert.equal(await pushActiveNote(f.local,f.remote,f.note._id,()=>active),undefined);
  }
});
test('stopping live sync cancels the pending priority check', t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const controller = new AbortController();
  let checks = 0;
  const services = {vault:{getActiveFilePath(){ checks++; }}};
  watchMobileNote({env:{services}}, {}, {}, controller.signal);
  controller.abort();
  t.mock.timers.tick(60000);
  assert.equal(checks,0);
});

test('live mobile watcher prioritises eligible edits and suppresses repeat sends', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const f = fixture();
  const controller = new AbortController();
  let eligible = false;
  const services = {
    appLifecycle:{isReady:()=>true, isSuspended:()=>false},
    vault:{getActiveFilePath:()=>f.note.path},
    path:{path2id:async ()=>f.note._id},
    database:{localDatabaseDirect:{isTargetFile:async ()=>eligible}}
  };
  const owner = {env:{services}, maxPushSeq:500, lastSyncPushSeq:10};
  watchMobileNote(owner, f.local, f.remote, controller.signal);
  async function advance(ms) {
    t.mock.timers.tick(ms);
    await new Promise(resolve=>setImmediate(resolve));
  }
  await advance(15000);
  assert.deepEqual(f.writes,[]);
  eligible = true;
  await advance(60000);
  assert.deepEqual(f.writes,[['h:2'],['note.md']]);
  await advance(60000);
  assert.equal(f.writes.length,2);
  controller.abort();
});
