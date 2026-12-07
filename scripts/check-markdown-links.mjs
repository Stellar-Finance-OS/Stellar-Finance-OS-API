#!/usr/bin/env node
// Fails if a tracked Markdown file has a relative link to a missing file, or an anchor (#heading)
// that doesn't match a heading in the target file. External (http, mailto) links are not checked.
// Usage: node scripts/check-markdown-links.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const files = execFileSync('git', ['ls-files', '-z', '--', '*.md'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);

/** GitHub's heading → anchor rule: lowercase, drop punctuation, each space becomes a hyphen. */
function slugify(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

/** Removes fenced code blocks so headings and links inside examples are ignored. */
function withoutFences(markdown) {
  return markdown.replace(/^(```|~~~)[\s\S]*?^\1/gm, '');
}

const anchorCache = new Map();
function anchorsOf(file) {
  if (!anchorCache.has(file)) {
    const seen = new Map();
    const anchors = new Set();
    for (const match of withoutFences(readFileSync(file, 'utf8')).matchAll(
      /^#{1,6}\s+(.+?)\s*#*$/gm,
    )) {
      const base = slugify(match[1]);
      const count = seen.get(base) ?? 0;
      anchors.add(count === 0 ? base : `${base}-${count}`);
      seen.set(base, count + 1);
    }
    anchorCache.set(file, anchors);
  }
  return anchorCache.get(file);
}

const problems = [];
for (const file of files) {
  const abs = join(root, file);
  const text = withoutFences(readFileSync(abs, 'utf8'));
  for (const match of text.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const target = match[1];
    if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue; // http:, https:, mailto:, ...
    const [path, anchor] = target.split('#');
    const targetFile = path ? resolve(dirname(abs), decodeURI(path)) : abs;
    if (!existsSync(targetFile)) {
      problems.push(`${file}: missing file ${target}`);
      continue;
    }
    if (anchor && statSync(targetFile).isFile() && targetFile.endsWith('.md')) {
      if (!anchorsOf(targetFile).has(decodeURIComponent(anchor))) {
        problems.push(`${file}: no heading #${anchor} in ${relative(root, targetFile)}`);
      }
    }
  }
}

if (problems.length > 0) {
  console.error(`Broken Markdown links (${problems.length}):`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
console.log(`Checked relative links in ${files.length} Markdown files: all resolve.`);
