import fastifyStatic from "@fastify/static";
import Fastify from "fastify";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { defaultAgents } from "./agents.js";
import { readConfig, updateAgentTemplate, writeConfig } from "./config.js";
import { listDirectory } from "./fs-browser.js";
import { getLinkStates, operateLinks } from "./links.js";
import { scanSkills } from "./skills.js";

const agentIdSchema = z.enum(["claude-code", "codex", "opencode", "pi", "oh-my-pi"]);

const operationSchema = z.object({
  mode: z.enum(["link", "unlink"]),
  hubPath: z.string().min(1),
  projectPath: z.string().min(1),
  agentIds: z.array(agentIdSchema).min(1),
  skillRelativePaths: z.array(z.string()).min(1),
  dryRun: z.boolean().optional(),
  replaceConflictingSymlinks: z.boolean().optional()
});

export async function createServer() {
  const app = Fastify({ logger: true });

  app.get("/api/config", async () => readConfig());

  app.put("/api/config", async (request) => {
    const body = z.object({ hubPath: z.string().optional(), projectPath: z.string().optional() }).parse(request.body);
    return writeConfig(body);
  });

  app.get("/api/agents", async () => {
    const config = await readConfig();
    return defaultAgents.map((agent) => ({
      ...agent,
      targetTemplate: config.agentTemplates[agent.id] || agent.targetTemplate
    }));
  });

  app.put("/api/agents/:agentId", async (request) => {
    const params = z.object({ agentId: agentIdSchema }).parse(request.params);
    const body = z.object({ targetTemplate: z.string().min(1) }).parse(request.body);
    return updateAgentTemplate(params.agentId, body.targetTemplate);
  });

  app.get("/api/fs", async (request) => {
    const query = z.object({ path: z.string().optional() }).parse(request.query);
    return listDirectory(query.path || process.cwd());
  });

  app.get("/api/skills", async (request) => {
    const query = z.object({ hubPath: z.string().min(1) }).parse(request.query);
    return scanSkills(query.hubPath);
  });

  app.post("/api/link-states", async (request) => {
    const body = z.object({
      hubPath: z.string().min(1),
      projectPath: z.string().min(1),
      agentIds: z.array(agentIdSchema).min(1),
      skillRelativePaths: z.array(z.string()).optional()
    }).parse(request.body);
    return getLinkStates(body.hubPath, body.projectPath, body.agentIds, body.skillRelativePaths);
  });

  app.post("/api/links", async (request) => operateLinks(operationSchema.parse(request.body)));

  const clientRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../client");
  app.register(fastifyStatic, { root: clientRoot, wildcard: false });
  app.setNotFoundHandler(async (_request, reply) => reply.sendFile("index.html"));

  return app;
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  const app = await createServer();
  const port = Number(process.env.PORT || 4173);
  await app.listen({ host: "127.0.0.1", port });
}
