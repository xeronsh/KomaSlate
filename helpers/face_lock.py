#!/usr/bin/env python3
"""Optional standalone InsightFace cosine similarity helper for character face-lock.

Zero runtime coupling with the Node server: invoked only when the user explicitly
enables face-lock verification and has insightface + onnxruntime + opencv installed.
"""

from __future__ import annotations

import argparse
import json
import sys


def compute_face_similarity(ref_path: str, candidate_path: str, threshold: float) -> dict[str, object]:
    try:
        import cv2  # type: ignore[import-not-found]
        import numpy as np  # type: ignore[import-not-found]
        from insightface.app import FaceAnalysis  # type: ignore[import-not-found]
    except ImportError as exc:
        return {
            "available": False,
            "matched": False,
            "similarity": 0.0,
            "threshold": threshold,
            "error": f"Optional dependency missing: {exc}",
        }

    app = FaceAnalysis(name="buffalo_l", providers=["CPUExecutionProvider"])
    app.prepare(ctx_id=-1, det_size=(640, 640))

    ref_img = cv2.imread(ref_path)
    cand_img = cv2.imread(candidate_path)
    if ref_img is None or cand_img is None:
        return {"available": True, "matched": False, "similarity": 0.0, "threshold": threshold, "error": "Unreadable image"}

    ref_faces = app.get(ref_img)
    cand_faces = app.get(cand_img)
    if not ref_faces or not cand_faces:
        return {"available": True, "matched": False, "similarity": 0.0, "threshold": threshold, "error": "No face detected"}

    e1 = ref_faces[0].normed_embedding
    e2 = cand_faces[0].normed_embedding
    similarity = float(np.dot(e1, e2) / (np.linalg.norm(e1) * np.linalg.norm(e2) + 1e-8))
    return {
        "available": True,
        "matched": similarity >= threshold,
        "similarity": round(similarity, 4),
        "threshold": threshold,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Compute InsightFace cosine similarity between two face images.")
    parser.add_argument("ref_image", help="Path to reference portrait image")
    parser.add_argument("candidate_image", help="Path to generated shot/candidate image")
    parser.add_argument("--threshold", type=float, default=0.45, help="Cosine similarity match threshold")
    args = parser.parse_args()

    result = compute_face_similarity(args.ref_image, args.candidate_image, args.threshold)
    print(json.dumps(result, ensure_ascii=False))
    return 0 if result.get("available") else 2


if __name__ == "__main__":
    sys.exit(main())
