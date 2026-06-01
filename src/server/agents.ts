import type { AgentProfile } from "../shared/types.js";

export const defaultAgents: AgentProfile[] = [
  {
    id: "claude-code",
    name: "Claude Code",
    description: "Project-local Claude Code skills.",
    targetTemplate: ".claude/skills",
    configurable: true
  },
  {
    id: "codex",
    name: "Codex",
    description: "Configurable project-local Codex skills path.",
    targetTemplate: ".codex/skills",
    configurable: true
  },
  {
    id: "opencode",
    name: "OpenCode",
    description: "Project-local OpenCode skills.",
    targetTemplate: ".opencode/skills",
    configurable: true
  },
  {
    id: "pi",
    name: "Pi",
    description: "Configurable Pi skills path.",
    targetTemplate: ".pi/skills",
    configurable: true
  },
  {
    id: "oh-my-pi",
    name: "Oh My Pi",
    description: "Configurable Oh My Pi skills path.",
    targetTemplate: ".oh-my-pi/skills",
    configurable: true
  }
];
