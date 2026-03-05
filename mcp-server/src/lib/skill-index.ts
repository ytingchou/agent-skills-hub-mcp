import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

import { parseSkillFrontmatter } from "./frontmatter.js";

export interface SkillSource {
  type: string;
  repoUrl?: string;
  ref?: string;
  note?: string;
}

export interface SkillIndexEntry {
  name: string;
  description: string;
  path: string;
  version: string;
  tags: string[];
  source: SkillSource;
  checksum: string;
  fileCount: number;
}

export interface SkillIndexFile {
  generatedAt: string;
  skills: SkillIndexEntry[];
}

interface SkillMetadata {
  version?: string;
  tags?: string[];
  source?: SkillSource;
}

const DEFAULT_VERSION = "1.0.0";
const DEFAULT_SOURCE: SkillSource = { type: "local" };

async function exists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function readMetadata(skillDir: string): Promise<SkillMetadata> {
  const metadataPath = path.join(skillDir, "hub.json");
  if (!(await exists(metadataPath))) {
    return {};
  }

  const raw = await fs.readFile(metadataPath, "utf8");
  const parsed = JSON.parse(raw) as SkillMetadata;

  if (parsed.tags && !Array.isArray(parsed.tags)) {
    throw new Error(`Invalid tags array in ${metadataPath}`);
  }

  return parsed;
}

async function walkFiles(rootDir: string): Promise<string[]> {
  const queue: string[] = [rootDir];
  const files: string[] = [];

  while (queue.length > 0) {
    const current = queue.pop();
    if (!current) {
      continue;
    }

    const entries = await fs.readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === ".git") {
        continue;
      }

      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        queue.push(fullPath);
      } else if (entry.isFile()) {
        files.push(fullPath);
      }
    }
  }

  files.sort((a, b) => a.localeCompare(b));
  return files;
}

async function computeChecksum(skillDir: string): Promise<{ checksum: string; fileCount: number }> {
  const hasher = createHash("sha256");
  const files = await walkFiles(skillDir);

  for (const filePath of files) {
    const relativePath = path.relative(skillDir, filePath).replaceAll(path.sep, "/");
    const content = await fs.readFile(filePath);
    hasher.update(relativePath);
    hasher.update("\n");
    hasher.update(content);
    hasher.update("\n");
  }

  return {
    checksum: hasher.digest("hex"),
    fileCount: files.length
  };
}

export async function scanSkills(hubRoot: string): Promise<SkillIndexEntry[]> {
  const skillsRoot = path.join(hubRoot, "skills");
  const entries = await fs.readdir(skillsRoot, { withFileTypes: true });
  const skills: SkillIndexEntry[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }

    const skillDirName = entry.name;
    const skillDir = path.join(skillsRoot, skillDirName);
    const skillMdPath = path.join(skillDir, "SKILL.md");

    if (!(await exists(skillMdPath))) {
      continue;
    }

    const skillContent = await fs.readFile(skillMdPath, "utf8");
    const frontmatter = parseSkillFrontmatter(skillContent, skillMdPath);

    if (frontmatter.name !== skillDirName) {
      throw new Error(
        `Skill folder and frontmatter name mismatch: folder='${skillDirName}', name='${frontmatter.name}'`
      );
    }

    const metadata = await readMetadata(skillDir);
    const { checksum, fileCount } = await computeChecksum(skillDir);

    skills.push({
      name: frontmatter.name,
      description: frontmatter.description,
      path: `skills/${skillDirName}`,
      version: metadata.version ?? DEFAULT_VERSION,
      tags: Array.isArray(metadata.tags) ? metadata.tags.map((tag) => String(tag)) : [],
      source: metadata.source ?? DEFAULT_SOURCE,
      checksum,
      fileCount
    });
  }

  skills.sort((a, b) => a.name.localeCompare(b.name));
  return skills;
}

export async function writeSkillIndex(hubRoot: string, skills: SkillIndexEntry[]): Promise<string> {
  const registryDir = path.join(hubRoot, "registry");
  const outputPath = path.join(registryDir, "skills-index.json");

  await fs.mkdir(registryDir, { recursive: true });

  const data: SkillIndexFile = {
    generatedAt: new Date().toISOString(),
    skills
  };

  await fs.writeFile(outputPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  return outputPath;
}
