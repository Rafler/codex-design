import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { deterministicId, isPlainObject, stableStringify } from './types.mjs';

export function splitFrontmatter(content) {
  const text = String(content ?? '');
  if (!text.startsWith('---\n') && text !== '---') {
    return { frontmatter: '', body: text, hasFrontmatter: false };
  }

  const endIndex = text.indexOf('\n---', 4);
  if (endIndex === -1) {
    return { frontmatter: '', body: text, hasFrontmatter: false };
  }

  const afterFence = text.slice(endIndex + 4);
  return {
    frontmatter: text.slice(4, endIndex).trim(),
    body: afterFence.startsWith('\n') ? afterFence.slice(1) : afterFence,
    hasFrontmatter: true,
  };
}

export function parseFrontmatter(frontmatter) {
  const result = {};
  let currentKey = '';

  for (const rawLine of String(frontmatter ?? '').split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (!line.trim() || line.trimStart().startsWith('#')) continue;

    const listMatch = line.match(/^\s*-\s+(.*)$/);
    if (listMatch && currentKey) {
      if (!Array.isArray(result[currentKey])) result[currentKey] = [];
      result[currentKey].push(parseScalar(listMatch[1]));
      continue;
    }

    const keyMatch = line.match(/^([A-Za-z0-9_-]+):(?:\s*(.*))?$/);
    if (!keyMatch) continue;

    currentKey = keyMatch[1];
    const value = keyMatch[2] ?? '';
    result[currentKey] = value === '' ? [] : parseScalar(value);
  }

  return result;
}

export function stringifyFrontmatter(frontmatter = {}) {
  if (!isPlainObject(frontmatter)) {
    throw new TypeError('frontmatter must be a plain object');
  }

  const lines = [];
  for (const [key, value] of Object.entries(frontmatter).sort(([left], [right]) => left.localeCompare(right))) {
    if (Array.isArray(value)) {
      lines.push(`${key}:`);
      for (const item of value) lines.push(`  - ${formatScalar(item)}`);
    } else {
      lines.push(`${key}: ${formatScalar(value)}`);
    }
  }
  return lines.join('\n');
}

export function parseDesignBrief(content, options = {}) {
  const parts = splitFrontmatter(content);
  const frontmatter = parseFrontmatter(parts.frontmatter);
  const body = parts.body.trim();
  const title = frontmatter.title || firstHeading(body) || options.defaultTitle || 'Untitled Design';

  return {
    id: frontmatter.id || deterministicId({ title, body }, { prefix: 'brief', hint: title }),
    title,
    frontmatter,
    body,
    sections: parseMarkdownSections(body),
    hasFrontmatter: parts.hasFrontmatter,
  };
}

export async function readDesignBrief(filePath, options = {}) {
  const content = await readFile(filePath, 'utf8');
  return parseDesignBrief(content, { defaultTitle: path.basename(filePath, path.extname(filePath)), ...options });
}

export async function writeDesignBrief(filePath, brief, options = {}) {
  const frontmatter = stringifyFrontmatter({ ...(brief.frontmatter ?? {}), id: brief.id, title: brief.title });
  const body = String(brief.body ?? '').trim();
  await writeFile(filePath, `---\n${frontmatter}\n---\n\n${body}${options.trailingNewline === false ? '' : '\n'}`, 'utf8');
  return filePath;
}

export function designBriefSummary(brief) {
  return {
    id: brief.id,
    title: brief.title,
    sectionCount: brief.sections?.length ?? 0,
    frontmatter: brief.frontmatter ?? {},
  };
}

function parseMarkdownSections(body) {
  const sections = [];
  let current = null;

  for (const line of String(body ?? '').split(/\r?\n/)) {
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      current = {
        level: heading[1].length,
        title: heading[2].trim(),
        content: '',
      };
      sections.push(current);
    } else if (current) {
      current.content = `${current.content}${current.content ? '\n' : ''}${line}`;
    }
  }

  return sections.map((section) => ({ ...section, content: section.content.trim() }));
}

function firstHeading(body) {
  return String(body ?? '').match(/^#\s+(.+)$/m)?.[1]?.trim();
}

function parseScalar(value) {
  const trimmed = String(value ?? '').trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

function formatScalar(value) {
  if (typeof value === 'string') {
    return /^[A-Za-z0-9_./:@ -]*$/.test(value) ? value : JSON.stringify(value);
  }
  if (value == null || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return stableStringify(value);
}
