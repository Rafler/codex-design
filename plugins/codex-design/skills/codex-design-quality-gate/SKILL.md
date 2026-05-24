---
name: codex-design-quality-gate
description: Use when codex-design is about to claim a DESIGN.md, component-gallery inventory, or design-image output is complete.
---

# codex-design Quality Gate

## Mission
Verify files, commands, and evidence before claiming a codex-design workflow is complete. Intent, screenshots, and agent summaries do not count as completion.

## When To Use
Use this at the end of every codex-design workflow and before returning final paths for `DESIGN.md`, component galleries, visual target packages, or generated images.

## Workflow
1. Run the relevant validation command:

   ```bash
   node scripts/validate-all.mjs --strict
   ```

   If external prerequisites are unavailable, run the narrow checks that are possible and state what was skipped.

2. For a design-system workflow, confirm `DESIGN.md` exists, lints, and exports tokens.
3. For a component-gallery workflow, confirm the gallery files exist and include detected components/assets when source evidence has them.
4. For a visual-target workflow, confirm the prompt package exists and generated images or runnable CLI commands are saved locally.
5. For a React shadcn build, confirm the target app has integrated React files, shadcn component usage, validation results, and visual comparison notes.
6. Inspect the output against the blocking checks below before answering.

## Required Outputs
- Validation command and result.
- Paths to required artifacts.
- Explicit skipped checks or blockers, if any.
- A short risk note when evidence is weak, generated defaults remain, or credentials prevented live image generation.

## Quality Gate
- `DESIGN.md` exists and lints.
- Generated starter defaults are labeled as defaults or open questions.
- Current-design-system requests have a saved gallery, `design-system.json`, `component-inventory.md`, and `gallery-manifest.json`.
- Visual target requests have `design-system-context.md`, Image Gen prompt files, request metadata, and generated bitmap paths or runnable command files.
- React shadcn builds use shadcn installed components, semantic tokens, modular React files, and available lint/typecheck/test/build/browser validation.
- If no logo evidence exists, branded visual exploration is blocked until the user provides a logo, public logo image URL, screenshot containing the logo, or text-only confirmation.
- Agentic extraction reports, when used, were saved as JSON and merged with `scripts/merge-agent-reports.mjs`; agents did not write `DESIGN.md`.
- Muted text, table text, labels, and code samples meet readable contrast in generated galleries.
- codex-design does not claim Figma, slide-deck, browser-validation-only, or non-React final-app output.
