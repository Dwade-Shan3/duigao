"""Build fictional, editable Word examples. Requires python-docx 1.2."""
from io import BytesIO
from datetime import datetime, timezone
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo

from docx import Document
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

OUT = Path(__file__).resolve().parents[1] / 'examples'


def draft(title, author):
    doc = Document()
    section = doc.sections[0]
    section.page_width, section.page_height = Cm(21), Cm(29.7)
    section.left_margin = section.right_margin = Cm(2.6)
    section.top_margin = section.bottom_margin = Cm(2.3)
    props = doc.core_properties
    props.title, props.author = title, author
    props.last_modified_by = props.comments = ''
    props.created = props.modified = datetime(2027, 1, 1, tzinfo=timezone.utc)
    for name, size, color in [('Normal', 12, '183047'), ('Heading 1', 22, '164B8E'),
                              ('Heading 2', 15, '0D7163')]:
        style = doc.styles[name]
        style.font.name = 'Calibri'
        style.element.rPr.rFonts.set(qn('w:eastAsia'), '微软雅黑')
        style.font.size = Pt(size)
        style.font.color.rgb = RGBColor.from_string(color)
        style.paragraph_format.space_after = Pt(8)
        style.paragraph_format.line_spacing = 1.3
    doc.add_paragraph('对稿    /    虚构样稿    ·    仅供功能演示').runs[0].font.size = Pt(10)
    doc.add_heading(title, 1)
    return doc


def save(doc, name):
    # Keep ZIP timestamps fixed so rerunning the generator is reproducible.
    buf = BytesIO()
    doc.save(buf)
    with ZipFile(buf) as source, ZipFile(OUT / (name + '.docx'), 'w') as target:
        for member in source.namelist():
            target.writestr(ZipInfo(member, (2027, 1, 1, 0, 0, 0)), source.read(member), compress_type=ZIP_DEFLATED)


def report(name, version):
    changed = version == 1
    doc = draft('校园网络体验周报', '虚构观测组')
    doc.add_heading('一　观测安排', 2)
    doc.add_paragraph('本周观察图书馆、教学楼两处公共网络的连接体验。')
    doc.add_paragraph('每次取样使用相同设备、浏览器和测试页面。')
    if version:
        doc.add_paragraph('本版在数据表前增加了一段说明，便于按段落复核。')
    doc.add_heading('二　体验指标', 2)
    doc.add_paragraph('以下为本周汇总。')
    table = doc.add_table(rows=3, cols=2)
    table.style = 'Light Shading Accent 1'
    table.autofit = False
    for col, width in enumerate([11.0, 4.8]):
        table.columns[col].width = Cm(width)
        for c in table.columns[col].cells:
            c.width = Cm(width)
    for i, (label, amount, suffix) in enumerate([
        ('图书馆的首次连接成功率为', '84.8%' if changed else '94.8%', '。'),
        ('教学楼的请求时延中位数为', '48 ', 's。' if changed else 'ms。'),
        ('纳入统计的样本要求信号强度', '≤' if changed else '≥', ' 60 分。'),
    ]):
        table.cell(i, 0).text = label
        p = table.cell(i, 1).paragraphs[0]
        p.add_run(amount).bold = True
        p.add_run(suffix)
    doc.add_paragraph('本周使用与上周相同的观测点。')
    if not changed:
        doc.add_paragraph('维护时段的记录不纳入汇总。')
    doc.add_paragraph('设备正常连接后，记录页面的首次响应。')
    doc.add_paragraph('本周汇总到此结束。')
    doc.add_paragraph('文字、单位与数值由作者核实，结果仅作对照。')
    save(doc, name)


def paper(name, version):
    changed = version == 1
    doc = draft('校园步道雨后通行观察', '' if version == 2 else '江溪禾')
    doc.add_paragraph('作者　' + ('匿名' if version else '江溪禾'))
    doc.add_paragraph('导师　' + ('匿名' if version else '许云舟'))
    doc.add_heading('一　观察设计与结果', 2)
    doc.add_paragraph('本次记录覆盖三个观测点。')
    doc.add_paragraph('观察员沿步道依次经过东门、长廊和北桥。为便于复查，每次在同一位置停留三分钟，记录行人选择和路面状态。')
    doc.add_paragraph('雨停后十五分钟内，东门的有效通行比例为' + ('84.8%' if changed else '94.8%') +
                      '。长廊人流变化较小，北桥附近的绕行次数较多。')
    if not changed:
        doc.add_paragraph('两次观察之间保留五分钟间隔。')
    doc.add_paragraph('两次观察均由同一名记录员完成。')
    doc.add_heading('记录说明', 2)
    doc.add_paragraph('降雨量、气温和步道路面材料未作控制，观测范围仅限这三个点位。')
    doc.add_heading('二　点位复核', 2).paragraph_format.page_break_before = True
    doc.add_paragraph('北桥南侧的一段路面积水较深。行人倾向于沿花坛一侧绕行，也有人停下等待。')
    doc.add_paragraph('点位附近有其他入口，记录只覆盖经过观察线的人。重复经过的行人按通过次数统计。')
    doc.add_paragraph('图示记录每个点位在两个时段的通行次数。示例数值仅用于说明核对过程。')
    doc.add_paragraph('以上为本次巡测记录。')
    doc.add_heading('附录　记录分工', 2)
    p = doc.add_paragraph('附录校对由')
    p.add_run('记录员' if version == 2 else '江溪禾').bold = True
    p.add_run('完成，所有表格均已复核。')
    save(doc, name)


if __name__ == '__main__':
    for index, sample in enumerate(['report', 'edited', 'corrected']):
        report(sample, index)
    for index, sample in enumerate(['original', 'anonymous', 'revised']):
        paper(sample, index)
