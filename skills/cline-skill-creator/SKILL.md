---
name: cline-skill-creator
description: Create and improve Cline skills end to end. Use when the user asks to build a new SKILL.md, refine an existing skill, scaffold skill folders/scripts, validate skill metadata, or improve trigger descriptions so Cline activates the right skill at the right time.
---

# Cline Skill Creator

Build Cline-compatible skills with repeatable structure, clear triggering, and lightweight validation.

## Workflow

1. Capture intent before writing files.
2. Scaffold the skill folder and `SKILL.md`.
3. Write concise, trigger-focused frontmatter.
4. Add only the resources the skill actually needs.
5. Validate and iterate with realistic prompts.

## 1) Capture Intent

Gather the minimum needed input:

- What job should the skill perform?
- What user phrases should trigger it?
- What output shape is expected?
- Which files are needed (`docs/`, `templates/`, `scripts/`)?

If intent is ambiguous, propose 2-3 concrete trigger examples and align on them before implementation.

## 2) Scaffold

Create the skill folder and template:

```bash
python scripts/init_skill.py <skill-name> --path <skills-root> --resources docs,scripts,templates
```

Use kebab-case for `<skill-name>`. Keep it short and specific.

## 3) Write SKILL.md

Ensure frontmatter includes exactly:

- `name`
- `description`

Write `description` as both:

- what the skill does
- when to use it (trigger contexts and common user phrasing)

Keep body instructions operational:

- clear step order
- concrete commands or snippets where useful
- links to detailed files in `docs/` for optional/advanced paths

## 4) Bundle Resources

Use `docs/` for long reference content that is not always needed.
Use `templates/` for boilerplate files the skill reuses.
Use `scripts/` for deterministic, repetitive operations.

Do not create extra process documentation like `README.md` unless user explicitly asks for it.

## 5) Validate

Run:

```bash
python scripts/quick_validate.py <path/to/skill-folder>
```

Validation checks:

- `SKILL.md` exists with YAML frontmatter
- `name` and `description` exist and are valid
- folder name matches `name`
- local markdown links point to existing files

Fix all errors, then rerun.

## 6) Iterate

Test with realistic user prompts:

- clear positive triggers (should activate)
- near-miss negatives (should not activate)

Adjust description when under-triggering or over-triggering appears.

## References

Use [references/cline-skills-spec.md](references/cline-skills-spec.md) for Cline-specific structure and storage rules.
