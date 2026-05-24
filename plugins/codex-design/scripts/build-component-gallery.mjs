#!/usr/bin/env node
import { access, copyFile, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { basename, extname, join, relative, resolve } from "node:path";

const REUSABLE_COMPONENTS = [
  "Button",
  "Input",
  "Card",
  "Modal/Dialog",
  "Tabs",
  "Table",
  "Tooltip",
  "Toast",
  "Form Field",
  "Navigation",
  "Empty State"
];

const DESIGN_MD_CANDIDATES = [
  "DESIGN.md",
  "docs/DESIGN.md",
  "design/DESIGN.md",
  ".codex-design/DESIGN.md"
];

const COMPONENT_PATTERNS = [
  ["Button", /\b(button|btn)\b/i],
  ["Input", /\b(input|textfield|text-field)\b/i],
  ["Card", /\b(card)\b/i],
  ["Modal/Dialog", /\b(dialog|modal|alert-dialog)\b/i],
  ["Tabs", /\b(tabs?|tab-list|tab-panel)\b/i],
  ["Table", /\b(table|data-table|grid)\b/i],
  ["Tooltip", /\b(tooltip)\b/i],
  ["Toast", /\b(toast|sonner|notification)\b/i],
  ["Form Field", /\b(form-field|field|formitem|form-item)\b/i],
  ["Navigation", /\b(nav|navigation|navbar|sidebar|breadcrumb|menu)\b/i],
  ["Empty State", /\b(empty-state|empty)\b/i],
  ["Select", /\b(select|combobox|dropdown)\b/i],
  ["Badge", /\b(badge|chip)\b/i],
  ["Popover", /\b(popover|hover-card)\b/i],
  ["Accordion", /\b(accordion|collapsible)\b/i],
  ["Pagination", /\b(pagination|pager)\b/i]
];

const ASSET_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".ico", ".avif"]);
const SKIP_DIRS = new Set([".git", "node_modules", ".codex-design", "artifacts", "dist", "build", ".next", ".turbo"]);

function parseArgs(argv) {
  const args = {
    file: "DESIGN.md",
    out: "artifacts/codex-design/component-gallery",
    repo: process.cwd(),
    sourceMap: ".codex-design/source-map.json"
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--file") args.file = argv[++i];
    else if (argv[i] === "--out") args.out = argv[++i];
    else if (argv[i] === "--repo") args.repo = argv[++i];
    else if (argv[i] === "--source-map") args.sourceMap = argv[++i];
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  args.repo = resolve(args.repo);
  return args;
}

function frontmatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  return match?.[1] || "";
}

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function readOptionalJson(path) {
  try {
    return JSON.parse(await readFile(resolve(path), "utf8"));
  } catch {
    return null;
  }
}

async function walk(root, current = root, files = []) {
  let entries = [];
  try {
    entries = await readdir(current, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    const full = join(current, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) await walk(root, full, files);
    } else {
      files.push(full);
    }
  }
  return files;
}

function normalizedRel(root, file) {
  return relative(root, file).replaceAll("\\", "/");
}

async function resolveDesignFile(file) {
  const requested = resolve(file);
  if (await exists(requested)) return requested;
  if (file !== "DESIGN.md" && file !== "auto") {
    throw new Error(`Missing DESIGN.md file: ${requested}`);
  }
  for (const candidate of DESIGN_MD_CANDIDATES) {
    const candidatePath = resolve(candidate);
    if (await exists(candidatePath)) return candidatePath;
  }
  throw new Error(`Missing DESIGN.md file. Checked: ${DESIGN_MD_CANDIDATES.join(", ")}`);
}

function componentNameForPath(path) {
  const normalized = String(path || "").replaceAll("\\", "/");
  const base = basename(normalized, extname(normalized)).replace(/\.(test|spec|stories|story)$/i, "");
  const haystack = `${normalized} ${base}`.replace(/([a-z])([A-Z])/g, "$1-$2");
  const match = COMPONENT_PATTERNS.find(([, pattern]) => pattern.test(haystack));
  return match?.[0] || titleCase(base || normalized);
}

