#!/usr/bin/env node
import { chmod, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { basename, extname, join, resolve } from "node:path";

const CANONICAL_SECTIONS = [
  "Overview",
  "Colors",
  "Typography",
  "Layout",
  "Elevation & Depth",
  "Shapes",
  "Components",
  "Do's and Don'ts",
  "Open Questions"
];
const IMAGEGEN_PROMPT_CHAR_LIMIT = 32000;

function parseArgs(argv) {
  const args = {
    file: "DESIGN.md",
    out: "artifacts/codex-design/visual-target",
    request: "Suggest a user-friendly redesign.",
    variants: "conservative,improved,bold",
    imagegenMode: "cli-fallback",
    model: "gpt-image-2",
    quality: "medium",
    size: "1536x1024",
    outputFormat: "png",
    background: "opaque",
    run: false,
    dryRun: false,
    requireBrowserCapture: false,
    sourceMap: ".codex-design/source-map.json",
    componentGallery: "artifacts/codex-design/component-gallery/index.html",
    componentGalleryState: "artifacts/codex-design/component-gallery/design-system.json",
    browserHtmlDir: ".codex-design/browser-html",
    browserHtml: [],
    referenceImages: [],
    logo: "",
    logoUrl: ""
  };

  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--file") args.file = argv[++i];
    else if (argv[i] === "--out") args.out = argv[++i];
    else if (argv[i] === "--request") args.request = argv[++i];
    else if (argv[i] === "--variants") args.variants = argv[++i];
    else if (argv[i] === "--imagegen-mode") args.imagegenMode = argv[++i];
    else if (argv[i] === "--model") args.model = argv[++i];
    else if (argv[i] === "--quality") args.quality = argv[++i];
    else if (argv[i] === "--size") args.size = argv[++i];
    else if (argv[i] === "--output-format") args.outputFormat = argv[++i];
    else if (argv[i] === "--background") args.background = argv[++i];
    else if (argv[i] === "--run") args.run = true;
    else if (argv[i] === "--dry-run") args.dryRun = true;
    else if (argv[i] === "--require-browser-capture") args.requireBrowserCapture = true;
    else if (argv[i] === "--source-map") args.sourceMap = argv[++i];
    else if (argv[i] === "--component-gallery") args.componentGallery = argv[++i];
    else if (argv[i] === "--component-gallery-state") args.componentGalleryState = argv[++i];
    else if (argv[i] === "--browser-html-dir") args.browserHtmlDir = argv[++i];
    else if (argv[i] === "--browser-html" || argv[i] === "--page-html") args.browserHtml.push(argv[++i]);
    else if (argv[i] === "--reference-image") args.referenceImages.push({ path: argv[++i], kind: "user-reference" });
    else if (argv[i] === "--screenshot") args.referenceImages.push({ path: argv[++i], kind: "user-screenshot" });
    else if (argv[i] === "--logo") args.logo = argv[++i];
    else if (argv[i] === "--logo-url") args.logoUrl = argv[++i];
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }

  return args;
}

function frontmatter(content) {
  return content.match(/^---\n([\s\S]*?)\n---/)?.[1] || "";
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

function topLevelBlock(yaml, group) {
  const lines = yaml.split("\n");
  const start = lines.findIndex((line) => line.trim() === `${group}:`);
  if (start === -1) return "";
  const body = [lines[start]];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^[A-Za-z][A-Za-z0-9_-]*:/.test(lines[i])) break;
    body.push(lines[i]);
  }
  return body.join("\n").trimEnd();
}

function scalarTokenMap(yaml, group) {
  const block = topLevelBlock(yaml, group);
  const out = {};
  for (const line of block.split("\n")) {
    const match = line.match(/^  ([A-Za-z0-9_-]+):\s*"?([^"]+?)"?\s*$/);
    if (match) out[match[1]] = match[2].trim();
  }
  return out;
}

function limitText(value, max, label) {
  if (!value || value.length <= max) return value || "";
  return `${value.slice(0, max)}\n\n[${label} truncated after ${max} characters; keep exact token values from the front matter authoritative.]`;
}

function limitDocumentText(value, max, label) {
  if (!value || value.length <= max) return value || "";
  const suffix = `\n\n[${label} truncated to ${max} characters.]`;
  const keep = Math.max(0, max - suffix.length);
  return `${value.slice(0, keep)}${suffix}`;
}

