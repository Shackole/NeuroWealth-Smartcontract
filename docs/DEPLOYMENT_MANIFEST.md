# Deployment manifest

For staging triage, [compare two runs](#compare-two-runs).

A deployment manifest is a JSON object containing the fields below.

| Field | Requirement |
| --- | --- |
| `environment` | `staging` or `production`, matching the intended promotion target |
| `network` | `testnet` for staging or `mainnet` for production |
| `contract_id` | Stellar contract StrKey with a valid checksum |
| `wasm_sha256` | Lowercase, 64-character SHA-256 digest of the deployed WASM |

CI checks the [staging](fixtures/deployment/staging.json) and
[production](fixtures/deployment/production.json) fixtures. Both contain
illustrative IDs and digests. To validate release metadata against the WASM
file used for deployment, run the following command.

```sh
bash scripts/verify-deployment.sh --manifest deployment.json \
  --environment production --wasm neurowealth_vault.wasm
```

The staging deployment validates its generated manifest before publishing the
contract configuration used by the frontend and agent. Both files are retained
in the `staging-contracts` workflow artifact.

## Compare two runs

Start with the same environment and network. The manifest identifies the
vault contract and its WASM. The [validator](../scripts/verify-deployment-manifest.py)
does not require component revisions, run IDs or build times. The example
adds illustrative metadata to two sanitized copies of the staging fixture.
Run from the repository root with Python 3. It writes no files.

```sh
python3 - <<'PY'
import json
from pathlib import Path

base = json.loads(Path("docs/fixtures/deployment/staging.json").read_text())
before = dict(base, run_id=41, agent_revision="a123456", frontend_revision="b123456")
after = dict(base, run_id=42, agent_revision="c123456", frontend_revision="b123456")

for field in ("environment", "network", "contract_id", "wasm_sha256",
              "agent_revision", "frontend_revision"):
    if field not in before or field not in after:
        print(field, "unknown")
    elif before[field] == after[field]:
        print(field, "unchanged")
    else:
        print(field, before[field], "->", after[field])
print("Build metadata:", before.get("run_id"), "->", after.get("run_id"))
PY
```

Expect `agent_revision a123456 -> c123456` and `frontend_revision unchanged`.
The contract ID and WASM digest also match. Inspect the agent revision
range first. The run ID change from 41 to 42 only identifies the builds.
Keep run IDs and build timestamps for tracing artifacts.

For real runs, replace the two assignments with
`before = json.loads(Path("before.json").read_text())` and
`after = json.loads(Path("after.json").read_text())` using sanitized local
copies. Validate each first. A missing required field invalidates the
comparison. Stop if the targets differ. An absent optional revision on
either side means unknown, even when both omit it. Recover it from the
corresponding build records before ruling out a component. A matching WASM
digest alone says nothing about agent or frontend revisions.
