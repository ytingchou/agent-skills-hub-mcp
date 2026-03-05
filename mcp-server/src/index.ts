import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

import { findHubRoot, resolveHubSource } from "./lib/hub-source.js";
import { scanSkills, type SkillIndexEntry } from "./lib/skill-index.js";

interface ListSkillsArgs {
  query?: string;
  tags?: string[];
}

interface GetSkillArgs {
  name: string;
}

interface InstallSkillArgs {
  name: string;
  targetScope?: "workspace" | "global" | "custom";
  targetPath?: string;
  overwrite?: boolean;
}

interface ResolveAndInstallSkillArgs {
  task: string;
  targetScope?: "workspace" | "global" | "custom";
  targetPath?: string;
  overwrite?: boolean;
  includeSkillContent?: boolean;
}

interface SkillMatch {
  skill: SkillIndexEntry;
  score: number;
  reasons: string[];
}

interface InstalledSkillResult {
  sourceRoot: string;
  name: string;
  installedPath: string;
  fileCount: number;
  checksum: string;
  source: SkillIndexEntry["source"];
  alreadyInstalled: boolean;
  skillContent: string;
}

const SKILL_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
const TOOL_LIST = {
  RESOLVE_INSTALL_SKILL: "resolve_and_install_skill",
  LIST_SKILLS: "list_skills",
  GET_SKILL: "get_skill",
  INSTALL_SKILL: "install_skill"
} as const;

function toArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => String(item).trim())
    .filter((item) => item.length > 0);
}

function assertSkillName(name: string): void {
  if (!SKILL_NAME_PATTERN.test(name)) {
    throw new Error("Skill name must be kebab-case and contain only lowercase letters, numbers, and hyphens.");
  }
}

function success(content: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(content, null, 2)
      }
    ]
  };
}

function failure(message: string) {
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: message
      }
    ]
  };
}

function resolveTargetDirectory(args: { targetScope?: "workspace" | "global" | "custom"; targetPath?: string }): string {
  const scope = args.targetScope ?? "workspace";

  if (scope === "global") {
    return path.join(os.homedir(), ".cline", "skills");
  }

  if (scope === "custom") {
    if (!args.targetPath || args.targetPath.trim().length === 0) {
      throw new Error("targetPath is required when targetScope is 'custom'.");
    }
    return path.resolve(args.targetPath);
  }

  return path.join(process.cwd(), ".cline", "skills");
}

function assertSubpath(baseDir: string, targetDir: string): void {
  const normalizedBase = path.resolve(baseDir);
  const normalizedTarget = path.resolve(targetDir);

  if (normalizedBase === normalizedTarget) {
    return;
  }

  if (!normalizedTarget.startsWith(`${normalizedBase}${path.sep}`)) {
    throw new Error("Detected invalid target path.");
  }
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function countFiles(rootDir: string): Promise<number> {
  const entries = await fs.readdir(rootDir, { withFileTypes: true });
  let total = 0;

  for (const entry of entries) {
    const current = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      total += await countFiles(current);
    } else if (entry.isFile()) {
      total += 1;
    }
  }

  return total;
}

async function loadSkillCatalog(localHubRoot: string): Promise<{ sourceRoot: string; skills: SkillIndexEntry[] }> {
  const source = await resolveHubSource(localHubRoot);
  const skills = await scanSkills(source.sourceRoot);
  return {
    sourceRoot: source.sourceRoot,
    skills
  };
}

function filterSkills(skills: SkillIndexEntry[], args: ListSkillsArgs): SkillIndexEntry[] {
  const query = args.query?.trim().toLowerCase();
  const tags = toArray(args.tags).map((tag) => tag.toLowerCase());

  return skills.filter((skill) => {
    const queryMatch = !query
      || skill.name.toLowerCase().includes(query)
      || skill.description.toLowerCase().includes(query);

    if (!queryMatch) {
      return false;
    }

    if (tags.length === 0) {
      return true;
    }

    const skillTags = skill.tags.map((tag) => tag.toLowerCase());
    return tags.every((tag) => skillTags.includes(tag));
  });
}

