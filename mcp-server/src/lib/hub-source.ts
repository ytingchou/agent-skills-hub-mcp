import { createHash } from "node:crypto";
import { existsSync, promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

async function exists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

function sanitizeGitError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return "unknown git error";
}

function getAuthHeader(pat: string): string {
  const basic = Buffer.from(`:${pat}`, "utf8").toString("base64");
  return `http.extraHeader=AUTHORIZATION: Basic ${basic}`;
}

async function runGit(args: string[], pat?: string): Promise<void> {
  const finalArgs = pat ? ["-c", getAuthHeader(pat), ...args] : args;
  await execFileAsync("git", finalArgs, {
    maxBuffer: 10 * 1024 * 1024
  });
}

function getCachePath(remoteUrl: string, cacheRoot?: string): string {
  const defaultRoot = path.join(os.homedir(), ".cache", "agent-skills-hub-mcp");
  const resolvedRoot = cacheRoot ? path.resolve(cacheRoot) : defaultRoot;
  const slug = createHash("sha1").update(remoteUrl).digest("hex").slice(0, 16);
  return path.join(resolvedRoot, slug);
}

async function ensureRemoteCache(
  remoteUrl: string,
  pat: string,
  ref: string,
  cacheRoot?: string
): Promise<string> {
  const repoDir = getCachePath(remoteUrl, cacheRoot);
  const gitDir = path.join(repoDir, ".git");

  await fs.mkdir(path.dirname(repoDir), { recursive: true });

  if (!(await exists(gitDir))) {
    await runGit(["clone", "--depth", "1", remoteUrl, repoDir], pat);
  }

  await runGit(["-C", repoDir, "fetch", "--depth", "1", "origin", ref], pat);
  await runGit(["-C", repoDir, "checkout", "-f", "FETCH_HEAD"]);

  return repoDir;
}

export function findHubRoot(startDir: string): string {
  let current = path.resolve(startDir);
  for (let i = 0; i < 8; i += 1) {
    const hasSkills = path.join(current, "skills");
    const hasMcpServer = path.join(current, "mcp-server");
    const hasPackage = path.join(current, "package.json");
    if (
      current !== path.parse(current).root &&
      existsSync(hasSkills) &&
      existsSync(hasMcpServer) &&
      existsSync(hasPackage)
    ) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }
  throw new Error("Cannot locate hub root. Set HUB_LOCAL_ROOT explicitly.");
}

export interface ResolvedHubSource {
  sourceRoot: string;
  mode: "local" | "azure-cache";
  ref: string;
}

export async function resolveHubSource(localHubRoot: string): Promise<ResolvedHubSource> {
  const remoteUrl = process.env.HUB_AZURE_REPO_URL?.trim();
  const ref = process.env.HUB_GIT_REF?.trim() || "main";

  if (!remoteUrl) {
    return {
      sourceRoot: localHubRoot,
      mode: "local",
      ref
    };
  }

  const pat = process.env.AZURE_DEVOPS_PAT?.trim();
  if (!pat) {
    throw new Error("HUB_AZURE_REPO_URL is set but AZURE_DEVOPS_PAT is missing.");
  }

  try {
    const sourceRoot = await ensureRemoteCache(remoteUrl, pat, ref, process.env.HUB_CACHE_DIR);
    return {
      sourceRoot,
      mode: "azure-cache",
      ref
    };
  } catch (error) {
    throw new Error(`Unable to sync Azure repo: ${sanitizeGitError(error)}`);
  }
}
