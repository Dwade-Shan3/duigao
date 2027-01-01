// This companion shares the DOM helpers in app.mjs. Only plain extracted
// text goes into the preview. Word layout, fields and links are never run.
const partLabels={header:'页眉',footer:'页脚',footnote:'脚注',endnote:'尾注',comment:'批注'};
function cellLabel(cell){
  return cell?'表 '+cell.table+' · 第 '+cell.row+' 行第 '+cell.column+' 列':'';
}
function wordPreview(host,side,loc){
  const doc=sources[side].data,rows=doc.paragraphs,total=rows.length;
  const pane=el('section','pdfpane wordpane'),nav=el('div','pdfnav'),toolbar=el('div','pager');
  const name=el('b','',labels[side]+' · Word'),surface=el('div','word-view');
  pane.append(nav,surface);nav.append(name,toolbar);host.append(pane);
  if(loc?.part){
    const extra=doc.extras[loc.extra-1];
    toolbar.append(el('span','',partLabels[loc.part]));
    surface.append(el('div','word-caption','补查隐名词 · '+partLabels[loc.part]),el('p','quote',extra.text));
    return;
  }
  if(!total){
    surface.append(el('p','dim','未提取到 Word 正文，请在原件中检查图片、文本框或其他内容。'));
    return;
  }
  let current=loc?.paragraph??1;
  const label=labels[side];
  const prev=control(label+'上一段','square',()=>go(current-1),'left',true);
  const next=control(label+'下一段','square',()=>go(current+1),'right',true);
  const jump=el('input','jump');
  jump.type='text';jump.inputMode='numeric';jump.maxLength=6;
  jump.setAttribute('aria-label',label+'段号');jump.title='输入段号，按回车跳转';
  jump.onchange=()=>go(Number(jump.value));
  jump.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();jump.blur();}};
  const pageTotal=el('span','','/ '+total+' 段');
  const zoom=control('放大'+label,'square',()=>{
    const m=modal(label+'　Word 第 '+current+' 段','large');
    const large=el('div','word-view enlarged');
    m.append(large);paintRows(large,5);
  },'max',true);
  toolbar.append(prev,jump,pageTotal,next,zoom);
  if(loc)toolbar.append(control('回到'+label+'定位段','square',()=>go(loc.paragraph),'flip',true));
  function paragraphBlock(row,grid=false){
      const num=row.paragraph;
      const active=loc&&num>=loc.paragraph&&num<=loc.end;
      const block=el('div','word-row'+(active?loc.empty?' adjacent':' match':''));
      const caption='第 '+num+' 段'+(!grid&&row.cell?'　'+cellLabel(row.cell):'');
      const content=el('p','quote');
      block.append(el('div','word-caption',caption),content);
      if(num===current)block.setAttribute('aria-current','true');
      if(active&&!loc.empty&&loc.begin!=null){
        const from=num===loc.paragraph?loc.begin:0,to=num===loc.end?loc.finish:row.text.length;
        content.append(row.text.slice(0,from),el('mark','',row.text.slice(from,to)),row.text.slice(to));
      }else content.textContent=row.text;
      return block;
  }
  function paintRows(host,radius){
    host.replaceChildren();
    const cell=rows[current-1].cell,grid=cell&&doc.grids.get(cell.table);
    if(grid){
      const table=el('table','word-grid');
      table.append(el('caption','word-caption',cellLabel(cell)));
      const body=el('tbody');
      for(let r=Math.max(1,cell.row-radius);r<=Math.min(grid.rows,cell.row+radius);r++){
        const tr=el('tr');
        for(let c=0;c<grid.columns;c++){
          const item=rows[grid.start+(r-1)*grid.columns+c];
          const td=el('td');
          td.append(paragraphBlock(item,true));tr.append(td);
        }
        body.append(tr);
      }
      table.append(body);host.append(table);
    }else{
      for(const row of rows.slice(Math.max(0,current-radius-1),current+radius))host.append(paragraphBlock(row));
    }
    // Move only the inner scroll area. Jumping the entire page on narrow
    // screens would hide the comparison or the review controls.
    const target=host.querySelector('[aria-current] mark')||host.querySelector('[aria-current]');
    const rect=target.getBoundingClientRect(),box=host.getBoundingClientRect();
    host.scrollTop+=rect.top-box.top-Math.max(0,(box.height-rect.height)/2);
  }
  function go(n){
    if(Number.isInteger(n)&&n>=1&&n<=total)current=n;
    else toast('请输入 1 至 '+total+' 之间的段号。');
    jump.value=current;prev.disabled=current===1;next.disabled=current===total;
    name.textContent=label+' · '+(loc&&current!==loc.paragraph?'浏览中':'Word');
    paintRows(surface,2);
  }
  go(current);
}
