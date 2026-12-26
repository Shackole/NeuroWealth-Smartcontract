// Preload in each Node process. Only the suite child has a test file as argv[1].
const fs = require('node:fs');
const path = require('node:path');
const suite = process.argv[1];
if (suite && /\.test\.tsx?$/.test(suite)) {
  const file = path.relative(process.cwd(), suite);
  process.once('exit', () => {
    try {
      const ms = Math.round(process.uptime() * 1000);
      fs.appendFileSync(process.env.SUITE_TIMINGS, JSON.stringify({ file, ms }) + '\n');
    } catch {
      // Reporting must never change the suite's exit status.
    }
  });
}
