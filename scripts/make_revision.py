"""Generate the three revision demo files and two column controls from scratch.
Requires ReportLab; the built-in CID font reference contains no external files.
"""
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.lib.colors import HexColor

OUT=Path(__file__).resolve().parents[1]/'examples'
pdfmetrics.registerFont(UnicodeCIDFont('STSong-Light'))
SIZE=(550,675)
INK='#183047'
MUTE='#516A82'
ACC='#1854A8'

def document(name):
    f=canvas.Canvas(str(OUT/(name+'.pdf')),pagesize=SIZE,pageCompression=1,invariant=1)
    f.setCreator('Duigao sample builder')
    f.setAuthor('虚构观测组')
    f.setTitle('校园网络体验周报（演示样稿）')
    return f

def put(f,x,y,s,pt=14,color=INK):
    f.setFillColor(HexColor(color))
    f.setFont('STSong-Light',pt)
    f.drawString(x,SIZE[1]-y,s)

def line(f,x,y,width,color='#CFDDE9'):
    f.setFillColor(HexColor(color))
    f.rect(x,SIZE[1]-y,width,1,fill=1,stroke=0)

def header(f,number,title):
    put(f,42,37,'校园网络体验周报',11,MUTE)
    put(f,416,37,'虚构演示样稿',11,MUTE)
    line(f,42,49,462)
    put(f,42,95,title,24,ACC)
    put(f,248,646,'第%d页'%number,11,MUTE)

def build(name,revision):
    f=document(name)
    wrong=revision==1
    header(f,1,'一　观测安排')
    put(f,42,148,'本周观察图书馆、教学楼两处公共网络的连接体验。')
    put(f,42,179,'每次取样使用相同设备、浏览器和测试页面。')
    put(f,42,239,'以下内容均为演示数据，不能代表真实场所的网络质量。',12,MUTE)
    f.showPage()
    if revision:
        header(f,2,'说明页')
        put(f,42,146,'本版在数据页前增加了说明。两版数据页的物理页码不同。')
        put(f,42,180,'这一页不属于选定的对照范围。')
        f.showPage()
    header(f,2 if not revision else 3,'二　体验指标')
    put(f,42,130,'以下为本周汇总。')
    put(f,42,176,'图书馆的首次连接成功率为'+('84.8%' if wrong else '94.8%')+'。',17)
    put(f,42,222,'教学楼的请求时延中位数为'+('48 s' if wrong else '48 ms')+'。',17)
    put(f,42,268,'纳入统计的样本要求信号强度'+('≤' if wrong else '≥')+' 60 分。',17)
    put(f,42,314,'本周使用与上周相同的观测点。')
    if not wrong:
        put(f,42,350,'维护时段的记录不纳入汇总。')
    put(f,42,386,'设备正常连接后，记录页面的首次响应。')
    put(f,42,431,'本周汇总到此结束。')
    line(f,42,495,462)
    put(f,42,529,'文字、单位与数值由作者核实，结果仅作对照。',12,MUTE)
    f.showPage()
    f.save()

def columns(name,gap):
    f=document(name)
    f.setAuthor('')
    put(f,42,94,'双栏测试样例')
    put(f,42,160,'第一栏末字为江')
    x=42+pdfmetrics.stringWidth('第一栏末字为江','STSong-Light',14)
    put(f,x+gap,160,'溪在右侧出现。')
    put(f,42,209,'请检查同一高度的两段文字，避免把左右两栏相邻的文字拼为姓名。')
    f.showPage()
    f.save()

if __name__=='__main__':
    for i,name in enumerate(['report','edited','corrected']):
        build(name,i)
    columns('columns',170)
    columns('contiguous',1)