function limitImagegenPrompt(prompt, label) {
  if (prompt.length <= IMAGEGEN_PROMPT_CHAR_LIMIT) {
    return {
      prompt,
      label,
      truncated: false,
      originalLength: prompt.length,
      finalLength: prompt.length
    };
  }

  const notice = `\n\n[${label} truncated to ${IMAGEGEN_PROMPT_CHAR_LIMIT} characters for the Image Gen API prompt limit. Preserve all preceding hard requirements. Omitted DESIGN.md evidence remains available in design-system-context.md.]`;
  const keep = Math.max(0, IMAGEGEN_PROMPT_CHAR_LIMIT - notice.length);
  const limited = `${prompt.slice(0, keep)}${notice}`;
  return {
    prompt: limited,
    label,
    truncated: true,
    originalLength: prompt.length,
    finalLength: limited.length
  };
}

async function readOptionalJson(path) {
  try {
    return JSON.parse(await readFile(resolve(path), "utf8"));
  } catch {
    return null;
  }
}

async function readOptionalText(path) {
  try {
    return await readFile(resolve(path), "utf8");
  } catch {
    return "";
  }
}

async function fileExists(path) {
  try {
    await stat(resolve(path));
    return true;
  } catch {
    return false;
  }
}

function stripHtmlForPrompt(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

async function pairedCaptureForHtml(htmlPath) {
  const absoluteHtmlPath = resolve(htmlPath);
  const extension = extname(absoluteHtmlPath);
  const stem = extension ? absoluteHtmlPath.slice(0, -extension.length) : absoluteHtmlPath;
  const metadataPath = `${stem}.metadata.json`;
  const screenshotCandidates = [`${stem}.png`, `${stem}.jpg`, `${stem}.jpeg`, `${stem}.webp`];
  const screenshotPath = (await Promise.all(screenshotCandidates.map(async (candidate) => (await fileExists(candidate)) ? candidate : ""))).find(Boolean) || "";
  const html = await readOptionalText(absoluteHtmlPath);
  const metadata = await readOptionalJson(metadataPath);
  return {
    htmlPath: absoluteHtmlPath,
    metadataPath: await fileExists(metadataPath) ? resolve(metadataPath) : "",
    screenshotPath: screenshotPath ? resolve(screenshotPath) : "",
    metadata,
    textExcerpt: limitText(stripHtmlForPrompt(html), 4000, "rendered HTML text"),
    htmlCharacters: html.length
  };
}

async function discoverBrowserCaptures(args) {
  if (args.browserHtml.length) {
    return Promise.all(args.browserHtml.map((path) => pairedCaptureForHtml(path)));
  }

  const dir = resolve(args.browserHtmlDir);
  let entries = [];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const htmlFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".html"))
    .map((entry) => resolve(dir, entry.name));
  if (!htmlFiles.length) return [];

  const withStats = await Promise.all(htmlFiles.map(async (path) => ({
    path,
    mtimeMs: (await stat(path)).mtimeMs
  })));
  withStats.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return [await pairedCaptureForHtml(withStats[0].path)];
}

async function evidenceFromSourceMap(sourceMapPath, sourceMap) {
  if (!sourceMap?.evidence) return { components: [], assets: [], styling: {}, publicAssetLinks: [], logoRequest: null };
  const sourceMapDir = resolve(sourceMapPath, "..");
  const readEvidence = async (key, fallback) => {
    const evidencePath = sourceMap.evidence[key];
    if (!evidencePath) return fallback;
    return (await readOptionalJson(join(sourceMapDir, evidencePath))) ?? fallback;
  };
  return {
    components: (await readEvidence("components", [])).map((path) => ({ name: String(path).split("/").pop(), path, source: "source-map" })),
    assets: await readEvidence("assets", []),
    styling: await readEvidence("styling", {}),
    publicAssetLinks: await readEvidence("publicAssetLinks", []),
    logoRequest: await readEvidence("logoRequest", null)
  };
}

function classifyReferenceImage(path, explicitKind = "") {
  const lower = String(path || "").split(/[\\/]/).pop().toLowerCase();
  if (explicitKind) return explicitKind;
  if (lower.includes("logo")) return "logo";
  if (lower.includes("screenshot") || lower.includes("screen")) return "user-screenshot";
  return "user-reference";
}

