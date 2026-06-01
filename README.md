# Skills Hub

Skills Hub is a local TypeScript web app for managing reusable coding-agent skills through safe symlinks.

It scans a shared skills directory, shows what is installed for each project, and lets you link or unlink skills without ever deleting the real skill source directory.

## Features

- Desktop web UI for managing skills and symlinks.
- Recursive scanning of folders containing `SKILL.md`.
- Safe symlink creation and unlinking.
- Conflict detection for real directories, files, broken links, and existing symlinks.
- Support for multiple coding agents:
  - Claude Code
  - Codex
  - OpenCode
  - Pi
  - Oh My Pi
- Customizable agent target paths, including custom `.oh-my-pi/skills` directory names.
- Direct path entry in directory pickers and source/target cards.

## How It Works

You choose:

1. A shared skills root directory.
2. A target project directory.
3. One or more agent profiles.
4. Which skills to link or unlink.

The app keeps the skill source directories intact and only manages symlinks in the target project.

## Default Agent Targets

By default, the app uses these relative paths inside the target project:

- `Claude Code` -> `.claude/skills`
- `Codex` -> `.codex/skills`
- `OpenCode` -> `.opencode/skills`
- `Pi` -> `.pi/skills`
- `Oh My Pi` -> `.oh-my-pi/skills`

You can edit these paths from the `Agents` panel in the UI.

## Tech Stack

- Vite
- React
- TypeScript
- Fastify

## Requirements

- Node.js 20+ recommended
- npm

## Development

Install dependencies:

```bash
npm install
```

Run the dev server:

```bash
npm run dev
```

Open the app at:

```text
http://127.0.0.1:4173
```

Optional Vite client-only dev server:

```bash
npm run dev:client
```

## Build

```bash
npm run build
```

Start the production server:

```bash
npm start
```

## Tests

```bash
npm test
```

## Safety Notes

- `Unlink` removes symlinks only.
- Real directories and files are never overwritten.
- A skill that already lives directly inside a target agent path is treated as `in-place`, not as a conflict.

## Project Files

- `.stitch/DESIGN.md` documents the Stitch-generated operator console design system.
- `.stitch/designs/` contains generated HTML and screenshots. These are ignored from git by default.
- `.skills-hub/` stores local runtime config and recent selections.

## License

No license has been selected yet.
