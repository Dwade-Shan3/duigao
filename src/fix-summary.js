// Use only validated page numbers from the sanitized report. Do not include
// comments, filenames, manuscript text or rule values in this summary.
function summarizeFixes(entries) {
  const pages = new Set();
  let count = 0, missing = 0;
  for (const entry of entries) {
    if (entry.decision !== 'fix') continue;
    count++;
    const range = entry.anonymous;
    if (!Array.isArray(range) || range.length !== 2 ||
        !Number.isInteger(range[0]) || !Number.isInteger(range[1]) ||
        range[0] < 1 || range[1] > 360 || range[0] > range[1]) {
      missing++;
      continue;
    }
    for (let page = range[0]; page <= range[1]; page++) pages.add(page);
  }
  const ordered = [...pages].sort((a,b) => a-b);
  return '需要修改 ' + count + ' 项。'
    + (ordered.length ? 'B 稿第 ' + ordered.join('、') + ' 页。' : '')
    + (missing ? '另有 ' + missing + ' 项无页码。' : '');
}

// Keep long Word spans compact. Each paragraph number is local to one draft.
function summarizeWordFixes(entries,total) {
  const ranges=[];
  let count=0;
  for(const entry of entries){
    if(entry.decision!=='fix')continue;
    count++;
    const pair=entry.anonymousParagraphs;
    if(Array.isArray(pair)&&pair.length===2&&pair.every(Number.isSafeInteger)&&
       pair[0]>0&&pair[0]<=pair[1]&&pair[1]<=total)ranges.push([...pair]);
  }
  const merged=[];
  for(const pair of ranges.sort((a,b)=>a[0]-b[0])){
    const last=merged.at(-1);
    if(last&&pair[0]<=last[1]+1)last[1]=Math.max(last[1],pair[1]);
    else merged.push(pair);
  }
  const list=merged.map(([a,b])=>a===b?a:a+'–'+b).join('、');
  return '需要修改 '+count+' 项。'+(list?'B 稿第 '+list+' 段。':'')+
    (count>ranges.length?'另有 '+(count-ranges.length)+' 项无正文段号。':'');
}
