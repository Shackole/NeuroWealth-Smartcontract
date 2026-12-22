import {readFileSync, realpathSync, statSync} from 'node:fs';
import {isAbsolute, resolve, sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {load} from 'js-yaml';
import GithubSlugger from 'github-slugger';
import {fromMarkdown} from 'mdast-util-from-markdown';
import {toString} from 'mdast-util-to-string';
import {visit} from 'unist-util-visit';

function sections(file) {
  const slugger = new GithubSlugger();
  const ids = new Set();
  visit(fromMarkdown(readFileSync(file, 'utf8')), 'heading', heading => {
    ids.add(slugger.slug(toString(heading).trim()));
  });
  return ids;
}

function problem(root, target, cache) {
  if (typeof target !== 'string' || !target.trim()) return 'empty reference';
  // External HTTP(S) links are exempt. Never fetch URLs from a pull request.
  if (/^https?:\/\//i.test(target)) {
    return URL.canParse(target) ? null : 'invalid external URL';
  }
  if (/^[a-z][\w+.-]*:/i.test(target)) return 'unsupported scheme';
  const [path, ...fragment] = target.split('#');
  const local = decodeURIComponent(path);
  if (isAbsolute(local)) return 'expected repository-relative path';
  const file = realpathSync(resolve(root, local));
  if (!file.startsWith(root + sep) || !statSync(file).isFile()) return 'invalid file';
  if (fragment.length) {
    if (!cache.has(file)) cache.set(file, sections(file));
    if (!cache.get(file).has(decodeURIComponent(fragment.join('#')))) return 'missing section';
  }
}

export function check(root, yaml) {
  const errors = [];
  const cache = new Map();
  for (const group of load(yaml).groups) {
    for (const {alert, annotations} of group.rules) {
      if (!alert || !annotations) continue;
      for (const key of ['runbook', 'runbook_url']) {
        if (!Object.hasOwn(annotations, key)) continue;
        const target = annotations[key];
        let reason;
        try {
          reason = problem(realpathSync(root), target, cache);
        } catch (error) {
          reason = error.code === 'ENOENT' ? 'missing file' : 'invalid or unreadable target';
        }
        if (reason) errors.push(`${alert}: ${target} (${reason})`);
      }
    }
  }
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = check('.', readFileSync(process.argv[2], 'utf8'));
  for (const error of errors) console.error(error);
  if (errors.length) process.exitCode = 1;
}
