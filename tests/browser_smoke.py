"""Offline test of the built file in a temporary Edge profile. Uses fictional PDFs only.
Usage: python tests/browser_smoke.py [--out DIRECTORY] [--engine msedge|chromium|chrome]
"""
import argparse
from pathlib import Path
import hashlib,json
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
    page.goto(args.html.resolve().as_uri())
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
    if width==1366:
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
