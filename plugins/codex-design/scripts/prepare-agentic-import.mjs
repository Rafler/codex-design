#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { readJsonFile, writeJsonFile } from "../src/types.mjs";

const TASKS = [
  {
    id: "styling-system",
    title: "Styling System",
    focus: [
      "Identify what actually drives styling: Tailwind, CSS variables, token files, theme providers, package-level design systems, and global CSS.",
      "Separate discovered facts from likely defaults.",
      "Flag contradictions between token files, CSS variables, screenshots, and existing DESIGN.md."
    ]
  },
  {
    id: "component-architecture",
    title: "Component Architecture",
    focus: [
      "Inspect reusable UI primitives and component APIs.",
      "Identify Button, Input, Card, Dialog, Tabs, Table, Tooltip, Toast, Form Field, Navigation, Empty State, Select, Badge, Popover, Accordion, and Pagination patterns.",
      "Summarize variants, states, props, composition rules, and files that should influence DESIGN.md."
    ]
  },
  {
    id: "brand-assets-layout",
    title: "Brand Assets And Layout",
    focus: [
      "Inspect logos, icons, screenshots, public image references, app shells, navigation, page layout, density, and product-specific visual rules.",
      "Identify what assets must be preserved exactly for Image Gen reference inputs.",
      "Flag missing brand evidence and layout assumptions that should stay in Open Questions."
    ]
  }
];

function parseArgs(argv) {
  const args = {
    repo: process.cwd(),
    sourceMap: ".codex-design/source-map.json",
    out: ".codex-design/agentic-import",
    reportsDir: ".codex-design/evidence/agent-reports"
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--repo") args.repo = argv[++i];
    else if (arg === "--source-map") args.sourceMap = argv[++i];
    else if (arg === "--out") args.out = argv[++i];
    else if (arg === "--reports") args.reportsDir = argv[++i];
    else throw new Error(`Unknown argument: ${arg}`);
  }
  args.repo = resolve(args.repo);
  args.sourceMap = resolveFrom(args.repo, args.sourceMap);
  args.out = resolveFrom(args.repo, args.out);
  args.reportsDir = resolveFrom(args.repo, args.reportsDir);
  return args;
}

function resolveFrom(base, value) {
  return isAbsolute(value) ? resolve(value) : resolve(base, value);
}

function displayPath(fromDir, filePath) {
  return relative(fromDir, filePath).replaceAll("\\", "/") || ".";
}

async function readEvidence(sourceMapPath, sourceMap, key, fallback) {
  const evidencePath = sourceMap.evidence?.[key];
  if (!evidencePath) return fallback;
  try {
    return await readJsonFile(resolve(sourceMapPath, "..", evidencePath));
  } catch {
    return fallback;
  }
}

function summarizeList(items, max = 40) {
  return Array.isArray(items) ? items.slice(0, max) : [];
}

function reportSchema() {
  return {
    schemaVersion: "1.0",
    scope: "styling-system | component-architecture | brand-assets-layout",
    summary: "Short factual summary.",
    findings: [
      {
        key: "stable.dot.separated.key",
        claim: "One specific design-system claim.",
        confidence: 0.8,
        evidence: [{ file: "path/from/repo/root", lines: [1, 10] }],
        designImplication: "How this should affect DESIGN.md."
      }
    ],
    conflicts: [
      {
        key: "colors.primary",
        severity: "low | medium | high",
        claim: "What conflicts.",
        options: [{ value: "candidate value", evidence: [{ file: "path", lines: [1, 1] }] }]
      }
    ],
    openQuestions: ["Question that cannot be answered from evidence."]
  };
}