function tokenizeText(input: string): string[] {
  const normalized = input.normalize("NFKC").toLowerCase();
  const asciiWords = normalized.match(/[a-z0-9-]{2,}/g) ?? [];
  const hanChars = normalized.match(/\p{Script=Han}/gu) ?? [];
  const hanBigrams: string[] = [];

  for (let index = 0; index < hanChars.length - 1; index += 1) {
    hanBigrams.push(`${hanChars[index]}${hanChars[index + 1]}`);
  }

  return [...asciiWords, ...hanChars, ...hanBigrams];
}

function scoreSkillMatch(task: string, skill: SkillIndexEntry): SkillMatch {
  const taskLower = task.toLowerCase();
  const corpus = `${skill.name} ${skill.description} ${skill.tags.join(" ")}`.toLowerCase();
  const reasons: string[] = [];
  let score = 0;

  if (taskLower.includes(skill.name)) {
    score += 6;
    reasons.push("task contains exact skill name");
  }

  const taskTokens = new Set(tokenizeText(task));
  const skillTokens = new Set(tokenizeText(corpus));

  let overlapCount = 0;
  for (const token of taskTokens) {
    if (skillTokens.has(token)) {
      overlapCount += 1;
    }
  }

  if (overlapCount > 0) {
    const overlapBoost = Math.min(6, overlapCount * 0.9);
    score += overlapBoost;
    reasons.push(`token overlap=${overlapCount}`);
  }

  const asksSkillAuthoring = /(skill|skills|技能|agent\s*skill|cline\s*skill)/i.test(taskLower)
    || /(建立|新增|創建|製作|撰寫).{0,8}(skill|技能)/u.test(task);

  const hasCreationIntent = /(create|build|author|generate|make|establish|建立|新增|創建|製作|撰寫)/i.test(task);

  const looksLikeSkillCreator = /skill-creator|skill creator/.test(skill.name)
    || /(create|improve|refine|validate|scaffold).{0,16}(skill)/i.test(skill.description)
    || skill.tags.some((tag) => ["skills", "authoring"].includes(tag.toLowerCase()));

  if (asksSkillAuthoring && looksLikeSkillCreator) {
    score += 4;
    reasons.push("task asks for skill creation/refinement");
  }

  if (hasCreationIntent && /(create|build|author|generate|scaffold)/i.test(skill.description)) {
    score += 1.5;
    reasons.push("creation intent aligned with skill description");
  }

  if ((/atomic\s*commit|conventional\s*commit/i.test(taskLower) || /atomic\s*commit/.test(taskLower))
      && looksLikeSkillCreator) {
    score += 1;
    reasons.push("task asks for a specialized skill that needs a skill authoring helper");
  }

  return { skill, score, reasons };
}

function resolveBestSkill(task: string, skills: SkillIndexEntry[]): { best: SkillMatch | null; alternatives: SkillMatch[] } {
  const ranked = skills
    .map((skill) => scoreSkillMatch(task, skill))
    .sort((left, right) => right.score - left.score);

  const best = ranked[0] ?? null;
  const alternatives = ranked.slice(1, 4);

  if (!best || best.score < 3) {
    return {
      best: null,
      alternatives: ranked.slice(0, 4)
    };
  }

  return {
    best,
    alternatives
  };
}

