#!/usr/bin/env node
import { copyFile, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, extname, join, relative, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { writeJsonFile } from "../src/types.mjs";

const textExtensions = new Set([".css", ".scss", ".sass", ".less", ".js", ".jsx", ".ts", ".tsx", ".md", ".mdx", ".html", ".json", ".yml", ".yaml"]);
const assetExtensions = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".ico", ".avif"]);
const skipDirs = new Set([".git", "node_modules", ".codex-design", "artifacts", "dist", "build", ".next", ".turbo"]);
const publicImageUrlPattern = /https?:\/\/[^\s)>"']+\.(?:png|jpe?g|webp|gif|svg|ico|avif)(?:\?[^\s)>"']*)?/gi;
const htmlAssetRefPattern = /\b(?:src|href|content)\s*=\s*["']([^"']+\.(?:png|jpe?g|webp|gif|svg|ico|avif)(?:\?[^"']*)?)["']/gi;

function parseArgs(argv) {
  const args = {
    repo: process.cwd(),
    out: ".codex-design",
    notes: "",
    includeGithub: false,
    includeWeb: false,
    importFig: true
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--repo") args.repo = argv[++i];
    else if (arg === "--out") args.out = argv[++i];
    else if (arg === "--notes") args.notes = argv[++i];
    else if (arg === "--include-github") args.includeGithub = true;
    else if (arg === "--include-web") args.includeWeb = true;
    else if (arg === "--no-import-fig") args.importFig = false;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  args.repo = resolve(args.repo);
  args.out = resolve(args.repo, args.out);
  return args;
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
      if (!skipDirs.has(entry.name)) await walk(root, full, files);
    } else {
      files.push(full);
    }
  }
  return files;
}

function rel(repo, file) {
  return relative(repo, file).replaceAll("\\", "/");
}

function sourceId(prefix, value) {
  return `${prefix}:${createHash("sha1").update(value).digest("hex").slice(0, 12)}`;
}

function source(type, uri, extra = {}) {
  return {
    id: extra.id || sourceId(type, uri),
    type,
    uri,
    localPath: extra.localPath || "",
    discoveredBy: extra.discoveredBy || "scan",
    precedence: extra.precedence ?? 50,
    confidence: extra.confidence ?? 0.5,
    extractedAt: new Date().toISOString(),
    evidenceRefs: extra.evidenceRefs || [],
    metadata: extra.metadata || {}
  };
}

function claim(key, value, sourceIdValue, confidence, metadata = {}) {
  return {
    id: sourceId("claim", `${key}:${JSON.stringify(value)}:${sourceIdValue}`),
    key,
    value,
    sourceId: sourceIdValue,
    confidence,
    metadata
  };
}

function detectFrameworks(files) {
  const names = new Set(files.map((file) => file.split("/").pop()));
  const joined = files.join("\n");
  return {
    packageManagers: [
      names.has("pnpm-lock.yaml") && "pnpm",
      names.has("yarn.lock") && "yarn",
      names.has("package-lock.json") && "npm",
      names.has("bun.lockb") && "bun"
    ].filter(Boolean),
    frameworks: [
      /next\.config\./.test(joined) && "next",
      /vite\.config\./.test(joined) && "vite",
      /astro\.config\./.test(joined) && "astro",
      /remix\.config\./.test(joined) && "remix",
      /svelte\.config\./.test(joined) && "sveltekit",
      /nuxt\.config\./.test(joined) && "nuxt"
    ].filter(Boolean),
    styling: [
      /tailwind\.config\./.test(joined) && "tailwind",
      /components\.json/.test(joined) && "shadcn",
      /\.module\.css/.test(joined) && "css-modules",
      /\.(scss|sass)/.test(joined) && "sass",
      /vanilla-extract/.test(joined) && "vanilla-extract"
    ].filter(Boolean)
  };
}

