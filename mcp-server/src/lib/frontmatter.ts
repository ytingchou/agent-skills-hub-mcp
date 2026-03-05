import { parse as parseYaml } from "yaml";

export interface SkillFrontmatter {
  name: string;
  description: string;
}

const FRONTMATTER_PATTERN = /^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?/;

export function parseSkillFrontmatter(content: string, skillPath: string): SkillFrontmatter {
  const normalized = content.replace(/^\uFEFF/, "");
  const match = normalized.match(FRONTMATTER_PATTERN);

  if (!match) {
    throw new Error(`Missing YAML frontmatter in ${skillPath}`);
  }

  const doc = parseYaml(match[1]);

  if (!doc || typeof doc !== "object") {
    throw new Error(`Invalid YAML frontmatter in ${skillPath}`);
  }

  const name = (doc as Record<string, unknown>).name;
  const description = (doc as Record<string, unknown>).description;

  if (typeof name !== "string" || name.trim().length === 0) {
    throw new Error(`Frontmatter 'name' is required in ${skillPath}`);
  }

  if (typeof description !== "string" || description.trim().length === 0) {
    throw new Error(`Frontmatter 'description' is required in ${skillPath}`);
  }

  return {
    name: name.trim(),
    description: description.trim()
  };
}
