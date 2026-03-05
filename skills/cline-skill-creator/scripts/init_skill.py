#!/usr/bin/env python3
"""Scaffold a Cline skill directory."""

from __future__ import annotations

import argparse
import re
from pathlib import Path


TEMPLATE = """---
name: {name}
description: TODO: Describe what this skill does and when Cline should use it.
---

# {title}

## Goal

Define the task this skill should complete.

## Workflow

1. Define input assumptions.
2. Execute the core steps.
3. Produce the expected output format.

## Notes

Add references to docs/scripts/templates only when needed.
"""


def to_title_case(skill_name: str) -> str:
    return " ".join(part.capitalize() for part in skill_name.split("-"))


def validate_name(skill_name: str) -> None:
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", skill_name):
        raise ValueError(
            "Skill name must be kebab-case with lowercase letters, digits, and hyphens."
        )
    if len(skill_name) > 64:
        raise ValueError("Skill name must be 64 characters or fewer.")


def create_skill(skill_name: str, base_path: Path, resources: list[str]) -> Path:
    validate_name(skill_name)
    skill_dir = (base_path / skill_name).resolve()
    if skill_dir.exists():
        raise FileExistsError(f"Target path already exists: {skill_dir}")

    skill_dir.mkdir(parents=True)
    skill_md = skill_dir / "SKILL.md"
    skill_md.write_text(TEMPLATE.format(name=skill_name, title=to_title_case(skill_name)))

    for resource in resources:
        (skill_dir / resource).mkdir(parents=True, exist_ok=True)

    return skill_dir


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Initialize a Cline skill skeleton.")
    parser.add_argument("skill_name", help="Skill name in kebab-case")
    parser.add_argument("--path", default=".", help="Directory where the skill folder is created")
    parser.add_argument(
        "--resources",
        default="docs,scripts,templates",
        help="Comma-separated resource folders to create",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    resources = [r.strip() for r in args.resources.split(",") if r.strip()]
    try:
        skill_dir = create_skill(args.skill_name, Path(args.path), resources)
    except Exception as exc:
        print(f"Error: {exc}")
        return 1

    print(f"Created skill: {skill_dir}")
    print("Next steps:")
    print(f"1. Edit {skill_dir / 'SKILL.md'}")
    print(f"2. Run: python scripts/quick_validate.py {skill_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
