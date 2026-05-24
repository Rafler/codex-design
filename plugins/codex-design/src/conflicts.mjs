import { scoreConfidence } from './confidence.mjs';
import { createEvidence, groupEvidenceByClaim } from './evidence.mjs';
import { deterministicId, toArray } from './types.mjs';

export function detectConflicts(evidence, options = {}) {
  const conflicts = [];
  const groups = groupEvidenceByClaim(evidence);
  const valueKey = options.valueKey ?? defaultValueKey;

  for (const [claimKey, items] of groups.entries()) {
    const buckets = new Map();
    for (const item of items) {
      const key = valueKey(item.value);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(item);
    }

    if (buckets.size <= 1) continue;

    conflicts.push({
      id: deterministicId({ claimKey, values: [...buckets.keys()] }, { prefix: 'conflict', hint: claimKey }),
      claim: items[0].claim,
      claimKey,
      options: [...buckets.entries()].map(([value, optionEvidence]) => ({
        value: parseValueKey(value),
        evidence: optionEvidence,
        confidence: scoreConfidence(optionEvidence).score,
      })),
    });
  }

  return conflicts.sort((left, right) => left.id.localeCompare(right.id));
}

export function resolveConflict(conflict, options = {}) {
  const strategy = options.strategy ?? 'highest-confidence';
  const sourcePriority = toArray(options.sourcePriority).map(String);
  const candidates = toArray(conflict.options).map((candidate) => ({
    ...candidate,
    confidence: candidate.confidence ?? scoreConfidence(candidate.evidence).score,
  }));

  const ranked = [...candidates].sort((left, right) => compareCandidates(left, right, strategy, sourcePriority));
  const winner = ranked[0] ?? null;

  return {
    conflictId: conflict.id,
    claim: conflict.claim,
    strategy,
    resolved: Boolean(winner),
    value: winner?.value ?? null,
    confidence: winner?.confidence ?? 0,
    evidence: winner?.evidence ?? [],
    alternatives: ranked.slice(1),
  };
}

export function resolveConflicts(input, options = {}) {
  const conflicts = looksLikeConflicts(input) ? toArray(input) : detectConflicts(input, options);
  return {
    conflicts,
    resolutions: conflicts.map((conflict) => resolveConflict(conflict, options)),
  };
}

export function applyResolutions(evidence, resolutions) {
  const accepted = new Set(toArray(resolutions).flatMap((resolution) => toArray(resolution.evidence).map((item) => item.id)));
  const rejectedClaims = new Set(toArray(resolutions).map((resolution) => String(resolution.claim ?? '')));

  return toArray(evidence)
    .map(createEvidence)
    .filter((item) => !rejectedClaims.has(item.claim) || accepted.has(item.id));
}

function compareCandidates(left, right, strategy, sourcePriority) {
  if (strategy === 'source-priority' && sourcePriority.length) {
    const leftPriority = bestSourcePriority(left, sourcePriority);
    const rightPriority = bestSourcePriority(right, sourcePriority);
    if (leftPriority !== rightPriority) return leftPriority - rightPriority;
  }

  if (strategy === 'newest') {
    const leftDate = latestObservedAt(left);
    const rightDate = latestObservedAt(right);
    if (leftDate !== rightDate) return rightDate - leftDate;
  }

  if (right.confidence !== left.confidence) return right.confidence - left.confidence;
  return defaultValueKey(left.value).localeCompare(defaultValueKey(right.value));
}

function bestSourcePriority(candidate, sourcePriority) {
  const sourceIds = new Set(toArray(candidate.evidence).map((item) => String(item.sourceId)));
  const index = sourcePriority.findIndex((sourceId) => sourceIds.has(sourceId));
  return index === -1 ? Number.POSITIVE_INFINITY : index;
}

function latestObservedAt(candidate) {
  return Math.max(
    0,
    ...toArray(candidate.evidence).map((item) => {
      const time = Date.parse(item.observedAt || '');
      return Number.isFinite(time) ? time : 0;
    }),
  );
}

function looksLikeConflicts(input) {
  return toArray(input).every((item) => item && Array.isArray(item.options));
}

function defaultValueKey(value) {
  return JSON.stringify(value);
}

function parseValueKey(value) {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}
