---
name: codex-design-taste-design
description: Use when generating opinionated premium DESIGN.md rules that enforce anti-generic UI standards and strict visual taste.
---

# codex-design Taste Design

## Mission
Generate agent-friendly `DESIGN.md` files that enforce premium, anti-generic UI standards: strict typography, calibrated color, asymmetric layouts, responsive discipline, motion rules, and explicit banned AI design cliches.

## When To Use
Use when the user wants a premium design system from scratch, a stricter non-generic visual language, an anti-slop redesign baseline, or a `DESIGN.md` that constrains downstream image generation and React shadcn implementation.

## Workflow
This is a strict design taste workflow for codex-design.

### 1. Define the Atmosphere
Evaluate the target project's intent. Use the taste spectrum:

- **Density:** "Art Gallery Airy" (1-3) -> "Daily App Balanced" (4-7) -> "Cockpit Dense" (8-10)
- **Variance:** "Predictable Symmetric" (1-3) -> "Offset Asymmetric" (4-7) -> "Artsy Chaotic" (8-10)
- **Motion:** "Static Restrained" (1-3) -> "Fluid CSS" (4-7) -> "Cinematic Choreography" (8-10)

Default baseline: Creativity 9, Variance 8, Motion 6, Density 5. Adapt dynamically from the user's vibe.

### 2. Map the Color Palette
For each color provide **Descriptive Name** + **Hex Code** + **Functional Role**.

Mandatory constraints:

- Maximum 1 accent color. Saturation below 80%.
- The AI Purple/Blue Neon aesthetic is banned: no purple button glows, no neon gradients.
- Use absolute neutral bases such as Zinc or Slate with one high-contrast accent.
- Stick to one palette for the entire output.
- No pure black (`#000000`); use Off-Black, Zinc-950, or Charcoal.

### 3. Establish Typography Rules
- Display/headlines: track-tight, controlled scale, hierarchy through weight and color.
- Body: relaxed leading, max 65 characters per line.
- Font selection: `Inter` is banned for premium/creative contexts. Prefer `Geist`, `Outfit`, `Cabinet Grotesk`, or `Satoshi`.
- Serif ban: generic serif fonts such as Times New Roman, Georgia, Garamond, and Palatino are banned. If serif is needed, use distinctive modern serifs only.
- Dashboard constraint: use sans-serif pairings only, such as `Geist` + `Geist Mono` or `Satoshi` + `JetBrains Mono`.
- High-density override: when density exceeds 7, all numbers use monospace.

### 4. Define the Hero Section
- Inline image typography can embed small contextual photos or visuals between words.
- Text must never overlap images or other text.
- Filler text such as "Scroll to explore", "Swipe down", scroll arrows, and bouncing chevrons is banned.
- Centered Hero sections are banned when variance exceeds 4.
- Maximum one primary CTA.

### 5. Describe Component Stylings
- Buttons: tactile active feedback, no neon outer glows, no custom mouse cursors.
- Cards: use only when elevation communicates hierarchy. For high-density layouts, replace cards with border-top dividers or negative space.
- Inputs and forms: label above input, helper text optional, error text below.
- Loading States: skeletal loaders matching layout dimensions, no generic circular spinners.
- Empty States: composed states that show how to populate data.
- Error States: clear inline error reporting.

### 6. Define Layout Principles
- No overlapping elements; every element occupies a clean spatial zone.
- Centered Hero sections are banned when variance exceeds 4.
- The generic three equal cards row is banned; use zig-zag, asymmetric grid, or horizontal scroll.
- CSS Grid over flexbox percentage math.
- Contain layouts with max-width constraints.
- Full-height sections use `min-h-[100dvh]`, not `h-screen`.

### 7. Define Responsive Rules
- Mobile-first collapse below 768px.
- No horizontal scroll.
- Headlines scale with `clamp()`.
- Body text minimum `1rem` or `14px`.
- Touch targets minimum 44px.
- Inline typography images stack below headline on mobile.
- Desktop nav collapses to clean mobile menu.

### 8. Encode Motion Philosophy
- Spring physics default: `stiffness: 100`, `damping: 20`.
- Perpetual micro-interactions on active components.
- Staggered cascade reveals.
- Animate only `transform` and `opacity`; never animate `top`, `left`, `width`, or `height`.

### 9. List Anti-Patterns
Encode these as explicit banned rules:

- No emojis.
- No `Inter` font in premium/creative contexts.
- No generic serif fonts.
- No pure black.
- No neon or outer glow shadows.
- No oversaturated accents.
- No excessive gradient text on large headers.
- No custom mouse cursors.
- No overlapping elements.
- No three-column equal card layouts.
- No generic names such as John Doe, Acme, or Nexus.
- No fake round numbers.
- No fabricated data or statistics; use placeholders such as `[metric]`.
- No fake system/metric sections.
- No `LABEL // YEAR` formatting.
- No AI copywriting cliches such as Elevate, Seamless, Unleash, or Next-Gen.
- No filler UI text.
- No broken Unsplash links.
- No centered Hero sections for high-variance projects.

## Required Outputs
- `DESIGN.md` with Visual Theme & Atmosphere, Color Palette & Roles, Typography Rules, Component Stylings, Layout Principles, Motion & Interaction, and Anti-Patterns.
- precise hex values, spacing values, radius values, and motion values where generated.
- explicit bans that downstream generation and React shadcn implementation must obey.

## Quality Gate
- The result is opinionated, not a neutral template.
- Every color has descriptive name, hex code, and functional role.
- The document includes Motion & Interaction rules.
- The document includes Anti-Patterns.
- It bans Inter, pure black, neon glows, fake metrics, generic names, and generic AI copy.
- It remains responsive and implementation-aware.
