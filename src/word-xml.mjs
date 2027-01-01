// WordprocessingML is read as events. We never render XML or follow relationships.
const wordNS=new Set(['http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main']);
const coreNS=new Set(['http://schemas.openxmlformats.org/package/2006/metadata/core-properties',
  'http://purl.oclc.org/ooxml/package/metadata/core-properties']);
const dcNS='http://purl.org/dc/elements/1.1/';
const mcNS='http://schemas.openxmlformats.org/markup-compatibility/2006';

export class WordError extends Error {}
function invalidXml(){throw new WordError('Word 文档结构异常，请用 Word 或 WPS 重新另存为 .docx。');}
function wordAttr(tag,name){
  return Object.values(tag.attributes).find(a=>a.local===name&&wordNS.has(a.uri))?.value;
}

// Handler return value false skips a whole subtree, including its close event.
function walkXml(parser,xml,{open,text,close}){
  if(!xml||/<!DOCTYPE|<!ENTITY/iu.test(xml))invalidXml();
  const p=parser(true,{xmlns:true,position:false,strictEntities:true,maxTagDepth:128});
  const stack=[];
  let skipped=0,roots=0;
  p.onerror=invalidXml;
  p.ondoctype=invalidXml;
  p.onsgmldeclaration=invalidXml;
  p.onopentag=tag=>{
    if(skipped){skipped++;return;}
    if(!stack.length&&++roots>1)invalidXml();
    if(open(tag,stack)===false){skipped=1;return;}
    stack.push(tag);
  };
  p.ontext=p.oncdata=value=>{if(!skipped)text?.(value,stack);};
  p.onclosetag=()=>{
    if(skipped){skipped--;return;}
    const tag=stack.pop();
    close?.(tag,stack);
  };
  p.write(xml).close();
  if(roots!==1||stack.length||skipped)invalidXml();
}

export function checkWordTypes(parser,xml){
  let main=false;
  const ns='http://schemas.openxmlformats.org/package/2006/content-types';
  walkXml(parser,xml,{open(tag,parents){
    if(!parents.length&&(tag.local!=='Types'||tag.uri!==ns))invalidXml();
    if(tag.uri!==ns)return;
    const type=tag.attributes.ContentType?.value||'';
    if(/macroEnabled|vbaProject/iu.test(type))throw new WordError('不支持含宏文档，请另存为无宏的 .docx。');
    if(tag.local==='Override'&&tag.attributes.PartName?.value==='/word/document.xml'){
      if(main||type!=='application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml')invalidXml();
      main=true;
    }
  }});
  if(!main)invalidXml();
}

export function wordProperties(parser,xml){
  const meta=[];
  let key,value='';
  walkXml(parser,xml,{
    open(tag,parents){
      if(!parents.length&&(!coreNS.has(tag.uri)||tag.local!=='coreProperties'))invalidXml();
      if(parents.length!==1)return;
      const names=tag.uri===dcNS?{creator:'Author',title:'Title',subject:'Subject',description:'Description'}:
        coreNS.has(tag.uri)?{keywords:'Keywords',lastModifiedBy:'LastModifiedBy',category:'Category'}:{};
      key=Object.hasOwn(names,tag.local)?names[tag.local]:null;
      value='';
    },
    text(s){if(key)value+=s;},
    close(tag,parents){
      if(parents.length===1&&key&&value.trim())meta.push({key,text:value.trim()});
    }
  });
  return meta;
}

const wordRevision=/^(?:del|ins|moveFrom|moveTo|delText|cellDel|cellIns|cellMerge|[a-zA-Z]+PrChange|move(?:From|To)Range(?:Start|End))$/u;
const wordObject=new Set(['drawing','pict','object','txbxContent','altChunk','sym','subDoc']);
const wordParts={body:'document',header:'hdr',footer:'ftr',footnote:'footnotes',endnote:'endnotes',comment:'comments'};

