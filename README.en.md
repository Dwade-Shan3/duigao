# Duigao · Local PDF review

[Open Duigao](https://dwade-shan3.github.io/duigao/) · [Download the offline app](https://github.com/Dwade-Shan3/duigao/releases/download/v0.2.0/duigao-v0.2.0-offline.zip) · [Watch the demo](https://dwade-shan3.github.io/duigao/demo/) · [中文](README.md)

Compare an original PDF with a revision or an anonymized copy. Find edited numbers, some unit and operator changes, missing sentences, and terms that should stay or disappear. Jump to the source line on each physical page even when page numbers have shifted. The user interface and sample papers are in Chinese.

![The same sentence on pages 2 and 3 of two fictional reports. The latency unit changes from milliseconds to seconds.](assets/readme/review.png)

**Try the sample.** Select 用示例试一遍, then 单位待核. The number 48 is unchanged, but the reported latency jumps from 48 ms to 48 s. Switch back to the complete list to see a missing sentence.

**Try the offline build.** Unzip the desktop package and open `对稿.html` in a recent Edge or Chrome browser. Choose 日常修订 (revision) or 匿名送审 (anonymous review), then 用示例试一遍 (try a sample). Click an entry to compare both pages. 按页码 selects page ranges. 复查修订稿 rechecks a replacement for file B. 清空 clears the current session.

**From source.** Use Node.js 22.13+ (tested on 24). Run `npm ci --ignore-scripts`, `npm test`, and `npm run build`. Open `dist/对稿.html`. No server or remote API is required to run the built page.

```sh
node scripts/cli.mjs --revision before.pdf after.pdf
node scripts/cli.mjs examples/original.pdf examples/anonymous.pdf examples/rules.json
```

CLI output is a location-only JSON review report with categories and counts. Exit codes are 0 for no items, 1 for items to review, and 2 for missing coverage or invalid input. The default CLI purpose is anonymous review, so missing identity terms require manual review. Revision mode skips identity and metadata checks.

Use trusted PDFs only. Each file may contain up to 360 pages and 600,000 extracted UTF-16 code units, with a 48 MiB file size limit. The tool does not perform OCR or certify anonymization. Check figures, annotations, complex layouts, metadata and final submission requirements independently. Reports still reveal document structure. Keep them private.

[中文说明](README.md) · [Third-party terms](THIRD_PARTY.md) · [Apache-2.0](LICENSE)