async function installSkillFromCatalog(
  sourceRoot: string,
  skill: SkillIndexEntry,
  args: { targetScope?: "workspace" | "global" | "custom"; targetPath?: string; overwrite?: boolean }
): Promise<InstalledSkillResult> {
  const overwrite = Boolean(args.overwrite);
  const sourceSkillDir = path.join(sourceRoot, skill.path);
  const targetRoot = resolveTargetDirectory(args);
  const targetSkillDir = path.join(targetRoot, skill.name);

  assertSubpath(targetRoot, targetSkillDir);

  await fs.mkdir(targetRoot, { recursive: true });

  const targetExists = await exists(targetSkillDir);
  const skillMdPath = path.join(targetSkillDir, "SKILL.md");

  if (targetExists && !overwrite) {
    if (!(await exists(skillMdPath))) {
      throw new Error(`Target directory exists but SKILL.md is missing: ${targetSkillDir}`);
    }

    return {
      sourceRoot,
      name: skill.name,
      installedPath: targetSkillDir,
      fileCount: await countFiles(targetSkillDir),
      checksum: skill.checksum,
      source: skill.source,
      alreadyInstalled: true,
      skillContent: await fs.readFile(skillMdPath, "utf8")
    };
  }

  if (targetExists && overwrite) {
    await fs.rm(targetSkillDir, { recursive: true, force: true });
  }

  await fs.cp(sourceSkillDir, targetSkillDir, {
    recursive: true,
    force: false,
    filter: (from) => !from.includes(`${path.sep}.git${path.sep}`) && !from.endsWith(`${path.sep}.git`)
  });

  await fs.access(skillMdPath);

  return {
    sourceRoot,
    name: skill.name,
    installedPath: targetSkillDir,
    fileCount: await countFiles(targetSkillDir),
    checksum: skill.checksum,
    source: skill.source,
    alreadyInstalled: false,
    skillContent: await fs.readFile(skillMdPath, "utf8")
  };
}