// Number only nonempty paragraphs in reading order. A paragraph in a cell
// keeps both its global number and the cell's first grid column.
export function readWordPart(parser,xml,part,output){
  const main=part==='body',tables=[];
  let inBody=!main,sawBody=false,para=null,hidden=false;
  const marker=type=>output.warn(type);
  function count(tag,min=1){
    const value=Number(wordAttr(tag,'val'));
    if(!Number.isSafeInteger(value)||value<min||value>65535)invalidXml();
    return value;
  }
  function finish(){
    const text=para.text.trim().normalize('NFC');
    if(!text)return;
    if(/[\uFFFD\u0000]/u.test(text))marker('encoding');
    if(main){
      const row={paragraph:output.paragraphs.length+1,text};
      if(para.cell)row.cell=para.cell;
      output.paragraphs.push(row);
    }else{
      output.extras.push({part,text});
      marker(part==='comment'?'word_comments':part==='header'||part==='footer'?'word_margins':'word_notes');
    }
  }
  function append(s){
    if(!para||hidden)return;
    output.addChars(s.length);
    para.text+=s;
  }
  // Only use a grid for a regular table with one visible paragraph in each
  // cell. Fall back to addressed paragraphs for merged, sparse or nested data.
  function finishTable(table){
    const {number,start,row,columns}=table;
    if(!table.simple||columns<2||columns>4||output.paragraphs.length-start!==row*columns)return;
    for(let i=0;i<row*columns;i++){
      const c=output.paragraphs[start+i].cell;
      if(c?.table!==number||c.row!==Math.floor(i/columns)+1||c.column!==i%columns+1)return;
    }
    output.grids.set(number,{start,rows:row,columns});
  }
  walkXml(parser,xml,{
    open(tag,parents){
      const {uri,local:name}=tag;
      if(!parents.length&&(!wordNS.has(uri)||name!==wordParts[part]))invalidXml();
      if((uri===mcNS&&name==='AlternateContent')||(/\/math$/u.test(uri)&&['oMath','oMathPara'].includes(name))){
        marker('word_objects');return false;
      }
      if(!wordNS.has(uri))return;
      if(main&&name==='body'){
        if(sawBody||parents.length!==1)invalidXml();
        inBody=sawBody=true;
      }
      if(!inBody)return;
      const parent=parents.at(-1)?.local,table=tables.at(-1);
      if(wordObject.has(name)){marker('word_objects');return false;}
      if(wordRevision.test(name)){
        marker('word_revisions');
        output.author('RevisionAuthor',wordAttr(tag,'author'));
        if(name==='del'&&parent==='trPr'&&table)table.deleted=true;
        if(name==='cellDel'&&table)table.deletedCell=true;
        if(['del','delText','moveFrom'].includes(name)||name.endsWith('PrChange'))return false;
      }
      if(name==='comment'){
        marker('word_comments');
        output.author('CommentAuthor',wordAttr(tag,'author'));
      }
      if(name==='commentReference'||name==='commentRangeStart')marker('word_comments');
      if(name==='footnote'||name==='endnote'){
        const type=wordAttr(tag,'type');
        if(type&&type!=='normal')return false;
      }
      if(name==='tbl'){
        if(table)table.simple=false;
        tables.push({number:main?++output.tables:0,row:0,simple:main&&!table,start:output.paragraphs.length});
      }else if(name==='tr'&&table){
        table.row++;table.column=0;table.deleted=false;
      }else if(name==='gridBefore'&&table&&parent==='trPr'){
        table.column=count(tag,0);
      }else if(name==='tc'&&table){
        table.deletedCell=false;
        table.cell={table:table.number,row:table.row,column:++table.column};
      }else if(name==='gridSpan'&&table&&parent==='tcPr'){
        table.column+=count(tag)-1;
      }else if(table&&['vMerge','hMerge','gridAfter'].includes(name)){
        table.simple=false;
      }else if(name==='p'){
        if(tables.some(t=>t.deleted||t.deletedCell))return false;
        if(para)invalidXml();
        para={text:'',cell:table?.cell};
      }else if(name==='r'){
        hidden=false;
      }else if(['vanish','webHidden'].includes(name)&&parents.at(-2)?.local==='r'&&
               !/^(?:0|false|off)$/iu.test(wordAttr(tag,'val')??'')){
        hidden=true;marker('word_hidden');
      }else if(parent==='r'){
        if(name==='tab'||name==='ptab')append('\t');
        if(name==='br'||name==='cr')append('\n');
        if(name==='noBreakHyphen')append('\u2011');
      }
    },
    text(s,parents){
      const tag=parents.at(-1);
      if(tag?.local==='t'&&wordNS.has(tag.uri)&&parents.at(-2)?.local==='r')append(s);
    },
    close(tag){
      if(!wordNS.has(tag.uri)||!inBody)return;
      switch(tag.local){
        case 'body':inBody=false;break;
        case 'p':finish();para=null;break;
        case 'r':hidden=false;break;
        case 'tc':if(tables.length)tables.at(-1).cell=null;break;
        case 'tr':{
          const table=tables.at(-1);
          if(!table)invalidXml();
          table.columns??=table.column;
          if(table.column!==table.columns)table.simple=false;
          break;
        }
        case 'tbl':finishTable(tables.pop());break;
      }
    }
  });
  if(main&&!sawBody)invalidXml();
}
