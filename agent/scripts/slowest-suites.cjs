const fs = require('node:fs');
const timings = [];
const input = process.argv[2];
if (fs.existsSync(input)) {
  for (const line of fs.readFileSync(input, 'utf8').split('\n')) {
    try {
      const { file, ms } = JSON.parse(line);
      if (typeof file === 'string' && file && Number.isFinite(ms) && ms >= 0) {
        timings.push({ file, ms });
      }
    } catch {
      // Ignore incomplete records left by interrupted processes.
    }
  }
}
timings.sort((a, b) => b.ms - a.ms || a.file.localeCompare(b.file, 'en'));
const lines = ['## Slowest agent suites', ''];
if (!timings.length) {
  lines.push('Suite timings unavailable.');
} else {
  lines.push('| Suite | Duration (ms) |', '| --- | ---: |');
  for (const { file, ms } of timings.slice(0, 10)) {
    const name = file.replace(/[`|\r\n]/g, '?');
    lines.push(`| \`${name}\` | ${ms} |`);
  }
}
process.stdout.write(lines.join('\n') + '\n');
