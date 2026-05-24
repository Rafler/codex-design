# React shadcn Build Checklist

- `DESIGN.md` linted before implementation.
- Selected generated image or screenshot identified.
- `components.json` inspected, or shadcn initialized in the target app.
- shadcn installed components checked before imports.
- Missing primitives added through the shadcn CLI.
- Product components split from `components/ui/`.
- Static content moved to data modules.
- Non-trivial behavior moved to hooks.
- Styling uses semantic shadcn tokens instead of raw hex values.
- Lint, typecheck, tests, build, and browser visual checks run when available.
