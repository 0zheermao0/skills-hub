import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { getLinkState, operateLinks } from "./links.js";

let tmpDir = "";

async function setup() {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "skills-hub-links-"));
  const hubPath = path.join(tmpDir, "hub");
  const projectPath = path.join(tmpDir, "project");
  await fs.mkdir(path.join(hubPath, "alpha"), { recursive: true });
  await fs.writeFile(path.join(hubPath, "alpha", "SKILL.md"), "# Alpha\n");
  await fs.mkdir(projectPath, { recursive: true });
  return { hubPath, projectPath };
}

afterEach(async () => {
  if (tmpDir) await fs.rm(tmpDir, { recursive: true, force: true });
  tmpDir = "";
});

describe("operateLinks", () => {
  test("creates a directory symlink for a selected skill", async () => {
    const { hubPath, projectPath } = await setup();

    const result = await operateLinks({
      mode: "link",
      hubPath,
      projectPath,
      agentIds: ["opencode"],
      skillRelativePaths: ["alpha"]
    });

    expect(result.results[0].changed).toBe(true);
    const state = await getLinkState(hubPath, projectPath, "opencode", "alpha");
    expect(state.status).toBe("linked");
  });

  test("refuses to overwrite a real destination directory", async () => {
    const { hubPath, projectPath } = await setup();
    await fs.mkdir(path.join(projectPath, ".opencode", "skills", "alpha"), { recursive: true });

    const result = await operateLinks({
      mode: "link",
      hubPath,
      projectPath,
      agentIds: ["opencode"],
      skillRelativePaths: ["alpha"],
      replaceConflictingSymlinks: true
    });

    expect(result.results[0]).toMatchObject({ status: "real-directory", changed: false });
  });

  test("marks a skill as installed when it already lives in the agent target", async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "skills-hub-in-place-"));
    const projectPath = tmpDir;
    const hubPath = path.join(projectPath, ".opencode", "skills");
    await fs.mkdir(path.join(hubPath, "stitch", "design-md"), { recursive: true });
    await fs.writeFile(path.join(hubPath, "stitch", "design-md", "SKILL.md"), "# Design\n");

    const state = await getLinkState(hubPath, projectPath, "opencode", path.join("stitch", "design-md"));
    const unlink = await operateLinks({ mode: "unlink", hubPath, projectPath, agentIds: ["opencode"], skillRelativePaths: [path.join("stitch", "design-md")] });

    expect(state).toMatchObject({ status: "in-place" });
    expect(unlink.results[0]).toMatchObject({ status: "in-place", changed: false });
    await expect(fs.readFile(path.join(hubPath, "stitch", "design-md", "SKILL.md"), "utf8")).resolves.toContain("Design");
  });

  test("unlink removes only symlinks", async () => {
    const { hubPath, projectPath } = await setup();
    await operateLinks({ mode: "link", hubPath, projectPath, agentIds: ["opencode"], skillRelativePaths: ["alpha"] });

    const result = await operateLinks({ mode: "unlink", hubPath, projectPath, agentIds: ["opencode"], skillRelativePaths: ["alpha"] });

    expect(result.results[0].changed).toBe(true);
    const state = await getLinkState(hubPath, projectPath, "opencode", "alpha");
    expect(state.status).toBe("missing");
    await expect(fs.readFile(path.join(hubPath, "alpha", "SKILL.md"), "utf8")).resolves.toContain("Alpha");
  });
});
