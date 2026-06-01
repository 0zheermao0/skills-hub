import type { Dirent } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import type { SkillEntry } from "../shared/types.js";
import { resolveUserPath } from "./paths.js";

const ignoredNames = new Set(["node_modules", ".git", "dist", ".skills-hub"]);

export async function scanSkills(rootPath: string): Promise<SkillEntry[]> {
  const root = resolveUserPath(rootPath);
  const results: SkillEntry[] = [];

  async function walk(currentPath: string) {
    let entries: Dirent[];
    try {
      entries = await fs.readdir(currentPath, { withFileTypes: true });
    } catch {
      return;
    }

    const hasManifest = entries.some((entry) => entry.isFile() && entry.name === "SKILL.md");
    if (hasManifest) {
      const relativePath = path.relative(root, currentPath) || path.basename(currentPath);
      results.push({
        name: path.basename(currentPath),
        relativePath,
        absolutePath: currentPath,
        manifestPath: path.join(currentPath, "SKILL.md")
      });
      return;
    }

    await Promise.all(
      entries
        .filter((entry) => entry.isDirectory() && !ignoredNames.has(entry.name))
        .map((entry) => walk(path.join(currentPath, entry.name)))
    );
  }

  await walk(root);
  return results.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}