function evidenceDetails({ sourceMapEvidence, componentGalleryState, args }) {
  const galleryEvidence = componentGalleryState?.projectEvidence || {};
  const explicitReferences = [
    ...(args.browserCaptures || []).flatMap((capture) => capture.screenshotPath ? [{
      path: capture.screenshotPath,
      kind: "browser-screenshot",
      source: "browser-html",
      absolutePath: capture.screenshotPath,
      htmlPath: capture.htmlPath,
      metadataPath: capture.metadataPath
    }] : []),
    ...args.referenceImages.map((input) => {
      const path = typeof input === "string" ? input : input.path;
      const kind = classifyReferenceImage(path, typeof input === "string" ? "" : input.kind);
      return { path, kind, source: kind === "user-screenshot" ? "user-screenshot" : "user-reference", absolutePath: resolve(path) };
    }),
    ...(args.logo ? [{ path: args.logo, kind: "logo", source: "user-logo", absolutePath: resolve(args.logo) }] : []),
    ...(args.logoUrl ? [{ path: args.logoUrl, url: args.logoUrl, kind: "logo", source: "user-logo-url", isPublicLink: true }] : [])
  ];
  const components = [
    ...(galleryEvidence.components || []),
    ...(sourceMapEvidence.components || [])
  ].filter((item, index, all) => item?.path && all.findIndex((other) => other.path === item.path) === index);
  const assets = [
    ...(galleryEvidence.assetPreviews || []),
    ...(galleryEvidence.assets || []),
    ...(sourceMapEvidence.assets || []),
    ...(sourceMapEvidence.publicAssetLinks || []).map((item) => ({ path: item.url, url: item.url, kind: item.kind, sourcePath: item.sourcePath, isPublicLink: true })),
    ...explicitReferences
  ].filter((item, index, all) => item?.path && all.findIndex((other) => other.path === item.path) === index);
  const logos = assets.filter((asset) => asset.kind === "logo" || /logo/i.test(asset.path || ""));
  const screenshots = assets.filter((asset) => asset.kind === "product-screenshot" || asset.kind === "user-screenshot" || asset.kind === "browser-screenshot" || /screenshot/i.test(asset.path || ""));
  const tokenFiles = sourceMapEvidence.styling?.tokenFiles || [];
  const cssVariables = sourceMapEvidence.styling?.cssVariables || [];
  const userReferences = explicitReferences;
  const logoMissing = logos.length === 0;
  return { components, assets, logos, screenshots, tokenFiles, cssVariables, userReferences, logoMissing, logoRequest: sourceMapEvidence.logoRequest };
}

function sourceMapSummary(sourceMap) {
  if (!sourceMap) return "No source-map.json was found. Use DESIGN.md as the only source of truth.";
  const sources = Array.isArray(sourceMap.sources) ? sourceMap.sources : [];
  const evidence = Array.isArray(sourceMap.evidence) ? sourceMap.evidence : Object.keys(sourceMap.evidence || {});
  return [
    `Source map present: yes`,
    `Sources: ${sources.length}`,
    `Evidence records: ${evidence.length}`,
    sourceMap.generatedAt ? `Generated at: ${sourceMap.generatedAt}` : "",
    sourceMap.summary ? `Summary: ${JSON.stringify(sourceMap.summary)}` : ""
  ].filter(Boolean).join("\n");
}

function bulletList(items, formatter, empty) {
  if (!items?.length) return empty;
  return items.slice(0, 80).map((item) => `- ${formatter(item)}`).join("\n");
}

function colorTokenTable(colors) {
  const entries = Object.entries(colors);
  if (!entries.length) return "No explicit color tokens found. This should be treated as a low-confidence rendering request.";
  return entries.map(([name, value]) => `- ${name}: ${value}`).join("\n");
}

function fullRequestScope(args) {
  return [
    `User-requested task: ${args.request}`,
    "Render only what is necessary to answer that request.",
    "Do not add dashboards, KPI cards, fake metrics, invented product modules, marketing slogans, extra screens, or sample entities unless the user asked for them or they are required to show a requested component/state.",
    "If the request is broad or underspecified, produce a design-system specimen for the requested surface instead of inventing product functionality."
  ].join("\n");
}

function renderedPageEvidence(browserCaptures) {
  if (!browserCaptures?.length) {
    return "No rendered Browser page capture was detected. For existing-page redesigns, run codex-design-browser-html-extract first or pass --browser-html/--screenshot so Image Gen receives real page evidence.";
  }

  return browserCaptures.map((capture, index) => {
    const metadata = capture.metadata || {};
    const interactions = Array.isArray(metadata.interactions) ? metadata.interactions : [];
    return `### Browser Capture ${index + 1}: ${basename(capture.htmlPath)}

- HTML: ${capture.htmlPath}
- Screenshot reference image: ${capture.screenshotPath || "missing"}
- Metadata: ${capture.metadataPath || "missing"}
- URL: ${metadata.url || "unknown"}
- Title: ${metadata.title || "unknown"}
- Viewport: ${metadata.viewport ? JSON.stringify(metadata.viewport) : "unknown"}
- Interactions: ${interactions.length ? interactions.join("; ") : "none recorded"}
- HTML characters: ${capture.htmlCharacters}

Visible rendered text excerpt:

\`\`\`text
${capture.textExcerpt || "No readable text extracted from HTML."}
\`\`\``;
  }).join("\n\n");
}

