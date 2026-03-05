# Agent Skills Hub MCP

Private-hub MCP server for Cline skills discovery and lazy installation.

## What It Does

- Exposes `list_skills`, `get_skill`, and `install_skill` over MCP stdio.
- Lets Cline discover available skills before they are installed.
- Installs requested skills into `.cline/skills` only on demand.
- Supports Azure DevOps Git as remote hub source through PAT.

## Quick Start

```bash
npm install
npm run generate:index
npm run dev
```

## MCP Configuration (Cline)

Add to `~/.cline/data/settings/cline_mcp_settings.json`:

```json
{
  "mcpServers": {
    "agent-skills-hub": {
      "command": "node",
      "args": ["/ABS/PATH/agent-skills-hub-mcp/dist/mcp-server/src/index.js"],
      "env": {
        "HUB_LOCAL_ROOT": "/ABS/PATH/agent-skills-hub-mcp"
      },
      "alwaysAllow": ["resolve_and_install_skill", "list_skills", "get_skill", "install_skill"],
      "disabled": false
    }
  }
}
```

## Azure Lazy Fetch Mode

Set these env vars in MCP config:

- `HUB_AZURE_REPO_URL`: `https://dev.azure.com/<org>/<project>/_git/<repo>`
- `AZURE_DEVOPS_PAT`: PAT token with read access
- `HUB_GIT_REF` (optional): default `main`
- `HUB_CACHE_DIR` (optional): cache directory

When `HUB_AZURE_REPO_URL` is set, the MCP server fetches skills from Azure repo cache on tool calls.

## Tool Inputs

- `resolve_and_install_skill`: `{ task: string, targetScope?: "workspace"|"global"|"custom", targetPath?: string, overwrite?: boolean, includeSkillContent?: boolean }`
- `list_skills`: `{ query?: string, tags?: string[] }`
- `get_skill`: `{ name: string }`
- `install_skill`: `{ name: string, targetScope?: "workspace"|"global"|"custom", targetPath?: string, overwrite?: boolean }`

## Natural Prompt Flow (Auto Discovery + Lazy Fetch)

For prompts like:

- `幫我建立atomic commit的skill`

Cline can call `resolve_and_install_skill` first, which will:

1. Match the best skill from hub metadata (typically `cline-skill-creator` for skill-authoring tasks).
2. Lazy-install only that skill into `.cline/skills`.
3. Return installed `SKILL.md` content so Cline can continue in the same task without pre-installation.
