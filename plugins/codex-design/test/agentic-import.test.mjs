import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const pluginRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

async function writeJson(path, value) {
  await mkdir(resolve(path, ".."), { recursive: true });
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

function runScript(name, args, cwd = pluginRoot) {
  return spawnSync("node", [resolve(pluginRoot, "scripts", name), ...args], {
    cwd,
    encoding: "utf8"
  });
}

test("prepare-agentic-import writes explorer tasks with report targets", async () => {
  const root = await mkdtemp(join(tmpdir(), "codex-agentic-prepare-"));
  const sourceMapPath = join(root, ".codex-design", "source-map.json");
  await writeJson(sourceMapPath, {
    schemaVersion: "1.0",
    generatedAt: "2026-05-07T00:00:00.000Z",
    repo: root,
    sources: [{ id: "repo:root", type: "repo", uri: `file://${root}` }],
    claims: [],
    evidence: {
      components: "evidence/components.json",
      styling: "evidence/styling.json",
      assets: "evidence/assets.json"
    }
  });
  await writeJson(join(root, ".codex-design", "evidence", "components.json"), ["src/components/ui/button.tsx"]);
  await writeJson(join(root, ".codex-design", "evidence", "styling.json"), {
    tokenFiles: ["tailwind.config.ts"],
    cssVariables: [{ name: "primary", value: "#111111", path: "src/app.css" }]
  });
  await writeJson(join(root, ".codex-design", "evidence", "assets.json"), [
    { path: "public/logo.svg", kind: "logo", sizeBytes: 123 }
  ]);

  const result = runScript("prepare-agentic-import.mjs", [
    "--repo", root,
    "--source-map", sourceMapPath,
    "--out", join(root, ".codex-design", "agentic-import")
  ]);

  assert.equal(result.status, 0, result.stderr || result.stdout);
  const tasks = await readJson(join(root, ".codex-design", "agentic-import", "explorer-tasks.json"));
  assert.deepEqual(tasks.tasks.map((task) => task.id), [
    "styling-system",
    "component-architecture",
    "brand-assets-layout"
  ]);
  assert.ok(tasks.tasks.every((task) => task.agentType === "explorer"));
  assert.ok(tasks.tasks.every((task) => task.reportPath.includes(".codex-design/evidence/agent-reports/")));
  assert.ok(tasks.tasks[0].prompt.includes("Return only JSON"));
});

test("merge-agent-reports validates reports and merges findings into source-map", async () => {
  const root = await mkdtemp(join(tmpdir(), "codex-agentic-merge-"));
  const sourceMapPath = join(root, ".codex-design", "source-map.json");
  const reportsDir = join(root, ".codex-design", "evidence", "agent-reports");
  await writeJson(sourceMapPath, {
    schemaVersion: "1.0",
    generatedAt: "2026-05-07T00:00:00.000Z",
    repo: root,
    sources: [{ id: "repo:root", type: "repo", uri: `file://${root}` }],
    claims: [],
    evidence: {}
  });
  await writeJson(join(reportsDir, "styling-system.json"), {
    schemaVersion: "1.0",
    scope: "styling-system",
    summary: "Tailwind tokens drive the app shell.",
    findings: [
      {
        key: "styling.primary-token",
        claim: "The primary action color comes from the Tailwind primary token.",
        confidence: 0.86,
        evidence: [{ file: "tailwind.config.ts", lines: [12, 18] }],
        designImplication: "Promote the primary token into DESIGN.md colors."
      }
    ],
    conflicts: [
      {
        key: "colors.primary",
        severity: "medium",
        claim: "Primary differs between CSS and Tailwind.",
        options: [
          { value: "#111111", evidence: [{ file: "src/app.css", lines: [3, 3] }] },
          { value: "#222222", evidence: [{ file: "tailwind.config.ts", lines: [12, 12] }] }
        ]
      }
    ],
    openQuestions: ["Confirm whether marketing pages may use a separate accent color."]
  });

  const result = runScript("merge-agent-reports.mjs", [
    "--source-map", sourceMapPath,
    "--reports", reportsDir,
    "--out", sourceMapPath,
    "--summary", join(root, ".codex-design", "evidence", "agent-reports-summary.json"),
    "--conflicts", join(root, ".codex-design", "conflicts.json")
  ]);

  assert.equal(result.status, 0, result.stderr || result.stdout);
  const sourceMap = await readJson(sourceMapPath);
  assert.equal(sourceMap.evidence.agentReports, "evidence/agent-reports-summary.json");
  assert.ok(sourceMap.sources.some((source) => source.id === "agent-report:styling-system"));
  assert.ok(sourceMap.claims.some((claim) => claim.key === "agent.finding.styling.primary-token"));
  assert.ok(sourceMap.claims.some((claim) => claim.key === "agent.openQuestion.styling-system.1"));

  const summary = await readJson(join(root, ".codex-design", "evidence", "agent-reports-summary.json"));
  assert.equal(summary.reports.length, 1);
  assert.equal(summary.findings.length, 1);
  assert.equal(summary.openQuestions.length, 1);

  const conflicts = await readJson(join(root, ".codex-design", "conflicts.json"));
  assert.equal(conflicts.conflicts.length, 1);
  assert.equal(conflicts.conflicts[0].source, "agent-report:styling-system");
});

test("synthesize-design-md includes high-confidence agentic findings", async () => {
  const root = await mkdtemp(join(tmpdir(), "codex-agentic-synthesize-"));
  const sourceMapPath = join(root, ".codex-design", "source-map.json");
  const reportsDir = join(root, ".codex-design", "evidence", "agent-reports");
  await writeJson(sourceMapPath, {
    schemaVersion: "1.0",
    generatedAt: "2026-05-07T00:00:00.000Z",
    repo: root,
    sources: [{ id: "repo:root", type: "repo", uri: `file://${root}` }],
    claims: [],
    evidence: {}
  });
  await writeJson(join(reportsDir, "component-architecture.json"), {
    schemaVersion: "1.0",
    scope: "component-architecture",
    summary: "Buttons and dialogs are centralized in UI primitives.",
    findings: [
      {
        key: "components.button-variants",
        claim: "Buttons expose intent and size variants through a shared primitive.",
        confidence: 0.9,
        evidence: [{ file: "src/components/ui/button.tsx", lines: [8, 42] }],
        designImplication: "DESIGN.md should define button intent, size, focus, disabled, and loading states."
      }
    ],
    conflicts: [],
    openQuestions: []
  });
  const merge = runScript("merge-agent-reports.mjs", [
    "--source-map", sourceMapPath,
    "--reports", reportsDir
  ]);
  assert.equal(merge.status, 0, merge.stderr || merge.stdout);

  const designPath = join(root, "DESIGN.md");
  const synthesize = runScript("synthesize-design-md.mjs", [
    "--source-map", sourceMapPath,
    "--out", designPath
  ]);
  assert.equal(synthesize.status, 0, synthesize.stderr || synthesize.stdout);
  const design = await readFile(designPath, "utf8");
  assert.match(design, /Buttons expose intent and size variants/);
  assert.match(design, /button intent, size, focus, disabled, and loading states/);
});
