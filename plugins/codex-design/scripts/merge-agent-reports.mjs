#!/usr/bin/env node
import { readdir } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { createHash } from "node:crypto";
import { readJsonFile, writeJsonFile } from "../src/types.mjs";

function parseArgs(argv) {
  const args = {
    sourceMap: ".codex-design/source-map.json",
    reports: ".codex-design/evidence/agent-reports",
    out: "",
    summary: "",
    conflicts: "",
    allowEmpty: false
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--source-map") args.sourceMap = argv[++i];
    else if (arg === "--reports") args.reports = argv[++i];
    else if (arg === "--out") args.out = argv[++i];
    else if (arg === "--summary") args.summary = argv[++i];
    else if (arg === "--conflicts") args.conflicts = argv[++i];
    else if (arg === "--allow-empty") args.allowEmpty = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  args.sourceMap = resolve(args.sourceMap);
  const evidenceRoot = resolve(dirname(args.sourceMap), "evidence");
  args.reports = resolveFrom(process.cwd(), args.reports);
  args.out = args.out ? resolveFrom(process.cwd(), args.out) : args.sourceMap;
  args.summary = args.summary ? resolveFrom(process.cwd(), args.summary) : resolve(evidenceRoot, "agent-reports-summary.json");
  args.conflicts = args.conflicts ? resolveFrom(process.cwd(), args.conflicts) : resolve(dirname(args.sourceMap), "conflicts.json");
  return args;
}

function resolveFrom(base, value) {
  return isAbsolute(value) ? resolve(value) : resolve(base, value);
}

function rel(fromDir, filePath) {
  return relative(fromDir, filePath).replaceAll("\\", "/");
}

function slug(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "item";
}

function keyPath(value) {
  return String(value ?? "")
    .split(".")
    .map(slug)
    .filter(Boolean)
    .join(".");
}

function stableId(prefix, value) {
  const hash = createHash("sha1").update(JSON.stringify(value)).digest("hex").slice(0, 12);
  return `${prefix}:${hash}`;
}

function assertObject(value, name) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${name} must be an object`);
  }
}

function normalizeConfidence(value, name) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1) {
    throw new Error(`${name} confidence must be a number from 0 to 1`);
  }
  return number;
}

function normalizeEvidence(items = [], name) {
  if (!Array.isArray(items)) throw new Error(`${name}.evidence must be an array`);
  if (!items.length) throw new Error(`${name}.evidence must include at least one file reference`);
  return items.map((item, index) => {
    assertObject(item, `${name}.evidence[${index}]`);
    if (!item.file) throw new Error(`${name}.evidence[${index}].file is required`);
    return {
      file: String(item.file),
      lines: Array.isArray(item.lines) ? item.lines.map(Number).filter(Number.isFinite) : []
    };
  });
}

function normalizeReport(report, filePath) {
  assertObject(report, filePath);
  const scope = slug(report.scope);
  if (!scope) throw new Error(`${filePath} scope is required`);
  if (!Array.isArray(report.findings)) throw new Error(`${filePath} findings must be an array`);
  const findings = report.findings.map((finding, index) => {
    assertObject(finding, `${filePath}.findings[${index}]`);
    if (!finding.claim) throw new Error(`${filePath}.findings[${index}].claim is required`);
    return {
      key: keyPath(finding.key || `${scope}.${index + 1}`),
      claim: String(finding.claim),
      confidence: normalizeConfidence(finding.confidence, `${filePath}.findings[${index}]`),
      evidence: normalizeEvidence(finding.evidence || [], `${filePath}.findings[${index}]`),
      designImplication: String(finding.designImplication || "")
    };
  });
  const conflicts = Array.isArray(report.conflicts) ? report.conflicts.map((conflict, index) => {
    assertObject(conflict, `${filePath}.conflicts[${index}]`);
    return {
      id: stableId("agent-conflict", { scope, conflict }),
      source: `agent-report:${scope}`,
      key: keyPath(conflict.key || `${scope}.conflict.${index + 1}`),
      severity: ["low", "medium", "high"].includes(conflict.severity) ? conflict.severity : "medium",
      claim: String(conflict.claim || conflict.key || "Agent-reported conflict"),
      options: Array.isArray(conflict.options) ? conflict.options : [],
      evidence: Array.isArray(conflict.evidence) ? conflict.evidence : []
    };
  }) : [];
  const openQuestions = Array.isArray(report.openQuestions) ? report.openQuestions.map(String).filter(Boolean) : [];
  const averageConfidence = findings.length
    ? findings.reduce((sum, item) => sum + item.confidence, 0) / findings.length
    : 0;
  return {
    schemaVersion: report.schemaVersion || "1.0",
    scope,
    summary: String(report.summary || ""),
    findings,
    conflicts,
    openQuestions,
    filePath,
    averageConfidence
  };
}

async function readReports(reportsDir) {
  const entries = await readdir(reportsDir, { withFileTypes: true }).catch(() => []);
  const files = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => join(reportsDir, entry.name))
    .sort();
  const reports = [];
  for (const file of files) {
    reports.push(normalizeReport(await readJsonFile(file), file));
  }
  return reports;
}

function sourceForReport(report, sourceMapDir) {
  return {
    id: `agent-report:${report.scope}`,
    type: "agent-report",
    uri: `agent-report:${rel(sourceMapDir, report.filePath)}`,
    localPath: rel(sourceMapDir, report.filePath),
    discoveredBy: "explorer-agent",
    precedence: 90,
    confidence: Number(report.averageConfidence.toFixed(4)),
    extractedAt: new Date().toISOString(),
    evidenceRefs: [rel(sourceMapDir, report.filePath)],
    metadata: {
      scope: report.scope,
      summary: report.summary,
      findingCount: report.findings.length,
      conflictCount: report.conflicts.length,
      openQuestionCount: report.openQuestions.length
    }
  };
}

function claimForFinding(report, finding, index) {
  return {
    id: stableId("claim", { source: report.scope, finding, index }),
    key: `agent.finding.${finding.key}`,
    value: {
      claim: finding.claim,
      designImplication: finding.designImplication,
      evidence: finding.evidence
    },
    sourceId: `agent-report:${report.scope}`,
    confidence: finding.confidence,
    metadata: { scope: report.scope, agentic: true }
  };
}

function claimForQuestion(report, question, index) {
  return {
    id: stableId("claim", { source: report.scope, question, index }),
    key: `agent.openQuestion.${report.scope}.${index + 1}`,
    value: question,
    sourceId: `agent-report:${report.scope}`,
    confidence: 0.45,
    metadata: { scope: report.scope, agentic: true }
  };
}

function mergeById(existing, incoming) {
  const map = new Map();
  for (const item of existing) map.set(item.id, item);
  for (const item of incoming) map.set(item.id, item);
  return [...map.values()].sort((left, right) => String(left.id).localeCompare(String(right.id)));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const sourceMap = await readJsonFile(args.sourceMap);
  const sourceMapDir = dirname(args.sourceMap);
  const reports = await readReports(args.reports);
  if (!reports.length && !args.allowEmpty) {
    throw new Error(`No agent reports found in ${args.reports}`);
  }

  const sources = reports.map((report) => sourceForReport(report, sourceMapDir));
  const findingClaims = reports.flatMap((report) => report.findings.map((finding, index) => claimForFinding(report, finding, index)));
  const questionClaims = reports.flatMap((report) => report.openQuestions.map((question, index) => claimForQuestion(report, question, index)));
  const agentClaims = [...findingClaims, ...questionClaims];
  const nonAgentSources = (sourceMap.sources || []).filter((source) => !String(source.id || "").startsWith("agent-report:"));
  const nonAgentClaims = (sourceMap.claims || []).filter((claim) => !String(claim.sourceId || "").startsWith("agent-report:"));
  const summary = {
    schemaVersion: "1.0",
    generatedAt: new Date().toISOString(),
    reports: reports.map((report) => ({
      scope: report.scope,
      path: rel(sourceMapDir, report.filePath),
      summary: report.summary,
      findingCount: report.findings.length,
      conflictCount: report.conflicts.length,
      openQuestionCount: report.openQuestions.length,
      averageConfidence: Number(report.averageConfidence.toFixed(4))
    })),
    findings: reports.flatMap((report) => report.findings.map((finding) => ({
      scope: report.scope,
      ...finding
    }))),
    conflicts: reports.flatMap((report) => report.conflicts),
    openQuestions: reports.flatMap((report) => report.openQuestions.map((question) => ({ scope: report.scope, question })))
  };

  const nextSourceMap = {
    ...sourceMap,
    generatedAt: sourceMap.generatedAt || new Date().toISOString(),
    sources: mergeById(nonAgentSources, sources),
    claims: mergeById(nonAgentClaims, agentClaims),
    evidence: {
      ...(sourceMap.evidence || {}),
      agentReports: rel(sourceMapDir, args.summary)
    }
  };

  const existingConflicts = await readJsonFile(args.conflicts, { allowMissing: true, defaultValue: { schemaVersion: "1.0", conflicts: [] } });
  const nonAgentConflicts = (existingConflicts.conflicts || []).filter((conflict) => !String(conflict.source || "").startsWith("agent-report:"));
  const conflicts = {
    schemaVersion: "1.0",
    generatedAt: new Date().toISOString(),
    conflicts: [...nonAgentConflicts, ...summary.conflicts]
  };

  await writeJsonFile(args.summary, summary);
  await writeJsonFile(args.out, nextSourceMap);
  await writeJsonFile(args.conflicts, conflicts);
  console.log(`merged ${reports.length} agent report${reports.length === 1 ? "" : "s"} into ${args.out}`);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
