# codex-design

`codex-design` is the plugin package inside the public Codex Design repository. It bundles the skills, scripts, templates, assets, and validation checks that let Codex turn real design evidence into a usable `DESIGN.md`, image-generation prompts, component galleries, and React/shadcn implementation guidance.

The plugin exists because agent UI work needs a contract. Without one, agents invent visual systems. With one, they can inspect the product, name the design rules, and work against those rules instead of drifting toward generic output.

## What The Plugin Does

1. Extracts design evidence from source files, stylesheets, assets, screenshots, and browser captures.
2. Synthesizes a linted `DESIGN.md` with tokens, components, patterns, confidence levels, conflicts, and open questions.
3. Builds design-system prompt packages for Image Gen.
4. Produces a component-gallery artifact from `DESIGN.md`.
5. Captures rendered local pages as standalone browser evidence.
6. Guides React and shadcn/ui implementation from a selected generated image.

It intentionally does not package Figma authoring, slide decks, browser-validation-only workflows, arbitrary image generation, or non-React final app implementation.

## Agent Contract

Agents using this plugin should:

- Read the relevant `SKILL.md` before acting.
- Treat `DESIGN.md` as the source of truth.
- Prefer repository evidence over generic design advice.
- Mark inferred choices as starter defaults or open questions.
- Avoid inventing logos, screenshots, brand assets, or production claims.
- Preserve the app's existing design conventions unless the user asks for a redesign.
- Run the relevant validation command before handing work back.

## Workflow

```bash
node scripts/extract-design-sources.mjs --repo /path/to/project --out .codex-design
node scripts/synthesize-design-md.mjs --source-map .codex-design/source-map.json --out DESIGN.md
node scripts/design-md.mjs lint --file DESIGN.md
node scripts/build-component-gallery.mjs --file DESIGN.md --out artifacts/codex-design/component-gallery
node scripts/build-visual-target.mjs --file DESIGN.md --out artifacts/codex-design/visual-target
```

For design prompt and extraction workflows, use:

- `codex-design-extract-design-md` for source-code design-system extraction.
- `codex-design-enhance-prompt` for prompt polishing and structure.
- `codex-design-generate-design` for text/image/edit/variant design generation flow.
- `codex-design-taste-design` for opinionated premium anti-generic `DESIGN.md` creation.

When an existing app page is the source of truth, use the `codex-design-browser-html-extract` skill to capture the rendered state with Browser before extracting or redesigning.

When a generated image is selected for implementation, use the `codex-design-react-shadcn-build` skill. That build path combines React composition with shadcn/ui primitives; the generated image is the visual target, while `DESIGN.md` remains the token contract.

## Development

Use Node.js 20 or newer.

Run the core checks:

```bash
npm test
npm run validate:core
```

Run strict validation when Image Gen prerequisites are installed:

```bash
npm run validate
```

The strict suite validates prerequisites, the plugin manifest, skill metadata, templates, script syntax, tests, `DESIGN.md`, and generated design-token exports.

## Skill Architecture

The skills are the agent-facing implementation surface. Each skill follows the same operating-manual shape:

- Mission
- When To Use
- Workflow
- Required Outputs
- Quality Gate

Validate that surface before publishing or changing workflow behavior:

```bash
npm run validate:skills
```

Bundled skills:

- `codex-design-director`
- `codex-design-extract-design-md`
- `codex-design-agentic-import`
- `codex-design-browser-html-extract`
- `codex-design-enhance-prompt`
- `codex-design-taste-design`
- `codex-design-component-gallery`
- `codex-design-visual-target`
- `codex-design-generate-design`
- `codex-design-react-shadcn-build`
- `codex-design-quality-gate`

## Agentic Import

Use agentic import when raw extraction finds files but cannot understand the design architecture. The deterministic extractor still runs first; explorer agents only add structured interpretation.

```bash
node scripts/extract-design-sources.mjs --repo /path/to/project --out .codex-design
node scripts/prepare-agentic-import.mjs --repo /path/to/project --source-map /path/to/project/.codex-design/source-map.json --out /path/to/project/.codex-design/agentic-import --reports /path/to/project/.codex-design/evidence/agent-reports
```

Send the generated prompt files in `.codex-design/agentic-import/` to explorer agents. Save their JSON reports under `.codex-design/evidence/agent-reports/`, then merge:

```bash
node scripts/merge-agent-reports.mjs --source-map /path/to/project/.codex-design/source-map.json --reports /path/to/project/.codex-design/evidence/agent-reports
```

The merge step writes `.codex-design/evidence/agent-reports-summary.json`, updates `.codex-design/source-map.json`, and appends agent-reported conflicts to `.codex-design/conflicts.json`. Agents never write `DESIGN.md` directly.

The visual target step writes:

- `design-system-context.md`
- `imagegen-prompt.md`
- `imagegen-prompts.jsonl`
- `imagegen-cli-command.sh`
- `imagegen-reference-edit-command.sh` when local reference assets exist
- `imagegen-request.json`

For an existing rendered page, run the Browser HTML extraction workflow first, then pass the capture directory into visual target generation:

```bash
node scripts/build-visual-target.mjs --file DESIGN.md --out artifacts/codex-design/visual-target --require-browser-capture --browser-html-dir .codex-design/browser-html
```

The latest `.codex-design/browser-html/<slug>.png` capture is passed to Image Gen as a reference image. The paired `.html` and `.metadata.json` files are included as rendered-page evidence in the prompt package.

Every Image Gen prompt artifact (`imagegen-prompt.md`, `imagegen-prompts.jsonl`, and `variant-prompts/*.txt`) is capped at 32,000 characters. When a large `DESIGN.md` forces truncation, `imagegen-request.json` records which variants were truncated and their original/final character counts.

Run the generated Image Gen command only when `OPENAI_API_KEY` is available.

## Quality Bar

- `DESIGN.md` is the source of truth.
- Generated defaults must be labeled as starter defaults or open questions.
- Design images are outputs, not source-of-truth specifications.
- Logos/screenshots/assets must be supplied as evidence; the plugin must not invent them.
