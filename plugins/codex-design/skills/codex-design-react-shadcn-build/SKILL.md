---
name: codex-design-react-shadcn-build
description: Use when building a React implementation from a codex-design generated image, visual target, screenshot, or UI mockup using shadcn/ui.
---

# codex-design React shadcn Build

## Mission
Turn a selected codex-design generated image or visual target into production React code using shadcn/ui primitives first. The generated image guides layout and visual fidelity; `DESIGN.md` remains the token source of truth.

## When To Use
Use this after `codex-design-visual-target` when the user asks to build, implement, convert, or code the generated design image. Also use it when the input is a screenshot or UI mockup and the requested target stack is React plus shadcn/ui.

## Workflow
1. Verify the inputs:
   - `DESIGN.md` exists and lints.
   - `artifacts/codex-design/visual-target/design-system-context.md` exists when the design came from codex-design.
   - A selected generated image, screenshot, or visual target is available for visual comparison.
2. Inspect the target React project before writing code:
   - Read `package.json`, routing entry points, existing component folders, styling files, and `components.json`.
   - If shadcn is present, run the project package runner equivalent of `npx shadcn@latest info --json` and use the reported aliases, base, icon library, and installed components.
   - If shadcn is missing but the user asked for a shadcn build, initialize it in the target app using the project package runner and existing style conventions.
3. Select components instead of inventing markup:
   - Check installed components before importing them.
   - Add missing shadcn/ui primitives through the shadcn CLI, not by copying random source.
   - Prefer Button, Card, Input, Tabs, Table, Dialog, Sheet, Badge, Separator, Skeleton, Empty, Tooltip, DropdownMenu, NavigationMenu, Sidebar, and Form primitives when they match the design.
4. Implement modular React:
   - Break the design into focused components instead of one large file.
   - Keep custom composed components outside `components/ui/`.
   - Move static text, lists, and image references into a data module such as `src/data/mockData.ts`.
   - Move non-trivial event handlers, state transitions, and derived behavior into `src/hooks/`.
   - Use `Readonly` props interfaces for exported components.
5. Map visual style through tokens:
   - Use shadcn semantic classes and `DESIGN.md` tokens.
   - Do not hardcode hex colors from the generated image.
   - Do not paste the generated bitmap into the UI as the implementation.
   - Preserve exact logos and provided assets through project asset paths.
6. Validate the build:
   - Run the project's lint, typecheck, tests, and build commands when available.
   - Start the dev server and visually compare against the selected image when the app has a browser surface.
   - Fix semantic, accessibility, responsive, and token mismatches before calling the build complete.

## Required Outputs
- React component files integrated into the target app.
- shadcn/ui components installed or reused from the existing project.
- data and hook files when the implementation has static content or behavior.
- validation command results.
- visual comparison notes against the selected generated image or screenshot.

## Quality Gate
- The implementation uses shadcn installed components before custom markup.
- `components/ui/` contains shadcn source only; composed product components live elsewhere.
- Styling uses semantic tokens and shadcn variants, not raw colors or arbitrary one-off CSS.
- Generated images are references only and do not become hidden source-of-truth assets.
- Buttons, dialogs, tabs, forms, tables, navigation, empty states, and loading states use accessible shadcn composition rules.
- The final app passes available lint, typecheck, test, build, and browser checks, or the skipped checks are stated with reasons.

See [resources/react-shadcn-build-checklist.md](resources/react-shadcn-build-checklist.md) for the compact implementation checklist.
