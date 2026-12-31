// Accept only a sanitized report. Keep filenames, manuscript text and keywords out.
function summarizeFixes(entries) {
  const flagged = entries.filter(entry => entry.decision === 'fix');
  return '需要修改 ' + flagged.length + ' 项。';
}
