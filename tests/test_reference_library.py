import json
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import reference_library


class ReferenceLibraryTests(unittest.TestCase):
    def setUp(self):
        self.registry = reference_library.load_registry()

    def test_workspace_produced_material_is_never_benchmark_eligible(self):
        own = next(row for row in self.registry["sources"] if row["id"] == "workspace-produced")
        self.assertFalse(own["benchmarkEligible"])
        self.assertEqual(own["origin"], "workspace-produced")

    def test_user_study_clip_is_only_a_candidate_until_human_dimension_review(self):
        ref = next(row for row in self.registry["references"]
                   if row["id"] == "math-walk-s02e03-token")
        source = next(row for row in self.registry["sources"] if row["id"] == ref["sourceId"])
        self.assertTrue(source["benchmarkEligible"])
        self.assertFalse(reference_library.approved_for(ref, source, "visual"))
        output = reference_library.public_record(self.registry, ref["id"])
        self.assertFalse(output["qualityBenchmark"])
        self.assertEqual(output["reviewStatus"], "pending")

    def test_human_approval_is_scoped_to_named_dimensions(self):
        ref = next(row for row in self.registry["references"]
                   if row["id"] == "math-walk-s02e03-token")
        ref["qualityReview"] = {"status": "approved", "approvedDimensions": ["visual"],
                                "reviewer": "user", "reviewedAt": "2026-12-25",
                                "evidence": ["object identity and relation remain visible"],
                                "ratings": {"visual": 3}}
        self.assertEqual(reference_library.validate_registry(self.registry), self.registry)
        source = next(row for row in self.registry["sources"] if row["id"] == ref["sourceId"])
        self.assertTrue(reference_library.approved_for(ref, source, "visual"))
        self.assertFalse(reference_library.approved_for(ref, source, "explanation"))
        self.assertEqual(reference_library.public_record(self.registry, ref["id"])["qualityRatings"],
                         {"visual": 3})

    def test_workspace_output_cannot_be_approved_even_with_a_review_note(self):
        own = next(row for row in self.registry["sources"] if row["id"] == "workspace-produced")
        own["benchmarkEligible"] = True
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "registry.json"
            path.write_text(json.dumps(self.registry), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "cannot be a benchmark"):
                reference_library.load_registry(path)

    def test_approved_reference_requires_dimension_reviewer_date_and_evidence(self):
        ref = next(row for row in self.registry["references"]
                   if row["id"] == "math-walk-s02e03-token")
        ref["qualityReview"] = {"status": "approved", "approvedDimensions": ["visual"],
                                "reviewer": "user", "reviewedAt": "2026-12-25", "evidence": [],
                                "ratings": {"visual": 3}}
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "registry.json"
            path.write_text(json.dumps(self.registry), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Human evidence"):
                reference_library.load_registry(path)

    def test_approval_cannot_extend_beyond_the_segment_dimensions(self):
        ref = next(row for row in self.registry["references"]
                   if row["id"] == "math-walk-s02e03-token")
        ref["qualityReview"] = {"status": "approved", "approvedDimensions": ["sound"],
                                "reviewer": "user", "reviewedAt": "2026-12-25",
                                "evidence": ["音轨与画面同步回看"]}
        with self.assertRaisesRegex(ValueError, "outside its recorded dimensions"):
            reference_library.validate_registry(self.registry)

    def test_approved_dimension_requires_rubric_score_of_at_least_three(self):
        ref = next(row for row in self.registry["references"]
                   if row["id"] == "math-walk-s02e03-token")
        ref["qualityReview"] = {"status": "approved", "approvedDimensions": ["visual"],
                                "reviewer": "user", "reviewedAt": "2026-12-25",
                                "evidence": ["frame-by-frame review"], "ratings": {"visual": 2}}
        with self.assertRaisesRegex(ValueError, "score 3 or 4"):
            reference_library.validate_registry(self.registry)

    def test_approved_dimension_requires_a_rubric_rating(self):
        ref = next(row for row in self.registry["references"]
                   if row["id"] == "math-walk-s02e03-token")
        ref["qualityReview"] = {"status": "approved", "approvedDimensions": ["visual"],
                                "reviewer": "user", "reviewedAt": "2026-12-25",
                                "evidence": ["object identity and relation remain visible"]}
        with self.assertRaisesRegex(ValueError, "Rubric ratings are required"):
            reference_library.validate_registry(self.registry)

    def test_rubric_scores_must_be_in_range(self):
        ref = next(row for row in self.registry["references"]
                   if row["id"] == "math-walk-s02e03-token")
        ref["qualityReview"]["ratings"] = {"visual": 5}
        with self.assertRaisesRegex(ValueError, "integers from 1 to 4"):
            reference_library.validate_registry(self.registry)

    def test_rubric_scores_must_be_scoped_to_recorded_dimensions(self):
        ref = next(row for row in self.registry["references"]
                   if row["id"] == "math-walk-s02e03-token")
        ref["qualityReview"]["ratings"] = {"sound": 3}
        with self.assertRaisesRegex(ValueError, "rated outside its recorded dimensions"):
            reference_library.validate_registry(self.registry)


if __name__ == "__main__":
    unittest.main()