function promptForTask({ task, repo, sourceMapPath, reportsDir, snapshot }) {
  const reportPath = join(reportsDir, `${task.id}.json`);
  return `You are an explorer agent for codex-design agentic import.

Target repo: ${repo}
Source map: ${sourceMapPath}
Required report path: ${reportPath}

Task: ${task.title}

Focus:
${task.focus.map((item) => `- ${item}`).join("\n")}

Known deterministic evidence snapshot:
\`\`\`json
${JSON.stringify(snapshot, null, 2)}
\`\`\`

Return only JSON matching this schema, and also write the same JSON to the required report path if your environment allows file edits:
\`\`\`json
${JSON.stringify(reportSchema(), null, 2)}
\`\`\`

Rules:
- Every finding needs file evidence. Use line numbers when practical.
- Do not invent visual rules, brand rules, components, or product facts.
- Use confidence below 0.65 for weak inference.
- Put unresolved assumptions in openQuestions, not findings.
- Conflicts should describe competing evidence, not preferences.
- Keep findings concise and actionable for DESIGN.md synthesis.`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const sourceMap = await readJsonFile(args.sourceMap);
  const components = await readEvidence(args.sourceMap, sourceMap, "components", []);
  const styling = await readEvidence(args.sourceMap, sourceMap, "styling", {});
  const assets = await readEvidence(args.sourceMap, sourceMap, "assets", []);
  const publicAssetLinks = await readEvidence(args.sourceMap, sourceMap, "publicAssetLinks", []);
  const repoDiscovery = await readEvidence(args.sourceMap, sourceMap, "repoDiscovery", {});
  const existingDesignMd = await readEvidence(args.sourceMap, sourceMap, "existingDesignMd", []);

  const snapshot = {
    repo: sourceMap.repo || args.repo,
    fileCount: repoDiscovery.fileCount ?? null,
    frameworks: repoDiscovery.frameworks || [],
    packageManagers: repoDiscovery.packageManagers || [],
    stylingLibraries: repoDiscovery.styling || [],
    existingDesignMd: summarizeList(existingDesignMd),
    componentCandidates: summarizeList(components),
    tokenFiles: summarizeList(styling.tokenFiles || []),
    cssVariables: summarizeList(styling.cssVariables || [], 24),
    colors: summarizeList(styling.colors || [], 24),
    fonts: summarizeList(styling.fonts || [], 12),
    assets: summarizeList(assets, 24),
    publicAssetLinks: summarizeList(publicAssetLinks, 16)
  };

  await mkdir(args.out, { recursive: true });
  await mkdir(args.reportsDir, { recursive: true });

  const tasks = TASKS.map((task) => ({
    id: task.id,
    title: task.title,
    agentType: "explorer",
    reportPath: join(args.reportsDir, `${task.id}.json`),
    promptPath: join(args.out, `${task.id}.prompt.md`),
    prompt: promptForTask({ task, repo: args.repo, sourceMapPath: args.sourceMap, reportsDir: args.reportsDir, snapshot })
  }));

  for (const task of tasks) {
    await writeFile(task.promptPath, `${task.prompt}\n`, "utf8");
  }

  const payload = {
    schemaVersion: "1.0",
    generatedAt: new Date().toISOString(),
    repo: args.repo,
    sourceMap: args.sourceMap,
    reportsDir: args.reportsDir,
    mergeCommand: `node scripts/merge-agent-reports.mjs --source-map ${displayPath(args.repo, args.sourceMap)} --reports ${displayPath(args.repo, args.reportsDir)}`,
    reportSchema: reportSchema(),
    tasks
  };

  await writeJsonFile(join(args.out, "explorer-tasks.json"), payload);
  await writeFile(join(args.out, "README.md"), `# codex-design agentic import

Run the deterministic extractor first, then use these explorer task prompts to collect interpretation that regex scanning cannot safely infer.

1. Send each \`*.prompt.md\` to an explorer agent.
2. Save each JSON report under \`${displayPath(args.repo, args.reportsDir)}\`.
3. Run:

\`\`\`bash
${payload.mergeCommand}
\`\`\`

The merge step validates reports and adds agent findings to \`.codex-design/source-map.json\` without letting agents directly write \`DESIGN.md\`.
`, "utf8");

  console.log(`wrote ${join(args.out, "explorer-tasks.json")}`);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
