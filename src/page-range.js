// A single physical page or a closed range. Blank means the whole PDF.
// Keep this pure so the same implementation works in a standalone browser.
function readPageRange(input, total) {
  const source = input.trim();
  if (!Number.isSafeInteger(total) || total < 1) throw new Error('无法确定 PDF 的页数。');
  if (!source) return [1, total];
  const match = source.match(/^(\d+)(?:\s*[-—–至~]\s*(\d+))?$/u);
  if (!match) throw new Error('请用 3-48 这样的格式填写页码范围。');
  const first = Number(match[1]);
  const last = Number(match[2] ?? match[1]);
  if (first < 1 || last > total || last < first) {
    throw new Error('页码范围无效。请按 PDF 从 1 开始的实际页序填写，并检查末页没有超出。');
  }
  return [first, last];
}
