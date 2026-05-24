---
name: codex-design-agentic-import
description: Use when codex-design should augment deterministic repo extraction with explorer-agent analysis before synthesizing or updating DESIGN.md.
---

# codex-design Agentic Import

## Mission
Use explorer judgment only as a structured interpretation layer over deterministic extraction. Agents can explain styling systems, component architecture, brand assets, and layout conventions; they cannot write `DESIGN.md` directly.

## When To Use
Use this when raw extraction finds files but cannot confidently explain Tailwind/shadcn architecture, theme providers, reusable component APIs, layout density, conflicting token sources, or brand asset rules.

## Workflow
1. Run deterministic extraction first:

   ```bash
   node scripts/extract-design-sources.mjs --repo /path/to/repo --out .codex-design
   ```

2. Prepare explorer tasks:

   ```bash
   node scripts/prepare-agentic-import.mjs --repo /path/to/repo --source-map /path/to/repo/.codex-design/source-map.json --out /path/to/repo/.codex-design/agentic-import --reports /path/to/repo/.codex-design/evidence/agent-reports
   ```

3. Launch explorer agents only when the host supports them. Use the generated prompt files exactly:
   - `.codex-design/agentic-import/styling-system.prompt.md`
   - `.codex-design/agentic-import/component-architecture.prompt.md`
   - `.codex-design/agentic-import/brand-assets-layout.prompt.md`
4. Save each result as strict JSON under `.codex-design/evidence/agent-reports/`.
5. Merge reports:

   ```bash
   node scripts/merge-agent-reports.mjs --source-map /path/to/repo/.codex-design/source-map.json --reports /path/to/repo/.codex-design/evidence/agent-reports
   ```

6. Synthesize or update `DESIGN.md` only after the merge step.

## Required Outputs
- `.codex-design/agentic-import/explorer-tasks.json`
- one prompt file per explorer scope
- JSON reports with `scope`, `summary`, `findings[]`, `conflicts[]`, and `openQuestions[]`
- `.codex-design/evidence/agent-reports-summary.json`
- merged `.codex-design/source-map.json` and `.codex-design/conflicts.json`

## Quality Gate
- Explorer findings need file evidence and confidence.
- Low-confidence claims belong in `openQuestions[]`.
- Agents never edit `DESIGN.md`.
- `scripts/merge-agent-reports.mjs` is the only supported merge path.
- Invalid report JSON blocks synthesis instead of being summarized into prose.
