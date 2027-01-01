// A single physical page or a closed range. Blank means the whole PDF.
// Convert only the accepted full-width forms. NFKC would also turn ② into 2.
function readPageRange(input, total) {
  if (!Number.isSafeInteger(total) || total < 1) throw new Error('无法确定 PDF 的页数。');
  const source = input.trim().replace(/[０-９－～]/gu,
    ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
  if (!source) return [1, total];
  const match = source.match(/^(\d+)(?:\s*[-—–至~]\s*(\d+))?$/u)
    || source.match(/^第\s*(\d+)(?:\s*[-—–至~]\s*(\d+))?\s*页$/u)
    || source.match(/^第\s*(\d+)\s*页\s*至\s*第\s*(\d+)\s*页$/u);
  if (!match) throw new Error('请用 3-48 或第３至４８页这样的格式填写单个页码范围。');
  const first = Number(match[1]);
  const last = Number(match[2] ?? match[1]);
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last)
      || first < 1 || last > total || last < first) {
    throw new Error('页码范围无效。请按 PDF 从 1 开始的实际页序填写，并检查末页没有超出。');
  }
  return [first, last];
}
