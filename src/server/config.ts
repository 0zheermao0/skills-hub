import fs from "node:fs/promises";
import path from "node:path";
import type { AgentId, ConfigFile } from "../shared/types.js";
import { appDataDir, ensureDir } from "./paths.js";

const defaultConfig: ConfigFile = {
  hubPath: process.cwd(),
  projectPath: process.cwd(),
  agentTemplates: {}
};

function configPath() {
  return path.join(appDataDir(), "config.json");
}

export async function readConfig(): Promise<ConfigFile> {
  try {
    const raw = await fs.readFile(configPath(), "utf8");
    return { ...defaultConfig, ...JSON.parse(raw) } as ConfigFile;
  } catch {
    return defaultConfig;
  }
}

export async function writeConfig(update: Partial<ConfigFile>) {
  const current = await readConfig();
  const next: ConfigFile = {
    hubPath: update.hubPath ?? current.hubPath,
    projectPath: update.projectPath ?? current.projectPath,
    agentTemplates: { ...current.agentTemplates, ...(update.agentTemplates ?? {}) }
  };
  await ensureDir(appDataDir());
  await fs.writeFile(configPath(), `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return next;
}

export async function updateAgentTemplate(agentId: AgentId, targetTemplate: string) {
  const config = await readConfig();
  return writeConfig({
    agentTemplates: {
      ...config.agentTemplates,
      [agentId]: targetTemplate
    }
  });
}
