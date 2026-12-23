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
print("current" if len(applied) == len(inventory) and all(name for _, name in applied) else "pending")
