---
name: codex-design-component-gallery
description: Use when the user asks what the current design system is, to show the current design system, show reusable components, or create/update a token-driven component gallery from DESIGN.md.
---

# codex-design Component Gallery

## Mission
Render the current design system as a saved, token-driven inventory. A prose answer is not enough when the user asks what components or visual rules exist.

## When To Use
Use this for requests such as "what is current design system?", "show current design system", "show me the design system", "show reusable components", or "what components do we have?" Treat these as inventory requests, not redesign requests.

## Workflow
1. Find `DESIGN.md` in the root, `docs/`, `design/`, or `.codex-design/`. If none exists, create one with `codex-design-extract-design-md`, `codex-design-taste-design`, or `scripts/synthesize-design-md.mjs` from `.codex-design/source-map.json`.
2. Lint the design file:

   ```bash
   node scripts/design-md.mjs lint --file DESIGN.md
   ```

3. Build the gallery:

   ```bash
   node scripts/build-component-gallery.mjs --file DESIGN.md --out artifacts/codex-design/component-gallery
   ```

4. Include source-map evidence when available so detected components and assets appear with paths.
5. Return the saved gallery path plus a short summary of colors, typography, spacing, radius, reusable components, missing canonical components, and brand assets.

## Required Outputs
- `artifacts/codex-design/component-gallery/index.html`
- `artifacts/codex-design/component-gallery/styles.css`
- `artifacts/codex-design/component-gallery/design-system.json`
- `artifacts/codex-design/component-gallery/component-inventory.md`
- `artifacts/codex-design/component-gallery/gallery-manifest.json`
- copied asset previews under `artifacts/codex-design/component-gallery/assets/` when evidence exists

## Quality Gate
- The gallery uses exported `DESIGN.md` tokens instead of inventing a second style system.
- Default, hover, focus, disabled, loading, error, empty, desktop, tablet, and mobile states are represented for core primitives.
- Detected project Tabs, Table, Dialog/Modal, Navigation, and other reusable components are labeled with source paths.
- Text contrast is readable for labels, table cells, code, and muted notes.
- If no logo is found, state that explicitly before branded visual target generation.
