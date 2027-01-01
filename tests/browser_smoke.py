"""Offline test of the built file in a temporary browser profile. Fictional PDF and DOCX fixtures only.
Usage: python tests/browser_smoke.py [--out DIRECTORY] [--engine msedge|chromium|chrome]
"""
import argparse
from pathlib import Path
import base64,hashlib,json
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser()
p.add_argument('--out',type=Path)
p.add_argument('--engine',default='msedge',choices=['msedge','chromium','chrome'])
p.add_argument('--html',type=Path,default=ROOT/'dist/对稿.html')
args=p.parse_args()
output=args.out
if output: output.mkdir(exist_ok=True,parents=True)
errors=[]; traffic=[]; checks=[]
folder=ROOT/'examples'
def test(browser,width,height):
    context=browser.new_context(viewport={'width':width,'height':height},accept_downloads=True,offline=True)
    page=context.new_page()
    page.on('pageerror',lambda e:errors.append(str(e)[:200]))
    page.on('request',lambda r:traffic.append(r.url[:65]) if r.url.startswith(('http:','https:','ws:','wss:')) else None)
    page.on('console',lambda m:errors.append(m.text[:160]) if m.type=='error' else None)
    page.set_default_timeout(10000)
    page.goto(args.html.resolve().as_uri(),wait_until='networkidle')
    L=page.locator
    def verify(condition,label):
        assert condition,(width,label,errors)
        checks.append((width,label))
    def fit(stage):
        verify(page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'),stage+' fits')
    def shot(name):
        if output:page.screenshot(path=output/(name+'.png'),full_page=True)
    def ready():
        L('#workspace').wait_for()
        L('#previews canvas').nth(1).wait_for()
    def values():return L('#items button strong').all_text_contents()
    def submit(a,b):
        for i,f in enumerate((a,b)):L('#file'+str(i)).set_input_files(folder/(f+'.pdf'))
        L('#run').click()
        ready()
    def replace(file):
        L('#rerun').click()
        L('#modal input[type=file]').set_input_files(file)
        page.get_by_role('button',name='沿用设置重新核对').click()
    def word_ready():
        L('#workspace').wait_for()
        L('.wordpane').nth(1).wait_for()
    def drop(side,source):
        payload={'name':source.name,'content':base64.b64encode(source.read_bytes()).decode('ascii')}
        L('#slot'+str(side)).evaluate("""(slot,data)=>{
            const transfer=new DataTransfer();
            const bytes=Uint8Array.from(atob(data.content),v=>v.charCodeAt(0));
            transfer.items.add(new File([bytes],data.name));
            slot.dispatchEvent(new DragEvent('drop',{dataTransfer:transfer,bubbles:true,cancelable:true}));
        }""",payload)
    def word_exports(anonymous=False):
        L('#export').click()
        for name in ['下载文本清单','下载 JSON']:
            with page.expect_download() as got:page.get_by_role('button',name=name).click()
            data=Path(got.value.path()).read_text('utf-8-sig')
            verify(not any(x in data for x in ['图书馆','教学楼','48 ms','94.8','84.8','校园网络','≤','≥',
                '虚构观测组','示例原稿','维护时段','.docx','.pdf','江溪禾','许云舟','步道','行人','附录']),name+' DOCX text omitted')
            if name.endswith('JSON'):
                report=json.loads(data)
                verify(report['format']=='duigao/2' and report['pages']==[None,None] and
                       report['formats']==['docx','docx'],'DOCX has no invented page numbers')
                if anonymous:
                    verify(report['byKind']=={'author':1,'identity':1,'change':2} and
                           report['entries'][0]['anonymousParagraphs'] is not None,'DOCX anonymous export')
                else:
                    row=report['entries'][1]
                    verify(row['normalParagraphs']==[11,11] and row['anonymousParagraphs']==[12,12] and
                           row['anonymousCell']==[1,2,2] and row['decision']=='fix','DOCX JSON cell and decision')
            elif not anonymous:
                verify('B 稿第 12 段' in data and '表 1 第 2 行第 2 列' in data and 'null' not in data,'DOCX TXT summary')
        L('#dismiss').click()
    L('[data-purpose=revision][aria-pressed=true]').wait_for()
    verify(L('#private').is_hidden() and L('#metadataField').is_hidden(),'privacy check disabled for revisions')
    fit('revision home')
    if width in (1366,390):shot('home-'+str(width))
    L('#demo').click();ready()
    verify(values()==['94.8% → 84.8%','ms → s','≥ → ≤','维护时段的记录不纳入汇总。'],'four actual differences')
    verify('原稿 2 页 / 修订稿 3 页' in L('#decision').inner_text() and L('.hl').count()==2,'page shift and highlights')
    fit('revision')
    if width in (1366,390):shot('report-'+str(width))
    L('#dataFocus').click();ready()
    verify(len(values())==3 and L('#filter').input_value()=='data','data-only filter')
    L('#items button').nth(1).click();ready()
    verify('单位' in L('#issueTitle').inner_text(),'unit annotation')
    L('#fix').click()
    L('#items button').nth(2).click();ready()
    verify('符号' in L('#issueTitle').inner_text(),'sign annotation')
    if width==1366:shot('sign')
    L('#dataFocus').click();ready()
    verify(len(values())==4 and L('#pos').inner_text()=='3 / 4','data filter restores selected item')
    L('#items button').last.click();ready()
    verify(L('.hl.virtual').count()==1,'deleted sentence points to adjacent line')
    L('#accept').click()
    if width==1366:
        L('#export').click()
        for name in ['下载文本清单','下载 JSON']:
            with page.expect_download() as got:page.get_by_role('button',name=name).click()
            data=Path(got.value.path()).read_text('utf-8-sig')
            verify(not any(x in data for x in ['图书馆','教学楼','通校','48 ms','84.8','校园网络','≤','≥','虚构观测组','示例原稿','维护时段']),name+' text omitted')
            if name.endswith('JSON'):
                report=json.loads(data)
                verify(report['purpose']=='revision' and report['entries'][1]['decision']=='fix' and report['entries'][3]['decision']=='accept','JSON preserves decisions')
            else:verify('需要修改 1 项' in data and '日常修订' in data,'TXT summary')
        L('#dismiss').click()
    L('#rerun').click();ready()
    verify(len(values())==0 and '上次 4 项提示，本次 0 项' in L('#rerunSummary').inner_text(),'corrected demo')
    L('#rerun').click();ready()
    verify(len(values())==4,'restart demo')
    L('#reset').click()
    L('[data-purpose=anonymous]').click()
    verify(L('#private').is_visible(),'anonymous mode requires explicit selection')
    L('#demo').click();ready()
    verify(len(values())==4 and '江溪禾' in values()[0] and '作者' in values()[1],'anonymous demo')
    L('#reset').click();L('[data-purpose=revision]').click()
    L('#wordDemo').click();word_ready()
    verify(values()==['94.8% → 84.8%','ms → s','≥ → ≤','维护时段的记录不纳入汇总。'],'DOCX demo differences')
    page.keyboard.press('j')
    verify(L('.word-row mark').all_text_contents()==['ms','s'] and '第 2 行第 2 列' in L('#issueDetail').inner_text(),
           'DOCX unit, table row, column and exact highlights')
    verify(L('.word-grid tr').count()==6 and L('.word-grid td:nth-child(2) mark').all_text_contents()==['ms','s'],
           'regular Word tables preserve labels and values in the same row')
    fit('Word review')
    if width in (1366,390,768):shot('word-'+str(width))
    if width==1366:
        L('#coverage').click()
        verify('18 个非空段落' in L('#modalBody').inner_text() and '1 张表格' in L('#modalBody').inner_text() and
               'undefined' not in L('#modalBody').inner_text(),'DOCX coverage')
        L('#dismiss').click()
        page.get_by_role('button',name='原稿上一段').click()
        verify(L('.jump').first.input_value()=='10','DOCX previous paragraph')
        L('.jump').first.fill('1');L('.jump').first.press('Enter')
        verify(L('.word-row[aria-current=true]').first.locator('.word-caption').inner_text()=='第 1 段','DOCX jump to paragraph')
        page.get_by_role('button',name='回到原稿定位段').click()
        page.get_by_role('button',name='放大原稿').click()
        verify(L('#modalBody mark').inner_text()=='ms','DOCX zoom keeps highlight')
        L('#dismiss').click()
        L('#fix').click();word_exports()
    L('#items button').last.click()
    verify(L('.word-row.adjacent').count()==1,'DOCX deletion points to adjacent paragraph')
    L('#rerun').click();word_ready()
    verify(not values() and '上次 4 项提示，本次 0 项' in L('#rerunSummary').inner_text(),'DOCX corrected demo')
    L('#reset').click();L('[data-purpose=anonymous]').click()
    L('#wordDemo').click();word_ready()
    verify(len(values())==4 and '江溪禾' in values()[0] and '作者' in values()[1],'DOCX anonymous demo')
    if width==1366:word_exports(True)
    L('#rerun').click();word_ready()
    verify(not values(),'DOCX corrected anonymous demo')
    L('#reset').click();L('[data-purpose=revision]').click()
    if width==1366:
        verify(all('.docx' in L(s).get_attribute('accept') for s in ['#file0','#file1']),'Word file picker')
        old={'name':'旧稿.doc','mimeType':'application/msword','buffer':b'old'}
        L('#file0').set_input_files(old)
        verify('另存' in L('#problem').inner_text() and L('#run').is_disabled(),'.doc conversion advice')
        L('[data-scope=pages]').click()
        L('#file0').set_input_files(folder/'report.docx')
        L('#file1').set_input_files(folder/'edited.docx')
        verify(L('[data-scope=pages]').is_disabled() and L('[data-scope=full]').get_attribute('aria-pressed')=='true',
               'page scope cleared for Word')
        verify(L('#options').is_hidden(),'irrelevant PDF options hidden')
        L('#keep').fill('校园网络体验周报')
        L('[data-scope=markers]').click()
        L('#start').fill('以下为本周汇总。')
        L('#end').fill('本周汇总到此结束。')
        L('#run').click();word_ready()
        verify(len(values())==4,'DOCX reader from file inputs')
        L('#fix').click()
        bad_word={'name':'broken.docx','mimeType':'application/octet-stream','buffer':b'PKbad'}
        for bad in (bad_word,folder/'report.docx'):
            replace(bad)
            page.get_by_text('未替换文件',exact=True).wait_for()
            L('#dismiss').click();word_ready()
            verify('edited.docx' in L('#pairName').inner_text() and L('#fix').get_attribute('aria-pressed')=='true',
                   'failed Word replacement preserves decisions')
        replace(folder/'edited.pdf');L('#workspace').wait_for();L('#previews canvas').wait_for()
        verify(L('.wordpane').count()==1 and len(values())==4 and '原稿 9 段 / 修订稿 3 页' in L('#decision').inner_text() and
               L('#fix').get_attribute('aria-pressed')=='false','Word to PDF replacement clears marks and preserves mixed units')
        L('#items button').nth(1).click();L('#previews canvas').wait_for()
        verify(L('.word-row mark').inner_text()=='ms' and L('.hl').count()==1,'mixed Word and PDF highlight')
        shot('mixed')
        replace(folder/'corrected.docx');word_ready()
        verify(not values() and 'corrected.docx' in L('#pairName').inner_text(),'PDF to Word replacement')
        L('#back').click()
        L('#file1').set_input_files(folder/'edited.pdf')
        L('#swap').click();L('#run').click();L('#workspace').wait_for();L('#previews canvas').wait_for()
        verify(len(values())==4 and '原稿 3 页 / 修订稿 9 段' in L('#decision').inner_text(),'mixed swap reverses draft coordinates')
        L('#reset').click()
        L('#file0').set_input_files(folder/'report.pdf')
        L('#file1').set_input_files(folder/'edited.pdf')
        L('[data-scope=pages]').click();L('#pages0').fill('2');L('#pages1').fill('3');L('#run').click();ready()
        L('#rerun').click();L('#modal input[type=file]').set_input_files(folder/'edited.docx')
        verify('按页码' in L('#modalBody .error').inner_text() and page.get_by_role('button',name='沿用设置重新核对').is_disabled(),
               'physical page replacement cannot silently change scope')
        L('#dismiss').click();L('#reset').click()
        L('#file0').set_input_files(folder/'report.docx')
        L('#file1').set_input_files(bad_word)
        L('#run').click();L('#problem').wait_for()
        verify('Word' in L('#problem').inner_text() and 'PKbad' not in L('#problem').inner_text(),'broken Word error is safe')
        L('#reset').click()
        verify(L('[data-scope=pages]').is_enabled() and 'report.docx' not in L('body').inner_text(),'clear Word selection and ranges')
        drop(0,folder/'report.docx');drop(1,folder/'edited.docx')
        L('#run').click();word_ready()
        verify('report.docx' in L('#pairName').inner_text() and 'ms → s' in values() and
               L('#items button').count()>4,'drop Word files, full text includes the extra explanatory paragraph')
        L('#reset').click()
        L('#notices').click()
        verify(all(s in L('#modalBody').inner_text() for s in ['pdfjs-dist/LICENSE','@zip.js/zip.js','sax 2.0.1','Blue Oak']),
               'offline dependency notices')
        L('#dismiss').click()
        L('#keep').fill('校园网络体验周报')
        L('[data-scope=markers]').click()
        L('#start').fill('以下为本周汇总。')
        L('#end').fill('本周汇总到此结束。')
        submit('report','edited')
        verify(len(values())==4,'file inputs')
        L('#fix').click();ready()
        for bad in [{'name':'broken.pdf','mimeType':'application/pdf','buffer':b'not-a-pdf'},folder/'report.pdf']:
            replace(bad)
            page.get_by_text('未替换文件',exact=True).wait_for()
            L('#dismiss').click();ready()
            verify('edited.pdf' in L('#pairName').inner_text() and L('#fix').get_attribute('aria-pressed')=='true' and len(values())==4,'preserve old file and decision after rejected replacement')
        replace(folder/'corrected.pdf');ready()
        verify(not values() and 'corrected.pdf' in L('#pairName').inner_text(),'successful replacement')
        L('#reset').click()
        L('[data-purpose=anonymous]').click();L('#private').fill('江溪')
        submit('contiguous','columns')
        verify('核对词跨过大段空白' in values() and not any('仍含' in i for i in values()),'wide space is not a positive identity finding')
        shot('columns')
        L('#back').click()
        L('[data-purpose=revision]').click()
        L('#run').click();ready()
        verify(not values(),'switch ignores previous hidden field')
        L('#reset').click()
        verify(not L('#file1').input_value() and not L('#private').input_value(),'clear hidden inputs')
        verify(page.evaluate('()=>localStorage.length===0&&sessionStorage.length===0'),'no persistent storage')
    context.close()
with sync_playwright() as engine:
    browser=engine.chromium.launch(headless=True,**({'channel':args.engine} if args.engine!='chromium' else {}))
    try:
        for width,height in [(1366,768),(390,844),(320,640),(768,1024),(1080,720)]:
            print('Checking',width,flush=True)
            test(browser,width,height)
    finally:
        report=dict(engine=args.engine,version=browser.version,sha256=hashlib.sha256(args.html.read_bytes()).hexdigest(),checks=checks,external_requests=traffic,errors=errors)
        if output:(output/'results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
        print('Checks',len(checks),'external requests',len(traffic),'errors',errors)
        browser.close()
    assert not traffic and not errors
