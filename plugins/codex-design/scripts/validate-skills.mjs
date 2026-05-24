#!/usr/bin/env node
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const requiredSections = ["Mission", "When To Use", "Workflow", "Required Outputs", "Quality Gate"];
const allowedFrontmatter = new Set(["name", "description"]);

function parseArgs(argv) {
  const args = { skills: "skills", json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--skills") args.skills = argv[++i];
    else if (arg === "--json") args.json = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  args.skills = resolve(pluginRoot, args.skills);
  return args;
}

function parseFrontmatter(content) {
  if (!content.startsWith("---\n")) {
    return { data: {}, body: content, errors: ["front matter is missing"] };
  }
  const end = content.indexOf("\n---", 4);
  if (end === -1) {
    return { data: {}, body: content, errors: ["front matter closing fence is missing"] };
  }
  const raw = content.slice(4, end).trim();
  const body = content.slice(end + 4).replace(/^\n/, "");
  const data = {};
  const errors = [];
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!match) {
      errors.push(`front matter line is not a simple key/value pair: ${line}`);
      continue;
    }
    const [, key, rawValue] = match;
    if (!allowedFrontmatter.has(key)) errors.push(`front matter field is not supported: ${key}`);
    data[key] = stripQuotes(rawValue.trim());
  }
  return { data, body, errors };
}

function stripQuotes(value) {
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1);
  }
  return value;
}

function headings(body) {
  return [...body.matchAll(/^##\s+(.+)$/gm)].map((match) => match[1].trim());
}

function localMarkdownLinks(content) {
  return [...content.matchAll(/\[[^\]]+\]\((?!https?:|mailto:|#)([^)]+)\)/g)]
    .map((match) => match[1].split("#")[0])
    .filter(Boolean);
}

async function validateSkillDir(skillDir) {
  const errors = [];
  const warnings = [];
  const skillName = basename(skillDir);
  const skillFile = join(skillDir, "SKILL.md");

  if (!existsSync(skillFile)) {
    return { skill: skillName, ok: false, errors: [`${skillName}/SKILL.md is missing`], warnings };
  }

  const content = await readFile(skillFile, "utf8");
  const parsed = parseFrontmatter(content);
  errors.push(...parsed.errors.map((error) => `${skillName}: ${error}`));

  if (parsed.data.name !== skillName) {
    errors.push(`${skillName}: front matter name must match directory name`);
  }
  if (!parsed.data.description) {
    errors.push(`${skillName}: description is missing`);
  } else {
    if (!parsed.data.description.startsWith("Use when ")) {
      errors.push(`${skillName}: description must start with "Use when "`);
    }
    if (parsed.data.description.length > 500) {
      errors.push(`${skillName}: description must be <= 500 characters`);
    }
  }

  if (!/^#\s+.+/m.test(parsed.body)) errors.push(`${skillName}: H1 heading is missing`);
  const sectionSet = new Set(headings(parsed.body));
  for (const section of requiredSections) {
    if (!sectionSet.has(section)) errors.push(`${skillName}: missing ## ${section}`);
  }

  if (/\[TODO:|TODO\b|TBD\b/.test(content)) errors.push(`${skillName}: unresolved TODO/TBD placeholder`);
  if (/\/Users\/|C:\\\\|\/home\//.test(content)) errors.push(`${skillName}: contains a local absolute path`);

  for (const link of localMarkdownLinks(content)) {
    if (!existsSync(resolve(skillDir, link))) {
      errors.push(`${skillName}: local link points to missing path: ${link}`);
    }
  }

  return { skill: skillName, ok: errors.length === 0, errors, warnings };
}

try {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(args.skills)) {
    console.error(`Missing skills directory: ${args.skills}`);
    process.exit(2);
  }

  const entries = await readdir(args.skills, { withFileTypes: true });
  const skillDirs = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(args.skills, entry.name))
    .sort((left, right) => basename(left).localeCompare(basename(right)));

  const results = [];
  for (const skillDir of skillDirs) {
    results.push(await validateSkillDir(skillDir));
  }

  const errors = results.flatMap((result) => result.errors);
  const warnings = results.flatMap((result) => result.warnings);
  const report = { ok: errors.length === 0, skillCount: results.length, results, errors, warnings };

  if (args.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    for (const warning of warnings) console.warn(`warning ${warning}`);
    for (const error of errors) console.error(`error ${error}`);
    if (!errors.length) console.log(`ok skills are valid (${results.length})`);
  }

  process.exit(errors.length ? 1 : 0);
} catch (error) {
  console.error(error.message);
  process.exit(2);
}
