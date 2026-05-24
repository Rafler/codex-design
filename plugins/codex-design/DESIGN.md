---
version: "alpha"
name: "Codex Design Apps UI"
description: "Plugin UI design system derived from public Figma visual evidence for Apps in ChatGPT and the official @openai/apps-sdk-ui token package."
colors:
  primary: "#181818"
  secondary: "#5D5D5D"
  tertiary: "#8F8F8F"
  neutral: "#F9F9F9"
  surface: "#FFFFFF"
  "surface-secondary": "#F9F9F9"
  "surface-tertiary": "#F3F3F3"
  "on-surface": "#0D0D0D"
  "on-surface-secondary": "#5D5D5D"
  "on-surface-tertiary": "#8F8F8F"
  border: "#EDEDED"
  "border-strong": "#DFDFDF"
  accent: "#0169CC"
  info: "#0169CC"
  success: "#00A240"
  warning: "#B9480D"
  caution: "#916F00"
  discovery: "#8046D9"
  error: "#E02E2A"
  "dark-surface": "#212121"
  "dark-on-surface": "#FFFFFF"
typography:
  headline-lg:
    fontFamily: "ui-sans-serif, -apple-system, system-ui, Segoe UI, Noto Sans, Helvetica, Arial, sans-serif"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 1.1875
  headline-md:
    fontFamily: "ui-sans-serif, -apple-system, system-ui, Segoe UI, Noto Sans, Helvetica, Arial, sans-serif"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.1667
  headline-sm:
    fontFamily: "ui-sans-serif, -apple-system, system-ui, Segoe UI, Noto Sans, Helvetica, Arial, sans-serif"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 1.3
  body-md:
    fontFamily: "ui-sans-serif, -apple-system, system-ui, Segoe UI, Noto Sans, Helvetica, Arial, sans-serif"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "ui-sans-serif, -apple-system, system-ui, Segoe UI, Noto Sans, Helvetica, Arial, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.4286
  label-sm:
    fontFamily: "ui-sans-serif, -apple-system, system-ui, Segoe UI, Noto Sans, Helvetica, Arial, sans-serif"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.4286
rounded:
  xs: 4px
  sm: 6px
  md: 8px
  lg: 10px
  xl: 12px
  2xl: 16px
  4xl: 24px
  full: 9999px
spacing:
  2xs: 4px
  xs: 6px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  2xl: 24px
  3xl: 32px
  4xl: 40px
  5xl: 48px
  6xl: 64px
  7xl: 128px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.md}"
    padding: "{spacing.md}"
  button-secondary:
    backgroundColor: "{colors.surface-secondary}"
    textColor: "{colors.on-surface}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.md}"
    padding: "{spacing.md}"
  card-default:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.xl}"
    padding: "{spacing.lg}"
  input-default:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.md}"
    padding: "{spacing.md}"
  segmented-control:
    backgroundColor: "{colors.surface-tertiary}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.md}"
    padding: "{spacing.2xs}"
  alert-info:
    backgroundColor: "{colors.surface-secondary}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.xl}"
    padding: "{spacing.lg}"
  status-success:
    backgroundColor: "{colors.success}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.full}"
    padding: "{spacing.sm}"
  alert-error:
    backgroundColor: "{colors.error}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "{spacing.md}"
  page-background:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.sm}"
    padding: "{spacing.lg}"
---

# Design System

## Overview

Codex Design plugin UI should follow the Apps in ChatGPT component system: neutral-first surfaces, compact controls, clear semantic status, and restrained motion. The system is extracted from three public Figma nodes and cross-checked against the official `@openai/apps-sdk-ui@0.2.2` CSS tokens.

Figma MCP layer access is currently blocked for this public community file, so the source evidence is visual screenshots from the public Figma renderer plus exact token CSS from the official package. Do not treat unobserved Figma layer names or variable IDs as known until MCP access is available.

## Colors

