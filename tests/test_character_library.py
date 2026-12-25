import sys
import json
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "character"))
import library


class CharacterLibraryTests(unittest.TestCase):
    def test_registry_has_reusable_math_family_and_drivers(self):
        registry = library.load_registry()
        family = next(item for item in registry["families"] if item["id"] == "math-actor")
        self.assertEqual(family["factory"], "ShuyuMathActor.create")
        self.assertEqual(family["driver"], "ShuyuActorMotion.driver")
        self.assertEqual(len(family["presets"]), 6)
        self.assertEqual(family["characters"], [])
        self.assertIn("dance", registry["drivers"])
        self.assertIn("tracked", registry["drivers"])

    def test_ink_ball_family_loads_twelve_profiles(self):
        registry = library.load_registry()
        family = next(item for item in registry["families"] if item["id"] == "ink-ball-ensemble")
        self.assertEqual(family["factory"], "ShuyuInkMathCharacter.create")
        self.assertEqual(len(family["characters"]), 12)
        self.assertEqual(sum(item["kind"] == "historical-person" for item in family["characters"]), 9)
        self.assertEqual(sum(item["kind"] == "concept-personification" for item in family["characters"]), 3)
        self.assertEqual({item["portraitIndex"] for item in family["characters"]}, set(range(12)))
        for profile in family["characters"]:
            with self.subTest(person=profile["name"]):
                resolved = library.resolve(person=profile["name"], registry=registry)
                expected_id = profile.get("characterId", f'{family["id"]}:{profile["id"]}')
                self.assertEqual(resolved["characterId"], expected_id)
                self.assertEqual(resolved["factory"], family["factory"])
                self.assertEqual(resolved["portraitIndex"], profile["portraitIndex"])

    def test_named_profile_selects_portrait_factory_and_motion_runtime(self):
        result = library.resolve(person="\u9ad8\u65af", motion="tracked")
        self.assertEqual(result["characterId"], "ink-ball-ensemble:gauss")
        self.assertEqual(result["factory"], "ShuyuInkMathCharacter.create")
        self.assertEqual(result["portraitIndex"], 0)
        self.assertEqual(result["style"], "line-art")
        self.assertEqual(result["driver"]["api"], "actor.landmarks")
        self.assertIn("assets/lib/ink-mathematician-cast.js", result["runtime"])
        self.assertIn("assets/lib/ink-mathematician-portraits.js", result["runtime"])
        self.assertIn("assets/lib/landmarks.js", result["runtime"])
        self.assertEqual(result["recordRequired"], "assets/characters.json")

    def test_ink_character_factory_wires_portraits_hands_and_foot_rig(self):
        result = subprocess.run(
            ["node", str(ROOT / "tests" / "ink_character_runtime.cjs")],
            cwd=ROOT, capture_output=True, text=True, encoding="utf-8"
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_concept_characters_require_explicit_selection(self):
        explicit = library.resolve(person="\u66f2\u9762")
        topic = library.resolve(topic="\u66f2\u9762\u4e0a\u7684\u5c40\u90e8\u5750\u6807")
        self.assertEqual(explicit["characterId"], "ink-ball-ensemble:surface")
        self.assertEqual(explicit["kind"], "concept-personification")
        self.assertEqual(topic["family"], "math-actor")

    def test_example_film_character_record_matches_schema_shape(self):
        example = json.loads((ROOT / "character" / "characters.example.json").read_text(encoding="utf-8"))
        self.assertEqual(example["schema"], "shuyu-film-characters/v1")
        self.assertEqual(len(example["characters"]), 1)
        character = example["characters"][0]
        self.assertTrue({"characterId", "family", "design", "driver"}.issubset(character))

    def test_topic_selects_related_math_element_and_driver(self):
        result = library.resolve("亏格与连续变形", motion="present")
        self.assertEqual(result["strategy"], "reuse")
        self.assertEqual(result["reuseType"], "math-element-preset")
        self.assertEqual(result["element"], "topology")
        self.assertEqual(result["design"]["preset"], "orbit")
        self.assertEqual(result["driver"]["api"], "actor.play")
        self.assertEqual(result["driver"]["clip"], "explain")

    def test_unknown_motion_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "Unknown character motion driver"):
            library.resolve("几何", motion="fly")

    def test_preset_alias_is_reused_without_regeneration(self):
        result = library.resolve("请使用方格先生", motion="think")
        self.assertEqual(result["strategy"], "reuse")
        self.assertEqual(result["reuseType"], "math-actor-preset")
        self.assertEqual(result["design"]["preset"], "grid")
        self.assertEqual(result["driver"]["clip"], "puzzle")


    def test_unregistered_historic_person_uses_topic_design_and_motion_runtime(self):
        result = library.resolve("\u9ece\u66fc\u66f2\u9762\u4e0e\u540c\u80da",
                                 person="\u9ece\u66fc", motion="tracked")
        self.assertEqual(result["strategy"], "reuse")
        self.assertEqual(result["reuseType"], "math-element-preset")
        self.assertEqual(result["person"], "\u9ece\u66fc")
        self.assertEqual(result["design"]["preset"], "orbit")
        self.assertIn("assets/lib/landmarks.js", result["runtime"])
        self.assertEqual(result["driver"]["api"], "actor.landmarks")
        self.assertEqual(result["recordRequired"], "assets/characters.json")

    def test_optional_motion_drivers_request_their_runtime(self):
        expected = {
            "dance": ["assets/lib/dance.js"],
            "tracked": ["assets/lib/landmarks.js"],
            "feet": ["assets/lib/landmarks.js", "assets/lib/math-feet.js"],
        }
        for motion, assets in expected.items():
            with self.subTest(motion=motion):
                result = library.resolve("topology", motion=motion)
                self.assertTrue(set(assets).issubset(result["runtime"]))
                self.assertEqual(result["recordRequired"], "assets/characters.json")


if __name__ == "__main__":
    unittest.main()
