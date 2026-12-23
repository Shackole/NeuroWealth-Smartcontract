import assert from "node:assert/strict";
import { summarize } from "./lighthouse-summary.mjs";

const config = { url: ["http://localhost:3000"], numberOfRuns: 3 };
const reports = [0.91, 0.01, 0.94].map(score => ({
  requestedUrl: "http://localhost:3000/",
  categories: Object.fromEntries(
    ["performance", "accessibility", "best-practices", "seo"].map(key => [key, { score }]),
  ),
}));
const result = summarize(config, reports);
assert.ok(result.complete);
assert.match(result.markdown, /91, 1, 94 \| 91/);
assert.match(summarize(config, reports.slice(1)).markdown, /INCOMPLETE/);
reports[0].categories.performance.score = null;
assert.equal(summarize(config, reports).complete, false);
