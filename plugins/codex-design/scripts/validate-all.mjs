#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const args = { json: false, strict: false, skip: new Set() };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--json") args.json = true;
    else if (arg === "--strict") args.strict = true;
    else if (arg === "--skip") args.skip = new Set(argv[++i].split(",").filter(Boolean));
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

function run(id, command, args) {
  const result = spawnSync(command, args, { cwd: pluginRoot, encoding: "utf8" });
  return {
    id,
    ok: result.status === 0,
    status: result.status,
    stdout: result.stdout.trim(),
    stderr: result.stderr.trim()
  };
}

try {
  const args = parseArgs(process.argv.slice(2));
  const checks = [];
  if (!args.skip.has("prereqs")) checks.push(run("prereqs", "node", ["scripts/check-prereqs.mjs", "--strict", "--require", "imagegen,imagegen-cli"]));
  if (!args.skip.has("manifest")) checks.push(run("manifest", "node", ["scripts/validate-manifest.mjs", "--strict"]));
  if (!args.skip.has("skills")) checks.push(run("skills", "node", ["scripts/validate-skills.mjs"]));
  if (!args.skip.has("templates")) checks.push(run("templates", "node", ["scripts/validate-templates.mjs"]));
  if (!args.skip.has("syntax")) {
    for (const script of [
      "scripts/extract-design-sources.mjs",
      "scripts/synthesize-design-md.mjs",
      "scripts/prepare-agentic-import.mjs",
      "scripts/merge-agent-reports.mjs",
      "scripts/build-component-gallery.mjs",
      "scripts/build-visual-target.mjs",
      "scripts/check-prereqs.mjs",
      "scripts/design-md.mjs",
      "scripts/validate-all.mjs",
      "scripts/validate-manifest.mjs",
      "scripts/validate-skills.mjs",
      "scripts/validate-templates.mjs"
    ]) {
      checks.push(run(`syntax:${script}`, "node", ["--check", script]));
    }
  }
  if (!args.skip.has("tests")) checks.push(run("tests", "node", ["--test"]));
  if (!args.skip.has("design-md") && existsSync(resolve(pluginRoot, "DESIGN.md"))) {
    checks.push(run("design-md-lint", "node", ["scripts/design-md.mjs", "lint", "--file", "DESIGN.md"]));
    checks.push(run("design-md-export-dtcg", "node", ["scripts/design-md.mjs", "export", "--format", "dtcg", "--file", "DESIGN.md", "--out", "assets/generated/tokens.dtcg.json"]));
  }
  const report = { ok: checks.every((check) => check.ok), checks };
  if (args.json) console.log(JSON.stringify(report, null, 2));
  else {
    for (const check of checks) {
      console.log(`${check.ok ? "ok" : "fail"} ${check.id}`);
      if (!check.ok) {
        if (check.stdout) console.log(check.stdout);
        if (check.stderr) console.error(check.stderr);
      }
    }
  }
  process.exit(report.ok ? 0 : 1);
} catch (error) {
  console.error(error.message);
  process.exit(2);
}
