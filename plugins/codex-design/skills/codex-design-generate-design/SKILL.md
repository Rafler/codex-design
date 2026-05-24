---
name: codex-design-generate-design
description: Use when generating new design screens, editing visual targets, creating variants, or preparing prompt-enhanced codex-design image generation.
---

# codex-design Generate Design

## Mission
Before any image generation or visual-target edit, enhance the prompt, decide the mode, use `DESIGN.md` as the system-level design source, and preserve generated assets locally.

## When To Use
Use when the user wants to generate a new screen from text, generate from an image or screenshot, redesign an existing rendered page or current Browser state, edit an existing visual target, create layout/color/content variants, or improve a rough prompt before visual generation.

## Workflow
This is a strict codex-design workflow for Image Gen artifacts.

## Prompt Enhancement Pipeline
Before calling any generation or editing tool, enhance the user's prompt.

### 1. Analyze Context
- **Project:** identify the target repo, product, platform, target route/screen, audience, and state.
- **Design System:** check for `DESIGN.md`. If it exists, design tokens are applied at the codex-design level. Do not duplicate unrelated colors, fonts, or theme instructions. If it does not exist, create one with `codex-design-extract-design-md`, `codex-design-taste-design`, or `scripts/synthesize-design-md.mjs` from `.codex-design/source-map.json` before generating.

### 2. Refine UI/UX Terminology
Consult [references/design-mappings.md](references/design-mappings.md) to replace vague terms.

- Vague: "Make a nice header"
- Professional: "Sticky navigation bar with glassmorphism effect and centered logo"

Use [references/prompt-keywords.md](references/prompt-keywords.md) for component names, adjective palettes, color roles, and shape descriptions.

### 3. Structure the Final Prompt
For new screens, focus on layout, content, and structure. The codex-design visual-target skill will include the actual tokens from `DESIGN.md`.
Keep every API-bound Image Gen prompt at or below 32,000 characters. If the generated visual-target context is too large, preserve the hard rendering requirements and truncate lower-priority design evidence from the tail.

```markdown
[Overall purpose and user intent of the page]

**PLATFORM:** [Web/Mobile], [Desktop/Mobile]-first

**PAGE STRUCTURE:**
1. **Header:** [Description of navigation and branding]
2. **Hero Section:** [Headline, subtext, and primary CTA]
3. **Primary Content Area:** [Detailed component breakdown]
4. **Footer:** [Links and copyright information]
```

For edits, be specific:

- **Location:** "Change the primary button in the hero section..."
- **Visuals:** "...to a darker blue and add a subtle shadow."
- **Structure:** "Add a secondary button next to the primary one with the text 'Learn More'."

Do not include arbitrary hex codes, font names, color palettes, roundness values, or invented design tokens in a new-generation prompt when `DESIGN.md` already exists. For precise edits, exact values are allowed only when the user or `DESIGN.md` supplies them.

### 4. Present Generation Feedback
After generation, surface the description, suggestions, selected asset paths, and next refinement options. See [examples/enhanced-prompt.md](examples/enhanced-prompt.md).

## Mode Flows

### Generate from Text
1. Run the Prompt Enhancement Pipeline.
2. Ensure `DESIGN.md` exists and lints.
3. Use `codex-design-visual-target` to create prompt package and images.
4. Save generated bitmap paths under `artifacts/codex-design/visual-target/`.
5. Refine with edit flow if needed; do not regenerate from scratch unless the layout is fundamentally wrong.

### Generate from Image
1. Identify the image, screenshot, or mockup.
2. Pass it as a reference image/screenshot into `codex-design-visual-target`.
3. Prompt for intent, structure, and adjustments rather than "make it look like this."
4. Save local reference metadata and generated assets.

### Generate from Existing Page
1. Treat existing page, current Browser, localhost, URL, and rendered-page requests as evidence-driven redesigns.
2. Run `codex-design-browser-html-extract` first so Browser captures both a screenshot and HTML for the visible state.
3. Pass the browser capture directory into `codex-design-visual-target` with `--require-browser-capture --browser-html-dir .codex-design/browser-html`.
4. The Browser screenshot is the Image Gen reference input. The HTML is supporting prompt evidence for structure, labels, and visible state. Do not use HTML as an image input and do not skip the screenshot.

### Edit Flow
1. Identify the selected visual target or screenshot.
2. Formulate a targeted edit prompt with location, visual change, and structural change.
3. Preserve all unrelated layout and token rules.
4. Regenerate or reference-edit through the visual-target command package.

### Generate Variants
1. Decide whether the user wants layout, color, density, or content variants.
2. Generate conservative, improved, and bold variants when useful.
3. Do not let variants violate `DESIGN.md`.
4. Record variant rationale and selected-image status for React shadcn build handoff.

## Required Outputs
- enhanced prompt
- selected mode
- visual-target prompt package
- generated bitmap paths or runnable command files
- refinement notes and suggestions
- selected image metadata when the user chooses a target for implementation

## Quality Gate
- The prompt is enhanced before generation.
- `DESIGN.md` exists and lints before visual output.
- Layout/content instructions are separated from token source-of-truth.
- API-bound Image Gen prompts stay within the 32,000-character hard limit.
- Generated variants do not invent unrequested product modules, fake metrics, fake names, or unsupported branding.
- Image outputs remain rendering candidates, not the source of truth.
