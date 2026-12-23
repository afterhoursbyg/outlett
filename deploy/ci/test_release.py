import os
import signal
from pathlib import Path
import subprocess
import tempfile
import time
import unittest

VPS = Path(__file__).resolve().parents[1] / "vps"
REVISION = "a" * 40
PREVIOUS = "b" * 40
TARGET = "sha256:" + "c" * 64
ACTIVE = "sha256:" + "d" * 64


class ReleaseTest(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.state = self.root / "state"
        for directory in ("state", "backup", "bin"):
            (self.root / directory).mkdir()
        (self.root / "meminfo").write_text("MemAvailable: 524288 kB\n")
        self.env = dict(os.environ, RELEASE_TEST=str(self.root), TARGET=TARGET, ACTIVE=ACTIVE,
                        REVISION=REVISION, PREVIOUS=PREVIOUS, PATH=f"{self.root}/bin:{os.environ['PATH']}")
        script = (VPS / "deploy-api.sh").read_text()
        script = script.replace("export PATH=/usr/sbin:/usr/bin:/sbin:/bin\n", "")
        for original, replacement in {
            "/opt/outlett": str(self.root),
            "/var/lib/outlett-release": str(self.state),
            "/var/lib/outlett-backup": str(self.root / "backup"),
            "/proc/meminfo": str(self.root / "meminfo"),
            "/usr/local/lib/outlett/": str(self.root / "bin") + "/",
        }.items():
            script = script.replace(original, replacement)
        (self.root / "deploy").write_text(script)
        (self.state / "request-1-1").write_text(f"manual {REVISION} {TARGET} {ACTIVE}\n")
        (self.state / "active").write_text(f"{PREVIOUS} {ACTIVE}\n")
        self.mock("sync", "exit 0")
        self.mock("mv", '[[ "$1" == -T ]] && shift; exec /bin/mv "$@"')
        self.mock("stat", "date +%s")
        self.mock("flock", "exit 0")
        self.mock("sleep", 'if [[ "$1" == 1 ]]; then /bin/sleep 1; fi')
        self.mock("df", "printf 'header\\nfs 99999999 0 99999999\\n'")
        self.mock("health.sh", '[[ ! -f "$RELEASE_TEST/unhealthy" ]]')
        self.mock("inspect-journal.sh", '''
            if [[ -e "$RELEASE_TEST/migrated" ]]; then echo current; else echo "${MIGRATION_STATUS:-current}"; fi
        ''')
        self.mock("systemctl", """
            echo backup >> "$RELEASE_TEST/effects"
            [[ "${BACKUP_FAIL:-}" != true ]] || exit 1
            printf '%s outlett-test.dump %064d\n' "$(date +%s)" 0 > "$RELEASE_TEST/backup/verified"
        """)
        self.mock("docker", '''
            case "$*" in
                'info --format '* ) echo "$RELEASE_TEST" ;;
                'manifest inspect '* ) printf '{"Descriptor":{"digest":"%s"}}\n' "$TARGET" ;;
                'image inspect '*release-protocol* ) echo 1 ;;
                'image inspect '*revision* ) echo "$REVISION" ;;
                'image inspect '* ) echo image-previous ;;
                'inspect '*Health.Status* ) echo healthy ;;
                'inspect '* ) echo image-previous ;;
                *'ps -q '* ) echo container ;;
                *'pg_database_size'* ) echo 1048576 ;;
                *'sh /outlett/migrate.sh'* )
                    echo migration >> "$RELEASE_TEST/effects"
                    if [[ "${BLOCK_MIGRATION:-}" == true ]]; then exec /bin/sleep 60; fi
                    [[ "${MIGRATE_FAIL:-}" != true ]] || exit 1
                    touch "$RELEASE_TEST/migrated" ;;
                *'up -d '* )
                    echo "${API_IMAGE_TAG}" >> "$RELEASE_TEST/effects"
                    if [[ "${FAIL_TARGET:-}" == true && "$API_IMAGE_TAG" == *"$TARGET" ]]; then
                        touch "$RELEASE_TEST/unhealthy"
                    else
                        rm -f "$RELEASE_TEST/unhealthy"
                    fi ;;
            esac
        ''')

    def mock(self, name, body):
        path = self.root / "bin" / name
        path.write_text("#!/bin/bash\nset -euo pipefail\n" + body + "\n")
        path.chmod(0o755)

    def run_release(self, **environment):
        return subprocess.run(["bash", str(self.root / "deploy"), "1-1"],
                              env=self.env | environment, capture_output=True, text=True)

    def approve(self):
        (self.state / f"approve-{REVISION}").write_text(f"{TARGET} compatible\n")
        (self.state / "restore-verified").touch()

    def test_no_migrations_does_not_back_up(self):
        result = self.run_release()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual((self.state / "active").read_text().strip(), f"{REVISION} {TARGET}")
        self.assertNotIn("backup", (self.root / "effects").read_text())
        self.assertFalse((self.state / "inflight").exists())

    def test_failed_health_rolls_back_without_schema_change(self):
        result = self.run_release(FAIL_TARGET="true")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.state / "result-1-1").read_text().strip(), "rolled-back")
        self.assertIn(ACTIVE, (self.root / "effects").read_text().splitlines()[-1])
        self.assertFalse((self.state / "inflight").exists())

    def test_host_job_finishes_after_request_channel_closes(self):
        (self.state / "request-1-1").unlink()
        dispatcher = (VPS / "dispatch.sh").read_text()
        dispatcher = dispatcher.replace("export PATH=/usr/sbin:/usr/bin:/sbin:/bin\n", "")
        dispatcher = dispatcher.replace("/var/lib/outlett-release", str(self.state))
        (self.root / "dispatch").write_text(dispatcher)
        self.mock("systemctl", '''
            [[ "$*" == 'start --no-block outlett-release@1-1.service' ]]
            nohup /bin/bash "$RELEASE_TEST/deploy" 1-1 </dev/null >/dev/null 2>&1 &
        ''')
        dispatched = subprocess.run(["bash", str(self.root / "dispatch")],
                                    input=f"manual 1-1 {REVISION} {TARGET} {ACTIVE}\n",
                                    env=self.env, capture_output=True, text=True)
        self.assertEqual(dispatched.returncode, 0, dispatched.stderr)
        result = self.state / "result-1-1"
        deadline = time.monotonic() + 10
        while not result.exists() and time.monotonic() < deadline:
            time.sleep(0.05)
        self.assertEqual(result.read_text().strip(), "success")
        self.assertFalse((self.state / "scheduled").exists())

    def test_same_journal_rollback_and_hold(self):
        (self.state / f"good-{TARGET.split(':')[1]}").write_text(f"{REVISION} {TARGET}\n")
        (self.state / "request-1-1").write_text(f"rollback {REVISION} {TARGET} {ACTIVE}\n")
        result = self.run_release()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual((self.state / "active").read_text().strip(), f"{REVISION} {TARGET}")
        self.assertTrue((self.state / "hold").exists())
        (self.state / "request-1-1").write_text(f"deploy {PREVIOUS} {ACTIVE} {TARGET}\n")
        result = self.run_release()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("on hold", result.stderr)

    def test_stale_digest_cannot_change_active_release(self):
        (self.state / "request-1-1").write_text(f"manual {REVISION} {TARGET} {TARGET}\n")
        result = self.run_release()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("stale expected digest", result.stderr)
        self.assertFalse((self.root / "effects").exists())

    def test_unapproved_pending_migration_never_loads_owner_credentials(self):
        result = self.run_release(MIGRATION_STATUS="pending")
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse((self.root / "effects").exists())

    def test_backup_failure_prevents_migration(self):
        self.approve()
        result = self.run_release(MIGRATION_STATUS="pending", BACKUP_FAIL="true")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.root / "effects").read_text().splitlines(), ["backup"])

    def test_failed_migration_blocks_next_release(self):
        self.approve()
        result = self.run_release(MIGRATION_STATUS="pending", MIGRATE_FAIL="true")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("migrating", (self.state / "inflight").read_text())
        self.assertEqual((self.root / "effects").read_text().splitlines(), ["backup", "migration"])
        self.assertNotEqual(self.run_release().returncode, 0)

    def test_killed_migration_keeps_durable_marker(self):
        self.approve()
        process = subprocess.Popen(["bash", str(self.root / "deploy"), "1-1"],
                                   env=self.env | {"MIGRATION_STATUS": "pending", "BLOCK_MIGRATION": "true"},
                                   start_new_session=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        effects = self.root / "effects"
        try:
            deadline = time.monotonic() + 10
            while time.monotonic() < deadline:
                if effects.exists() and "migration" in effects.read_text().splitlines():
                    break
                time.sleep(0.05)
            else:
                self.fail("Migration did not reach the interruption point.")
        finally:
            if process.poll() is None:
                os.killpg(process.pid, signal.SIGKILL)
            process.wait(timeout=5)
        self.assertIn("migrating", (self.state / "inflight").read_text())
        self.assertEqual(effects.read_text().splitlines(), ["backup", "migration"])
        self.assertNotEqual(self.run_release().returncode, 0)

    def test_failed_health_after_migration_keeps_inflight(self):
        self.approve()
        result = self.run_release(MIGRATION_STATUS="pending", FAIL_TARGET="true")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("switching-after-migration", (self.state / "inflight").read_text())
        self.assertNotIn(ACTIVE, (self.root / "effects").read_text())


class BackupTest(unittest.TestCase):
    def test_remote_mismatch_never_creates_receipt(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            commands = {
                "flock": "exit 0",
                "docker": """
                    case "$*" in
                        *pg_dump*) printf 'archive bytes' ;;
                        *pg_restore*) cat >/dev/null ;;
                    esac
                """,
                "aws": """
                    if [[ "$7" == s3://* ]]; then
                        printf '%s' "$REMOTE_BYTES"
                    else
                        cp "$7" "$BACKUP_DIR/test-upload"
                    fi
                """,
            }
            for name, body in commands.items():
                path = root / name
                path.write_text("#!/bin/bash\nset -euo pipefail\n" + body + "\n")
                path.chmod(0o755)
            backup = root / "backup"
            env = dict(os.environ, BACKUP_DIR=str(backup), PATH=f"{root}:{os.environ['PATH']}",
                       R2_ENDPOINT="https://example.r2.cloudflarestorage.com", R2_BUCKET="ci",
                       AWS_ACCESS_KEY_ID="test", AWS_SECRET_ACCESS_KEY="test", HEALTHCHECKS_URL="")
            script = VPS.parent / "backup" / "postgres-backup.sh"
            failed = subprocess.run(["bash", str(script)], env=env | {"REMOTE_BYTES": "bad"},
                                    capture_output=True, text=True)
            self.assertNotEqual(failed.returncode, 0)
            self.assertIn("checksum mismatch", failed.stderr)
            self.assertFalse((backup / "verified").exists())
            valid = subprocess.run(["bash", str(script)], env=env | {"REMOTE_BYTES": "archive bytes"},
                                   capture_output=True, text=True)
            self.assertEqual(valid.returncode, 0, valid.stdout + valid.stderr)
            _, archive, digest = (backup / "verified").read_text().split()
            self.assertEqual((backup / archive).read_text(), "archive bytes")
            self.assertEqual(len(digest), 64)


if __name__ == "__main__":
    unittest.main()
