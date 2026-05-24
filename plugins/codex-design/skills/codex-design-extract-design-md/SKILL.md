---
name: codex-design-extract-design-md
description: Use when extracting or reverse-engineering DESIGN.md from frontend source code, styling files, tokens, components, or visual-language audits.
---

# codex-design Extract DESIGN.md

## Mission
Provide a strict source-code extraction workflow for codex-design. It analyzes frontend source directly and synthesizes a comprehensive `DESIGN.md` that captures visual language, colors, typography, spacing, component patterns, and layout principles without needing to build or render the app.

## When To Use
Use when the user wants to reverse-engineer a design system from an existing codebase, audit styling, extract design tokens from source files, understand what an app looks like from code, unify inconsistent styles, or create `DESIGN.md` when the app cannot run.

## Workflow
Follow these extraction phases strictly, with codex-design paths:

### Phase 1: Project Discovery
1. Detect framework and stack by reading `package.json`, lockfiles, configs, and styling tools.
   - `package.json` with React, Vue, Svelte, Angular, or design libraries.
   - `tailwind.config.js/ts`, `postcss.config.js`, CSS/SASS/Less files.
   - CSS-in-JS dependencies such as `styled-components` or `@emotion`.
   - `theme.*`, `tokens.*`, `components.json`, or component-library configs.
2. Map the source tree:
   - `src/components/`
   - `src/styles/`
   - `src/theme/`
   - `src/assets/`
   - root CSS such as `app.css`, `index.css`, `globals.css`, or `global.css`
3. Read the matching framework reference:
   - React / Next.js / Tailwind: [references/react-tailwind.md](references/react-tailwind.md)
   - Vue / Nuxt: [references/vue.md](references/vue.md)
   - Svelte / SvelteKit: [references/svelte.md](references/svelte.md)
   - Angular: [references/angular.md](references/angular.md)
   - Plain CSS / SASS / Less: [references/plain-css.md](references/plain-css.md)

### Phase 2: Deep Extraction
Work through each dimension exactly:

1. **Visual Theme & Atmosphere**
   - Root background and surface behavior.
   - Whitespace philosophy from padding, margins, section wrappers, and cards.
   - Density from component count and layout compression.
   - Color temperature from warm or cool neutrals.
   - Comments or theme names that reveal design intent.
2. **Color Palette & Roles**
   - Search CSS custom properties, Tailwind config, theme tokens, component styles, inline classes, and CSS-in-JS palettes.
   - Group colors by function: Primary Foundation, Accent & Interactive, Typography & Text Hierarchy, Functional States.
   - Name colors descriptively and include exact values.
   - Deduplicate near-identical colors.
3. **Typography Rules**
   - Extract font families, Google Fonts, local `@font-face`, weights, sizes, letter spacing, line heights, heading usage, label usage, and component-specific type.
   - Describe font character, hierarchy, and spacing principles.
4. **Component Stylings**
   - Analyze Buttons, Cards/Containers, Navigation, Inputs & Forms, and domain-specific components.
   - Include shape, color, states, transitions, shadows, borders, padding, image treatment, and mobile behavior.
5. **Layout Principles**
   - Extract max widths, grids, flex patterns, breakpoints, spacing unit, section margins, edge padding, alignment, visual balance, and responsive collapse rules.
6. **Generation Notes**
   - Preserve the original pattern: atmosphere language, color references, component prompts, and incremental iteration guidance.

### Phase 3: Write DESIGN.md
Create `DESIGN.md` in the target project. It must start with YAML front matter containing `name`, `colors`, typography, radius, spacing, and component tokens when known. Use [examples/DESIGN.md](examples/DESIGN.md) as the strict shape reference.

Use these canonical sections:

- Visual Theme & Atmosphere
- Color Palette & Roles
- Typography Rules
- Component Stylings
- Layout Principles
- Design System Notes for Generation

### Phase 4: Integration
If the user wants downstream codex-design output, lint/export with `scripts/design-md.mjs`, then pass the generated file to `codex-design-component-gallery`, `codex-design-visual-target`, or `codex-design-react-shadcn-build`.

## Required Outputs
- `DESIGN.md`
- framework-specific extraction notes or cited files
- color roles with descriptive names and exact values
- typography hierarchy and font character
- component styling rules with states
- layout and responsive principles
- open questions for weak evidence

## Quality Gate
- Every color has a descriptive name, value, and functional role.
- Typography includes font family, character, hierarchy, and spacing.
- Component styles describe shape, color, states, transitions, and responsive behavior.
- Layout includes max-width, grid, breakpoints, spacing strategy, and alignment rules.
- Near-duplicate colors are consolidated.
- The document captures intent, not just raw CSS.
- Weak or conflicting evidence is marked as Open Questions instead of promoted into rules.
