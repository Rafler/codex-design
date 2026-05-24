#!/usr/bin/env node
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const args = { json: false, strict: false, root: process.cwd(), require: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--json") args.json = true;
    else if (arg === "--strict") args.strict = true;
    else if (arg === "--root") args.root = resolve(argv[++i]);
    else if (arg === "--require") args.require = argv[++i].split(",").filter(Boolean);
    else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return args;
}

function checkBinary(id, command, versionFlag = "--version") {
  const result = spawnSync(command, [versionFlag], { encoding: "utf8" });
  return {
    id,
    ok: result.status === 0,
    required: true,
    details: result.status === 0 ? [(result.stdout || result.stderr).trim().split("\n")[0]] : [`${command} not available`]
  };
}

async function listSkillFiles(root) {
  const output = [];
  async function walk(dir) {
    let entries = [];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.name === "SKILL.md") output.push(full);
    }
  }
  await walk(root);
  return output;
}

async function discoverSkills(root) {
  const home = homedir();
  const searchRoots = [
    process.env.CODEX_HOME ? join(process.env.CODEX_HOME, "skills") : null,
    join(home, ".codex", "skills"),
    join(home, ".agents", "skills"),
    join(home, ".codex", "plugins", "cache"),
    join(root, ".agents", "skills"),
    join(pluginRoot, "skills")
  ].filter(Boolean);
  const files = [];
  for (const searchRoot of searchRoots) {
    if (existsSync(searchRoot)) files.push(...await listSkillFiles(searchRoot));
  }
  const skills = [];
  for (const file of files) {
    const content = await readFile(file, "utf8").catch(() => "");
    const name = content.match(/^name:\s*["']?([^"'\n]+)["']?/m)?.[1]?.trim();
    skills.push({ name, file, content });
  }
  return skills;
}

function hasSkill(skills, aliases) {
  return skills.filter((skill) => aliases.some((alias) => {
    const lowerFile = skill.file.toLowerCase();
    const lowerName = String(skill.name || "").toLowerCase();
    return lowerName === alias || lowerFile.includes(alias);
  }));
}

function checkDesignMdCli() {
  const result = spawnSync("npx", ["--yes", "@google/design.md", "spec", "--format", "json"], {
    encoding: "utf8",
    timeout: 20000
  });
  return {
    id: "design-md-cli",
    ok: result.status === 0,
    required: true,
    details: result.status === 0 ? ["@google/design.md CLI responded"] : [(result.stderr || result.stdout || "CLI unavailable").trim()]
  };
}

function makeSkillCheck(id, skills, aliases, required) {
  const matches = hasSkill(skills, aliases);
  return {
    id,
    ok: matches.length > 0,
    required,
    details: matches.length ? matches.slice(0, 5).map((match) => match.file) : [`Missing any of: ${aliases.join(", ")}`]
  };
}

function checkImagegenCli(required) {
  const home = homedir();
  const codexHome = process.env.CODEX_HOME || join(home, ".codex");
  const cliPath = join(codexHome, "skills", ".system", "imagegen", "scripts", "image_gen.py");
  const python = spawnSync("python", ["--version"], { encoding: "utf8" });
  const python3 = spawnSync("python3", ["--version"], { encoding: "utf8" });
  const hasPython = python.status === 0 || python3.status === 0;
  const hasApiKey = Boolean(process.env.OPENAI_API_KEY);
  const ok = existsSync(cliPath) && hasPython && (!required || hasApiKey);
  const details = [
    existsSync(cliPath) ? cliPath : `missing ${cliPath}`,
    hasPython ? (python.stdout || python.stderr || python3.stdout || python3.stderr).trim().split("\n")[0] : "python/python3 unavailable",
    hasApiKey ? "OPENAI_API_KEY is set" : "OPENAI_API_KEY is not set"
  ];
  return { id: "imagegen-cli", ok, required, details };
}

function printTable(report) {
  for (const check of report.checks) {
    const mark = check.ok ? "ok" : check.required ? "fail" : "warn";
    console.log(`${mark.padEnd(5)} ${check.id} - ${check.details.join("; ")}`);
  }
  if (report.missingRequired.length) {
    console.error(`Missing required checks: ${report.missingRequired.join(", ")}`);
  }
}

try {
  const args = parseArgs(process.argv.slice(2));
  const skills = await discoverSkills(args.root);
  const required = new Set(args.require.length ? args.require : ["imagegen"]);
  const checks = [
    checkBinary("node", "node"),
    checkBinary("npm", "npm"),
    checkBinary("npx", "npx"),
    checkDesignMdCli(),
    makeSkillCheck("imagegen", skills, ["imagegen"], required.has("imagegen")),
    checkImagegenCli(required.has("imagegen-cli"))
  ];
  const missingRequired = checks.filter((check) => check.required && !check.ok).map((check) => check.id);
  const report = { ok: missingRequired.length === 0, checks, missingRequired };
  if (args.json) console.log(JSON.stringify(report, null, 2));
  else printTable(report);
  process.exit(args.strict && !report.ok ? 1 : 0);
} catch (error) {
  console.error(error.message);
  process.exit(2);
}