function buildDesignSystemContext({ design, yaml, source, args, sourceMap, sourceMapEvidence, componentGalleryState }) {
  const colors = scalarTokenMap(yaml, "colors");
  const details = evidenceDetails({ sourceMapEvidence, componentGalleryState, args });
  const tokenBlocks = ["colors", "typography", "spacing", "rounded", "components"]
    .map((group) => topLevelBlock(yaml, group))
    .filter(Boolean)
    .join("\n\n");
  const canonicalSections = CANONICAL_SECTIONS
    .map((name) => {
      const body = section(design, name);
      return body ? `## ${name}\n\n${limitText(body, 12000, name)}` : "";
    })
    .filter(Boolean)
    .join("\n\n");

  return `# Codex Design Image Generation Context

## Exactness Policy

The requested output is a design-system rendering, not generative concept art.
Use the values in DESIGN.md as the source of truth. Render UI surfaces, controls, text hierarchy, spacing, and shape language as if producing a clean product screenshot from a deterministic implementation.

The image must be considered invalid if it introduces a new palette, a new type system, unsourced gradients, decorative illustration, arbitrary brand styling, or UI components that are not supported by DESIGN.md and user notes.

For fidelity, deterministic component-gallery renderings and the linted DESIGN.md remain the verification source. The image API output is acceptable only when it visually follows this design contract.

## Source Files

- DESIGN.md: ${source}
- Component gallery reference: ${resolve(args.componentGallery)}
- Component gallery state: ${resolve(args.componentGalleryState)}
- Source map: ${resolve(args.sourceMap)}

## Image API Controls

- Model: ${args.model}
- Quality: ${args.quality}
- Size: ${args.size}
- Output format: ${args.outputFormat}
- Background: ${args.background}

## Request Scope Control

${fullRequestScope(args)}

## Rendered Page Evidence

${renderedPageEvidence(args.browserCaptures)}

## Exact Color Tokens

${colorTokenTable(colors)}

## Full Token Front Matter

\`\`\`yaml
${yaml.trim()}
\`\`\`

The YAML front matter above is the complete normative design-variable payload. Every color, typography entry, spacing token, radius token, component token, and custom variable present there must be treated as available context. Do not replace it with generic website-designer defaults.

## Token Blocks For Rendering

\`\`\`yaml
${tokenBlocks || "No token blocks found."}
\`\`\`

## Canonical DESIGN.md Sections

${canonicalSections || "No canonical markdown sections found."}

## Detected Project Components

These are repo components that should influence the rendered UI. If a requested screen uses one of these patterns, render it using the existing component's apparent role and styling. Do not replace detected project primitives with unrelated generic controls.

${bulletList(details.components, (component) => `${component.name || "component"} at ${component.path}`, "No detected project component files. Use DESIGN.md component rules only.")}

## Brand Assets, Logos, Screenshots

Use these as required source evidence. If a logo asset is available as an input/reference image to Image Gen, preserve that exact logo. If the logo is not available as an image input, reserve the correct placement and describe the asset path in the rendering contract, but do not invent a new logo mark.

Logo gate:
${details.logoMissing ? "- Blocking question: no logo asset or public logo URL was found. Ask the user for a logo file, logo URL, screenshot containing the logo, or explicit confirmation to proceed with text-only branding before final branded image generation." : "- Logo evidence is available. Use it exactly when supplied as a reference image."}

Logos:
${bulletList(details.logos, (asset) => `${asset.path || asset.url}${asset.previewPath ? ` (gallery preview: ${asset.previewPath})` : ""}${asset.isPublicLink ? " (public link)" : ""}`, "- No logo assets detected. Do not invent a brand mark.")}

Product screenshots and visual references:
${bulletList(details.screenshots, (asset) => `${asset.path || asset.url}${asset.previewPath ? ` (gallery preview: ${asset.previewPath})` : ""}${asset.source === "user-reference" ? " (user-provided screenshot/reference)" : ""}`, "- No screenshots detected. If the user provided a screenshot in the thread, save/pass it as --reference-image so Image Gen uses it as a reference.")}

User-provided reference images:
${bulletList(details.userReferences, (asset) => `${asset.kind}: ${asset.path || asset.url}`, "- No explicit --reference-image/--screenshot/--logo input was provided to this script.")}

Other assets:
${bulletList(details.assets.filter((asset) => !details.logos.includes(asset) && !details.screenshots.includes(asset)), (asset) => `${asset.kind || "asset"}: ${asset.path}`, "- No other brand/product assets detected.")}

## Styling Evidence From Source Files

Token or theme files:
${bulletList(details.tokenFiles, (path) => path, "- No token/theme files detected outside DESIGN.md.")}

CSS variables seen in source:
${bulletList(details.cssVariables, (item) => `${item.name}: ${item.value} (${item.path})`, "- No CSS variables detected.")}

## Source Evidence Summary

\`\`\`text
${sourceMapSummary(sourceMap)}
\`\`\`
`;
}

