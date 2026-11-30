// A planner grant permits task operations within Markdown notes. Validate the
// proposed change against its original text before the codec checks that same
// base against the target revision.
const fail = () => Object.assign(Error('action-planner-change-invalid'), {code:'action-planner-change-invalid'});
const limit = 4 * 1024 * 1024;
const lines = text => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
const task = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\][ \t]+)([^\r\n]*)(\r?\n?)$/;
const marker = (text, symbol) => text.replace(new RegExp('(^|[ \\t])' + symbol + '[ \\t]+\\d{4}-\\d{2}-\\d{2}(?=\\s|$)','g'), '');
const summaryLine = /^- [^\r\n]+ — \[\[[^\r\n]+\]\] <!-- planner:[0-9a-f]{64} -->\r?\n$/;

function validEdit(before,after,change) {
  const a=lines(before), b=lines(after);
  if(a.length!==b.length)return false;
  const content=line=>line.replace(/\r?\n$/,'');
  let changed=0, fence=null, front=a.length>0&&content(a[0])==='---'&&a.slice(1).some(line=>['---','...'].includes(content(line)));
  for(let i=0;i<a.length;i++){
    const stripped=a[i].trim();
    if(front){if(i>0&&['---','...'].includes(content(a[i])))front=false;if(a[i]!==b[i])return false;continue;}
    const boundary=/^(`{3,}|~{3,})/.exec(stripped);
    if(boundary){if(!fence)fence=boundary[1];else if(stripped.startsWith(fence)&&stripped.replaceAll(fence[0],'')==='')fence=null;if(a[i]!==b[i])return false;continue;}
    if(a[i]===b[i])continue;
    const old=task.exec(a[i]), next=task.exec(b[i]);
    if(fence||++changed>1||!old||!next||old[4].includes('🔁')||old[1]!==next[1]||old[3]!==next[3]||old[5]!==next[5])return false;
    const symbol=change==='schedule'?'⏳':'✅';
    if(marker(old[4],symbol)!==marker(next[4],symbol))return false;
    if(change==='schedule' ? old[2]!==' '||next[2]!==' ' : (old[2]===' ')===(next[2]===' '))return false;
  }
  return changed===1;
}

function validRemoval(before,after) {
  const old=lines(before), kept=lines(after);
  let i=0,j=0,removed=0;
  while(i<old.length){
    if(j<kept.length&&old[i]===kept[j]){i++;j++;continue;}
    const parent=task.exec(old[i]);
    if(!parent||parent[2]===' ')return false;
    const indent=line=>line.match(/^[ \t]*/)[0].replaceAll('\t','    ').length;
    const depth=indent(old[i++]);removed++;
    while(i<old.length && old[i]!==kept[j] && (!old[i].trim()||indent(old[i])>depth)){
      if(/^\s*(?:[-*+]|\d+[.)])\s+\[(?![xX]\])[^\]]*\]/.test(old[i]))return false;
      i++;
    }
  }
  return removed>0&&j===kept.length;
}

function validSummary(before,after) {
  const heading=/^## Готово за \d{4}-\d{2}-\d{2}\r?\n$/;
  if(after.startsWith(before)){
    const added=lines(after.slice(before.length).replace(/^\r?\n/,''));
    if(/(?:^|\n)## Готово за \d{4}-\d{2}-\d{2}$/.test(before)&&/^\r?\n/.test(after.slice(before.length))&&added.length&&added.every(line=>summaryLine.test(line)))return true;
    if(added.length>=2&&heading.test(added[0])&&added.slice(1).every(line=>summaryLine.test(line)))return true;
  }
  const old=lines(before), next=lines(after), extra=next.length-old.length;
  if(extra<1)return false;
  for(let i=0;i<old.length;i++){
    if(next[i]!==old[i])return false;
    if(heading.test(old[i])&&next.slice(i+1,i+1+extra).every(line=>summaryLine.test(line))&&next.slice(i+1+extra).join('')===old.slice(i+1).join(''))return true;
  }
  return false;
}

export async function plannerResult(intent,payload,hash) {
  if(!(payload instanceof Uint8Array)||payload.length<4||payload.length>2*limit+4)throw fail();
  const length=new DataView(payload.buffer,payload.byteOffset,4).getUint32(0);
  if(length>limit||length>payload.length-4||payload.length-4-length>limit)throw fail();
  const original=payload.subarray(4,4+length), result=payload.subarray(4+length);
  if(await hash(original)!==intent.baseHash)throw fail();
  const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  const before=decoder.decode(original), after=decoder.decode(result);
  if(after.includes('\0'))throw fail();
  let valid=false;
  switch(intent.change){
    case 'add': valid=after.startsWith(before)&&/^(?:\r?\n)?- \[ \] [^\r\n]+\r?\n$/.test(after.slice(before.length));break;
    case 'complete': case 'schedule': valid=validEdit(before,after,intent.change);break;
    case 'summary': valid=validSummary(before,after);break;
    case 'archive-copy': valid=/^Архив задач\/\d{4}-\d\d\.md$/.test(intent.path)&&after.startsWith(before)&&/^(?:\r?\n)?Из \[\[[^\r\n]+\]\]\r?\n\s*(?:[-*+]|\d+[.)])\s+\[[xX]\]/.test(after.slice(before.length));break;
    case 'archive-remove': valid=validRemoval(before,after);break;
  }
  if(!valid)throw fail();
  return result;
}
