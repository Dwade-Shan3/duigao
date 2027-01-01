<p align="center">
  <a href="https://dwade-shan3.github.io/duigao/">
    <img src="./assets/readme/hero.svg" width="100%" alt="对稿 · 并排核对 Word 和 PDF。Word 原稿第 11 段的 48 ms 变成了修订版 PDF 第 3 页的 48 s。">
  </a>
</p>

<p align="center">
  <strong><a href="https://dwade-shan3.github.io/duigao/">在线试用</a></strong> · <a href="https://github.com/Dwade-Shan3/duigao/releases/download/v0.3.0/duigao-v0.3.0-offline.zip">离线下载</a> · <a href="https://dwade-shan3.github.io/duigao/demo/">演示</a> · <a href="docs/使用指南.md">指南</a> · <a href="README.en.md">English</a>
</p>

**对稿** 帮你在浏览器里核对两版文稿。修订稿多了一页说明，也能并排看到同一句话在两版中的位置。改好原文，换掉右边的稿件就能复查。

A、B 两栏都可以选 **Word（`.docx`）或 PDF**。你可以对照两份 Word、两份 PDF，也可以把 Word 原稿和导出的 PDF 放在一起核对。

## 从 Word 原稿核对到提交版 PDF

打开[在线版](https://dwade-shan3.github.io/duigao/)或离线包里的 `对稿.html`，点「Word 示例」，再选「单位待核」。表 1 第 2 行的 `48 ms` 变成了 `48 s`。两稿各自标出该单元格和对应的正文段号。换成 PDF 后，同一处改动会定位到 PDF 原页。

![Word 示例。原稿第 11 段、修订稿第 12 段，均在表 1 第 2 行第 2 列。](docs/Word核对.png)

Word 按非空段落编号，包含表内文字。预览不还原分页和版式。旧版 `.doc` 请先用 Word 或 WPS 另存为 `.docx`。使用细节见[Word 与 PDF 核对指南](docs/使用指南.md)。

## 数字没变，时间却差了一千倍

点「清空」后选择「PDF 示例」，再选「单位待核」。这份虚构周报把 `48 ms` 改成了 `48 s`。原稿第 2 页和修订稿第 3 页会同时高亮对应的那一行。

[![对稿真实界面。左侧是四项复核清单，右侧两份 PDF 分别高亮教学楼请求时延的 ms 和 s。](assets/readme/review.png)](https://dwade-shan3.github.io/duigao/demo/)

1. 点「数字与单位」，还会看到 `94.8% → 84.8%` 和 `≥ 60 → ≤ 60`。
2. 切回「全部提示」，还有一句「维护时段的记录不纳入汇总。」被删掉了。
3. 标记需要修改的内容，导出清单，再点「复查修订稿」。示例会换入修正稿，提示从 4 项降到 0 项。

想自己选文件？[下载现场试用包](https://github.com/Dwade-Shan3/duigao/releases/download/v0.3.0/duigao-v0.3.0-trial.zip)，解压后打开 `00-现场试用.html`。里面有完整软件、两组虚构的 Word 和 PDF 样稿，以及折叠答案。

## 核对自己的稿件

**日常修订**　左边放原稿，右边放修订稿。封面和目录允许变动时，可以用两稿共有的起止句限定范围。两份都是 PDF 时，也可以分别指定正文页码。数字筛选只帮助安排复核顺序，漏句和改写请在完整清单里看。

**匿名送审**　填入需要隐藏的姓名、学号或其他写法。即使只对照几页正文，隐名词也会在匿名稿全部可提取文字中查找，还可检查常见文件属性。

<details>
<summary>看匿名送审示例 · 封面删了姓名，附录和作者属性里还有</summary>

![虚构论文的匿名送审结果。普通稿首页与匿名稿第四页出现同一姓名，文件作者属性单独列为一项。](docs/送审核对.png)

同名引用、附录署名和作者属性需要分别判断。工具只标出线索，不会修改原件或自动判定送审合规。

</details>

### 文件留在本机

- [离线版](https://github.com/Dwade-Shan3/duigao/releases/download/v0.3.0/duigao-v0.3.0-offline.zip) 解压后用近期桌面版 Edge 或 Chrome 打开 `对稿.html`，可断网使用。在线版也在浏览器内处理所选文稿。私密文稿建议优先使用离线版。
- TXT 和 JSON 清单保留类型、位置、计数与标记，不含原文、核对词、文件名和截图。清单仍会透露文稿结构，请妥善保管。页面不自动保存进度。
- 仅打开来源可信的文稿。每份最多 48 MiB、60 万个提取字符，PDF 最多 360 页。仅比较可提取文字，无法识别扫描件里的字。图片、公式、修订记录、批注、附件、文件名及复杂排版请人工核对。**零提示不能证明完全匿名。**

[核对原理与限制](docs/核对原理.md) · [隐私与问题反馈](SECURITY.md)

## 本地构建与命令行

需要 Node.js 22.13 或更高版本，推荐 Node.js 24。安装依赖后，构建会生成 `dist/对稿.html`。

```sh
npm ci --ignore-scripts
npm test
npm run build
```

下面的命令可分别试用 Word 双稿、混合核对与 PDF 双稿。退出码 `0` 表示没有提示，`1` 表示有待核对项，`2` 表示输入无效或覆盖不完整。

```sh
node scripts/cli.mjs examples/report.docx examples/edited.docx examples/revision.json
node scripts/cli.mjs examples/report.docx examples/corrected.pdf examples/revision.json
node scripts/cli.mjs examples/report.pdf examples/corrected.pdf examples/revision.json
node scripts/cli.mjs examples/report.pdf examples/edited.pdf examples/revision.json
```

[模板与命令行](docs/模板复跑.md) · [浏览器测试与验收](docs/开发与验收.md) · [全部发行文件](https://github.com/Dwade-Shan3/duigao/releases/latest)

## 参与改进

遇到漏报或误报，可以用虚构的两三行文字[提交复现步骤](https://github.com/Dwade-Shan3/duigao/issues/new/choose)。请勿附真实论文或私密截图。想补一个有用的边界场景，可以先看[如何贡献一条虚构用例](docs/用例贡献.md)。功能改动见[参与改进](CONTRIBUTING.md)。

项目使用 AI 辅助编写代码、样稿、测试与文档。示例内容均为虚构。项目采用 [Apache-2.0](LICENSE)，PDF.js、zip.js、sax 及随附资源保留[各自许可](THIRD_PARTY.md)。

[版本记录](CHANGELOG.md) · [贡献指南](CONTRIBUTING.md) · [English](README.en.md)