Use a grayscale core for most UI. Primary action and selected states use near-black in light mode, not saturated brand color. Secondary and tertiary text remain visible but quiet. Surfaces step from white to soft gray. Borders are subtle alpha-like grays.

Semantic color is reserved for meaning:

- Info: blue, based on the Apps SDK `blue-500` token.
- Success: green, based on the Apps SDK `green-500` token.
- Warning: orange, based on the Apps SDK `orange-600` token.
- Caution: yellow/brown, based on the Apps SDK `yellow-700` token.
- Discovery: purple, based on the Apps SDK `purple-500` token.
- Error: red, based on the Apps SDK `red-500` token.

Dark mode mirrors the same hierarchy with elevated dark grays, white/inverted text, and brighter semantic colors. Keep dark UI surfaces matte and avoid decorative gradients.

## Typography

Use the Apps SDK sans stack: `ui-sans-serif`, Apple/system UI fonts, Segoe UI, Noto Sans, Helvetica, Arial, and generic sans-serif. Headings use semibold weight. Body text uses regular weight. Labels and controls use medium weight.

The plugin UI should use `headline-lg` only for the active workbench title or major panel heading. Dense panels, cards, and controls should use `headline-sm`, `body-sm`, and `label-sm` to preserve scanability.

## Layout

Use the extracted spacing scale: 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64, and 128px. The default control rhythm is 4px base spacing, 8px compact gaps, 12px control gutters, 16px panel padding, and 24px section separation.

Prefer compact operational layouts. Plugin UI should open directly into the usable workbench: sidebar or top-level navigation, current repo/design status, action controls, logs, and artifacts. Avoid marketing-style heroes, decorative cards, and large empty introduction sections.

## Elevation & Depth

Use borders and tonal surface changes before shadows. When elevation is required, use it for popovers, menus, modals, and active overlays. Shadows should be subtle and functional.

## Shapes

Controls use 8px radius by default. Larger panels and alerts can use 12px. Popovers, menus, and composer-like containers can use 12px to 24px when the surrounding UI benefits from a softer container. Full radius is reserved for pills, avatars, switches, and circular icon buttons.

## Components

- Buttons: primary buttons are near-black with white text. Secondary buttons use soft gray surfaces. Button text uses medium 14px type. Icon+text buttons are valid for named commands; icon-only buttons need tooltips.
- Inputs and textareas: white or soft surface, visible border, 8px radius, 12px gutter, clear focus ring, and error border tied to the red token.
- Segmented controls: low-contrast gray track, compact 2px internal gap, semibold option labels, and white/light thumb in light mode.
- Cards and panels: one surface, one border, no nested card structures. Use headings and spacing to create hierarchy.
- Alerts: 12px radius, 16px padding, compact title/body stack, semantic color only when the state needs meaning.
- Menus and popovers: 12px radius, compact menu items, 6px internal gap, and visible dividers only when grouping matters.
- Switches and sliders: use stable dimensions and avoid resizing labels or thumbs during state changes.
- Code blocks and logs: use neutral surfaces, monospaced type, and high contrast for command output.

## Do's and Don'ts

- Do use this `DESIGN.md` as the source of truth for plugin UI tokens.
- Do use official Apps SDK UI CSS tokens when exact values are needed.
- Do keep action surfaces compact and operational.
- Do provide dark mode parity for every color role used in the plugin UI.
- Don't invent Figma layer names, variable IDs, or component props while MCP access is blocked.
- Don't make the plugin UI a landing page.
- Don't use saturated accent color as the default primary action color.
- Don't use nested cards or decorative gradient backgrounds.

## Open Questions

- Figma MCP could not access file `ojE4k2oaECDb7DalOnQibN`; exact node layer data and Figma variable IDs are pending connected-account access.
- The public Figma screenshots identify Color, Typography, and Spacing foundations, but component variant details should be re-extracted from Figma MCP or a duplicated local Figma file before claiming exact component parity.
- The plugin logo is magenta/purple; use it as brand identity only. Do not let it override the Apps SDK neutral-first UI system unless the user explicitly wants a branded variant.
