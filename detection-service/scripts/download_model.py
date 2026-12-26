"""Idempotent setup script to download pinned Fortress-Base v1 ONNX artifacts."""

import argparse
from pathlib import Path
import sys

from huggingface_hub import hf_hub_download

REPO_ID = "gantrly/fortress-base"
PINNED_REVISION = "59942dbadfefcde7866aff4639c96ecc25d725f0"
REQUIRED_FILES = (
    "model.int8.onnx",
    "tokenizer.json",
    "fortress.json",
    "config.json",
)
DEFAULT_MODEL_DIR = Path(__file__).resolve().parent.parent / "models" / "fortress-base"


def download_fortress_model(
    target_dir: Path = DEFAULT_MODEL_DIR,
    *,
    force: bool = False,
) -> Path:
    """Download pinned Fortress-Base ONNX model files if not already present."""
    target_dir.mkdir(parents=True, exist_ok=True)
    revision_marker = target_dir / ".revision"
    current_rev = (
        revision_marker.read_text(encoding="utf-8").strip()
        if revision_marker.exists()
        else ""
    )

    if (
        not force
        and current_rev == PINNED_REVISION
        and all((target_dir / name).is_file() and (target_dir / name).stat().st_size > 0 for name in REQUIRED_FILES)
    ):
        print(f"Model already present at {target_dir} (revision {PINNED_REVISION}).")
        return target_dir

    print(f"Downloading {REPO_ID}@{PINNED_REVISION} to {target_dir}...")
    for filename in REQUIRED_FILES:
        hf_hub_download(
            repo_id=REPO_ID,
            filename=filename,
            revision=PINNED_REVISION,
            local_dir=str(target_dir),
        )

    revision_marker.write_text(PINNED_REVISION + "\n", encoding="utf-8")
    print(f"Download complete: {target_dir}")
    return target_dir


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Download pinned Fortress-Base v1 INT8 ONNX artifacts."
    )
    parser.add_argument(
        "--target-dir",
        type=Path,
        default=DEFAULT_MODEL_DIR,
        help="Local directory for downloaded model artifacts.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Re-download artifacts even if already present.",
    )
    args = parser.parse_args()
    download_fortress_model(args.target_dir, force=args.force)
    return 0


if __name__ == "__main__":
    sys.exit(main())