function uniqueByPath(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = item.path || item.previewPath || item.name;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function evidenceFromSourceMap(sourceMapPath, sourceMap) {
  if (!sourceMap) return { sourceMapPresent: false, components: [], assets: [], styling: {}, repo: "" };
  const sourceMapDir = resolve(sourceMapPath, "..");
  const evidence = sourceMap.evidence || {};
  const readEvidence = async (key, fallback) => {
    const evidencePath = evidence[key];
    if (!evidencePath) return fallback;
    return (await readOptionalJson(join(sourceMapDir, evidencePath))) ?? fallback;
  };
  const componentPaths = await readEvidence("components", []);
  const assets = await readEvidence("assets", []);
  const styling = await readEvidence("styling", {});
  return {
    sourceMapPresent: true,
    sourceMapPath: resolve(sourceMapPath),
    repo: sourceMap.repo || "",
    components: uniqueByPath((Array.isArray(componentPaths) ? componentPaths : []).map((path) => ({
      name: componentNameForPath(path),
      path,
      detected: true,
      source: "source-map"
    }))),
    assets: uniqueByPath((Array.isArray(assets) ? assets : []).map((asset) => ({
      path: asset.path,
      kind: asset.kind || classifyAsset(asset.path),
      sizeBytes: asset.sizeBytes,
      source: "source-map"
    }))),
    styling
  };
}

function classifyAsset(path) {
  const lower = String(path || "").toLowerCase();
  if (lower.includes("logo")) return "logo";
  if (lower.includes("icon") || lower.endsWith(".ico")) return "icon";
  if (lower.includes("screenshot")) return "product-screenshot";
  if (lower.includes("photo") || lower.includes("image")) return "image";
  return "asset";
}

async function scanRepoEvidence(repo) {
  const files = await walk(repo);
  const components = [];
  const assets = [];
  for (const file of files) {
    const relPath = normalizedRel(repo, file);
    const lower = relPath.toLowerCase();
    const ext = extname(file).toLowerCase();
    if (/(^|\/)(components|ui|app\/components|src\/components)\//.test(relPath) && /\.(jsx|tsx|js|ts|vue|svelte)$/.test(lower)) {
      components.push({ name: componentNameForPath(relPath), path: relPath, detected: true, source: "repo-scan" });
    }
    if (ASSET_EXTENSIONS.has(ext) && /(^|\/)(public|assets|static|images|img|media|brand|logos?)\//i.test(relPath)) {
      let sizeBytes = 0;
      try {
        sizeBytes = (await stat(file)).size;
      } catch {
        sizeBytes = 0;
      }
      assets.push({ path: relPath, kind: classifyAsset(relPath), sizeBytes, source: "repo-scan" });
    }
  }
  return { repo, components: uniqueByPath(components), assets: uniqueByPath(assets) };
}

function mergeEvidence(primary, fallback) {
  return {
    ...primary,
    repo: primary.repo || fallback.repo || "",
    components: uniqueByPath([...(primary.components || []), ...(fallback.components || [])]),
    assets: uniqueByPath([...(primary.assets || []), ...(fallback.assets || [])])
  };
}

function componentCoverage(components) {
  return REUSABLE_COMPONENTS.map((name) => {
    const canonical = name.toLowerCase().replace(/[^a-z]/g, "");
    const matches = components.filter((component) => {
      const componentName = String(component.name || component.path || "").toLowerCase().replace(/[^a-z]/g, "");
      return componentName.includes(canonical) || canonical.includes(componentName);
    });
    return { name, detected: matches.length > 0, matches };
  });
}

async function copyAssetPreviews({ repo, out, assets }) {
  const previews = [];
  const selected = assets
    .filter((asset) => asset.url || /^https?:\/\//i.test(asset.path || "") || ASSET_EXTENSIONS.has(extname(asset.path || "").toLowerCase()))
    .sort((left, right) => {
      const weight = (asset) => asset.kind === "logo" ? 0 : asset.kind === "icon" ? 1 : asset.kind === "product-screenshot" ? 2 : 3;
      return weight(left) - weight(right);
    })
    .slice(0, 16);
  const assetOut = resolve(out, "assets");
  await mkdir(assetOut, { recursive: true });
  for (const asset of selected) {
    if (asset.url || /^https?:\/\//i.test(asset.path || "")) {
      previews.push({
        ...asset,
        previewPath: asset.url || asset.path,
        isRemotePreview: true
      });
      continue;
    }
    const sourcePath = resolve(repo, asset.path);
    const targetName = asset.path.replace(/[^a-zA-Z0-9.-]+/g, "-");
    const targetPath = resolve(assetOut, targetName);
    try {
      await copyFile(sourcePath, targetPath);
      previews.push({
        ...asset,
        previewPath: `assets/${targetName}`,
        absolutePreviewPath: targetPath
      });
    } catch {
      previews.push(asset);
    }
  }
  return previews;
}

function section(content, name) {
  const lines = content.split("\n");
  const start = lines.findIndex((line) => line.trim() === `## ${name}`);
  if (start === -1) return "";
  const body = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i].startsWith("## ")) break;
    body.push(lines[i]);
  }
  return body.join("\n").trim();
}

