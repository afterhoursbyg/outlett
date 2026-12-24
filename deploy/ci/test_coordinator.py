import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]


class CoordinatorTest(unittest.TestCase):
    def test_pinned_release_rejects_a_different_main_before_host_access(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            ssh = root / "ssh"
            ssh.write_text("#!/bin/sh\ntouch \"$CONTACTED_HOST\"\nexit 1\n")
            ssh.chmod(0o755)
            sha = "a" * 40
            env = dict(os.environ, PATH=f"{root}:{os.environ['PATH']}", GITHUB_REF="refs/heads/main",
                       GITHUB_SHA=sha, GITHUB_RUN_ATTEMPT="1", RELEASE_MODE="manual",
                       APPROVED_SHA="b" * 40, APPROVED_DIGEST="sha256:" + "c" * 64, APPROVAL_NONCE="d" * 32,
                       DEPLOY_HOST="example.invalid", DEPLOY_KEY="fixture", DEPLOY_KNOWN_HOSTS="fixture",
                       CONTACTED_HOST=str(root / "contacted"))
            result = subprocess.run(["/bin/bash", str(ROOT / "deploy/ci/production.sh")],
                                    env=env, capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse((root / "contacted").exists())

    def test_partial_worker_publish_retries_only_pending_worker(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            sha = "a" * 40
            version = "12345678-1234-1234-1234-123456789abc"
            for worker in ("dashboard", "billing", "captain", "dinein"):
                (root / worker).write_text(f"verified {sha} {version}\n")
            mocks = {
                "gh": 'echo "$GITHUB_SHA"',
                "node": 'echo "apps="',
                "python3": "exit 0",
                "bash": "exit 0",
                "curl": '''
                    case "$*" in
                        *'/deployments'*) printf '{"success":true,"result":{"deployments":[{"versions":[{"version_id":"%s","percentage":100}]}]}}' "$VERSION" ;;
                        *'/versions/'*) printf '{"success":true,"result":{"annotations":{"workers/tag":"%s"}}}' "$GITHUB_SHA" ;;
                        *) for app in dashboard billing captain dinein; do
                            if [[ "$*" == *"/outlett-$app" ]]; then printf '{"success":true,"result":{"name":"outlett-%s"}}' "$app"; fi
                        done ;;
                    esac
                ''',
                "ssh": '''
                    read -r command app sha version <<< "${!#}"
                    case "$command" in
                        state) printf '%s sha256:%064d\n' "$GITHUB_SHA" 0 ;;
                        worker-state) cat "$MOCK_DIR/$app" ;;
                        worker-pending|worker-verified) printf '%s %s %s\n' "${command#worker-}" "$sha" "$version" > "$MOCK_DIR/$app" ;;
                        *) exit 1 ;;
                    esac
                ''',
                "pnpm": '''
                    if [[ "$*" == *'wrangler deploy'* ]]; then
                        if [[ "$*" == *'/billing/'* ]]; then app=billing; else app=captain; fi
                        echo "$app" >> "$MOCK_DIR/deployments"
                        [[ "$app" != captain || "${FAIL_CAPTAIN:-}" != true ]]
                    fi
                ''',
            }
            for name, content in mocks.items():
                path = root / name
                path.write_text("#!/bin/bash\nset -euo pipefail\n" + content)
                path.chmod(0o755)
            for worker in ("billing", "captain"):
                (root / worker).write_text(f"pending {sha} -\n")
            env = dict(os.environ, PATH=f"{root}:{os.environ['PATH']}", MOCK_DIR=str(root), VERSION=version,
                       GITHUB_SHA=sha, GITHUB_REF="refs/heads/main", GITHUB_REPOSITORY="example/outlett",
                       RELEASE_MODE="auto", AUTO_DEPLOY_API="false", DEPLOY_KEY="fixture",
                       DEPLOY_KNOWN_HOSTS="fixture", DEPLOY_HOST="example.invalid", CLOUDFLARE_API_TOKEN="fixture",
                       CLOUDFLARE_ACCOUNT_ID="fixture", DINEIN_DOMAIN_READY="false",
                       VITE_API_URL="https://example.invalid", GITHUB_STEP_SUMMARY=str(root / "summary"))
            command = ["/bin/bash", str(ROOT / "deploy/ci/production.sh")]
            first = subprocess.run(command, env=env | {"FAIL_CAPTAIN": "true"}, capture_output=True, text=True)
            self.assertNotEqual(first.returncode, 0)
            self.assertTrue((root / "billing").read_text().startswith("verified "))
            self.assertTrue((root / "captain").read_text().startswith("pending "))
            retry = subprocess.run(command, env=env, capture_output=True, text=True)
            self.assertEqual(retry.returncode, 0, retry.stderr)
            self.assertEqual((root / "deployments").read_text().splitlines(), ["billing", "captain", "captain"])


if __name__ == "__main__":
    unittest.main()
