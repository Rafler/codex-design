---
name: codex-design-enhance-prompt
description: Use when transforming vague UI ideas into structured codex-design prompts before image generation, redesign, or React shadcn implementation.
---

# codex-design Enhance Prompt

## Mission
Transform rough UI ideas into polished, structured prompts with platform, page type, visual style, design-system context, and page structure before generation or implementation.

## When To Use
Use when the user wants to polish a UI prompt, improve a prompt that produced weak results, add design system consistency to a simple idea, structure a vague concept into an actionable prompt, or prepare input for `codex-design-generate-design`.

## Workflow
This is a strict codex-design pipeline for `DESIGN.md` and generated artifacts.

### Step 1: Assess the Input
Evaluate what is missing:

| Element | Check for | If missing... |
|---|---|---|
| Platform | web, mobile, desktop | Add based on context or ask |
| Page type | landing page, dashboard, form | Infer from description |
| Structure | numbered sections/components | Create logical page structure |
| Visual style | adjectives, mood, vibe | Add appropriate descriptors |
| Colors | specific values or roles | Use `DESIGN.md` or ask |
| Components | UI-specific terms | Translate to proper keywords |

### Step 2: Check for DESIGN.md
If `DESIGN.md` exists:

1. Read it.
2. Extract color palette, typography, layout, shape, and component rules.
3. Format them as a `DESIGN SYSTEM (REQUIRED)` section.

If `DESIGN.md` does not exist, add this note:

```markdown
---
Tip: For consistent designs across multiple screens, create a DESIGN.md file using codex-design. This ensures generated pages share the same visual language.
```

### Step 3: Apply Enhancements

#### A. Add UI/UX Keywords
Replace vague terms with specific component names:

| Vague | Enhanced |
|---|---|
| menu at the top | navigation bar with logo and menu items |
| button | primary call-to-action button |
| list of items | card grid layout or vertical list with thumbnails |
| form | form with labeled input fields and submit button |
| picture area | hero section with full-width image |

#### B. Amplify the Vibe

| Basic | Enhanced |
|---|---|
| modern | clean, minimal, with generous whitespace |
| professional | sophisticated, trustworthy, with subtle shadows |
| fun | vibrant, playful, with rounded corners and bold colors |
| dark mode | dark theme with high-contrast accents on deep backgrounds |

#### C. Structure the Page

```markdown
**Page Structure:**
1. **Header:** Navigation with logo and menu items
2. **Hero Section:** Headline, subtext, and primary CTA
3. **Content Area:** [Describe the main content]
4. **Footer:** Links, social icons, copyright
```

#### D. Format Colors Properly
When colors are mentioned, use:

```markdown
Descriptive Name (#hexcode) for functional role
```

Examples:

- Deep Ocean Blue (#1a365d) for primary buttons and links
- Warm Cream (#faf5f0) for page background
- Soft Gray (#6b7280) for secondary text

### Step 4: Format the Output

```markdown
[One-line description of the page purpose and vibe]

**DESIGN SYSTEM (REQUIRED):**
- Platform: [Web/Mobile], [Desktop/Mobile]-first
- Theme: [Light/Dark], [style descriptors]
- Background: [Color description] (#hex)
- Primary Accent: [Color description] (#hex) for [role]
- Text Primary: [Color description] (#hex)
- [Additional design tokens...]

**Page Structure:**
1. **[Section]:** [Description]
2. **[Section]:** [Description]
```

## Required Outputs
- enhanced prompt text
- design-system block when `DESIGN.md` exists
- page structure
- explicit mode hint: generation, edit, variant, or implementation
- optional file output when requested

## Quality Gate
- The prompt is specific early.
- It matches the user's intent and does not over-design simple requests.
- It is structured with numbered sections.
- It includes design-system context when available.
- Edits describe one change at a time and preserve unrelated elements.
