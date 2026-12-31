// Bounded, token-level alignment. indices are half-open [start,end).
// One number is one token. Physical page boundaries never become edit tokens.
const sentenceEnd=/[。！？!?….”」』]$/u;
function boundary(a,i) { return i===0 || sentenceEnd.test(a[i-1]); }
// When a numerical correction is immediately followed by a lost sentence,
// LCS may pair the *last* full stop with the one after the corrected number.
// Reassign only an identical, aligned punctuation token. This yields two
// independent review decisions without inventing or discarding any text.
function separateAdjacent(a,b,edits){
  const out=[],number=/^[0-9]+(?:\.[0-9]+)*%?$/;
  for(let n=0;n<edits.length;n++){
    const e=edits[n],{i,j,k,l}=e;
    const next=edits[n+1];
    const stop=a[j],left=j-i,right=l-k;
    if(!e.coarse && j<(next?.i??a.length) && l<(next?.k??b.length) &&
       stop===b[l] && /^[。！？!?]$/.test(stop) &&
       number.test(a[i]) && number.test(b[k]) && a[i]!==b[k]){
      if(right===1 && left>2 && a[i+1]===stop){
        out.push({i,j:i+1,k,l},{i:i+2,j:j+1,k:l+1,l:l+1});
        continue;
      }
      if(left===1 && right>2 && b[k+1]===stop){
        out.push({i,j,k,l:k+1},{i:j+1,j:j+1,k:k+2,l:l+1});
        continue;
      }
    }
    out.push(e);
  }
  return out;
}
function wholeSentence(a,b,prefix) {
  const delta=a.length-b.length;
  if(delta<=0) return null;
  let end=0;
  while(end<b.length && a[a.length-1-end]===b[b.length-1-end]) end++;
  let pos=-1;
  for(let i=b.length-end;i<=prefix;i++){
    if(boundary(a,i)&&boundary(a,i+delta)) {
      if(pos>=0) return null;
      pos=i;
    }
  }
  return pos>=0?pos:null;
}
function smallDiff(a,b,x,X,y,Y) {
  const m=X-x,n=Y-y,w=n+1;
  const lcs=new Uint32Array((m+1)*w);
  for(let i=m-1;i>=0;i--) for(let j=n-1;j>=0;j--){
    const t=i*w+j;
    lcs[t]=a[x+i]===b[y+j]?1+lcs[t+w+1]:Math.max(lcs[t+1],lcs[t+w]);
  }
  const edits=[];
  let i=0,j=0;
  while(i<m || j<n){
    if(i<m && j<n && a[x+i]===b[y+j]){ i++;j++;continue; }
    const u=i,v=j;
    while(i<m || j<n){
      if(i<m && j<n && a[x+i]===b[y+j]) break;
      if(j===n || (i<m && lcs[(i+1)*w+j]>=lcs[i*w+j+1])) i++; else j++;
    }
    edits.push({i:x+u,j:x+i,k:y+v,l:y+j});
  }
  return edits;
}
// Keep only windows that occur once in each document. Choose a pivot
// near the centre of both. Repeated headings alone cannot select a pivot.
function pivot(a,b,x,X,y,Y){
  const q=10;
  if(Math.min(X-x,Y-y)<q+2) return null;
  const stride=Math.max(1,Math.floor((X-x)/9500));
  const candidates=new Map();
  const key=(s,i)=>s.slice(i,i+q).join('\x01');
  for(let i=x;i<=X-q;i+=stride){
    const k=key(a,i);
    candidates.set(k,candidates.has(k)?null:{i,k:-1});
  }
  if(stride>1) for(let i=x;i<=X-q;i++){
    if((i-x)%stride===0) continue;
    const k=key(a,i);
    if(candidates.has(k)) candidates.set(k,null);
  }
  for(let k=y;k<=Y-q;k++){
    const v=candidates.get(key(b,k));
    if(v) v.k=v.k===-1?k:-2;
  }
  let best=null,score=Infinity;
  for(const v of candidates.values()) if(v && v.k>=0) {
    const r=(v.i-x)/(X-x),s=(v.k-y)/(Y-y);
    const d=Math.abs(r-s)+Math.abs(.5-r)+Math.abs(.5-s);
    if(d<score) {best=v; score=d;}
  }
  if(!best) return null;
  for(let i=0;i<q;i++) if(a[best.i+i]!==b[best.k+i]) return null;
  return {...best,q};
}
export function align(a,b) {
  let prefix=0;
  while(prefix<a.length && prefix<b.length && a[prefix]===b[prefix]) prefix++;
  if(prefix===a.length && prefix===b.length) return [];
  if(a.length!==b.length){
    const remove=a.length>b.length;
    const p=remove?wholeSentence(a,b,prefix):wholeSentence(b,a,prefix);
    if(p!==null) return [{i:p,j:p+Math.max(0,a.length-b.length),k:p,l:p+Math.max(0,b.length-a.length)}];
  }
  const edits=[];
  let cells=0;
  function split(x,X,y,Y,depth) {
    while(x<X && y<Y && a[x]===b[y]){x++;y++;}
    while(x<X && y<Y && a[X-1]===b[Y-1]){X--;Y--;}
    if(x===X && y===Y)return;
    if(x===X || y===Y) {edits.push({i:x,j:X,k:y,l:Y}); return;}
    const work=(X-x)*(Y-y);
    if(work<=850000 && cells+work<10000000){
      cells+=work;
      for(const edit of smallDiff(a,b,x,X,y,Y)) edits.push(edit);
      return;
    }
    const p=depth<15?pivot(a,b,x,X,y,Y):null;
    if(!p || edits.length>2500){ edits.push({i:x,j:X,k:y,l:Y,coarse:true}); return; }
    split(x,p.i,y,p.k,depth+1);
    split(p.i+p.q,X,p.k+p.q,Y,depth+1);
  }
  split(prefix,a.length,prefix,b.length,0);
  // Re-anchor an insertion/deletion at its unique sentence boundary only
  // if the shift preserves all neighbouring aligned tokens.
  for(let n=0;n<edits.length;n++){
    const e=edits[n],del=e.k===e.l;
    if(e.coarse || (!del && e.i!==e.j)) continue;
    const left=edits[n-1]?.j??0,right=edits[n+1]?.i??a.length;
    const source=del?a:b;
    const from=del?e.i:e.k,to=del?e.j:e.l;
    let min=0,max=0;
    while(e.i+min>left && source[from+min-1]===source[to+min-1])min--;
    while(e.j+max<right && source[from+max]===source[to+max])max++;
    const valid=[];
    for(let z=min;z<=max;z++) if(boundary(source,from+z)&&boundary(source,to+z)) valid.push(z);
    if(valid.length===1) for(const name of ['i','j','k','l']) e[name]+=valid[0];
  }
  return separateAdjacent(a,b,edits);
}
