import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const categories = ["performance", "accessibility", "best-practices", "seo"];

export function summarize({ url, numberOfRuns: count }, reports) {
  if (![3, 5, 7].includes(count)) throw new Error("Expected 3, 5 or 7 runs");
  const lines = ["## Lighthouse scores", "", "| Target | Category | Readings (0–100) | Median |", "|---|---|---|---|"];
  let complete = true;
  for (const target of url) {
    const runs = reports.filter(r => r?.requestedUrl === target || r?.requestedUrl === new URL(target).href);
    for (const category of categories) {
      const values = runs.map(r => {
        const score = r.runtimeError ? null : r.categories?.[category]?.score;
        return Number.isFinite(score) && score >= 0 && score <= 1 ? Math.round(score * 100) : null;
      });
      const valid = values.filter(v => v !== null).sort((a, b) => a - b);
      const ok = runs.length === count && valid.length === count;
      complete &&= ok;
      const median = ok ? valid[Math.floor(count / 2)] : `INCOMPLETE (${valid.length}/${count} valid, ${runs.length} received)`;
      lines.push(`| ${target} | ${category} | ${values.map(v => v ?? "invalid").join(", ")} | ${median} |`);
    }
  }
  return { complete, markdown: lines.join("\n") };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = JSON.parse(readFileSync(".lighthouserc.json", "utf8"));
  const dir = ".lighthouseci";
  const reports = [];
  for (const file of existsSync(dir) ? readdirSync(dir).sort() : []) {
    if (!/^lhr-.*\.json$/.test(file)) continue;
    try {
      reports.push(JSON.parse(readFileSync(join(dir, file), "utf8")));
    } catch {
      console.log("**INCOMPLETE** — unreadable Lighthouse report");
      process.exitCode = 1;
    }
  }
  const result = summarize(config.ci.collect, reports);
  console.log(result.markdown);
  if (!result.complete) process.exitCode = 1;
}
