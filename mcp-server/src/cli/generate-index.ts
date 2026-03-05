import path from "node:path";

import { scanSkills, writeSkillIndex } from "../lib/skill-index.js";

async function main() {
  const hubRoot = process.env.HUB_LOCAL_ROOT
    ? path.resolve(process.env.HUB_LOCAL_ROOT)
    : path.resolve(process.cwd());

  const skills = await scanSkills(hubRoot);
  const output = await writeSkillIndex(hubRoot, skills);

  process.stdout.write(`Generated ${skills.length} skills at ${output}\n`);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Failed to generate index: ${message}\n`);
  process.exit(1);
});
