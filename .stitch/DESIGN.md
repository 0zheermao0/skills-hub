# Skills Hub Operator Console

## Stitch Source

- Stitch project: `projects/10010100326412402598`
- Design system: `assets/14392686441987403501`
- Downloaded assets:
  - `.stitch/designs/skills-hub-operator-console-a.html`
  - `.stitch/designs/skills-hub-operator-console-a.png`
  - `.stitch/designs/skills-hub-operator-console-b.html`
  - `.stitch/designs/skills-hub-operator-console-b.png`

## Intent

Skills Hub is a local developer control room for linking reusable coding-agent skills into project folders. The interface must feel precise, trustworthy, and filesystem-aware rather than like a generic SaaS dashboard. The implemented UI follows the Stitch-generated operator console: command bar, narrow icon nav, source/target rail, dense skill inventory, and right-side operation center.

## Visual Language

- Canvas: deep graphite `#0b1017`
- Primary surface: warm slate `#121a24`
- Elevated surface: blue graphite `#172232`
- Border: muted steel `#273548`
- Primary action: electric cyan `#37d6ff`
- Success: linked green `#61d394`
- Warning: amber `#f5b84b`
- Danger: soft red `#ff6b7a`
- Primary text: cool white `#f3f7fb`
- Secondary text: slate mist `#9aabba`
- Muted text: `#6f8192`

## Typography

- Use system sans-serif for interface text.
- Use system monospace for paths, logs, and source/destination previews.
- Headings are compact, weighty, and high contrast.

## Layout

- Desktop-first three-column app shell: left control rail, central skill table, right action panel.
- Header remains visually connected to the shell with thin dividers and status pills.
- Mobile collapses into a single-column stack with the action panel below the list.

## Components

- Agent cards: active card has cyan border glow and dark radial highlight.
- Skill rows: dense rows with hover lift, checkbox, monospace relative path, and compact status chips.
- Action panel: always shows link preview and result log so filesystem changes feel auditable.
- Warnings: amber border and explicit copy; never imply real directories will be deleted.

## Motion

- Keep transitions below 180ms.
- Use subtle transforms only for hover and active states.
