"""Reference evidence and human-approved quality benchmark policy."""
from __future__ import annotations

from datetime import date
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ROOT / "docs" / "reference-registry.json"
DIMENSIONS = {"visual", "narrative", "explanation", "rhythm", "sound"}
WORKSPACE_PREFIXES = ("examples/", "films/", "character/", "brand/", "output/")


def load_registry(path: Path = REGISTRY) -> dict:
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    return validate_registry(data)


def validate_registry(data: dict) -> dict:
    if data.get("schema") != "shuyu-reference-library/v1":
        raise ValueError("Unsupported reference registry schema")
    sources = {item["id"]: item for item in data.get("sources", [])}
    references = data.get("references", [])
    if len(sources) != len(data.get("sources", [])):
        raise ValueError("Duplicate reference source id")
    for source in sources.values():
        origin = source.get("origin")
        eligible = source.get("benchmarkEligible") is True
        source_path = str(source.get("sourcePath", "")).replace("\\", "/")
        if origin == "workspace-produced" or source_path.startswith(WORKSPACE_PREFIXES):
            if eligible:
                raise ValueError(f"Workspace-produced source cannot be a benchmark: {source['id']}")
        if eligible and origin != "user-study-video":
            raise ValueError(f"Only registered user-study videos can enter the benchmark pool: {source['id']}")
    ids = [item.get("id") for item in references]
    if len(ids) != len(set(ids)):
        raise ValueError("Duplicate reference id")
    for ref in references:
        source = sources.get(ref.get("sourceId"))
        if source is None:
            raise ValueError(f"Unknown source for reference {ref.get('id')}")
        review = ref.get("qualityReview", {})
        status = review.get("status", "pending")
        approved = review.get("approvedDimensions", [])
        ratings = review.get("ratings", {})
        if status not in {"pending", "approved", "rejected"}:
            raise ValueError(f"Invalid quality review status for {ref.get('id')}")
        if not set(approved).issubset(DIMENSIONS):
            raise ValueError(f"Unknown approved quality dimension for {ref.get('id')}")
        if not set(approved).issubset(set(ref.get("qualityDimensions", []))):
            raise ValueError(f"A reference cannot be approved outside its recorded dimensions: {ref.get('id')}")
        if not isinstance(ratings, dict):
            raise ValueError(f"Rubric ratings must be an object for {ref.get('id')}")
        if not set(ratings).issubset(DIMENSIONS):
            raise ValueError(f"Unknown rubric rating dimension for {ref.get('id')}")
        if not set(ratings).issubset(set(ref.get("qualityDimensions", []))):
            raise ValueError(f"A reference cannot be rated outside its recorded dimensions: {ref.get('id')}")
        for dimension, score in ratings.items():
            if isinstance(score, bool) or not isinstance(score, int) or score not in {1, 2, 3, 4}:
                raise ValueError(f"Rubric ratings must be integers from 1 to 4 for {ref.get('id')}")
        if status == "approved":
            if (source.get("benchmarkEligible") is not True or not approved
                    or not review.get("reviewer") or not review.get("evidence")):
                raise ValueError(f"Human evidence is required to approve benchmark {ref.get('id')}")
            try:
                date.fromisoformat(review["reviewedAt"])
            except (KeyError, TypeError, ValueError) as exc:
                raise ValueError(f"A valid reviewedAt date is required for {ref.get('id')}") from exc
            missing = set(approved).difference(ratings)
            if missing:
                raise ValueError(f"Rubric ratings are required for approved dimensions of {ref.get('id')}")
            below_threshold = [dimension for dimension in approved if ratings[dimension] < 3]
            if below_threshold:
                raise ValueError(f"Approved dimensions must score 3 or 4 in the Rubric for {ref.get('id')}")
        elif approved:
            raise ValueError(f"Only approved references may list approved dimensions: {ref.get('id')}")
    return data


def by_id(registry: dict, reference_id: str) -> tuple[dict, dict]:
    source = next((item for item in registry["sources"] if item["id"] == reference_id), None)
    if source is not None:
        raise ValueError(f"Expected a clip reference id, received source id: {reference_id}")
    ref = next((item for item in registry["references"] if item["id"] == reference_id), None)
    if ref is None:
        raise ValueError(f"Unknown clip reference: {reference_id}")
    source = next(item for item in registry["sources"] if item["id"] == ref["sourceId"])
    return ref, source


def approved_for(ref: dict, source: dict, dimension: str) -> bool:
    review = ref.get("qualityReview", {})
    return (source.get("benchmarkEligible") is True
            and review.get("status") == "approved"
            and dimension in review.get("approvedDimensions", []))


def public_record(registry: dict, reference_id: str) -> dict:
    ref, source = by_id(registry, reference_id)
    review = ref.get("qualityReview", {})
    approved = [dimension for dimension in ref.get("qualityDimensions", [])
                if approved_for(ref, source, dimension)]
    return {
        "id": ref["id"], "sourceId": source["id"], "sourceTitle": source["title"],
        "origin": source["origin"], "time": ref["time"], "evidenceKind": ref["evidenceKind"],
        "scope": ref["scope"], "supports": ref["supports"],
        "doesNotEstablish": ref["doesNotEstablish"],
        "reviewStatus": review.get("status", "pending"),
        "approvedDimensions": approved,
        "qualityRatings": {dimension: review.get("ratings", {})[dimension] for dimension in approved},
        "qualityBenchmark": bool(approved),
        "benchmarkEligible": source.get("benchmarkEligible") is True,
    }
