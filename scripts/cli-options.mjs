// Shared by the CLI and the offline regression form. No filesystem access.
export function resolveCli(argv) {
  if (argv.includes('--version')) {
    return argv.length === 1 ? 'version' : 'invalid';
  }
  if (argv.includes('--help')) return 'help';
  const revision = argv[0] === '--revision';
  const files = revision ? argv.slice(1) : argv;
  if (![2,3].includes(files.length) || files.some(a => a.startsWith('--'))) return 'invalid';
  return revision ? 'revision' : 'anonymous';
}