function promptForVariant({ variant, args, designSystemContext }) {
  return `Use case: ui-mockup
Asset type: Codex Design exact design-system rendering
Rendering mode: design-system-exact-ui-rendering
Designer role: act as a senior website/product designer rendering a precise web UI from an existing design system, not as an illustrator or brand inventor
Primary request: ${args.request}
Variant: ${variant}
Input images: use user-provided screenshots/logos/reference images when available; otherwise use only generated component-gallery references
Scene/backdrop: deterministic product UI screenshot on a neutral page surface
Subject: exact UI rendering option for the requested flow or screen
Style/medium: high-fidelity product UI rendering, not illustration, not concept art, not a moodboard
Composition/framing: show the full usable screen or panel; prioritize clarity, scanability, task completion, and token fidelity
Lighting/mood: flat product UI rendering with no dramatic lighting, no 3D scene lighting, no photographic background
Color palette: use only the exact DESIGN.md color tokens and hex values listed below
Typography: use only the DESIGN.md typography tokens and hierarchy listed below
Text: concise realistic UI labels only; avoid long invented copy; no marketing headline unless user explicitly asks

Hard rendering requirements:
- This is a design-system exact rendering request, not generative concept art.
- Use DESIGN.md as the only visual source of truth.
- Use detected project components when they exist, especially Tabs, Table, Dialog/Modal, Navigation, Card, Button, Input, and Form Field.
- Use detected brand/logo assets when provided as reference images. Do not invent or redraw a different logo.
- If a user screenshot is provided, preserve its relevant layout/content cues while restyling only according to DESIGN.md and the user's requested change.
- Preserve exact hex colors, token names, typography roles, spacing rhythm, radius scale, component rules, and do/don't guidance.
- Every visible UI component should map to a named DESIGN.md component token or a clearly described component rule.
- Use token-based borders, surfaces, controls, and density. Do not add decorative filler to make the image look more exciting.
- Make the design more user-friendly before making it visually flashy.
- Show evaluation/list items clearly only when the user mentions evaluation items, lists, or complicated flows.
- Do not create information, modules, labels, product entities, metrics, screenshots, charts, or feature areas the user did not request.
- Include desktop layout unless the user asks for mobile; keep responsive implications obvious.
- This variant should be: ${variant}.

Reject these outputs:
- Concept art, abstract art direction, moodboards, 3D product shots, marketing hero art, illustration-first scenes, or cinematic UI.
- Colors outside DESIGN.md unless they are neutral antialiasing/artifact edges.
- Unsourced gradients, glow effects, oversized decorative backgrounds, decorative orbs, stock-photo framing, or arbitrary brand marks.
- New product features beyond the user request.
- Fake data, invented company/user/customer records, fake analytics, or extra navigation sections unless explicitly requested.
- Prototype/code annotations or fake implementation notes inside the image.
- Hand-drawn wireframes unless the user requests low fidelity.

${designSystemContext}
`;
}

function buildPromptPackagePreview({ variantPrompts, variantPromptFiles, jsonlFile }) {
  const sections = variantPrompts.map((item) => {
    const file = variantPromptFiles.find((candidate) => candidate.variant === item.variant);
    return `## Variant: ${item.variant}

- API prompt file: ${file?.file || "unknown"}
- Output slug: ${file?.slug || "unknown"}
- Prompt characters: ${item.finalLength}
- Original prompt characters: ${item.originalLength}
- Truncated for API: ${item.truncated ? "yes" : "no"}

\`\`\`text
${limitDocumentText(item.prompt, 7000, `${item.variant} preview`)}
\`\`\``;
  }).join("\n\n");

  return limitDocumentText(`# Codex Design Image Gen Prompt Package

Do not paste this whole file into Image Gen. It is a capped package preview for humans.
Use \`imagegen-prompts.jsonl\` for batch generation or \`variant-prompts/*.txt\` with \`imagegen-reference-edit-command.sh\` when screenshots, logos, or other reference images exist.

- Prompt character limit: ${IMAGEGEN_PROMPT_CHAR_LIMIT}
- JSONL prompts: ${jsonlFile}
- Variant prompt count: ${variantPrompts.length}

${sections}
`, IMAGEGEN_PROMPT_CHAR_LIMIT, "imagegen-prompt.md");
}

