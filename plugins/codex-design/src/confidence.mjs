import { createEvidence, summarizeEvidence } from './evidence.mjs';
import { toArray } from './types.mjs';

export const DEFAULT_KIND_WEIGHTS = Object.freeze({
  brief: 0.72,
  source: 0.82,
  visual: 0.76,
  code: 0.8,
  test: 0.9,
  review: 0.68,
  manual: 0.5,
});

export function clampConfidence(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(1, Math.max(0, number));
}

export function confidenceLabel(score) {
  const value = clampConfidence(score);
  if (value >= 0.85) return 'high';
  if (value >= 0.55) return 'medium';
  if (value > 0) return 'low';
  return 'unknown';
}

export function combineConfidence(scores, options = {}) {
  const values = toArray(scores).map(clampConfidence).filter((value) => value > 0);
  if (!values.length) return 0;

  const mode = options.mode ?? 'noisy-or';
  if (mode === 'average') {
    return roundConfidence(values.reduce((sum, value) => sum + value, 0) / values.length);
  }

  const missProbability = values.reduce((product, value) => product * (1 - value), 1);
  return roundConfidence(1 - missProbability);
}

export function scoreEvidence(evidence, options = {}) {
  const item = createEvidence(evidence);
  const weights = { ...DEFAULT_KIND_WEIGHTS, ...options.kindWeights };
  const kindWeight = weights[item.kind] ?? DEFAULT_KIND_WEIGHTS.manual;
  return roundConfidence(clampConfidence(item.confidence) * kindWeight);
}

export function scoreConfidence(input = {}, options = {}) {
  const evidence = Array.isArray(input) ? input : input.evidence;
  const base = clampConfidence(Array.isArray(input) ? options.base : input.base ?? options.base ?? 0);
  const conflictPenalty = clampConfidence(Array.isArray(input) ? options.conflictPenalty : input.conflictPenalty ?? options.conflictPenalty ?? 0);
  const scores = toArray(evidence).map((item) => scoreEvidence(item, options));
  const combined = combineConfidence(base ? [base, ...scores] : scores, options);

  return {
    score: roundConfidence(combined * (1 - conflictPenalty)),
    label: confidenceLabel(combined * (1 - conflictPenalty)),
    evidence: summarizeEvidence(evidence),
  };
}

export function rankByConfidence(items, scoreSelector = (item) => item.confidence ?? item.score ?? 0) {
  return [...toArray(items)].sort((left, right) => {
    const scoreDelta = clampConfidence(scoreSelector(right)) - clampConfidence(scoreSelector(left));
    if (scoreDelta !== 0) return scoreDelta;
    return String(left.id ?? '').localeCompare(String(right.id ?? ''));
  });
}

function roundConfidence(value) {
  return Number(clampConfidence(value).toFixed(3));
}
