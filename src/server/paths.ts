import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export function appDataDir() {
  return path.join(process.cwd(), ".skills-hub");
}

export async function ensureDir(dirPath: string) {
  await fs.mkdir(dirPath, { recursive: true });
}

export function resolveUserPath(inputPath: string) {
  if (!inputPath) return process.cwd();
  if (inputPath === "~") return os.homedir();
  if (inputPath.startsWith(`~${path.sep}`)) {
    return path.join(os.homedir(), inputPath.slice(2));
  }
  return path.resolve(inputPath);
}

export function safeRelativePath(relativePath: string) {
  const normalized = path.normalize(relativePath);
  if (path.isAbsolute(normalized) || normalized === ".." || normalized.startsWith(`..${path.sep}`)) {
    throw new Error(`Unsafe relative path: ${relativePath}`);
  }
  return normalized;
}

export async function realpathIfExists(filePath: string) {
  try {
    return await fs.realpath(filePath);
  } catch {
    return undefined;
  }
}