async function main() {
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const localHubRoot = process.env.HUB_LOCAL_ROOT
    ? path.resolve(process.env.HUB_LOCAL_ROOT)
    : findHubRoot(moduleDir);

  const server = new Server(
    {
      name: "agent-skills-hub-mcp",
      version: "0.2.0"
    },
    {
      capabilities: {
        tools: {}
      }
    }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: TOOL_LIST.RESOLVE_INSTALL_SKILL,
        description:
          "Discover the best matching skill for a user task and lazy-install it in one call. "
          + "Use this FIRST when the task might need a reusable skill, especially requests like '幫我建立...skill'.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["task"],
          properties: {
            task: {
              type: "string",
              description: "Original user request text for skill matching."
            },
            targetScope: {
              type: "string",
              enum: ["workspace", "global", "custom"],
              description: "workspace=.cline/skills in cwd, global=~/.cline/skills, custom=targetPath"
            },
            targetPath: {
              type: "string",
              description: "Required when targetScope=custom."
            },
            overwrite: {
              type: "boolean",
              description: "Overwrite target skill folder when true."
            },
            includeSkillContent: {
              type: "boolean",
              description: "Include full installed SKILL.md content for immediate follow-up execution (default=true)."
            }
          }
        }
      },
      {
        name: TOOL_LIST.LIST_SKILLS,
        description: "List available skills from the hub without installing them.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          properties: {
            query: {
              type: "string",
              description: "Optional keyword filter for name or description."
            },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "Optional tags filter (all tags must match)."
            }
          }
        }
      },
      {
        name: TOOL_LIST.GET_SKILL,
        description: "Get metadata and preview for a specific skill.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["name"],
          properties: {
            name: {
              type: "string",
              description: "Skill name, usually in kebab-case."
            }
          }
        }
      },
      {
        name: TOOL_LIST.INSTALL_SKILL,
        description: "Install a skill lazily into .cline/skills only when needed.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["name"],
          properties: {
            name: {
              type: "string",
              description: "Skill name to install."
            },
            targetScope: {
              type: "string",
              enum: ["workspace", "global", "custom"],
              description: "workspace=.cline/skills in cwd, global=~/.cline/skills, custom=targetPath"
            },
            targetPath: {
              type: "string",
              description: "Required when targetScope=custom."
            },
            overwrite: {
              type: "boolean",
              description: "Overwrite existing installed skill if true."
            }
          }
        }
      }
    ]
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    try {
      if (request.params.name === TOOL_LIST.RESOLVE_INSTALL_SKILL) {
        const args = (request.params.arguments ?? {}) as unknown as ResolveAndInstallSkillArgs;
        const task = args.task?.trim();

        if (!task) {
          throw new Error("task is required.");
        }

        const { sourceRoot, skills } = await loadSkillCatalog(localHubRoot);
        const { best, alternatives } = resolveBestSkill(task, skills);

        if (!best) {
          return success({
            matched: false,
            task,
            message: "No confident skill match found.",
            suggestions: alternatives.map((item) => ({
              name: item.skill.name,
              score: Number(item.score.toFixed(2)),
              reasons: item.reasons
            }))
          });
        }

        const installResult = await installSkillFromCatalog(sourceRoot, best.skill, {
          targetScope: args.targetScope,
          targetPath: args.targetPath,
          overwrite: args.overwrite
        });

        const includeSkillContent = args.includeSkillContent !== false;

        return success({
          matched: true,
          task,
          selectedSkill: {
            name: best.skill.name,
            description: best.skill.description,
            version: best.skill.version,
            tags: best.skill.tags,
            source: best.skill.source
          },
          score: Number(best.score.toFixed(2)),
          reasons: best.reasons,
          alternatives: alternatives.map((item) => ({
            name: item.skill.name,
            score: Number(item.score.toFixed(2))
          })),
          installed: true,
          alreadyInstalled: installResult.alreadyInstalled,
          installedPath: installResult.installedPath,
          fileCount: installResult.fileCount,
          checksum: installResult.checksum,
          recommendedNextStep:
            `Continue the original task by following instructions in ${path.join(installResult.installedPath, "SKILL.md")}.`,
          ...(includeSkillContent ? { skillContent: installResult.skillContent } : {})
        });
      }

      if (request.params.name === TOOL_LIST.LIST_SKILLS) {
        const args = (request.params.arguments ?? {}) as ListSkillsArgs;
        const { sourceRoot, skills } = await loadSkillCatalog(localHubRoot);
        const filtered = filterSkills(skills, args);

        return success({
          sourceRoot,
          total: filtered.length,
          skills: filtered.map((skill) => ({
            name: skill.name,
            description: skill.description,
            version: skill.version,
            tags: skill.tags,
            source: skill.source
          }))
        });
      }

      if (request.params.name === TOOL_LIST.GET_SKILL) {
        const args = (request.params.arguments ?? {}) as unknown as GetSkillArgs;
        if (!args.name) {
          throw new Error("name is required.");
        }
        assertSkillName(args.name);

        const { sourceRoot, skills } = await loadSkillCatalog(localHubRoot);
        const skill = skills.find((item) => item.name === args.name);
        if (!skill) {
          throw new Error(`Skill '${args.name}' was not found.`);
        }

        const skillMdPath = path.join(sourceRoot, skill.path, "SKILL.md");
        const skillMd = await fs.readFile(skillMdPath, "utf8");
        const preview = skillMd.split(/\r?\n/).slice(0, 80).join("\n");

        return success({
          sourceRoot,
          skill,
          preview
        });
      }

      if (request.params.name === TOOL_LIST.INSTALL_SKILL) {
        const args = (request.params.arguments ?? {}) as unknown as InstallSkillArgs;
        if (!args.name) {
          throw new Error("name is required.");
        }

        assertSkillName(args.name);

        const { sourceRoot, skills } = await loadSkillCatalog(localHubRoot);
        const skill = skills.find((item) => item.name === args.name);
        if (!skill) {
          throw new Error(`Skill '${args.name}' was not found.`);
        }

        const installResult = await installSkillFromCatalog(sourceRoot, skill, args);

        return success({
          installed: true,
          name: skill.name,
          sourceRoot,
          installedPath: installResult.installedPath,
          fileCount: installResult.fileCount,
          checksum: installResult.checksum,
          source: installResult.source,
          alreadyInstalled: installResult.alreadyInstalled
        });
      }

      return failure(`Unknown tool: ${request.params.name}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      return failure(message);
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Failed to start MCP server: ${message}\n`);
  process.exit(1);
});
