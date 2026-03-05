# Cline Skills Spec (Working Notes)

This file summarizes Cline skills behavior used by this skill.

## Skill File Layout

A skill is a directory containing `SKILL.md` and optional resource folders:

```
my-skill/
├── SKILL.md
├── docs/
├── templates/
└── scripts/
```

## Required Frontmatter

`SKILL.md` uses YAML frontmatter with:

- `name`
- `description`

`description` is the trigger signal Cline uses to decide when to activate the skill.

## Where Skills Can Live

- Project-local: `.cline/skills/`
- User-global: `~/.cline/skills/`

Project skills are preferred when repository-specific behavior is needed.

## Authoring Guidance

- Keep instructions action-oriented and concise.
- Put detailed references in `docs/`.
- Use `scripts/` for repeated deterministic actions.
- Keep descriptions explicit about usage contexts to reduce under-triggering.
