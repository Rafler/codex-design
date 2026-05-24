#!/usr/bin/env node
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const requiredTemplates = [
  "design.md.template",
  "imagegen-brief.md.template",
  "plugin-manifest.example.json.template"
];

function parseArgs(argv) {
  const args = { templates: "assets/templates", json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--templates") args.templates = argv[++i];
    else if (arg === "--json") args.json = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

try {
  const args = parseArgs(process.argv.slice(2));
  const root = resolve(pluginRoot, args.templates);
  const errors = [];
  const warnings = [];
  for (const template of requiredTemplates) {
    const file = resolve(root, template);
    if (!existsSync(file)) {
      errors.push(`missing template ${template}`);
      continue;
    }
    const content = await readFile(file, "utf8");
    if (!content.trim()) errors.push(`${template} is empty`);
    const placeholders = [...content.matchAll(/\{\{([^}]+)\}\}/g)].map((match) => match[1]);
    for (const placeholder of placeholders) {
      if (!/^[A-Z0-9_]+$/.test(placeholder)) {
        errors.push(`${template} has invalid placeholder {{${placeholder}}}`);
      }
    }
    if (/\/Users\/|C:\\\\|\/home\//.test(content)) {
      errors.push(`${template} contains local absolute path`);
    }
    if (template === "design.md.template") {
      if (!content.startsWith("---\n")) errors.push("design.md.template must start with YAML front matter");
      for (const section of ["Overview", "Colors", "Typography", "Layout", "Elevation & Depth", "Shapes", "Components", "Do's and Don'ts"]) {
        if (!content.includes(`## ${section}`)) errors.push(`design.md.template missing ## ${section}`);
      }
      for (const placeholder of ["PROJECT_NAME", "PRODUCT_CONTEXT", "PRIMARY_COLOR", "SECONDARY_COLOR", "ACCENT_COLOR", "FONT_FAMILY", "TARGET_AUDIENCE"]) {
        if (!content.includes(`{{${placeholder}}}`)) errors.push(`design.md.template missing {{${placeholder}}}`);
      }
    }
    if (!placeholders.length && !template.includes("plugin-manifest")) warnings.push(`${template} has no placeholders`);
  }
  const report = { ok: errors.length === 0, errors, warnings };
  if (args.json) console.log(JSON.stringify(report, null, 2));
  else {
    for (const warning of warnings) console.warn(`warning ${warning}`);
    for (const error of errors) console.error(`error ${error}`);
    if (!errors.length) console.log("ok templates are valid");
  }
  process.exit(errors.length ? 1 : 0);
} catch (error) {
  console.error(error.message);
  process.exit(2);
}
