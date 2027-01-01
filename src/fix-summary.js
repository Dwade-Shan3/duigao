// Use only validated page numbers from the sanitized report. Do not include
// comments, filenames, manuscript text or rule values in this summary.
function summarizeFixes(entries) {
  const pages = new Set();
  let count = 0, missing = 0;
  for (const entry of entries) {
    if (entry.decision !== 'fix') continue;
    count++;
    const range = entry.anonymous;
    if (!Array.isArray(range) || range.length !== 2 ||
        !Number.isInteger(range[0]) || !Number.isInteger(range[1]) ||
        range[0] < 1 || range[1] > 360 || range[0] > range[1]) {
      missing++;
      continue;
    }
    for (let page = range[0]; page <= range[1]; page++) pages.add(page);
  }
  const ordered = [...pages].sort((a,b) => a-b);
  return '需要修改 ' + count + ' 项。'
    + (ordered.length ? 'B 稿第 ' + ordered.join('、') + ' 页。' : '')
    + (missing ? '另有 ' + missing + ' 项无页码。' : '');
}
