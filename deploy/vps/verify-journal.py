import hashlib
import json
from pathlib import Path
import re
import sys

root = Path(sys.argv[1])
if root.is_symlink() or not root.is_dir():
    sys.exit("Invalid migration inventory directory.")
inventory = []
for directory in sorted(root.iterdir()):
    migration = directory / "migration.sql"
    if (directory.is_symlink() or not directory.is_dir()
            or not re.fullmatch(r"[0-9]{14}_[A-Za-z0-9_]+", directory.name)
            or migration.is_symlink() or not migration.is_file()):
        sys.exit("Invalid migration entry in candidate.")
    with migration.open("rb") as sql:
        inventory.append((hashlib.file_digest(sql, "sha256").hexdigest(), directory.name))

journal = json.loads(Path(sys.argv[2]).read_text())
applied = journal["applied"]
if not inventory or not applied or len(applied) > len(inventory):
    sys.exit("Unexpected migration inventory length.")
for (applied_hash, applied_name), (expected_hash, expected_name) in zip(applied, inventory):
    if applied_hash != expected_hash or applied_name not in (None, expected_name):
        sys.exit("Migration journal does not match the candidate inventory.")
if not journal["runtime_ok"]:
    sys.exit("Runtime role or grants differ from the deployment contract.")
status = "current" if len(applied) == len(inventory) and all(name for _, name in applied) else "pending"
if sys.argv[3:] == ["--report"]:
    if any(not name for _, name in applied):
        sys.exit("The approval CLI requires named journal rows. Reconcile the legacy journal first.")
    pending = []
    for expected_hash, name in inventory[len(applied):]:
        sql = (root / name / "migration.sql").read_bytes()
        pending.append({"name": name, "sha256": expected_hash, "sql": sql.decode("utf-8")})
    print(json.dumps({
        "status": status,
        "applied": len(applied),
        "expected": len(inventory),
        "journal": hashlib.sha256(json.dumps(applied, separators=(",", ":")).encode()).hexdigest(),
        "pending": pending,
    }))
elif len(sys.argv) == 3:
    print(status)
else:
    sys.exit("Unsupported journal report mode.")
