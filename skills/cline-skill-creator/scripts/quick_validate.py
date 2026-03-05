#!/usr/bin/env python3
"""Validate a Cline skill directory."""

from __future__ import annotations

import argparse
import re
from pathlib import Path


FRONTMATTER_RE = re.compile(r"^---\n(.*?)\n---\n?", re.DOTALL)
NAME_RE = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
LINK_RE = re.compile(r"\[[^\]]+\]\(([^)]+)\)")


def parse_frontmatter(content: str) -> dict[str, str]:
    match = FRONTMATTER_RE.match(content)
    if not match:
        raise ValueError("Missing or invalid YAML frontmatter in SKILL.md")

    block = match.group(1)
    result: dict[str, str] = {}
    for line in block.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if ":" not in line:
            raise ValueError(f"Invalid frontmatter line: {line}")
        key, value = line.split(":", 1)
        result[key.strip()] = value.strip().strip("'").strip('"')
    return result


def validate_links(skill_md_path: Path, content: str) -> list[str]:
    errors: list[str] = []
    for match in LINK_RE.finditer(content):
        target = match.group(1).strip()
        if not target or target.startswith(("http://", "https://", "#", "mailto:")):
            continue
        if target.startswith("<") and target.endswith(">"):
            target = target[1:-1]
        resolved = (skill_md_path.parent / target).resolve()
        if not resolved.exists():
            errors.append(f"Broken local link: {target}")
    return errors


def validate_skill(skill_dir: Path) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []

    skill_md_path = skill_dir / "SKILL.md"
    if not skill_md_path.exists():
        return ["SKILL.md not found"], warnings

    content = skill_md_path.read_text(encoding="utf-8")
    try:
        frontmatter = parse_frontmatter(content)
    except ValueError as exc:
        errors.append(str(exc))
        return errors, warnings

    name = frontmatter.get("name", "")
    description = frontmatter.get("description", "")

    if not name:
        errors.append("Frontmatter is missing `name`.")
    elif not NAME_RE.fullmatch(name):
        errors.append("`name` must be kebab-case (lowercase letters, digits, hyphens).")
    elif len(name) > 64:
        errors.append("`name` must be 64 characters or fewer.")

    if skill_dir.name != name:
        errors.append(f"Folder name `{skill_dir.name}` does not match frontmatter name `{name}`.")

    if not description:
        errors.append("Frontmatter is missing `description`.")
    elif len(description) > 1024:
        errors.append("`description` should be 1024 characters or fewer.")

    body = FRONTMATTER_RE.sub("", content, count=1).strip()
    if not body:
        errors.append("SKILL.md body is empty.")

    lines = content.count("\n") + 1
    if lines > 500:
        warnings.append(f"SKILL.md has {lines} lines; consider splitting details into docs/.")

    errors.extend(validate_links(skill_md_path, content))
    return errors, warnings


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Quick validation for Cline skills.")
    parser.add_argument("skill_dir", help="Path to the skill directory")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    skill_dir = Path(args.skill_dir).resolve()
    errors, warnings = validate_skill(skill_dir)

    for warning in warnings:
        print(f"Warning: {warning}")

    if errors:
        for error in errors:
            print(f"Error: {error}")
        return 1

    print("Skill is valid.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
