// Rank review items, never hide the rest. Digit-free edits such as "ms → s"
// are only tagged if a quantity is adjacent in the same context.
const digit=/[0-9０-９]/u;
const cmp=/^[<>≤≥≠=＋+−﹣\-±≈≦≧＜＞～~×÷]/u;
const units=/^(?:毫秒|微秒|纳秒|分钟|小时|天|周|年|秒|分|公斤|千克|毫克|微克|吨|克|千米|公里|厘米|毫米|微米|米|万元|亿元|千元|元|万|亿|美元|人民币|千瓦时|升|毫升|人次|人|次|个|组|件|台|度|页|条|套|项|户|名|例|倍|份|分贝|百分点|百分比|%|％|‰|℃|°[CF]?|℉|μ[ms]|µ[ms]|[KMGT]iB(?:\/s)?|[kKMGTP]?[bB](?:it)?(?:ps|\/s)?|[kmμn]?s|[GMk]?Hz|[cdkmun]?m(?:m|[²³])?|[kmu]?g|[μmk]?l|[kMG]?W[h]?|mAh|fps|dpi|dB[m]?|min|h|mg|V|mV|kPa|Pa)(?![A-Za-z])/u;
const compactPart=t=>String(t||'').replace(/\s+/gu,'');
function nextTo(value,location) {
  if(!location)return;
  const before=compactPart(location.before).slice(-20);
  const after=compactPart(location.after).slice(0,20);
  const change=compactPart(value).slice(0,30);
  if(!change)return;
  if(cmp.test(change) && (digit.test(after[0]||'') || digit.test(before.at(-1)||'')))return 'symbol';
  if(digit.test(before.at(-1)||'')&&units.test(change+after))return 'unit';
  // The shared prefix of two multicharacter units may be matched by the diff.
  const prefix=before.match(/[0-9０-９]([^0-9０-９，。！？,.\s]{1,2})$/u)?.[1];
  if(prefix){
    const match=(prefix+change+after).match(units)?.[0];
    if(match&&match.length>prefix.length)return 'unit';
  }
}
export function dataCue(previous,current,left,right){
  if(digit.test(previous)||digit.test(current))return 'number';
  return nextTo(previous,left)||nextTo(current,right);
}

// Limit each side to the current sentence. Never split the highlighted span.
// When no words remain on one side of a deletion, show nearby lines instead.
export function sentenceContext(location,value) {
  const before=location?.before||'', after=location?.after||'';
  if(!value)return {before,after};
  const prefix=before.split(/[。！？!?；;]|[.]\s+(?=[A-Z])/u).at(-1);
  const suffix=after.match(/^.*?(?:[。！？!?；;]|[.](?=\s+[A-Z])|$)/u)?.[0]||'';
  return {before:prefix,after:/[。！？!?；;]$/u.test(value)?'':suffix};
}
