#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const args = { command, file: "DESIGN.md", format: null, out: null, base: null, next: null, json: false };
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === "--file") args.file = rest[++i];
    else if (arg === "--format") args.format = rest[++i];
    else if (arg === "--out") args.out = rest[++i];
    else if (arg === "--base") args.base = rest[++i];
    else if (arg === "--next") args.next = rest[++i];
    else if (arg === "--json") args.json = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

function runDesignMd(args) {
  const cliArgs = ["--yes", "@google/design.md"];
  if (args.command === "lint") cliArgs.push("lint", args.file);
  else if (args.command === "export") cliArgs.push("export", "--format", args.format, args.file);
  else if (args.command === "diff") cliArgs.push("diff", args.base, args.next);
  else if (args.command === "spec") cliArgs.push("spec", ...(args.json ? ["--format", "json"] : []));
  else throw new Error("Expected command: lint, export, diff, or spec");
  return spawnSync("npx", cliArgs, { encoding: "utf8" });
}

try {
  const args = parseArgs(process.argv.slice(2));
  if (["lint", "export"].includes(args.command) && !existsSync(resolve(args.file))) {
    console.error(`Missing DESIGN.md file: ${args.file}`);
    process.exit(2);
  }
  if (args.command === "export" && !["tailwind", "dtcg"].includes(args.format)) {
    console.error("export requires --format tailwind|dtcg");
    process.exit(2);
  }
  if (args.command === "diff" && (!args.base || !args.next)) {
    console.error("diff requires --base and --next");
    process.exit(2);
  }
  const result = runDesignMd(args);
  if (args.command === "export" && result.status === 0 && args.out) {
    const outPath = resolve(args.out);
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, result.stdout);
  } else {
    if (result.stdout) process.stdout.write(result.stdout);
  }
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.status ?? 1);
} catch (error) {
  console.error(error.message);
  process.exit(2);
}
