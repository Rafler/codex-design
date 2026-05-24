import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const pluginRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const IMAGEGEN_PROMPT_LIMIT = 32000;

function runScript(name, args, cwd = pluginRoot) {
  return spawnSync("node", [resolve(pluginRoot, "scripts", name), ...args], {
    cwd,
    encoding: "utf8"
  });
}

function largeSection(name) {
  return `## ${name}\n\n${Array.from({ length: 260 }, (_, index) => `- ${name} evidence ${index}: ${"token-faithful UI rule ".repeat(10)}`).join("\n")}`;
}

test("build-visual-target caps Image Gen prompts at the API character limit", async () => {
  const root = await mkdtemp(join(tmpdir(), "codex-visual-target-limit-"));
  const designPath = join(root, "DESIGN.md");
  const out = join(root, "visual-target");
  const sections = [
    "Overview",
    "Colors",
    "Typography",
    "Layout",
    "Elevation & Depth",
    "Shapes",
    "Components",
    "Do's and Don'ts",
    "Open Questions"
  ].map(largeSection).join("\n\n");

  await writeFile(designPath, `---
colors:
  primary: "#111111"
  surface: "#ffffff"
  "on-surface": "#0d0d0d"
typography:
  body:
    fontFamily: "Inter"
    fontSize: 16px
spacing:
  md: 16px
rounded:
  md: 8px
components:
  card:
    backgroundColor: "{colors.surface}"
---

${sections}
`, "utf8");

  const result = runScript("build-visual-target.mjs", [
    "--file", designPath,
    "--out", out,
    "--variants", "conservative,improved,bold"
  ]);

  assert.equal(result.status, 0, result.stderr || result.stdout);

  const jsonl = await readFile(join(out, "imagegen-prompts.jsonl"), "utf8");
  const entries = jsonl.trim().split("\n").map((line) => JSON.parse(line));
  assert.equal(entries.length, 3);
  for (const entry of entries) {
    assert.ok(entry.prompt.length <= IMAGEGEN_PROMPT_LIMIT, `${entry.out} prompt has ${entry.prompt.length} characters`);
  }

  for (const variant of ["conservative", "improved", "bold"]) {
    const prompt = await readFile(join(out, "variant-prompts", `${variant}.txt`), "utf8");
    assert.ok(prompt.length <= IMAGEGEN_PROMPT_LIMIT, `${variant} prompt has ${prompt.length} characters`);
  }

  const aggregatePrompt = await readFile(join(out, "imagegen-prompt.md"), "utf8");
  assert.ok(aggregatePrompt.length <= IMAGEGEN_PROMPT_LIMIT, `aggregate prompt has ${aggregatePrompt.length} characters`);

  const request = JSON.parse(await readFile(join(out, "imagegen-request.json"), "utf8"));
  assert.equal(request.promptLimit.characters, IMAGEGEN_PROMPT_LIMIT);
  assert.ok(request.promptLimit.truncatedPrompts.length > 0);
});

test("build-visual-target fails closed when Browser capture is required but missing", async () => {
  const root = await mkdtemp(join(tmpdir(), "codex-visual-target-missing-browser-"));
  const designPath = join(root, "DESIGN.md");
  const out = join(root, "visual-target");

  await writeFile(designPath, `---
colors:
  primary: "#111111"
typography:
  body:
    fontFamily: "Inter"
spacing:
  md: 16px
rounded:
  md: 8px
components:
  card:
    backgroundColor: "{colors.primary}"
---

## Overview

Use compact page layouts.
`, "utf8");

  const result = runScript("build-visual-target.mjs", [
    "--file", designPath,
    "--out", out,
    "--variants", "improved",
    "--require-browser-capture",
    "--browser-html-dir", join(root, ".codex-design", "browser-html")
  ], root);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Browser capture is required/i);
});

test("build-visual-target auto-uses Browser page capture as Image Gen evidence", async () => {
  const root = await mkdtemp(join(tmpdir(), "codex-visual-target-browser-"));
  const designPath = join(root, "DESIGN.md");
  const out = join(root, "visual-target");
  const browserDir = join(root, ".codex-design", "browser-html");
  const htmlPath = join(browserDir, "settings.html");
  const screenshotPath = join(browserDir, "settings.png");
  const metadataPath = join(browserDir, "settings.metadata.json");

  await mkdir(browserDir, { recursive: true });
  await writeFile(screenshotPath, "fake png bytes", "utf8");
  await writeFile(metadataPath, JSON.stringify({
    url: "http://localhost:3000/settings",
    title: "Settings",
    viewport: { width: 1440, height: 900 },
    interactions: ["opened settings route", "selected billing tab"]
  }, null, 2), "utf8");
  await writeFile(htmlPath, `<!doctype html>
<html>
  <body>
    <main class="settings-shell">
      <h1>Workspace settings</h1>
      <nav>Profile Billing Members Security</nav>
      <section data-state="billing">Billing email and plan controls</section>
    </main>
  </body>
</html>
`, "utf8");
  await writeFile(designPath, `---
colors:
  primary: "#111111"
  surface: "#ffffff"
  "on-surface": "#0d0d0d"
typography:
  body:
    fontFamily: "Inter"
    fontSize: 16px
spacing:
  md: 16px
rounded:
  md: 8px
components:
  nav:
    backgroundColor: "{colors.surface}"
---

## Overview

Use compact settings pages with clear tab navigation.
`, "utf8");

  const result = runScript("build-visual-target.mjs", [
    "--file", designPath,
    "--out", out,
    "--variants", "improved",
    "--browser-html-dir", join(root, ".codex-design", "browser-html")
  ], root);

  assert.equal(result.status, 0, result.stderr || result.stdout);

  const request = JSON.parse(await readFile(join(out, "imagegen-request.json"), "utf8"));
  assert.equal(request.pageEvidence.browserCaptures.length, 1);
  assert.equal(request.pageEvidence.browserCaptures[0].htmlPath, htmlPath);
  assert.equal(request.pageEvidence.browserCaptures[0].screenshotPath, screenshotPath);
  assert.ok(request.referenceEdit.localReferenceAssets.some((asset) => asset.absolutePath === screenshotPath));

  const context = await readFile(join(out, "design-system-context.md"), "utf8");
  assert.match(context, /Rendered Page Evidence/);
  assert.match(context, /Workspace settings/);
  assert.match(context, /selected billing tab/);

  const command = await readFile(join(out, "imagegen-reference-edit-command.sh"), "utf8");
  assert.match(command, new RegExp(`--image "${screenshotPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`));
});