const args = parseArgs(process.argv.slice(2));
const source = resolve(args.file);
const design = await readFile(source, "utf8");
const yaml = frontmatter(design);
const out = resolve(args.out);
const variants = args.variants.split(",").map((value) => value.trim()).filter(Boolean);
const promptFile = resolve(out, "imagegen-prompt.md");
const jsonlFile = resolve(out, "imagegen-prompts.jsonl");
const commandFile = resolve(out, "imagegen-cli-command.sh");
const referenceCommandFile = resolve(out, "imagegen-reference-edit-command.sh");
const contextFile = resolve(out, "design-system-context.md");
const sourceMap = await readOptionalJson(args.sourceMap);
const sourceMapEvidence = await evidenceFromSourceMap(args.sourceMap, sourceMap);
const componentGalleryState = await readOptionalJson(args.componentGalleryState);
args.browserCaptures = await discoverBrowserCaptures(args);
if (args.requireBrowserCapture && args.browserCaptures.length === 0) {
  console.error(`Browser capture is required but no HTML files were found in ${resolve(args.browserHtmlDir)}. Run codex-design-browser-html-extract first, or pass --browser-html and --screenshot/reference evidence explicitly.`);
  process.exit(2);
}
const details = evidenceDetails({ sourceMapEvidence, componentGalleryState, args });

await mkdir(out, { recursive: true });
await mkdir(resolve(out, "variant-prompts"), { recursive: true });

const designSystemContext = buildDesignSystemContext({ design, yaml, source, args, sourceMap, sourceMapEvidence, componentGalleryState });
const variantPrompts = variants.map((variant) => ({
  variant,
  ...limitImagegenPrompt(promptForVariant({ variant, args, designSystemContext }), variant)
}));
const variantPromptFiles = [];
for (const item of variantPrompts) {
  const variant = item.variant;
  const slug = variant.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "variant";
  const file = resolve(out, "variant-prompts", `${slug}.txt`);
  await writeFile(file, item.prompt, "utf8");
  variantPromptFiles.push({ variant, file, slug, promptCharacters: item.finalLength, originalPromptCharacters: item.originalLength, truncated: item.truncated });
}
const prompt = buildPromptPackagePreview({ variantPrompts, variantPromptFiles, jsonlFile });
const jsonl = variantPrompts.map((item, index) => JSON.stringify({
  prompt: item.prompt,
  use_case: "ui-mockup",
  style: "exact design-system UI rendering",
  composition: "full usable screen, token-faithful hierarchy, no marketing framing",
  constraints: "strictly follow DESIGN.md exact tokens and component rules; no concept art; no unrelated branding; no invented product features",
  model: args.model,
  quality: args.quality,
  size: args.size,
  output_format: args.outputFormat,
  background: args.background,
  prompt_characters: item.finalLength,
  prompt_character_limit: IMAGEGEN_PROMPT_CHAR_LIMIT,
  prompt_truncated: item.truncated,
  out: `design-rendering-${index + 1}-${item.variant.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.${args.outputFormat}`
})).join("\n");

