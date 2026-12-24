"""Offline helpers for a single tracked performer. No detector or model download.

Points are (x, y, confidence) in source pixels, with COCO WholeBody ordering.
The caller selects one continuous take and corrects occlusions before export.
"""
import numpy as np


def decode_simcc(x, y, boxes):
    """Invert an RTMW 192x256 crop. Boxes are rows of left, top, width, height."""
    x, y, boxes = np.asarray(x), np.asarray(y), np.asarray(boxes, dtype=float)
    if (x.ndim != 3 or y.ndim != 3 or x.shape[:2] != y.shape[:2]
            or x.shape[-1] != 384 or y.shape[-1] != 512
            or boxes.shape != (len(x), 4) or not np.isfinite(boxes).all()
            or np.any(boxes[:, 2:] <= 0)):
        raise ValueError('Expected RTMW SimCC output and one positive crop per frame')
    left, top, width, height = boxes.T[:, :, None]
    return np.stack((left + x.argmax(-1) * width / 384,
                     top + y.argmax(-1) * height / 512,
                     np.minimum(x.max(-1), y.max(-1))), axis=-1)


def fill_joints(times, points, *, indices=None, confidence=.29, max_error=20):
    """Interpolate unreliable points between accepted samples, holding at the edges.

    Returns a new array of coordinates and a mask of accepted observations.
    The local median is a rejection test only, preserving sharp clean gestures.
    An entirely missing joint is left untouched with a false mask for manual repair.
    """
    times, points = np.asarray(times, dtype=float), np.asarray(points, dtype=float)
    if (points.ndim != 3 or points.shape[-1] != 3 or not len(points)
            or times.shape != (len(points),) or not np.all(np.diff(times) > 0)
            or not np.isfinite(times).all() or not np.isfinite([confidence, max_error]).all()
            or max_error <= 0):
        raise ValueError('Expected increasing times, (frame, joint, 3) and positive tolerance')
    xy = points[..., :2].copy()
    accepted = np.zeros(points.shape[:2], dtype=bool)
    selected = range(xy.shape[1]) if indices is None else indices
    for j in selected:
        raw = xy[:, j]
        padded = np.pad(raw, ((2, 2), (0, 0)), mode='edge')
        windows = np.lib.stride_tricks.sliding_window_view(padded, 5, axis=0)
        center = np.median(windows, axis=-1)
        good = ((points[:, j, 2] > confidence)
                & (np.linalg.norm(raw - center, axis=1) < max_error))
        accepted[:, j] = good
        if good.any():
            for axis in range(2):
                raw[:, axis] = np.interp(times, times[good], raw[good, axis])
    return xy, accepted


def plant_foot(times, ankle, knee, *, tolerance=1e-5, follow=.42):
    """Pin each stance to its median X, easing the correction through swing frames.

    Inputs are arrays of stage points in thigh lengths. Zero is the floor, negative
    heights are airborne. Call after removing camera motion and marking contacts.
    """
    times = np.asarray(times, dtype=float)
    foot, joint = np.array(ankle, dtype=float, copy=True), np.array(knee, dtype=float, copy=True)
    if (not times.size or times.ndim != 1 or foot.shape != (len(times), 2)
            or joint.shape != foot.shape or not np.all(np.diff(times) > 0)
            or not np.isfinite(times).all() or not np.isfinite(foot).all()
            or not np.isfinite(joint).all() or not 0 <= follow <= 1
            or not np.isfinite(tolerance) or tolerance < 0):
        raise ValueError('Invalid contacts, timestamps or follow weight')
    locked = np.flatnonzero(foot[:, 1] >= -tolerance)
    if locked.size:
        offset = np.zeros(len(times))
        for block in np.split(locked, np.flatnonzero(np.diff(locked) > 1) + 1):
            offset[block] = np.median(foot[block, 0]) - foot[block, 0]
        offset = np.interp(times, times[locked], offset[locked])
        foot[:, 0] += offset
        foot[locked, 1] = 0
        joint[:, 0] += follow * offset
    return foot, joint
