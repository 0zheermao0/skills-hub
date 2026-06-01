import fs from "node:fs/promises";
import path from "node:path";
import type { AgentId, LinkState, OperationRequest, OperationResponse, OperationResultItem } from "../shared/types.js";
import { defaultAgents } from "./agents.js";
import { readConfig } from "./config.js";
import { realpathIfExists, resolveUserPath, safeRelativePath } from "./paths.js";
import { scanSkills } from "./skills.js";

function symlinkType() {
  return process.platform === "win32" ? "junction" : "dir";
}

async function getTargetTemplate(agentId: AgentId) {
  const config = await readConfig();
  const fallback = defaultAgents.find((agent) => agent.id === agentId)?.targetTemplate;
  if (!fallback) throw new Error(`Unknown agent: ${agentId}`);
  return config.agentTemplates[agentId] || fallback;
}

export async function targetBasePath(projectPath: string, agentId: AgentId) {
  const template = await getTargetTemplate(agentId);
  return path.resolve(resolveUserPath(projectPath), safeRelativePath(template));
}

export async function getLinkState(hubPath: string, projectPath: string, agentId: AgentId, skillRelativePath: string): Promise<LinkState> {
  const safeSkillPath = safeRelativePath(skillRelativePath);
  const sourcePath = path.resolve(resolveUserPath(hubPath), safeSkillPath);
  const destinationPath = path.join(await targetBasePath(projectPath, agentId), safeSkillPath);
  const sourceReal = await realpathIfExists(sourcePath);

  try {
    const stat = await fs.lstat(destinationPath);
    if (stat.isSymbolicLink()) {
      const linkTarget = await fs.readlink(destinationPath);
      const resolvedTarget = path.resolve(path.dirname(destinationPath), linkTarget);
      const targetReal = await realpathIfExists(resolvedTarget);
      if (sourceReal && targetReal && sourceReal === targetReal) {
        return { skillRelativePath, agentId, sourcePath, destinationPath, status: "linked", linkTarget, message: "Already linked to this skill." };
      }
      if (!targetReal) {
        return { skillRelativePath, agentId, sourcePath, destinationPath, status: "broken-link", linkTarget, message: "Destination is a broken symlink." };
      }
      return { skillRelativePath, agentId, sourcePath, destinationPath, status: "linked-other", linkTarget, message: "Destination links to another location." };
    }
    if (stat.isDirectory()) {
      const destinationReal = await realpathIfExists(destinationPath);
      if (sourceReal && destinationReal && sourceReal === destinationReal) {
        return { skillRelativePath, agentId, sourcePath, destinationPath, status: "in-place", message: "Skill already lives in this agent target." };
      }
      return { skillRelativePath, agentId, sourcePath, destinationPath, status: "real-directory", message: "Destination is a real directory and will not be overwritten." };
    }
    return { skillRelativePath, agentId, sourcePath, destinationPath, status: "real-file", message: "Destination is a real file and will not be overwritten." };
  } catch {
    return { skillRelativePath, agentId, sourcePath, destinationPath, status: "missing", message: "Destination is available." };
  }
}

export async function getLinkStates(hubPath: string, projectPath: string, agentIds: AgentId[], skillRelativePaths?: string[]) {
  const skills = skillRelativePaths ?? (await scanSkills(hubPath)).map((skill) => skill.relativePath);
  const checks = agentIds.flatMap((agentId) => skills.map((skillPath) => getLinkState(hubPath, projectPath, agentId, skillPath)));
  return Promise.all(checks);
}

async function linkOne(state: LinkState, dryRun: boolean, replaceConflictingSymlinks: boolean): Promise<OperationResultItem> {
  if (state.status === "linked" || state.status === "in-place") return { ...state, changed: false };
  if (["real-directory", "real-file"].includes(state.status)) return { ...state, changed: false };
  if (["linked-other", "broken-link"].includes(state.status) && !replaceConflictingSymlinks) return { ...state, changed: false };
  if (dryRun) return { ...state, changed: true };

  await fs.mkdir(path.dirname(state.destinationPath), { recursive: true });
  if (["linked-other", "broken-link"].includes(state.status)) {
    await fs.unlink(state.destinationPath);
  }
  await fs.symlink(state.sourcePath, state.destinationPath, symlinkType());
  return { ...state, status: "linked", message: "Linked successfully.", changed: true };
}

async function unlinkOne(state: LinkState, dryRun: boolean): Promise<OperationResultItem> {
  if (state.status === "in-place") return { ...state, message: "Skipped: this is a real source directory, not a symlink.", changed: false };
  if (!["linked", "linked-other", "broken-link"].includes(state.status)) return { ...state, changed: false };
  if (dryRun) return { ...state, changed: true };
  await fs.unlink(state.destinationPath);
  return { ...state, status: "missing", message: "Symlink removed.", changed: true };
}

export async function operateLinks(request: OperationRequest): Promise<OperationResponse> {
  const dryRun = request.dryRun ?? false;
  const states = await getLinkStates(request.hubPath, request.projectPath, request.agentIds, request.skillRelativePaths);
  const results: OperationResultItem[] = [];
  for (const state of states) {
    if (request.mode === "link") {
      results.push(await linkOne(state, dryRun, request.replaceConflictingSymlinks ?? false));
    } else {
      results.push(await unlinkOne(state, dryRun));
    }
  }
  return { dryRun, results };
}