const referenceAssets = details.assets
  .filter((asset) => asset.path && (asset.kind === "logo" || asset.kind === "icon" || asset.kind === "product-screenshot" || asset.kind === "user-screenshot" || asset.kind === "browser-screenshot" || asset.kind === "user-reference" || asset.source === "browser-html" || asset.source === "user-reference" || asset.source === "user-screenshot" || /logo|icon|screenshot/i.test(asset.path)))
  .slice(0, 4)
  .map((asset) => ({
    ...asset,
    absolutePath: asset.absolutePath || (asset.isPublicLink || /^https?:\/\//i.test(asset.path) || String(asset.path).startsWith("/") ? "" : componentGalleryState?.projectEvidence?.repo ? resolve(componentGalleryState.projectEvidence.repo, asset.path) : resolve(asset.path)),
    needsLocalDownload: Boolean(asset.isPublicLink || /^https?:\/\//i.test(asset.path || ""))
  }));
const localReferenceAssets = referenceAssets.filter((asset) => asset.absolutePath);

const cliCommand = `#!/usr/bin/env bash
set -euo pipefail

export CODEX_HOME="\${CODEX_HOME:-$HOME/.codex}"
export IMAGE_GEN="$CODEX_HOME/skills/.system/imagegen/scripts/image_gen.py"
export PYTHON_BIN="\${PYTHON_BIN:-}"

if [ -z "\${OPENAI_API_KEY:-}" ]; then
  echo "OPENAI_API_KEY is required for imagegen CLI fallback." >&2
  exit 2
fi

if [ -z "$PYTHON_BIN" ]; then
  if command -v python3 >/dev/null 2>&1; then
    PYTHON_BIN="python3"
  elif command -v python >/dev/null 2>&1; then
    PYTHON_BIN="python"
  else
    echo "python3 or python is required to run the imagegen CLI fallback." >&2
    exit 2
  fi
fi

"$PYTHON_BIN" "$IMAGE_GEN" generate-batch \\
  --input "${jsonlFile}" \\
  --out-dir "${out}" \\
${args.dryRun ? "  --dry-run \\\n" : ""}\
  --concurrency 3
`;

const referenceEditCommand = `#!/usr/bin/env bash
set -euo pipefail

export CODEX_HOME="\${CODEX_HOME:-$HOME/.codex}"
export IMAGE_GEN="$CODEX_HOME/skills/.system/imagegen/scripts/image_gen.py"
export PYTHON_BIN="\${PYTHON_BIN:-}"

if [ -z "\${OPENAI_API_KEY:-}" ]; then
  echo "OPENAI_API_KEY is required for imagegen CLI fallback." >&2
  exit 2
fi

if [ -z "$PYTHON_BIN" ]; then
  if command -v python3 >/dev/null 2>&1; then
    PYTHON_BIN="python3"
  elif command -v python >/dev/null 2>&1; then
    PYTHON_BIN="python"
  else
    echo "python3 or python is required to run the imagegen CLI fallback." >&2
    exit 2
  fi
fi

REFERENCE_IMAGES=(
${localReferenceAssets.map((asset) => `  "${asset.absolutePath}"`).join("\n")}
)

if [ "\${#REFERENCE_IMAGES[@]}" -eq 0 ]; then
  echo "No reference assets were detected. Use imagegen-cli-command.sh instead." >&2
  exit 2
fi

${variantPromptFiles.map((item, index) => `"$PYTHON_BIN" "$IMAGE_GEN" edit \\
${localReferenceAssets.map((asset) => `  --image "${asset.absolutePath}" \\`).join("\n")}
  --prompt-file "${item.file}" \\
  --out "${resolve(out, `design-rendering-${index + 1}-${item.slug}.${args.outputFormat}`)}" \\
  --model "${args.model}" \\
  --quality "${args.quality}" \\
  --size "${args.size}" \\
  --output-format "${args.outputFormat}" \\
${args.dryRun ? "  --dry-run \\\n" : ""}\
  --background "${args.background}"`).join("\n\n")}
`;

const request = {
  generatedAt: new Date().toISOString(),
  source,
  outputDirectory: out,
  mode: args.imagegenMode,
  cli: {
    model: args.model,
    quality: args.quality,
    size: args.size,
    outputFormat: args.outputFormat,
    background: args.background,
    run: args.run,
    dryRun: args.dryRun,
    requiresOpenAIAPIKey: true,
    designSystemContextFile: contextFile,
    promptFile,
    jsonlFile,
    commandFile
  },
  referenceEdit: {
    purpose: "Use this command instead of generate-batch when exact local logos/assets must be preserved as reference inputs.",
    referenceAssets,
    localReferenceAssets,
    publicReferenceAssets: referenceAssets.filter((asset) => asset.needsLocalDownload),
    commandFile: referenceCommandFile,
    variantPromptFiles
  },
  pageEvidence: {
    browserHtmlDir: resolve(args.browserHtmlDir),
    browserCaptures: args.browserCaptures.map((capture) => ({
      htmlPath: capture.htmlPath,
      metadataPath: capture.metadataPath,
      screenshotPath: capture.screenshotPath,
      htmlCharacters: capture.htmlCharacters,
      metadata: capture.metadata,
      textExcerpt: capture.textExcerpt
    }))
  },
  promptLimit: {
    characters: IMAGEGEN_PROMPT_CHAR_LIMIT,
    appliesTo: ["imagegen-prompt.md", "imagegen-prompts.jsonl prompt fields", "variant-prompts/*.txt"],
    truncatedPrompts: variantPrompts
      .filter((item) => item.truncated)
      .map((item) => ({
        variant: item.variant,
        originalCharacters: item.originalLength,
        finalCharacters: item.finalLength
      }))
  },
  logoInput: {
    required: details.logoMissing,
    foundLogos: details.logos,
    askUserPrompt: details.logoMissing
      ? "No logo was found. Please provide a logo file path, public logo image URL, screenshot containing the logo, or confirm text-only branding before generating final branded design images."
      : ""
  },
  useCase: "ui-mockup",
  renderingMode: "design-system-exact-ui-rendering",
  variants,
  requiresPrototype: false,
  instructions: [
    "Use imagegen CLI fallback with the bundled scripts/image_gen.py workflow.",
    "Do not create one-off SDK runners.",
    "Require OPENAI_API_KEY for live generation; do not silently switch to built-in image_gen.",
    "Use gpt-image-2 unless the user explicitly asks for another model or confirms true transparency fallback.",
    "Keep every API-bound Image Gen prompt at or below 32,000 characters.",
    "Pass the full design-system context into every image prompt, including exact colors, typography, spacing, radius, components, and canonical DESIGN.md sections.",
    "Pass detected project components, local asset paths, logos, screenshots, and component-gallery state into the rendering context.",
    "For existing-page design requests, capture the rendered Browser page first; pass its screenshot as an Image Gen reference image and include its HTML text as prompt evidence.",
    "If the user supplied screenshots, pass them with --reference-image/--screenshot and use imagegen-reference-edit-command.sh so the Image API receives them as reference inputs.",
    "Do not invent information, modules, metrics, navigation, or screen content the user did not request.",
    "When exact logos/assets matter and reference assets exist, use imagegen-reference-edit-command.sh so the Image API receives the local logo/assets as image inputs.",
    "Public logo/image URLs are evidence, but they must be downloaded or supplied as local files before imagegen-reference-edit-command.sh can pass them as Image API inputs.",
    "If no logo is found, ask the user for a logo or explicit text-only branding confirmation before final branded image generation.",
    "Treat API images as invalid when they look like concept art instead of token-faithful UI renderings.",
    "Write final bitmap outputs into this output directory.",
    "codex-design does not build prototypes, Figma files, slide decks, or production app code."
  ],
  expectedFiles: [
    "design-system-context.md",
    "imagegen-prompt.md",
    "imagegen-prompts.jsonl",
    "imagegen-cli-command.sh",
    "imagegen-reference-edit-command.sh",
    "imagegen-reference-assets.json",
    "imagegen-request.json",
    "missing-logo-request.md when no logo evidence exists",
    "public-reference-assets.md when public URL assets need local download",
    "variant-prompts/*.txt",
    "design-rendering-*.png"
  ]
};

await writeFile(contextFile, designSystemContext, "utf8");
await writeFile(promptFile, prompt, "utf8");
await writeFile(jsonlFile, `${jsonl}\n`, "utf8");
await writeFile(commandFile, cliCommand, "utf8");
await writeFile(referenceCommandFile, referenceEditCommand, "utf8");
await chmod(commandFile, 0o755);
await chmod(referenceCommandFile, 0o755);
await writeFile(resolve(out, "imagegen-reference-assets.json"), `${JSON.stringify(referenceAssets, null, 2)}\n`, "utf8");
if (referenceAssets.some((asset) => asset.needsLocalDownload)) {
  await writeFile(resolve(out, "public-reference-assets.md"), `# Public Reference Assets\n\nThese URLs were found as design evidence. Download or provide local files for exact Image API reference-input preservation:\n\n${referenceAssets.filter((asset) => asset.needsLocalDownload).map((asset) => `- ${asset.kind || "asset"}: ${asset.path}`).join("\n")}\n`, "utf8");
}
if (details.logoMissing) {
  await writeFile(resolve(out, "missing-logo-request.md"), `${request.logoInput.askUserPrompt}\n`, "utf8");
}
await writeFile(resolve(out, "imagegen-request.json"), `${JSON.stringify(request, null, 2)}\n`, "utf8");
if (args.run) {
  const executable = localReferenceAssets.length ? referenceCommandFile : commandFile;
  const startedAt = new Date().toISOString();
  const result = spawnSync("bash", [executable], { stdio: "inherit" });
  const runReport = {
    startedAt,
    finishedAt: new Date().toISOString(),
    commandFile: executable,
    status: result.status ?? 1,
    signal: result.signal || null,
    dryRun: args.dryRun
  };
  await writeFile(resolve(out, "imagegen-run.json"), `${JSON.stringify(runReport, null, 2)}\n`, "utf8");
  if (result.status !== 0) process.exit(result.status ?? 1);
}
console.log(`wrote ${promptFile}`);
