---
name: codex-design-director
description: Use when a codex-design workflow must route design-system generation, current design-system inventory, or design-image generation from DESIGN.md.
---

# codex-design Director

## Mission
Route codex-design requests through one narrow product loop: collect evidence, create or reuse `DESIGN.md`, derive galleries or visual targets, then build selected visual targets only through the React shadcn workflow. Do not let codex-design drift into Figma authoring, slide decks, standalone browser QA, or non-React final handoff.

## When To Use
Use this as the first codex-design skill when the user asks to:

- generate, update, or inspect a design system
- extract a rendered page or browser state into standalone HTML
- generate, redesign, or improve an existing page, current page, local page, localhost URL, or current Browser state
- extract `DESIGN.md` directly from frontend source
- improve or generate design prompts, variants, or visual targets
- create a premium anti-generic `DESIGN.md`
- show the current reusable components or visual language
- suggest redesigns, design options, or UI mockup images
- build a selected generated image or visual target as React with shadcn/ui
- use Codex Design, including duplicated mentions such as "Codex DesignCodex Design"

## Workflow
1. Classify the request before running tools.
   - Design-system generation or update from repo evidence: run `scripts/extract-design-sources.mjs`, then `scripts/synthesize-design-md.mjs`, then lint/export with `scripts/design-md.mjs`.
   - Source-code editorial extraction: use `codex-design-extract-design-md`, then lint/export with `scripts/design-md.mjs`.
   - Premium anti-generic design-system creation: use `codex-design-taste-design`, then lint/export with `scripts/design-md.mjs`.
   - Rendered page or browser-state capture: use `codex-design-browser-html-extract`, then feed the result into extraction, gallery, `codex-design-visual-target`, or React shadcn work as needed.
   - Existing-page/current-page visual generation: first use `codex-design-browser-html-extract`; then run `codex-design-visual-target` with `--require-browser-capture --browser-html-dir .codex-design/browser-html` so the captured screenshot becomes an Image Gen reference image and the captured HTML becomes prompt evidence. Do not run DESIGN.md-only image generation for an existing rendered page.
   - Current design-system inventory: lint or create `DESIGN.md`, then use `codex-design-component-gallery`.
   - Prompt improvement: use `codex-design-enhance-prompt`.
   - Design options, redesign images, edits, or variants: use `codex-design-generate-design`, then `codex-design-visual-target`.
   - React implementation from a selected generated image or visual target: use `codex-design-react-shadcn-build`.
   - Prototype, Figma, slides, browser validation without implementation, or non-React final app requests: state that these are outside codex-design and offer the closest design-system, visual-target, or React shadcn build artifact instead.
2. Gather user notes, repo path, assets, screenshots, public asset URLs, and any output target.
3. Never bypass `DESIGN.md`. If it does not exist, create the minimum honest file from evidence and user notes first.
4. Run `codex-design-quality-gate` before claiming the workflow is complete.

## Required Outputs
- For generation or update: `DESIGN.md` plus lint/export status.
- For source-code extraction: `DESIGN.md`, extraction notes, framework reference used, and open questions.
- For prompt enhancement or design generation: enhanced prompt, selected mode, prompt package, and generated asset paths or runnable commands.
- For rendered-page extraction: standalone HTML, metadata, screenshot, and extraction notes under `.codex-design/browser-html/`.
- For inventory: `artifacts/codex-design/component-gallery/index.html`, `design-system.json`, `component-inventory.md`, and `gallery-manifest.json`.
- For visual targets: `artifacts/codex-design/visual-target/design-system-context.md`, `imagegen-prompt.md`, `imagegen-request.json`, runnable Image Gen command files, and generated bitmap paths when live generation runs.
- For React shadcn builds: integrated React files, shadcn component changes, validation command results, and visual comparison notes.
- For out-of-scope requests: a short boundary statement and the closest codex-design artifact that can help.

## Quality Gate
- `DESIGN.md` is the source of truth for every downstream artifact.
- Generated images, screenshots, and galleries are outputs or evidence, not new design rules.
- Low-confidence facts stay in Open Questions.
- Missing logo or asset evidence blocks branded visual generation unless the user confirms text-only branding.
- codex-design only claims implementation when `codex-design-react-shadcn-build` has run against a real React target app.
- codex-design does not claim Figma output, slide output, non-React app output, or standalone browser QA.
