#!/usr/bin/env node
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const args = { manifest: ".codex-plugin/plugin.json", json: false, strict: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--manifest") args.manifest = argv[++i];
    else if (arg === "--json") args.json = true;
    else if (arg === "--strict") args.strict = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

function isSemver(value) {
  return /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(value);
}

function isHex(value) {
  return /^#[0-9A-Fa-f]{6}$/.test(value);
}

function has(value) {
  return typeof value === "string" && value.trim() && !value.includes("[TODO:");
}

function validatePath(errors, field, value, allowMissing = false) {
  if (value == null && allowMissing) return;
  if (!has(value)) {
    errors.push(`${field} is missing`);
    return;
  }
  if (!value.startsWith("./")) errors.push(`${field} must start with ./`);
  const full = resolve(pluginRoot, value);
  if (!existsSync(full)) errors.push(`${field} points to missing path: ${value}`);
}

try {
  const args = parseArgs(process.argv.slice(2));
  const manifestPath = resolve(pluginRoot, args.manifest);
  const errors = [];
  const warnings = [];
  if (!existsSync(manifestPath)) {
    console.error(`Missing manifest: ${manifestPath}`);
    process.exit(2);
  }
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  if (manifest.name !== "codex-design") errors.push("name must be codex-design");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(manifest.name || "")) errors.push("name must be kebab-case");
  if (String(manifest.name || "").length > 64) errors.push("name must be <= 64 chars");
  if (!isSemver(manifest.version || "")) errors.push("version must be semver");
  for (const field of ["description", "license"]) {
    if (!has(manifest[field])) errors.push(`${field} is missing`);
  }
  if (!has(manifest.author?.name)) errors.push("author.name is missing");
  if (!Array.isArray(manifest.keywords) || manifest.keywords.length === 0) errors.push("keywords must be non-empty");
  validatePath(errors, "skills", manifest.skills);
  const ui = manifest.interface || {};
  for (const field of ["displayName", "shortDescription", "longDescription", "developerName", "category"]) {
    if (!has(ui[field])) errors.push(`interface.${field} is missing`);
  }
  if (!Array.isArray(ui.capabilities) || ui.capabilities.length === 0) errors.push("interface.capabilities must be non-empty");
  if (!Array.isArray(ui.defaultPrompt) || ui.defaultPrompt.length === 0 || ui.defaultPrompt.length > 3) {
    errors.push("interface.defaultPrompt must contain 1-3 prompts");
  } else {
    ui.defaultPrompt.forEach((prompt, index) => {
      if (!has(prompt)) errors.push(`interface.defaultPrompt[${index}] is missing`);
      if (prompt.length > 128) errors.push(`interface.defaultPrompt[${index}] exceeds 128 chars`);
    });
  }
  if (!isHex(ui.brandColor || "")) errors.push("interface.brandColor must be #RRGGBB");
  validatePath(errors, "interface.composerIcon", ui.composerIcon);
  validatePath(errors, "interface.logo", ui.logo);
  if (Array.isArray(ui.screenshots)) {
    for (const [index, screenshot] of ui.screenshots.entries()) {
      validatePath(errors, `interface.screenshots[${index}]`, screenshot);
      if (!String(screenshot).startsWith("./assets/")) warnings.push(`interface.screenshots[${index}] should live under ./assets/`);
    }
  }
  const report = { ok: errors.length === 0, errors, warnings };
  if (args.json) console.log(JSON.stringify(report, null, 2));
  else {
    for (const warning of warnings) console.warn(`warning ${warning}`);
    for (const error of errors) console.error(`error ${error}`);
    if (!errors.length) console.log("ok manifest is valid");
  }
  process.exit(errors.length ? 1 : 0);
} catch (error) {
  console.error(error.message);
  process.exit(2);
}
