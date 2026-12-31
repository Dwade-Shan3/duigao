"""Generate a fictional paper. No user documents or installed local fonts are read."""
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.lib.colors import HexColor

OUT = Path(__file__).resolve().parents[1] / "examples"
pdfmetrics.registerFont(UnicodeCIDFont('STSong-Light'))
W, H = 544, 686
title = '校园步道雨后通行观察'
body_a = ['本次记录覆盖三个观测点。',
          '观察员沿步道依次经过东门、长廊和北桥。为便于复查，每次在同一位置停留三分钟，记录行人选择和路面状态。',
          '雨停后十五分钟内，东门的有效通行比例为94.8%。长廊人流变化较小，北桥附近的绕行次数较多。',
          '两次观察之间保留五分钟间隔。',
          '两次观察均由同一名记录员完成。']
body_b = ['北桥南侧的一段路面积水较深。行人倾向于沿花坛一侧绕行，也有人停下等待。',
          '点位附近有其他入口，记录只覆盖经过观察线的人。重复经过的行人按通过次数统计。',
          '图示记录每个点位在两个时段的通行次数。示例数值仅用于说明核对过程。',
          '以上为本次巡测记录。']

def build(name, anon, mistake):
    pdf = canvas.Canvas(str(OUT / (name + '.pdf')), pagesize=(W,H),
                        pageCompression=1, invariant=1)
    pdf.setCreator("Duigao synthetic fixture")
    pdf.setAuthor('江溪禾' if not anon or mistake else '')
    pdf.setTitle(title)
    ink='#162E48'
    accent='#164B8E'
    def txt(x,y,t,size=14,col=ink,face='STSong-Light'):
        pdf.setFillColor(HexColor(col))
        pdf.setFont(face, size)
        pdf.drawString(x,H-y,t)
    def rule(x,y,w,h,col):
        pdf.setFillColor(HexColor(col))
        pdf.rect(x,H-y-h,w,h,fill=1,stroke=0)
    def page(num,t):
        txt(47,39,'校园步道雨后通行观察',10,'#506682')
        txt(398,39,'虚构样稿',10,'#506682')
        rule(47,50,450,0.8,'#BFCBDB')
        txt(47,92,t,22,accent)
        txt(252,658,'第'+str(num)+'页',11,'#687886')
    def para(y,t):
        line=''
        for char in t:
            if pdfmetrics.stringWidth(line+char,'STSong-Light',14)>433 and char not in '。，、':
                txt(48,y,line)
                line=''
                y+=24
            line+=char
        txt(48,y,line)
        return y+38
    rule(46,68,35,4,accent)
    txt(47,116,'虚构论文样稿',15,accent)
    txt(47,213,title,31)
    txt(49,263,'步道通行研究小组',15)
    txt(49,358,'作者    '+('匿名' if anon else '江溪禾'),16)
    txt(49,396,'导师    '+('匿名' if anon else '许云舟'),16)
    rule(47,559,450,0.8,'#BFCBDB')
    txt(47,592,'本文中的人物、数据与场景均为虚构，仅供功能演示。',12,'#506682')
    pdf.showPage()
    if anon:
        page(1,'送审说明')
        para(150,'此页用于展示两份稿件的页码偏移。正文从下一页开始。')
        pdf.showPage()
    page(2 if anon else 1, '一　观察设计与结果')
    y=139
    for i,t in enumerate(body_a):
        if i==3 and mistake: continue
        y=para(y,t.replace('94.8%', '84.8%') if mistake else t)
    txt(48,y+35,'记录说明',16,accent)
    para(y+72,'降雨量、气温和步道路面材料未作控制，观测范围仅限这三个点位。')
    pdf.showPage()
    page(3 if anon else 2, '二　点位复核')
    y=139
    for t in body_b:
        y=para(y,t)
    rule(48,y+12,446,1,'#BCCADE')
    txt(48,y+56,'附录　记录分工',17,accent)
    para(y+98,'附录校对由'+('江溪禾' if mistake or not anon else '记录员')+'完成，所有表格均已复核。')
    pdf.showPage()
    pdf.save()

if __name__ == '__main__':
    build('original', False, False)
    build('anonymous', True, True)
    build('revised', True, False)
