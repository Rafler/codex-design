import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const pluginRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

function runValidateSkills(args = []) {
  return spawnSync("node", [resolve(pluginRoot, "scripts", "validate-skills.mjs"), ...args], {
    cwd: pluginRoot,
    encoding: "utf8"
  });
}

async function writeSkill(root, name, body) {
  const dir = join(root, name);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "SKILL.md"), body, "utf8");
}

const validSkill = `---
name: codex-design-example
description: Use when codex-design needs an example skill for validation.
---

# codex-design Example

## Mission
Keep the skill contract explicit.

## When To Use
Use it for validator fixtures.

## Workflow
1. Read the input.
2. Produce the output.

## Required Outputs
- A checked skill.

## Quality Gate
- The front matter and workflow are valid.
`;

test("validate-skills accepts a complete skill directory", async () => {
  const root = await mkdtemp(join(tmpdir(), "codex-skills-valid-"));
  await writeSkill(root, "codex-design-example", validSkill);

  const result = runValidateSkills(["--skills", root]);

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /ok skills are valid/);
});

test("validate-skills rejects skill directories without SKILL.md", async () => {
  const root = await mkdtemp(join(tmpdir(), "codex-skills-missing-"));
  await mkdir(join(root, "codex-design-empty"), { recursive: true });

  const result = runValidateSkills(["--skills", root]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /codex-design-empty\/SKILL.md is missing/);
});

test("validate-skills accepts the codex-design skill set", () => {
  const result = runValidateSkills();

  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test("codex-design has a React and shadcn build-from-image workflow", async () => {
  const skillPath = resolve(pluginRoot, "skills", "codex-design-react-shadcn-build", "SKILL.md");
  const content = await readFile(skillPath, "utf8");

  assert.match(content, /generated image|visual target/i);
  assert.match(content, /React/);
  assert.match(content, /shadcn\/ui/);
  assert.match(content, /installed components/i);
  assert.match(content, /data/i);
  assert.match(content, /validate/i);
});

test("codex-design has a Browser-backed page HTML extraction workflow", async () => {
  const skillPath = resolve(pluginRoot, "skills", "codex-design-browser-html-extract", "SKILL.md");
  const content = await readFile(skillPath, "utf8");

  assert.match(content, /Browser/);
  assert.match(content, /rendered page/i);
  assert.match(content, /standalone HTML/i);
  assert.match(content, /domSnapshot|evaluate/);
  assert.match(content, /screenshot/i);
  assert.match(content, /not a Puppeteer replacement|not a drop-in Puppeteer/i);
});

test("codex-design routes existing page image generation through Browser capture evidence", async () => {
  const director = await readFile(resolve(pluginRoot, "skills", "codex-design-director", "SKILL.md"), "utf8");
  const visualTarget = await readFile(resolve(pluginRoot, "skills", "codex-design-visual-target", "SKILL.md"), "utf8");
  const generateDesign = await readFile(resolve(pluginRoot, "skills", "codex-design-generate-design", "SKILL.md"), "utf8");

  assert.match(director, /existing page|current page|local page|localhost/i);
  assert.match(director, /codex-design-browser-html-extract[\s\S]*codex-design-visual-target/i);
  assert.match(visualTarget, /--browser-html-dir|--browser-html/);
  assert.match(visualTarget, /--require-browser-capture/);
  assert.match(visualTarget, /screenshot[\s\S]*Image Gen reference/i);
  assert.match(generateDesign, /existing page|rendered page|current Browser/i);
  assert.match(generateDesign, /--require-browser-capture/);
  assert.match(generateDesign, /Browser[\s\S]*screenshot[\s\S]*HTML/i);
});

test("codex-design has design-prompt and extraction skills", async () => {
  const expected = [
    ["codex-design-extract-design-md", ["Project Discovery", "Deep Extraction", "Visual Theme & Atmosphere", "Color Palette & Roles", "Typography Rules", "Component Stylings", "Layout Principles"]],
    ["codex-design-generate-design", ["Prompt Enhancement Pipeline", "Generate from Text", "Generate from Image", "Edit Flow", "Generate Variants"]],
    ["codex-design-enhance-prompt", ["Assess the Input", "Check for DESIGN.md", "Apply Enhancements", "Format the Output"]],
    ["codex-design-taste-design", ["Anti-Patterns", "Motion & Interaction", "Inter", "No pure black", "No fabricated data"]]
  ];

  for (const [skill, phrases] of expected) {
    const content = await readFile(resolve(pluginRoot, "skills", skill, "SKILL.md"), "utf8");
    assert.match(content, /strict|codex-design/i, `${skill} should state codex-design intent`);
    for (const phrase of phrases) {
      assert.match(content, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), `${skill} missing ${phrase}`);
    }
  }
});

test("codex-design skills do not mention the source project", async () => {
  const skillsRoot = resolve(pluginRoot, "skills");
  const files = await collectFiles(skillsRoot);
  const offenders = [];

  for (const file of files) {
    const content = await readFile(file, "utf8");
    if (/stitch/i.test(content)) offenders.push(file.replace(`${skillsRoot}/`, ""));
  }

  assert.deepEqual(offenders, []);
});

test("codex-design has no import-system or build-system skills", async () => {
  const skillsRoot = resolve(pluginRoot, "skills");
  const files = await collectFiles(skillsRoot);
  const bannedNames = ["codex-design-import-system", "codex-design-build-system"];
  const offenders = [];

  for (const name of bannedNames) {
    try {
      await readdir(resolve(skillsRoot, name));
      offenders.push(`${name}/`);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }

  for (const file of files) {
    const content = await readFile(file, "utf8");
    for (const name of bannedNames) {
      if (content.includes(name)) offenders.push(file.replace(`${skillsRoot}/`, ""));
    }
  }

  assert.deepEqual(offenders, []);
});

async function collectFiles(root) {
  const entries = await readdir(root, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = resolve(root, entry.name);
    if (entry.isDirectory()) files.push(...await collectFiles(path));
    else files.push(path);
  }
  return files.sort();
}
