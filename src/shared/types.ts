export type AgentId = "claude-code" | "codex" | "opencode" | "pi" | "oh-my-pi";

export type LinkStatus =
  | "missing"
  | "linked"
  | "in-place"
  | "linked-other"
  | "real-directory"
  | "real-file"
  | "broken-link";

export type OperationMode = "link" | "unlink";

export interface AgentProfile {
  id: AgentId;
  name: string;
  description: string;
  targetTemplate: string;
  configurable: boolean;
}

export interface SkillEntry {
  name: string;
  relativePath: string;
  absolutePath: string;
  manifestPath: string;
}

export interface LinkState {
  skillRelativePath: string;
  agentId: AgentId;
  sourcePath: string;
  destinationPath: string;
  status: LinkStatus;
  linkTarget?: string;
  message: string;
}

export interface OperationRequest {
  mode: OperationMode;
  hubPath: string;
  projectPath: string;
  agentIds: AgentId[];
  skillRelativePaths: string[];
  dryRun?: boolean;
  replaceConflictingSymlinks?: boolean;
}

export interface OperationResultItem extends LinkState {
  changed: boolean;
}

export interface OperationResponse {
  dryRun: boolean;
  results: OperationResultItem[];
}

export interface ConfigFile {
  hubPath: string;
  projectPath: string;
  agentTemplates: Partial<Record<AgentId, string>>;
}

export interface DirectoryEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  isSymlink: boolean;
}
