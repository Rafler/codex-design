import { deterministicId, isPlainObject, toArray } from './types.mjs';

export const EVIDENCE_KINDS = Object.freeze([
  'brief',
  'source',
  'visual',
  'code',
  'test',
  'review',
  'manual',
]);

export function normalizeEvidenceKind(kind = 'manual') {
  const value = String(kind || 'manual').toLowerCase();
  return EVIDENCE_KINDS.includes(value) ? value : 'manual';
}

export function createEvidence(input = {}) {
  const evidence = normalizeEvidence(input);
  return {
    ...evidence,
    id: evidence.id || deterministicId(
      {
        kind: evidence.kind,
        sourceId: evidence.sourceId,
        claim: evidence.claim,
        value: evidence.value,
        locator: evidence.locator,
      },
      { prefix: 'ev', hint: evidence.claim },
    ),
  };
}

export function normalizeEvidence(input = {}) {
  if (!isPlainObject(input)) {
    throw new TypeError('evidence must be a plain object');
  }

  return {
    id: input.id ? String(input.id) : '',
    kind: normalizeEvidenceKind(input.kind),
    sourceId: input.sourceId ? String(input.sourceId) : '',
    claim: String(input.claim ?? '').trim(),
    value: input.value ?? null,
    locator: input.locator ? String(input.locator) : '',
    confidence: clampConfidence(input.confidence ?? 0.5),
    observedAt: input.observedAt ? String(input.observedAt) : '',
    metadata: isPlainObject(input.metadata) ? input.metadata : {},
  };
}

export function mergeEvidence(...evidenceSets) {
  const merged = new Map();

  for (const item of evidenceSets.flatMap(toArray).map(createEvidence)) {
    const existing = merged.get(item.id);
    merged.set(item.id, existing ? mergeEvidenceItem(existing, item) : item);
  }

  return [...merged.values()].sort((left, right) => left.id.localeCompare(right.id));
}

export function groupEvidenceByClaim(evidence) {
  const groups = new Map();

  for (const item of toArray(evidence).map(createEvidence)) {
    const key = normalizeClaimKey(item.claim);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }

  return groups;
}

export function normalizeClaimKey(claim) {
  return String(claim ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function summarizeEvidence(evidence) {
  const items = toArray(evidence).map(createEvidence);
  const byKind = Object.fromEntries(EVIDENCE_KINDS.map((kind) => [kind, 0]));

  for (const item of items) {
    byKind[item.kind] = (byKind[item.kind] ?? 0) + 1;
  }

  return {
    count: items.length,
    byKind,
    averageConfidence: items.length
      ? Number((items.reduce((sum, item) => sum + item.confidence, 0) / items.length).toFixed(3))
      : 0,
  };
}

function mergeEvidenceItem(left, right) {
  return {
    ...left,
    ...right,
    confidence: Math.max(left.confidence, right.confidence),
    metadata: { ...left.metadata, ...right.metadata },
  };
}

function clampConfidence(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0.5;
  return Math.min(1, Math.max(0, number));
}
