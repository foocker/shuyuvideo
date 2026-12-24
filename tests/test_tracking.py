from pathlib import Path
import sys
import unittest

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from motion.tracking import decode_simcc, fill_joints, plant_foot


class TrackingTests(unittest.TestCase):
    def test_simcc_to_source_pixels(self):
        x, y = np.zeros((2, 1, 384)), np.zeros((2, 1, 512))
        x[:, 0, 192], y[:, 0, 128] = .7, .8
        pose = decode_simcc(x, y, [[7, 4, 300, 400], [120, 50, 192, 256]])
        np.testing.assert_allclose(pose[:, 0], [[157, 104, .7], [216, 114, .7]])
        with self.assertRaises(ValueError):
            decode_simcc(x, y, [[0, 0, 192, 256]])

    def test_outliers_and_missing_joints(self):
        t = np.array([0, 1, 2, 4, 5, 6, 7])
        raw = np.zeros((len(t), 2, 3))
        raw[:, 0, 0] = t
        raw[:, 0, 2] = .8
        raw[2, 0, 0] = 300
        raw[4, 0, :] = [18, 0, .04]
        points, valid = fill_joints(t, raw)
        np.testing.assert_allclose(points[:, 0, 0], t)
        self.assertFalse(valid[:, 1].any())
        self.assertEqual(valid.sum(), 5)
        self.assertEqual(raw[2, 0, 0], 300)

    def test_floor_is_local_to_each_stance(self):
        ankle = np.array([[1, 0], [1.1, 0], [1.5, -.4], [2, 0], [2.1, 0]])
        foot, knee = plant_foot(range(5), ankle, ankle - [0, 1])
        np.testing.assert_allclose(foot[:, 0], [1.05, 1.05, 1.5, 2.05, 2.05])
        np.testing.assert_allclose(foot[:, 1], ankle[:, 1])
        self.assertAlmostEqual(knee[0, 0], 1.021)
        with self.assertRaises(ValueError):
            plant_foot([1] * 5, ankle, ankle)
