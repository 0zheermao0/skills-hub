import fs from "node:fs/promises";
import path from "node:path";
import type { DirectoryEntry } from "../shared/types.js";
import { resolveUserPath } from "./paths.js";

export async function listDirectory(inputPath: string): Promise<{ path: string; parentPath: string; entries: DirectoryEntry[] }> {
  const currentPath = resolveUserPath(inputPath);
  const entries = await fs.readdir(currentPath, { withFileTypes: true });
  const mapped = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(currentPath, entry.name);
      const isSymlink = entry.isSymbolicLink();
      let isDirectory = entry.isDirectory();
      if (isSymlink) {
        try {
          isDirectory = (await fs.stat(entryPath)).isDirectory();
        } catch {
          isDirectory = false;
        }
      }
      return { name: entry.name, path: entryPath, isDirectory, isSymlink };
    })
  );
  return {
    path: currentPath,
    parentPath: path.dirname(currentPath),
    entries: mapped
      .filter((entry) => entry.isDirectory)
      .sort((a, b) => a.name.localeCompare(b.name))
  };
}
