"""Emit byte counts for one build before and after wasm-opt."""
import json
import sys
from pathlib import Path

revision, source, optimized = sys.argv[1:]
raw_bytes = Path(source).stat().st_size
final_bytes = Path(optimized).stat().st_size
if not raw_bytes or not final_bytes:
    sys.exit("Cannot measure an empty WASM binary")
print(json.dumps({
    "unoptimized": {"revision": revision, "bytes": raw_bytes},
    "optimized": {"revision": revision, "bytes": final_bytes},
    "optimization_ratio": final_bytes / raw_bytes,
}, indent=2))
