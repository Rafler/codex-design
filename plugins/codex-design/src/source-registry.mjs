import { deterministicId, isPlainObject, readJsonFile, sortById, toArray, writeJsonFile } from './types.mjs';

export const SOURCE_TYPES = Object.freeze([
  'brief',
  'repo',
  'design-md',
  'component',
  'style',
  'github',
  'fig',
  'screenshot',
  'asset',
  'code',
  'doc',
  'url',
  'web',
  'notes',
  'manual',
  'agent-report',
]);

export class SourceRegistry {
  constructor(sources = []) {
    this.sources = new Map();
    for (const source of toArray(sources)) {
      this.add(source);
    }
  }

  add(source) {
    const normalized = normalizeSource(source);
    const existing = this.sources.get(normalized.id);
    this.sources.set(normalized.id, existing ? mergeSource(existing, normalized) : normalized);
    return this.sources.get(normalized.id);
  }

  addMany(sources) {
    for (const source of toArray(sources)) {
      this.add(source);
    }
    return this;
  }

  get(id) {
    return this.sources.get(String(id));
  }

  has(id) {
    return this.sources.has(String(id));
  }

  list() {
    return sortById(this.sources.values());
  }

  find(predicate) {
    return this.list().filter(predicate);
  }

  toJSON() {
    return { sources: this.list() };
  }

  async write(filePath, options = {}) {
    await writeJsonFile(filePath, this.toJSON(), options);
    return filePath;
  }

  static fromJSON(value = {}) {
    return new SourceRegistry(Array.isArray(value) ? value : value.sources ?? []);
  }

  static async read(filePath, options = {}) {
    const data = await readJsonFile(filePath, options);
    return SourceRegistry.fromJSON(data ?? {});
  }
}

export function createSourceId(source) {
  return deterministicId(
    {
      type: source.type,
      title: source.title,
      path: source.path,
      url: source.url,
      locator: source.locator,
    },
    { prefix: 'src', hint: source.title || source.path || source.url || source.type },
  );
}

export function normalizeSource(source = {}) {
  if (!isPlainObject(source)) {
    throw new TypeError('source must be a plain object');
  }

  const normalized = {
    id: source.id ? String(source.id) : '',
    type: normalizeSourceType(source.type),
    title: String(source.title ?? source.name ?? '').trim(),
    uri: source.uri ? String(source.uri) : source.url ? String(source.url) : source.path ? String(source.path) : '',
    localPath: source.localPath ? String(source.localPath) : source.path ? String(source.path) : '',
    discoveredBy: source.discoveredBy ? String(source.discoveredBy) : 'manual',
    precedence: source.precedence == null ? 50 : Number(source.precedence),
    extractedAt: source.extractedAt ? String(source.extractedAt) : new Date().toISOString(),
    evidenceRefs: Array.isArray(source.evidenceRefs) ? source.evidenceRefs.map(String) : [],
    path: source.path ? String(source.path) : '',
    url: source.url ? String(source.url) : '',
    locator: source.locator ? String(source.locator) : '',
    confidence: source.confidence == null ? null : clampNullable(source.confidence),
    metadata: isPlainObject(source.metadata) ? source.metadata : {},
  };

  return {
    ...normalized,
    id: normalized.id || createSourceId(normalized),
  };
}

export function normalizeSourceType(type = 'manual') {
  const value = String(type || 'manual').toLowerCase();
  return SOURCE_TYPES.includes(value) ? value : 'manual';
}

export async function readSourceRegistry(filePath, options = {}) {
  return SourceRegistry.read(filePath, options);
}

export async function writeSourceRegistry(filePath, registry, options = {}) {
  const value = registry instanceof SourceRegistry ? registry.toJSON() : SourceRegistry.fromJSON(registry).toJSON();
  return writeJsonFile(filePath, value, options);
}

function mergeSource(left, right) {
  return {
    ...left,
    ...right,
    metadata: { ...left.metadata, ...right.metadata },
    confidence: right.confidence ?? left.confidence,
  };
}

function clampNullable(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.min(1, Math.max(0, number));
}
