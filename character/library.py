"""Resolve reusable mathematics characters and their motion drivers.

The resolver is intentionally deterministic. It only chooses an existing
registry entry or a parametric math-actor design. It does not generate media.
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
REGISTRY = Path(__file__).with_name("registry.json")


def load_registry(path: Path = REGISTRY) -> dict:
    registry = json.loads(path.read_text(encoding="utf-8"))
    repository = path.resolve().parents[1]
    for family in registry.get("families", []):
        relative = family.get("charactersFile")
        if not relative:
            continue
        profiles = (repository / relative).resolve()
        if not profiles.is_relative_to(repository):
            raise ValueError(f"Character profile path escapes repository: {relative}")
        data = json.loads(profiles.read_text(encoding="utf-8-sig"))
        if data.get("familyId") != family.get("id") or not isinstance(data.get("characters"), list):
            raise ValueError(f"Invalid character profile file: {relative}")
        family["characters"] = data["characters"]
    return registry


def _text(topic: str = "", person: str | None = None) -> str:
    return " ".join(value for value in (topic, person or "") if value).casefold()


def _find_named(text: str, registry: dict, *, topic: bool = False) -> dict | None:
    for family in registry.get("families", []):
        for record in family.get("characters", []):
            if topic and record.get("topicMatch") is False:
                continue
            aliases = [record.get("id", ""), record.get("name", ""), *record.get("aliases", [])]
            if any(alias and alias.casefold() in text for alias in aliases):
                return {"family": family, "record": record}
    return None


def _runtime_for(family: dict, driver: dict) -> list[str]:
    """Return only the assets needed by this character and selected motion."""
    runtime = list(family.get("runtime", []))
    for path in driver.get("runtime", []):
        if path not in runtime:
            runtime.append(path)
    return runtime


def _find_preset(text: str, family: dict) -> dict | None:
    for preset in family.get("presets", []):
        aliases = [preset.get("id", ""), preset.get("label", ""), *preset.get("aliases", [])]
        if any(alias and alias.casefold() in text for alias in aliases):
            return preset
    return None


def _find_element(text: str, family: dict) -> dict | None:
    rules = family.get("elementRules", [])
    ranked = []
    for rule in rules:
        matches = [keyword for keyword in rule.get("keywords", []) if keyword.casefold() in text]
        if matches:
            specificity = sum(len(keyword) for keyword in matches)
            ranked.append((len(matches), specificity, rule))
    return max(ranked, key=lambda item: (item[0], item[1]))[2] if ranked else None


def _preset(family: dict, preset_id: str) -> dict:
    for preset in family.get("presets", []):
        if preset.get("id") == preset_id:
            return preset
    raise ValueError(f"Unknown math-actor preset: {preset_id}")


def resolve(topic: str = "", person: str | None = None, motion: str = "present",
            *, registry: dict | None = None) -> dict:
    registry = registry or load_registry()
    text = _text(topic, person)
    # An explicit person field wins. Topic matching still recognizes a named
    # mathematician when the caller did not split the brief into fields.
    named = _find_named((person or "").casefold(), registry) if person else None
    if named is None:
        named = _find_named((topic or "").casefold(), registry, topic=True)
    math_family = next((item for item in registry["families"] if item["id"] == registry["defaultFamily"]), None)
    if math_family is None:
        raise ValueError("Character registry has no default math-actor family")

    if named:
        family = named["family"]
        record = named["record"]
        result = {
            "strategy": "reuse",
            "reuseType": "named-math-character",
            "characterId": record.get("characterId", f"{family.get('id')}:{record.get('id')}"),
            "family": family.get("id"),
            "source": family.get("source"),
            "factory": family.get("factory"),
            "design": record.get("design", {}),
            "element": record.get("element") or next(iter(record.get("mathematicalElements", [])), None),
            "person": record.get("name"),
            "note": record.get("note"),
        }
        for key in ("portraitIndex", "portraitType", "kind", "mathematicalElements",
                    "distributionStatus"):
            if key in record:
                result[key] = record[key]
    else:
        preset_match = _find_preset(text, math_family)
        if preset_match:
            result = {
                "strategy": "reuse",
                "reuseType": "math-actor-preset",
                "characterId": f"math-actor:{preset_match['id']}",
                "family": math_family["id"],
                "source": math_family["source"],
                "factory": math_family.get("factory"),
                "person": person,
                "design": dict(preset_match.get("defaultDesign", {"preset": preset_match["id"]})),
                "element": next(iter(preset_match.get("elements", [])), "plain"),
                "matchedPreset": preset_match.get("label"),
            }
            driver = registry.get("drivers", {}).get(motion)
            if driver is None:
                raise ValueError(f"Unknown character motion driver: {motion}")
            result["motion"] = motion
            result["driver"] = driver
            result["runtime"] = _runtime_for(math_family, driver)
            result["recordRequired"] = "assets/characters.json"
            return result
        rule = _find_element(text, math_family)
        preset_id = rule.get("preset") if rule else math_family["presets"][0]["id"]
        preset = _preset(math_family, preset_id)
        design = dict(preset.get("defaultDesign", {"preset": preset_id}))
        if rule and rule.get("cloth"):
            design["cloth"] = rule["cloth"]
        result = {
            "strategy": "reuse" if rule else "generate",
            "reuseType": "math-element-preset" if rule else None,
            "characterId": f"math-actor:{preset_id}",
            "family": math_family["id"],
            "source": math_family["source"],
            "person": person,
            "design": design,
            "element": rule["id"] if rule else "plain",
            "matchedPreset": preset["label"],
            "recordRequired": "assets/characters.json",
        }

    driver = registry.get("drivers", {}).get(motion)
    if driver is None:
        raise ValueError(f"Unknown character motion driver: {motion}")
    result["motion"] = motion
    result["driver"] = driver
    selected_family = next((item for item in registry["families"] if item["id"] == result["family"]), None)
    if selected_family is None:
        raise ValueError(f"Unknown character family: {result['family']}")
    result.setdefault("factory", selected_family.get("factory"))
    if selected_family.get("style"):
        result["style"] = selected_family["style"]
    result["runtime"] = _runtime_for(selected_family, driver)
    record_path = selected_family.get("selection", {}).get("recordPerFilm")
    if record_path:
        result["recordRequired"] = record_path
    if result["family"] == math_family["id"]:
        result.setdefault("recordRequired", "assets/characters.json")
    return result


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Resolve a reusable ShuYu character and motion driver")
    parser.add_argument("--topic", default="")
    parser.add_argument("--person")
    parser.add_argument("--motion", choices=("rest", "present", "think", "insist", "greet", "walk", "dance", "tracked", "feet"), default="present")
    args = parser.parse_args(argv)
    print(json.dumps(resolve(args.topic, args.person, args.motion), ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
