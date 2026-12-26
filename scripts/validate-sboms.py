"""Validate each inventory against the CycloneDX schema it declares."""
import json
from pathlib import Path
import re
import subprocess
import sys
import xml.etree.ElementTree as ET


def validate(path):
    fmt = path.suffix[1:]
    if fmt == "xml":
        root = ET.parse(path).getroot()
        version = root.tag.removeprefix("{http://cyclonedx.org/schema/bom/").removesuffix("}bom")
        components = root.findall("./{*}components/{*}component")
    elif fmt == "json":
        bom = json.loads(path.read_bytes())
        version = bom["specVersion"]
        components = bom["components"]
    else:
        raise ValueError("unsupported format")
    if not re.fullmatch(r"1\.[0-7]", version) or not components:
        raise ValueError("unsupported declaration or empty inventory")
    subprocess.run([
        "cyclonedx", "validate", "--input-file", str(path), "--input-format", fmt,
        "--input-version", "v" + version.replace(".", "_"), "--fail-on-errors",
    ], check=True)


if len(sys.argv) < 2:
    sys.exit("Expected at least one inventory")
for filename in sys.argv[1:]:
    try:
        validate(Path(filename))
    except (OSError, ValueError, TypeError, KeyError, ET.ParseError, subprocess.CalledProcessError):
        sys.exit(f"Invalid CycloneDX inventory: {filename}")