function parseYamlish(yaml) {
  const root = {};
  const stack = [{ indent: -1, value: root }];
  for (const rawLine of yaml.split("\n")) {
    if (!rawLine.trim() || rawLine.trim().startsWith("#")) continue;
    const match = rawLine.match(/^(\s*)([A-Za-z0-9_-]+):(?:\s*(.*))?$/);
    if (!match) continue;
    const indent = match[1].length;
    const key = match[2];
    const rawValue = match[3] ?? "";
    while (stack.length > 1 && indent <= stack.at(-1).indent) stack.pop();
    const parent = stack.at(-1).value;
    if (rawValue === "") {
      parent[key] = {};
      stack.push({ indent, value: parent[key] });
    } else {
      parent[key] = normalizeYamlValue(rawValue);
    }
  }
  return root;
}

function normalizeYamlValue(value) {
  const trimmed = value.trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function tokenRefPath(value) {
  const match = String(value ?? "").match(/^\{([^}]+)\}$/);
  return match?.[1] || null;
}

function getPath(obj, path) {
  return path.split(".").reduce((acc, key) => (acc && Object.prototype.hasOwnProperty.call(acc, key) ? acc[key] : undefined), obj);
}

function resolveToken(value, tokens) {
  const path = tokenRefPath(value);
  return path ? getPath(tokens, path) ?? value : value;
}

function cssVars(map, prefix) {
  return Object.entries(map || {})
    .filter(([, value]) => typeof value === "string")
    .map(([key, value]) => `  --${prefix}-${key}: ${value};`)
    .join("\n");
}

