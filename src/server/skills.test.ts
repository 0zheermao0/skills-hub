import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { scanSkills } from "./skills.js";

let tmpDir = "";

async function makeTmp() {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "skills-hub-scan-"));
  return tmpDir;
}

afterEach(async () => {
  if (tmpDir) await fs.rm(tmpDir, { recursive: true, force: true });
  tmpDir = "";
});

describe("scanSkills", () => {
  test("finds nested skill directories containing SKILL.md", async () => {
    const root = await makeTmp();
    await fs.mkdir(path.join(root, "stitch", "design-md"), { recursive: true });
    await fs.writeFile(path.join(root, "stitch", "design-md", "SKILL.md"), "# Design\n");
    await fs.mkdir(path.join(root, "not-a-skill"), { recursive: true });
    await fs.writeFile(path.join(root, "not-a-skill", "README.md"), "No manifest\n");

    const skills = await scanSkills(root);

    expect(skills).toHaveLength(1);
    expect(skills[0]).toMatchObject({ name: "design-md", relativePath: path.join("stitch", "design-md") });
  });

  test("does not descend into a directory after it is recognized as a skill", async () => {
    const root = await makeTmp();
    await fs.mkdir(path.join(root, "parent", "child"), { recursive: true });
    await fs.writeFile(path.join(root, "parent", "SKILL.md"), "# Parent\n");
    await fs.writeFile(path.join(root, "parent", "child", "SKILL.md"), "# Child\n");

    const skills = await scanSkills(root);

    expect(skills.map((skill) => skill.relativePath)).toEqual(["parent"]);
  });
});
