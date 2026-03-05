#!/usr/bin/env node
import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

function parseArgs(argv) {
  const args = {
    repo: "",
    ref: "main",
    skillPath: ".",
    skillName: "",
    outputRoot: "skills"
  };

  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      continue;
    }

    const [key, inlineValue] = token.split("=", 2);
    const value = inlineValue ?? argv[i + 1];

    switch (key) {
      case "--repo":
        args.repo = value;
        if (!inlineValue) i += 1;
        break;
      case "--ref":
        args.ref = value;
        if (!inlineValue) i += 1;
        break;
      case "--skill-path":
        args.skillPath = value;
        if (!inlineValue) i += 1;
        break;
      case "--skill-name":
        args.skillName = value;
        if (!inlineValue) i += 1;
        break;
      case "--output-root":
        args.outputRoot = value;
        if (!inlineValue) i += 1;
        break;
      default:
        break;
    }
  }

  return args;
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.repo || !args.skillName) {
    process.stderr.write(
      "Usage: node scripts/import-external-skill.mjs --repo <git-url> --skill-name <name> [--ref main] [--skill-path .]\n"
    );
    process.exit(1);
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "skill-import-"));
  const cloneDir = path.join(tempDir, "repo");

  try {
    await execFileAsync("git", ["clone", "--depth", "1", "--branch", args.ref, args.repo, cloneDir]);

    const sourceRoot = path.resolve(cloneDir, args.skillPath);
    const sourceSkillMd = path.join(sourceRoot, "SKILL.md");
    await fs.access(sourceSkillMd);

    const outputRoot = path.resolve(process.cwd(), args.outputRoot);
    const targetDir = path.join(outputRoot, args.skillName);

    await fs.mkdir(outputRoot, { recursive: true });
    await fs.rm(targetDir, { recursive: true, force: true });
    await fs.cp(sourceRoot, targetDir, {
      recursive: true,
      force: true,
      filter: (from) => !from.includes(`${path.sep}.git${path.sep}`) && !from.endsWith(`${path.sep}.git`)
    });

    process.stdout.write(`Imported skill '${args.skillName}' into ${targetDir}\n`);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Import failed: ${message}\n`);
  process.exit(1);
});
