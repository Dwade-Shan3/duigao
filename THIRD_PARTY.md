# 第三方组件

HTML 内嵌 [Mozilla PDF.js](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438) 的 pdfjs-dist 6.5.438、字符映射表和标准字体资源。所用 JS 文件以原发行物字节编码进 HTML。依赖版本与下载完整性值保存在 [package-lock.json](package-lock.json)。

构建时从 npm 依赖原样读取下列许可文件，在 HTML 首页点击“开源组件”可离线查阅。

- `pdfjs-dist/LICENSE`
- `pdfjs-dist/cmaps/LICENSE`
- `pdfjs-dist/standard_fonts/LICENSE_FOXIT`
- `pdfjs-dist/standard_fonts/LICENSE_LIBERATION`
- `@zip.js/zip.js/LICENSE`，对应 [zip.js 2.33.0](https://github.com/gildas-lormeau/zip.js)，BSD-3-Clause。读取本地 DOCX 内的指定部件，使用 `index-native.min.js`。
- `sax/LICENSE.md`，对应 [sax 2.0.1](https://github.com/isaacs/sax-js)，BlueOak-1.0.0。按 XML 事件读取 Word 正文和属性，使用 ESM 发行文件。

Node.js 本地测试使用 PDF.js 的 legacy 构建，并可使用其可选的 @napi-rs/canvas 依赖。Python 样稿生成脚本分别用 ReportLab 和 [python-docx](https://github.com/python-openxml/python-docx)。依赖目录、运行时和 Python 工具不随源码包分发。本项目代码采用 [Apache-2.0](LICENSE)。第三方组件遵循上述各自许可。