function classifyAsset(value) {
  const lower = String(value || "").toLowerCase();
  if (lower.includes("logo")) return "logo";
  if (lower.includes("icon") || lower.includes("favicon") || lower.endsWith(".ico")) return "icon";
  if (lower.includes("screenshot")) return "product-screenshot";
  if (lower.includes("photo")) return "photo";
  if (lower.includes("illustration")) return "illustration";
  return "asset";
}

function assetUrlFromReference(ref, sourcePath) {
  if (!ref || ref.startsWith("data:")) return null;
  if (/^https?:\/\//i.test(ref)) return ref;
  if (ref.startsWith("//")) return `https:${ref}`;
  if (ref.startsWith("/")) return ref;
  if (!sourcePath) return ref;
  const dir = sourcePath.split("/").slice(0, -1).join("/");
  return dir ? `${dir}/${ref}` : ref;
}

async function safeRead(file) {
  try {
    return await readFile(file, "utf8");
  } catch {
    return "";
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  await mkdir(join(args.out, "evidence", "web"), { recursive: true });
  await mkdir(join(args.out, "raw", "fig"), { recursive: true });
  const absoluteFiles = await walk(args.repo);
  const files = absoluteFiles.map((file) => rel(args.repo, file));
  const sources = [];
  const claims = [];

  const repoSource = source("repo", `file://${args.repo}`, {
    id: "repo:root",
    discoveredBy: "input",
    precedence: 80,
    confidence: 0.8,
    metadata: detectFrameworks(files)
  });
  sources.push(repoSource);

  if (args.notes) {
    const id = "manual:user-notes";
    sources.push(source("notes", "user-notes", { id, discoveredBy: "input", precedence: 100, confidence: 0.9 }));
    claims.push(claim("overview.notes", args.notes, id, 0.9));
  }

  const designFiles = absoluteFiles.filter((file) => /(^|\/)design\.md$/i.test(file));
  const existingDesignEvidence = [];
  for (const file of designFiles) {
    const id = `repo:file:${rel(args.repo, file)}`;
    sources.push(source("design-md", id, { id, localPath: rel(args.repo, file), precedence: 95, confidence: 0.85 }));
    const content = await safeRead(file);
    existingDesignEvidence.push({ path: rel(args.repo, file), bytes: content.length });
    claims.push(claim("design.existing", rel(args.repo, file), id, 0.85));
  }

  const componentCandidates = [];
  for (const file of files) {
    if (/(^|\/)(components|ui|app\/components|src\/components)\//.test(file)) componentCandidates.push(file);
    const base = file.split("/").pop() || "";
    for (const name of ["Button", "Input", "Card", "Dialog", "Modal", "Tabs", "Table", "Tooltip", "Toast", "FormField", "Navigation", "EmptyState"]) {
      if (new RegExp(`${name}\\.(jsx|tsx|js|ts)$`, "i").test(base)) {
        const id = `repo:file:${file}`;
        sources.push(source("component", id, { id, localPath: file, precedence: 75, confidence: 0.75 }));
        claims.push(claim(`components.${name.toLowerCase()}`, { name, path: file }, id, 0.75));
      }
    }
  }

  const stylingEvidence = { colors: [], cssVariables: [], fonts: [], tokenFiles: [] };
  const webUrls = [];
  const publicAssetLinks = [];
  for (const file of absoluteFiles) {
    const ext = extname(file).toLowerCase();
    if (!textExtensions.has(ext)) continue;
    const content = await safeRead(file);
    const fileRel = rel(args.repo, file);
    for (const match of content.matchAll(/#[0-9a-fA-F]{6}\b/g)) {
      stylingEvidence.colors.push({ value: match[0].toUpperCase(), path: fileRel });
    }
    for (const match of content.matchAll(/--([a-zA-Z0-9-_]+)\s*:\s*([^;]+);/g)) {
      stylingEvidence.cssVariables.push({ name: match[1], value: match[2].trim(), path: fileRel });
    }
    for (const match of content.matchAll(/font-family\s*:\s*([^;]+);/g)) {
      stylingEvidence.fonts.push({ value: match[1].trim(), path: fileRel });
    }
    if (args.includeWeb) {
      for (const match of content.matchAll(/https?:\/\/[^\s)>"']+/g)) webUrls.push({ url: match[0], path: fileRel });
    }
    for (const match of content.matchAll(publicImageUrlPattern)) {
      const url = match[0];
      publicAssetLinks.push({ url, kind: classifyAsset(url), sourcePath: fileRel });
    }
    for (const match of content.matchAll(htmlAssetRefPattern)) {
      const url = assetUrlFromReference(match[1], fileRel);
      if (url) publicAssetLinks.push({ url, kind: classifyAsset(url), sourcePath: fileRel });
    }
    if (/(tokens|theme|tailwind\.config|globals|variables)\./i.test(fileRel)) stylingEvidence.tokenFiles.push(fileRel);
  }

  for (const color of stylingEvidence.colors.slice(0, 12)) {
    const id = `repo:file:${color.path}`;
    if (!sources.some((item) => item.id === id)) sources.push(source("style", id, { id, localPath: color.path, precedence: 85, confidence: 0.8 }));
    claims.push(claim(`colors.extracted.${color.value}`, color.value, id, 0.7));
  }
  const firstFont = stylingEvidence.fonts[0]?.value?.replace(/["']/g, "").split(",")[0]?.trim();
  if (firstFont) claims.push(claim("typography.body.fontFamily", firstFont, `repo:file:${stylingEvidence.fonts[0].path}`, 0.7));

  const assets = [];
  for (const file of absoluteFiles) {
    const ext = extname(file).toLowerCase();
    if (!assetExtensions.has(ext)) continue;
    const fileRel = rel(args.repo, file);
    const info = await stat(file);
    const kind = classifyAsset(fileRel);
    const id = `repo:file:${fileRel}`;
    sources.push(source("asset", id, { id, localPath: fileRel, precedence: 65, confidence: 0.6, metadata: { kind, sizeBytes: info.size } }));
    assets.push({ path: fileRel, kind, sizeBytes: info.size });
    if (kind === "logo") claims.push(claim("assets.logo", fileRel, id, 0.65));
  }

  const uniquePublicAssetLinks = publicAssetLinks.filter((item, index, all) => item.url && all.findIndex((other) => other.url === item.url) === index);

  for (const assetLink of uniquePublicAssetLinks) {
    const id = sourceId("asset-url", assetLink.url);
    sources.push(source("asset-url", assetLink.url, {
      id,
      localPath: assetLink.sourcePath,
      discoveredBy: "text-scan",
      precedence: assetLink.kind === "logo" ? 70 : 55,
      confidence: assetLink.kind === "logo" ? 0.68 : 0.52,
      metadata: { kind: assetLink.kind, publicUrl: assetLink.url, sourcePath: assetLink.sourcePath }
    }));
    assets.push({ path: assetLink.url, url: assetLink.url, kind: assetLink.kind, sourcePath: assetLink.sourcePath, isPublicLink: true });
    if (assetLink.kind === "logo") claims.push(claim("assets.logo.publicUrl", assetLink.url, id, 0.68, { sourcePath: assetLink.sourcePath }));
  }

  const logoAssets = assets.filter((asset) => asset.kind === "logo");
  const logoRequest = {
    required: logoAssets.length === 0,
    status: logoAssets.length === 0 ? "missing-logo" : "logo-found",
    message: logoAssets.length === 0
      ? "No logo asset or public logo URL was found. Ask the user for a logo file, logo URL, or confirmation to proceed with text-only branding before generating branded design images."
      : "Logo evidence found.",
    acceptedInputs: ["local logo file path", "public logo image URL", "screenshot containing the logo", "explicit confirmation to proceed without a logo"],
    foundLogos: logoAssets
  };

  const unsupportedDesignFiles = [];
  for (const file of absoluteFiles.filter((item) => extname(item).toLowerCase() === ".fig")) {
    const fileRel = rel(args.repo, file);
    const staged = join(args.out, "raw", "fig", fileRel.replaceAll("/", "__"));
    if (args.importFig) {
      await mkdir(dirname(staged), { recursive: true });
      await copyFile(file, staged);
    }
    const id = `repo:file:${fileRel}`;
    sources.push(source("fig", id, { id, localPath: fileRel, precedence: 88, confidence: 0.6, metadata: { stagedPath: rel(args.repo, staged) } }));
    unsupportedDesignFiles.push({
      localPath: fileRel,
      stagedPath: rel(args.repo, staged),
      status: "unsupported-source",
      instruction: "codex-design does not parse .fig files or depend on Figma. Export screenshots/assets from this file and provide them as design-system inputs."
    });
  }

  const github = { remote: "", available: false };
  if (args.includeGithub) {
    const remote = spawnSync("git", ["-C", args.repo, "remote", "get-url", "origin"], { encoding: "utf8" });
    if (remote.status === 0) {
      github.remote = remote.stdout.trim();
      github.available = true;
      const id = "github:origin";
      sources.push(source("github", github.remote, { id, discoveredBy: "git-remote", precedence: 60, confidence: 0.55 }));
      claims.push(claim("github.remote", github.remote, id, 0.55));
    }
  }

  const evidence = {
    repoDiscovery: { repo: args.repo, fileCount: files.length, files, ...detectFrameworks(files), componentCandidates },
    existingDesignMd: existingDesignEvidence,
    components: componentCandidates,
    styling: stylingEvidence,
    assets,
    publicAssetLinks: uniquePublicAssetLinks,
    logoRequest,
    unsupportedDesignFiles,
    github,
    web: { urls: webUrls }
  };

  await writeJsonFile(join(args.out, "evidence", "repo-discovery.json"), evidence.repoDiscovery);
  await writeJsonFile(join(args.out, "evidence", "existing-design-md.json"), evidence.existingDesignMd);
  await writeJsonFile(join(args.out, "evidence", "components.json"), evidence.components);
  await writeJsonFile(join(args.out, "evidence", "styling.json"), evidence.styling);
  await writeJsonFile(join(args.out, "evidence", "assets.json"), evidence.assets);
  await writeJsonFile(join(args.out, "evidence", "public-asset-links.json"), evidence.publicAssetLinks);
  await writeJsonFile(join(args.out, "evidence", "logo-request.json"), evidence.logoRequest);
  if (logoRequest.required) {
    await writeFile(join(args.out, "evidence", "logo-request.md"), `# Logo Needed\n\n${logoRequest.message}\n\nAsk for one of:\n\n${logoRequest.acceptedInputs.map((item) => `- ${item}`).join("\n")}\n`, "utf8");
  }
  await writeJsonFile(join(args.out, "evidence", "unsupported-design-files.json"), evidence.unsupportedDesignFiles);
  await writeJsonFile(join(args.out, "evidence", "github-discovery.json"), evidence.github);

  const sourceMap = {
    schemaVersion: "1.0",
    generatedAt: new Date().toISOString(),
    repo: args.repo,
    sources,
    claims,
    evidence: {
      repoDiscovery: "evidence/repo-discovery.json",
      existingDesignMd: "evidence/existing-design-md.json",
      components: "evidence/components.json",
      styling: "evidence/styling.json",
      assets: "evidence/assets.json",
      publicAssetLinks: "evidence/public-asset-links.json",
      logoRequest: "evidence/logo-request.json",
      unsupportedDesignFiles: "evidence/unsupported-design-files.json",
      github: "evidence/github-discovery.json"
    }
  };
  await writeJsonFile(join(args.out, "source-map.json"), sourceMap);
  await writeJsonFile(join(args.out, "conflicts.json"), { schemaVersion: "1.0", conflicts: [] });
  await writeFile(join(args.out, "README.md"), "# codex-design evidence\n\nThis directory is generated by `codex-design extract`.\n", "utf8");
  console.log(`wrote ${join(args.out, "source-map.json")}`);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
