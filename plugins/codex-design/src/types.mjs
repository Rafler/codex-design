import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const JSON_SPACES = 2;

export class CodexDesignError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = 'CodexDesignError';
    this.code = options.code ?? 'CODEX_DESIGN_ERROR';
    this.cause = options.cause;
  }
}

export function isPlainObject(value) {
  return Object.prototype.toString.call(value) === '[object Object]';
}

export function assertPlainObject(value, name = 'value') {
  if (!isPlainObject(value)) {
    throw new TypeError(`${name} must be a plain object`);
  }
  return value;
}

export function toArray(value) {
  if (value == null) return [];
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' && typeof value[Symbol.iterator] === 'function') {
    return [...value];
  }
  return [value];
}

export function uniqueSorted(values) {
  return [...new Set(toArray(values).filter((value) => value !== '' && value != null).map(String))].sort();
}

export function normalizePath(value) {
  if (!value) return '';
  return String(value).replaceAll(path.sep, '/').replace(/\/+/g, '/');
}

export function relativePath(fromDir, filePath) {
  return normalizePath(path.relative(fromDir, filePath));
}

export function canonicalize(value) {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, canonicalize(item)]),
    );
  }

  return value;
}

export function stableStringify(value, spaces = 0) {
  return JSON.stringify(canonicalize(value), null, spaces);
}

export function hashValue(value, algorithm = 'sha256') {
  return createHash(algorithm).update(stableStringify(value)).digest('hex');
}

export function sanitizeIdPart(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function deterministicId(input, options = {}) {
  const prefix = sanitizeIdPart(options.prefix ?? 'id') || 'id';
  const length = Math.max(4, Number(options.length ?? 12));
  const hint = sanitizeIdPart(options.hint ?? input?.title ?? input?.name ?? input?.path ?? input?.url);
  const hash = hashValue(input).slice(0, length);
  return hint ? `${prefix}-${hint.slice(0, 32)}-${hash}` : `${prefix}-${hash}`;
}

export async function readJsonFile(filePath, options = {}) {
  const { allowMissing = false, defaultValue = null } = options;

  try {
    const raw = await readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (error) {
    if (allowMissing && error.code === 'ENOENT') {
      return defaultValue;
    }

    if (error instanceof SyntaxError) {
      throw new CodexDesignError(`Invalid JSON in ${filePath}: ${error.message}`, {
        code: 'INVALID_JSON',
        cause: error,
      });
    }

    throw error;
  }
}

export async function writeJsonFile(filePath, value, options = {}) {
  const {
    createDirs = true,
    spaces = JSON_SPACES,
    trailingNewline = true,
    atomic = true,
  } = options;

  if (createDirs) {
    await mkdir(path.dirname(filePath), { recursive: true });
  }

  const body = `${stableStringify(value, spaces)}${trailingNewline ? '\n' : ''}`;

  if (!atomic) {
    await writeFile(filePath, body, 'utf8');
    return filePath;
  }

  const tempPath = path.join(
    path.dirname(filePath),
    `.${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`,
  );
  await writeFile(tempPath, body, 'utf8');
  await rename(tempPath, filePath);
  return filePath;
}

export function sortById(items) {
  return [...toArray(items)].sort((left, right) => String(left.id ?? '').localeCompare(String(right.id ?? '')));
}
