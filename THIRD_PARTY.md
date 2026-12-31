# 第三方组件

HTML 内嵌 [Mozilla PDF.js](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438) 的 pdfjs-dist 6.5.438、字符映射表和标准字体资源。所用 JS 文件以原发行物字节编码进 HTML。依赖版本与下载完整性值保存在 [package-lock.json](package-lock.json)。

构建时从 npm 依赖原样读取下列许可文件，在 HTML 首页点击“开源组件”可离线查阅。

- `pdfjs-dist/LICENSE`
- `pdfjs-dist/cmaps/LICENSE`
- `pdfjs-dist/standard_fonts/LICENSE_FOXIT`
- `pdfjs-dist/standard_fonts/LICENSE_LIBERATION`

Node.js 本地测试使用 PDF.js 的 legacy 构建，并可使用其可选的 @napi-rs/canvas 依赖。Python 样稿生成脚本用 ReportLab。Node 依赖目录、运行时、Python 和 ReportLab 均未随源码包分发。本项目代码采用 [Apache-2.0](LICENSE)。第三方组件遵循上述各自许可。
