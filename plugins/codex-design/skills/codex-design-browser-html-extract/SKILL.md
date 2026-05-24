---
name: codex-design-browser-html-extract
description: Use when codex-design needs to capture a rendered local page or browser state as standalone HTML using the Browser plugin.
---

# codex-design Browser HTML Extract

## Mission
Capture an existing rendered page as standalone HTML using Browser. This is for real app states that must become design evidence: pages on localhost, file URLs, current browser tabs, or states reached by clicking and filling controls.

## When To Use
Use this when the user wants to save, inspect, migrate, redesign, or compare an existing rendered page and the Browser plugin is available. It is especially useful when the important state only exists after interaction, such as an opened dialog, selected tab, expanded sidebar, filtered table, empty state, or error state.

## Workflow
1. Use the Browser plugin, not raw `d3k`, Puppeteer, or a separate browser driver.
2. Navigate to the target page or reuse the current tab.
3. Interact until the desired state is visible.
4. Capture a screenshot for visual verification.
5. Use Browser `domSnapshot` or read-only `evaluate` to collect the rendered page:
   - document type and `document.documentElement.outerHTML`
   - current URL, title, viewport, and root classes
   - readable stylesheet text when same-origin access permits it
   - `<link>`, `<style>`, image, source, video poster, font, and icon references
   - computed styles for key containers when CSS cannot be inlined reliably
6. Write a project-local standalone HTML artifact under `.codex-design/browser-html/`.
7. Record extraction metadata and known losses so downstream design work knows what is exact and what is approximate.

## Required Outputs
- `.codex-design/browser-html/<slug>.html`
- `.codex-design/browser-html/<slug>.metadata.json`
- `.codex-design/browser-html/<slug>.png` screenshot when screenshot capture succeeds
- extraction notes listing unresolved external assets, unreadable stylesheets, cross-origin limitations, and user interactions used to reach the state

## Quality Gate
- Browser support is enough for rendered DOM, screenshots, visible-state inspection, and read-only page evaluation.
- Browser is not a drop-in Puppeteer replacement for network interception, full request replay, unrestricted page mutation, or guaranteed cross-origin stylesheet access.
- The extractor must not silently claim pixel-perfect standalone output when stylesheets or assets could not be read.
- The standalone HTML must preserve visible structure and design evidence well enough for source extraction, `codex-design-visual-target`, or React shadcn implementation planning.
- If exact asset inlining is required and Browser cannot access the resources, fall back to a script-based extractor or ask for local asset paths.

## Browser Pattern
Use Browser to inspect and capture. A minimal read-only extraction shape is:

```js
const pageState = await tab.playwright.evaluate(() => ({
  url: location.href,
  title: document.title,
  doctype: document.doctype
    ? `<!DOCTYPE ${document.doctype.name}>`
    : "<!DOCTYPE html>",
  html: document.documentElement.outerHTML,
  stylesheets: Array.from(document.styleSheets).map((sheet) => {
    try {
      return {
        href: sheet.href,
        cssText: Array.from(sheet.cssRules).map((rule) => rule.cssText).join("\n"),
      };
    } catch {
      return { href: sheet.href, cssText: "", unreadable: true };
    }
  }),
  assets: Array.from(document.querySelectorAll("img, source, video[poster], link[rel~='icon']"))
    .map((node) => ({
      tag: node.tagName.toLowerCase(),
      src: node.currentSrc || node.src || node.href || node.poster || "",
      srcset: node.srcset || "",
      poster: node.poster || "",
      alt: node.alt || "",
    })),
}));
```

The Node side of the Browser runtime can write the captured output to disk. Keep the artifact local, and pair it with the screenshot so visual regressions are obvious.
