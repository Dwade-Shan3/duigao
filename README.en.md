# Duigao · Local Word and PDF review

[Open Duigao](https://dwade-shan3.github.io/duigao/) · [Download the offline app](https://github.com/Dwade-Shan3/duigao/releases/download/v0.3.0/duigao-v0.3.0-offline.zip) · [Watch the demo](https://dwade-shan3.github.io/duigao/demo/) · [中文](README.md)

Compare an original document with a revision or an anonymized copy. Find edited numbers, some unit and operator changes, missing sentences, and terms that should stay or disappear. The user interface and sample papers are in Chinese.

**Compare Word and PDF files.** Choose Word 示例 to try two `.docx` drafts. Both the web and offline apps accept two Word files, two PDFs, or a Word source and a PDF export in either order.

![The same table cell in two fictional Word drafts. The latency unit changes from ms to s.](docs/Word核对.png)

Word previews number nonempty paragraphs, including those in tables. The viewer highlights the changed text and identifies the table, row and starting column when available. PDF previews retain physical page locations. Use full text or matching start and end phrases for Word. Page ranges require two PDFs. Save legacy `.doc` files as `.docx` first.

![The same sentence on pages 2 and 3 of two fictional reports. The latency unit changes from milliseconds to seconds.](assets/readme/review.png)

**Try the sample.** Select PDF 示例, then 单位待核. The number 48 is unchanged, but the reported latency jumps from 48 ms to 48 s. Switch back to the complete list to see a missing sentence.

**Try the offline build.** Unzip the desktop package and open `对稿.html` in a recent Edge or Chrome browser. Choose 日常修订 (revision) or 匿名送审 (anonymous review), then Word 示例 or PDF 示例. Click an entry to compare the highlighted locations. 按页码 selects page ranges for two PDFs. 复查修订稿 rechecks a replacement for file B. 清空 clears the current session.

**From source.** Use Node.js 22.13+ (tested on 24). Run `npm ci --ignore-scripts`, `npm test`, and `npm run build`. Open `dist/对稿.html`. No server or remote API is required to run the built page.

```sh
node scripts/cli.mjs --revision before.pdf after.pdf
node scripts/cli.mjs examples/report.docx examples/edited.docx examples/revision.json
node scripts/cli.mjs examples/report.docx examples/corrected.pdf examples/revision.json
node scripts/cli.mjs examples/original.pdf examples/anonymous.pdf examples/rules.json
```

CLI output is a location-only JSON review report with categories and counts. Exit codes are 0 for no items, 1 for items to review, and 2 for missing coverage or invalid input. The default CLI purpose is anonymous review, so missing identity terms require manual review. Revision mode skips identity and metadata checks.

PDF-only reports retain `duigao/1`. Word and mixed reports use `duigao/2`. Page fields are null on the Word side. Separate paragraph ranges and cell addresses preserve structure without copying document text into the report.

Use trusted documents only. The file size limit is 48 MiB with up to 600,000 extracted UTF-16 code units. PDFs may contain up to 360 pages. Word previews read main text and tables without reproducing pagination. Check figures, formulas, comments, revision history, fields, metadata and final formatting independently. The tool does not perform OCR or certify anonymization. Reports still reveal document structure. Keep them private.

[中文说明](README.md) · [Third-party terms](THIRD_PARTY.md) · [Apache-2.0](LICENSE)