function typographyCss(tokens) {
  return Object.entries(tokens.typography || {})
    .map(([key, value]) => {
      const declarations = [];
      if (value.fontFamily) declarations.push(`--type-${key}-family: ${value.fontFamily};`);
      if (value.fontSize) declarations.push(`--type-${key}-size: ${value.fontSize};`);
      if (value.fontWeight) declarations.push(`--type-${key}-weight: ${value.fontWeight};`);
      if (value.lineHeight) declarations.push(`--type-${key}-line: ${value.lineHeight};`);
      return declarations.map((line) => `  ${line}`).join("\n");
    })
    .filter(Boolean)
    .join("\n");
}

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function titleCase(value) {
  return String(value).replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function colorSwatches(colors) {
  return Object.entries(colors || {}).map(([key, value]) => `
    <article class="swatch">
      <span class="swatch-chip" style="background:${esc(value)}"></span>
      <strong>${esc(key)}</strong>
      <code>${esc(value)}</code>
    </article>
  `).join("");
}

function typographySpecimens(typography) {
  return Object.entries(typography || {}).map(([key, value]) => `
    <article class="specimen">
      <div class="specimen-name">${esc(key)}</div>
      <div class="type-sample" style="
        font-family:${esc(value.fontFamily || "Inter")}, Arial, sans-serif;
        font-size:${esc(value.fontSize || "16px")};
        font-weight:${esc(value.fontWeight || "400")};
        line-height:${esc(value.lineHeight || "1.4")};
        letter-spacing:${esc(value.letterSpacing || "0")};
      ">${esc(titleCase(key))}: The quick design system sample.</div>
      <code>${esc([value.fontFamily, value.fontSize, value.fontWeight, value.lineHeight].filter(Boolean).join(" / "))}</code>
    </article>
  `).join("");
}

function scaleSamples(map, cssPrefix, className) {
  return Object.entries(map || {}).map(([key, value]) => `
    <article class="${className}">
      <span>${esc(key)}</span>
      <code>${esc(value)}</code>
      <div style="${cssPrefix}:${esc(value)}"></div>
    </article>
  `).join("");
}

function componentTokenRows(tokens) {
  return Object.entries(tokens.components || {}).map(([name, props]) => {
    const rows = Object.entries(props || {}).map(([key, value]) => {
      const resolved = resolveToken(value, tokens);
      const resolvedLabel = typeof resolved === "object" ? JSON.stringify(resolved) : resolved;
      return `<tr><th>${esc(key)}</th><td><code>${esc(value)}</code></td><td><code>${esc(resolvedLabel)}</code></td></tr>`;
    }).join("");
    return `
      <article class="component-token">
        <h3>${esc(name)}</h3>
        <table>
          <thead><tr><th>Property</th><th>Token</th><th>Resolved</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </article>
    `;
  }).join("");
}

function coverageNote(coverage, name) {
  const item = coverage.find((entry) => entry.name === name);
  if (!item?.detected) return "Pattern sample; no matching project file detected";
  return `Detected: ${item.matches.slice(0, 2).map((match) => match.path).join(", ")}`;
}

function reusableComponentsMarkup(projectEvidence) {
  const coverage = projectEvidence.componentCoverage || [];
  return `
    <section class="gallery-grid">
      <article class="sample">
        <div class="sample-head"><h3>Button</h3><span>default / hover / focus / disabled / loading</span></div>
        <p class="evidence-note">${esc(coverageNote(coverage, "Button"))}</p>
        <div class="row">
          <button class="button">Primary</button>
          <button class="button button-hover">Hover</button>
          <button class="button button-focus">Focus</button>
          <button class="button" disabled>Disabled</button>
          <button class="button"><span class="spinner"></span>Loading</button>
        </div>
      </article>
      <article class="sample">
        <div class="sample-head"><h3>Input + Form Field</h3><span>default / focus / error</span></div>
        <p class="evidence-note">${esc(coverageNote(coverage, "Input"))}; ${esc(coverageNote(coverage, "Form Field"))}</p>
        <label class="field">Project name<input value="Design audit"></label>
        <label class="field">Focused<input class="input-focus" value="Evaluation item list"></label>
        <label class="field error-field">Error<input value="Missing status"><small>Status is required.</small></label>
      </article>
      <article class="sample">
        <div class="sample-head"><h3>Card</h3><span>surface / border / spacing</span></div>
        <p class="evidence-note">${esc(coverageNote(coverage, "Card"))}</p>
        <div class="card-demo">
          <strong>Evaluation criteria</strong>
          <p>Cards use surface, on-surface text, radius, border, and spacing tokens.</p>
          <button class="button secondary">Review</button>
        </div>
      </article>
      <article class="sample">
        <div class="sample-head"><h3>Tabs</h3><span>active / inactive</span></div>
        <p class="evidence-note">${esc(coverageNote(coverage, "Tabs"))}</p>
        <div class="tabs"><span class="tab active">Overview</span><span class="tab">Signals</span><span class="tab">History</span></div>
        <p>Active state uses the primary token and a predictable underline.</p>
      </article>
      <article class="sample">
        <div class="sample-head"><h3>Table</h3><span>dense data display</span></div>
        <p class="evidence-note">${esc(coverageNote(coverage, "Table"))}</p>
        <table class="data-table">
          <thead><tr><th>Item</th><th>Status</th><th>Score</th></tr></thead>
          <tbody><tr><td>Accessibility</td><td><span class="pill">Passed</span></td><td>92</td></tr><tr><td>Hierarchy</td><td><span class="pill warning">Review</span></td><td>74</td></tr></tbody>
        </table>
      </article>
      <article class="sample">
        <div class="sample-head"><h3>Modal/Dialog</h3><span>overlay surface</span></div>
        <p class="evidence-note">${esc(coverageNote(coverage, "Modal/Dialog"))}</p>
        <div class="modal-demo">
          <strong>Update design token?</strong>
          <p>This preview shows the dialog frame without creating nested cards.</p>
          <div class="row"><button class="button secondary">Cancel</button><button class="button">Save</button></div>
        </div>
      </article>
      <article class="sample">
        <div class="sample-head"><h3>Tooltip + Toast</h3><span>assistive states</span></div>
        <p class="evidence-note">${esc(coverageNote(coverage, "Tooltip"))}; ${esc(coverageNote(coverage, "Toast"))}</p>
        <button class="button secondary">Hover target</button>
        <span class="tooltip">Uses label typography and surface contrast.</span>
        <div class="toast">Design system saved.</div>
      </article>
      <article class="sample">
        <div class="sample-head"><h3>Navigation</h3><span>current section</span></div>
        <p class="evidence-note">${esc(coverageNote(coverage, "Navigation"))}</p>
        <nav class="nav"><a class="active">Design</a><a>Assets</a><a>Prototype</a><a>Slides</a></nav>
      </article>
      <article class="sample">
        <div class="sample-head"><h3>Empty State</h3><span>no data / first action</span></div>
        <p class="evidence-note">${esc(coverageNote(coverage, "Empty State"))}</p>
        <div class="empty-state"><strong>No reusable components mapped yet.</strong><p>Extract from repo or add component rules to DESIGN.md.</p><button class="button">Add component</button></div>
      </article>
    </section>
  `;
}

function detectedComponentsMarkup(projectEvidence) {
  const components = projectEvidence.components || [];
  if (!components.length) {
    return `<p class="muted">No project component files were detected. Add components or run extraction against the target repo.</p>`;
  }
  return `
    <div class="component-list">
      ${components.slice(0, 48).map((component) => `
        <article class="component-file">
          <strong>${esc(component.name)}</strong>
          <code>${esc(component.path)}</code>
          <span>${esc(component.source || "repo")}</span>
        </article>
      `).join("")}
    </div>
  `;
}

function brandAssetsMarkup(projectEvidence) {
  const assets = projectEvidence.assetPreviews || [];
  if (!assets.length) {
    return `<p class="muted">No logos, icons, screenshots, or product assets were detected. Downstream Image Gen cannot preserve exact brand assets unless they are supplied here or in the Codex thread.</p>`;
  }
  return `
    <div class="asset-grid">
      ${assets.map((asset) => `
        <article class="asset-preview">
          ${asset.previewPath ? `<img src="${esc(asset.isRemotePreview ? asset.previewPath : `./${asset.previewPath}`)}" alt="${esc(asset.kind)} from ${esc(asset.path)}">` : `<div class="asset-placeholder">No preview</div>`}
          <strong>${esc(asset.kind || "asset")}</strong>
          <code>${esc(asset.path)}</code>
        </article>
      `).join("")}
    </div>
  `;
}

function css(tokens) {
  return `:root {
${cssVars(tokens.colors, "color")}
${cssVars(tokens.spacing, "space")}
${cssVars(tokens.rounded, "radius")}
${typographyCss(tokens)}
  --font-body: var(--type-body-md-family, Inter);
  --body-size: var(--type-body-md-size, 16px);
  --body-line: var(--type-body-md-line, 1.5);
  --border-subtle: color-mix(in srgb, var(--color-secondary, #475569) 24%, transparent);
  --text-strong: var(--color-on-surface, #0f172a);
  --text-muted-readable: color-mix(in srgb, var(--color-on-surface, #0f172a) 82%, var(--color-surface, #ffffff));
  --surface-raised: color-mix(in srgb, var(--color-surface, #ffffff) 96%, var(--color-primary, #2563eb));
}
* { box-sizing: border-box; }
html { background: var(--color-neutral, #f8fafc); color: var(--text-strong); }
body { margin: 0; font-family: var(--font-body), Arial, sans-serif; font-size: var(--body-size); line-height: var(--body-line); }
main { max-width: 1240px; margin: 0 auto; padding: 32px; }
header { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px 24px; margin-bottom: 28px; align-items: start; }
h1, h2, h3, p { margin: 0; }
h1 { font-family: var(--type-headline-lg-family, var(--font-body)); font-size: var(--type-headline-lg-size, 32px); font-weight: var(--type-headline-lg-weight, 700); line-height: var(--type-headline-lg-line, 1.15); }
h2 { margin: 32px 0 14px; font-size: 18px; }
h3 { font-size: 15px; }
code { font: 12px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--text-muted-readable); overflow-wrap: anywhere; }
.muted, .evidence-note { color: var(--text-muted-readable); }
.evidence-note { font-size: 12px; line-height: 1.35; }
.brand-logo { justify-self: end; width: min(180px, 30vw); max-height: 84px; object-fit: contain; border: 1px solid var(--border-subtle); border-radius: var(--radius-md, 8px); background: var(--surface-raised); padding: 12px; }
.section { margin-top: 28px; }
.swatches, .specimens, .scale-grid, .component-tokens, .gallery-grid, .component-list, .asset-grid { display: grid; gap: 12px; }
.swatches { grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); }
.swatch, .specimen, .scale, .radius, .component-token, .sample, .component-file, .asset-preview { background: var(--color-surface, #fff); border: 1px solid var(--border-subtle); border-radius: var(--radius-lg, 12px); padding: var(--space-lg, 24px); }
.swatch { display: grid; grid-template-columns: 44px 1fr; gap: 8px 12px; align-items: center; }
.swatch-chip { grid-row: span 2; width: 44px; height: 44px; border: 1px solid var(--border-subtle); border-radius: var(--radius-md, 8px); }
.specimens { grid-template-columns: 1fr; }
.specimen { display: grid; gap: 8px; }
.specimen-name { color: var(--text-muted-readable); font-size: 12px; font-weight: 700; text-transform: uppercase; }
.scale-grid { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
.scale div { height: 14px; width: min(100%, 12rem); margin-top: 10px; background: var(--color-primary, #2563eb); border-radius: var(--radius-sm, 4px); }
.radius div { width: 64px; height: 40px; margin-top: 10px; border: 1px solid var(--color-primary, #2563eb); background: color-mix(in srgb, var(--color-primary, #2563eb) 10%, transparent); }
.gallery-grid { grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); align-items: stretch; }
.sample { min-height: 210px; display: grid; gap: 14px; align-content: start; }
.sample-head { display: flex; justify-content: space-between; gap: 12px; align-items: start; }
.sample-head span { color: var(--text-muted-readable); font-size: 12px; text-align: right; }
.row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.button { border: 0; border-radius: var(--radius-md, 8px); padding: 12px 16px; background: var(--color-primary, #2563eb); color: var(--color-surface, #fff); font-weight: 700; min-height: 42px; }
.button.secondary { background: transparent; color: var(--color-primary, #2563eb); outline: 1px solid currentColor; }
.button-hover { filter: brightness(0.93); }
.button-focus, .button:focus, input:focus, .input-focus { outline: 3px solid color-mix(in srgb, var(--color-primary, #2563eb) 35%, white); outline-offset: 2px; }
.button[disabled] { opacity: .45; }
.spinner { display: inline-block; width: 12px; height: 12px; margin-right: 6px; border-radius: 999px; border: 2px solid color-mix(in srgb, currentColor 35%, transparent); border-top-color: currentColor; vertical-align: -2px; }
.field { display: grid; gap: 6px; font-size: 13px; font-weight: 700; }
input { width: 100%; border: 1px solid var(--border-subtle); border-radius: var(--radius-md, 8px); padding: 12px; color: var(--color-on-surface, #0f172a); background: var(--color-surface, #fff); }
.error-field { color: var(--color-error, #dc2626); }
.error-field input { border-color: var(--color-error, #dc2626); }
.error-field small { font-weight: 600; }
.card-demo, .modal-demo, .empty-state { display: grid; gap: 10px; border: 1px solid var(--border-subtle); border-radius: var(--radius-lg, 12px); padding: var(--space-lg, 24px); background: var(--color-surface, #fff); }
.tabs { display: flex; gap: 18px; border-bottom: 1px solid var(--border-subtle); }
.tab { padding: 10px 0; color: var(--text-muted-readable); }
.tab.active { color: var(--color-primary, #2563eb); border-bottom: 3px solid currentColor; font-weight: 700; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 10px 8px; border-bottom: 1px solid var(--border-subtle); text-align: left; vertical-align: top; }
th { font-size: 12px; color: var(--text-muted-readable); text-transform: uppercase; }
.pill { display: inline-flex; border-radius: var(--radius-full, 9999px); padding: 4px 8px; background: var(--color-tertiary, #16a34a); color: var(--color-surface, #fff); font-size: 12px; font-weight: 700; }
.pill.warning { background: var(--text-muted-readable); }
.tooltip { display: inline-flex; width: max-content; max-width: 220px; margin-top: 8px; padding: 8px 10px; border-radius: var(--radius-md, 8px); background: var(--color-on-surface, #0f172a); color: var(--color-surface, #fff); font-size: 12px; }
.toast { margin-top: 12px; padding: 12px; border: 1px solid var(--border-subtle); border-left: 4px solid var(--color-tertiary, #16a34a); border-radius: var(--radius-md, 8px); background: var(--color-surface, #fff); }
.nav { display: flex; flex-wrap: wrap; gap: 6px; }
.nav a { padding: 9px 12px; border-radius: var(--radius-md, 8px); color: var(--text-muted-readable); }
.nav a.active { background: color-mix(in srgb, var(--color-primary, #2563eb) 10%, transparent); color: var(--color-primary, #2563eb); font-weight: 700; }
.empty-state { text-align: center; align-items: center; }
.component-tokens { grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); }
.component-list { grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }
.component-file { display: grid; gap: 8px; }
.component-file span { color: var(--text-muted-readable); font-size: 12px; }
.asset-grid { grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }
.asset-preview { display: grid; gap: 8px; align-content: start; }
.asset-preview img, .asset-placeholder { width: 100%; height: 120px; object-fit: contain; border-radius: var(--radius-md, 8px); border: 1px solid var(--border-subtle); background: var(--surface-raised); }
.asset-placeholder { display: grid; place-items: center; color: var(--text-muted-readable); }
@media (max-width: 720px) {
  main { padding: 18px; }
  header { grid-template-columns: 1fr; }
  .brand-logo { justify-self: start; width: min(180px, 100%); }
  .sample-head { display: grid; }
  .sample-head span { text-align: left; }
}
`;
}

function html({ tokens, design, source, projectEvidence }) {
  const logo = (projectEvidence.assetPreviews || []).find((asset) => asset.kind === "logo" && asset.previewPath);
  const logoSrc = logo ? (logo.isRemotePreview ? logo.previewPath : `./${logo.previewPath}`) : "";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Current Design System</title>
  <link rel="stylesheet" href="./styles.css">
</head>
<body>
<main>
  <header>
    <div>
      <p class="muted">Current design system</p>
      <h1>${esc(tokens.name || "Design System")}</h1>
      <p>${esc(tokens.description || section(design, "Overview") || "Token-driven visual inventory generated from DESIGN.md.")}</p>
      <p class="muted">Source: <code>${esc(source)}</code></p>
    </div>
    ${logo ? `<img class="brand-logo" src="${esc(logoSrc)}" alt="Detected project logo">` : ""}
  </header>

  <section class="section">
    <h2>Colors</h2>
    <div class="swatches">${colorSwatches(tokens.colors)}</div>
  </section>

  <section class="section">
    <h2>Typography</h2>
    <div class="specimens">${typographySpecimens(tokens.typography)}</div>
  </section>

  <section class="section">
    <h2>Spacing</h2>
    <div class="scale-grid">${scaleSamples(tokens.spacing, "width", "scale")}</div>
  </section>

  <section class="section">
    <h2>Radius</h2>
    <div class="scale-grid">${scaleSamples(tokens.rounded, "border-radius", "radius")}</div>
  </section>

  <section class="section">
    <h2>Reusable Components</h2>
    ${reusableComponentsMarkup(projectEvidence)}
  </section>

  <section class="section">
    <h2>Detected Project Components</h2>
    ${detectedComponentsMarkup(projectEvidence)}
  </section>

  <section class="section">
    <h2>Brand Assets</h2>
    ${brandAssetsMarkup(projectEvidence)}
  </section>

  <section class="section">
    <h2>Component Tokens</h2>
    <div class="component-tokens">${componentTokenRows(tokens)}</div>
  </section>
</main>
</body>
</html>`;
}

function inventoryMarkdown({ tokens, source, out, projectEvidence }) {
  const colorRows = Object.entries(tokens.colors || {}).map(([key, value]) => `- ${key}: ${value}`).join("\n") || "- No colors defined";
  const typeRows = Object.entries(tokens.typography || {}).map(([key, value]) => `- ${key}: ${[value.fontFamily, value.fontSize, value.fontWeight, value.lineHeight].filter(Boolean).join(" / ")}`).join("\n") || "- No typography defined";
  const componentRows = Object.keys(tokens.components || {}).map((key) => `- ${key}`).join("\n") || "- No component tokens defined";
  const detectedRows = (projectEvidence.components || []).map((component) => `- ${component.name}: \`${component.path}\``).join("\n") || "- No project component files detected";
  const assetRows = (projectEvidence.assetPreviews || projectEvidence.assets || []).map((asset) => `- ${asset.kind || "asset"}: \`${asset.path}\``).join("\n") || "- No brand/product assets detected";
  const missingRows = (projectEvidence.componentCoverage || []).filter((item) => !item.detected).map((item) => `- ${item.name}`).join("\n") || "- None";
  return `# Current Design System

Source: \`${source}\`

Visual gallery: \`${resolve(out, "index.html")}\`
Machine-readable state: \`${resolve(out, "design-system.json")}\`

## Colors

${colorRows}

## Typography

${typeRows}

## Reusable Components To Show And Maintain

${REUSABLE_COMPONENTS.map((name) => `- ${name}`).join("\n")}

## Detected Project Components

${detectedRows}

## Missing Canonical Components

${missingRows}

## Brand And Product Assets

${assetRows}

## Component Tokens From DESIGN.md

${componentRows}

## Update Contract

Update \`DESIGN.md\` first, then regenerate this gallery. Do not edit the generated gallery as the source of truth.
`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const source = await resolveDesignFile(args.file);
  const content = await readFile(source, "utf8");
  const yaml = frontmatter(content);
  const tokens = parseYamlish(yaml);
  const out = resolve(args.out);
  await mkdir(out, { recursive: true });
  const sourceMap = await readOptionalJson(args.sourceMap);
  const sourceMapEvidence = await evidenceFromSourceMap(args.sourceMap, sourceMap);
  const repoEvidence = await scanRepoEvidence(args.repo);
  const mergedEvidence = mergeEvidence(sourceMapEvidence, repoEvidence);
  const assetPreviews = await copyAssetPreviews({ repo: args.repo, out, assets: mergedEvidence.assets || [] });
  const projectEvidence = {
    ...mergedEvidence,
    componentCoverage: componentCoverage(mergedEvidence.components || []),
    assetPreviews
  };

  const designSystem = {
    generatedAt: new Date().toISOString(),
    source,
    tokens,
    reusableComponents: REUSABLE_COMPONENTS,
    projectEvidence,
    updateContract: {
      sourceOfTruth: source,
      regenerateCommand: `node scripts/build-component-gallery.mjs --file ${args.file} --out ${args.out} --repo ${args.repo} --source-map ${args.sourceMap}`,
      generatedFilesAreEditableOutput: false
    },
    files: ["index.html", "styles.css", "design-system.json", "component-inventory.md", "gallery-manifest.json", "assets/"]
  };
  const manifest = {
    generatedAt: designSystem.generatedAt,
    source,
    purpose: "current-design-system-visual-inventory",
    states: ["default", "hover", "focus", "disabled", "loading", "error", "empty", "desktop", "tablet", "mobile"],
    reusableComponents: REUSABLE_COMPONENTS,
    projectComponentsDetected: projectEvidence.components.length,
    brandAssetsDetected: projectEvidence.assetPreviews.length,
    componentCoverage: projectEvidence.componentCoverage.map((item) => ({
      name: item.name,
      detected: item.detected,
      paths: item.matches.map((match) => match.path)
    })),
    files: designSystem.files
  };

  await writeFile(resolve(out, "styles.css"), css(tokens), "utf8");
  await writeFile(resolve(out, "index.html"), html({ tokens, design: content, source, projectEvidence }), "utf8");
  await writeFile(resolve(out, "design-system.json"), `${JSON.stringify(designSystem, null, 2)}\n`, "utf8");
  await writeFile(resolve(out, "component-inventory.md"), inventoryMarkdown({ tokens, source, out, projectEvidence }), "utf8");
  await writeFile(resolve(out, "gallery-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  console.log(`wrote ${out}`);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
