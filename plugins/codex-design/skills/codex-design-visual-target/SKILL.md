---
name: codex-design-visual-target
description: Use when generating design image options, redesign suggestions, UI mockup images, or visual targets from DESIGN.md.
---

# codex-design Visual Target

## Mission
Generate design-system-faithful UI image targets from `DESIGN.md`. The output is a rendering candidate and prompt package, not a new source of truth and not production UI. When the user selects an image to build, hand off to `codex-design-react-shadcn-build`.

## When To Use
Use this for requests like "show me designs", "suggest a redesign", "make this flow easier to understand", "give me design options", or "what should this look like?" These are visual exploration requests.

## Workflow
1. Gather product context, audience, platform, requested screen or flow, user-provided screenshots, logo paths, and asset constraints.
2. Ensure `DESIGN.md` exists and lints. If it does not, create one with `codex-design-extract-design-md`, `codex-design-taste-design`, or `scripts/synthesize-design-md.mjs` from `.codex-design/source-map.json`.
3. Build or reuse `codex-design-component-gallery` when component state or asset evidence should guide the rendering.
4. For an existing page, current Browser state, localhost route, or captured rendered page, require `.codex-design/browser-html/<slug>.html` plus its paired screenshot. If it is missing, run `codex-design-browser-html-extract` first. The screenshot must be used as an Image Gen reference image, and the HTML must be included as rendered-page prompt evidence.
5. Generate the visual target package:

   ```bash
   node scripts/build-visual-target.mjs --file DESIGN.md --out artifacts/codex-design/visual-target --imagegen-mode cli-fallback --require-browser-capture --browser-html-dir .codex-design/browser-html
   ```

6. Enforce the Image Gen prompt limit. Every API-bound prompt in `imagegen-prompts.jsonl` and `variant-prompts/*.txt` must be at or below 32,000 characters. If `DESIGN.md` is too large, truncate the tail of the design evidence and record original/final character counts in `imagegen-request.json`.
7. Use the generated Image Gen command files. Require `OPENAI_API_KEY` for live CLI generation; otherwise return the prepared commands and explain that generation is blocked by missing credentials.
8. For multiple options, generate materially different conservative, improved, and bold variants that still obey `DESIGN.md`.
9. Reject outputs that look like concept art, moodboards, off-token branding, fake product data, invented modules, arbitrary gradients, or decorative filler.

## Required Outputs
- `artifacts/codex-design/visual-target/design-system-context.md`
- `artifacts/codex-design/visual-target/imagegen-prompt.md`
- `artifacts/codex-design/visual-target/imagegen-prompts.jsonl`
- `artifacts/codex-design/visual-target/imagegen-cli-command.sh`
- `artifacts/codex-design/visual-target/imagegen-reference-edit-command.sh` when local reference assets exist
- `artifacts/codex-design/visual-target/imagegen-reference-assets.json`
- `artifacts/codex-design/visual-target/imagegen-request.json`
- generated bitmap paths when live generation runs
- a selected-image note when the user chooses a target for React shadcn implementation

## Quality Gate
- The prompt lists exact token names and values from `DESIGN.md`; it does not summarize them as a generic brand palette.
- API-bound Image Gen prompts are no longer than 32,000 characters, and any truncation is recorded in `imagegen-request.json`.
- `imagegen-prompt.md`, `imagegen-prompts.jsonl`, and every `variant-prompts/*.txt` file stay within the 32,000-character hard limit.
- Component paths, logo paths, screenshots, public asset URLs, and source-map evidence are included when available.
- Existing-page requests include Browser HTML evidence and pass the captured screenshot as an Image Gen reference input.
- Existing-page requests use `--require-browser-capture` so missing Browser evidence blocks generation instead of falling back to DESIGN.md-only prompts.
- Missing logo evidence blocks final branded image generation unless the user provides a logo, a public logo URL, a screenshot containing the logo, or text-only confirmation.
- User screenshots are passed as reference inputs and do not override `DESIGN.md` tokens.
- codex-design does not build a SPA prototype, final app, Figma file, or slide deck as part of this workflow. React shadcn implementation is a separate `codex-design-react-shadcn-build` workflow.
