import copy
import runpy
import tomllib
import unittest
from pathlib import Path

validator = runpy.run_path(Path(__file__).with_name("validate-cloudflare.py"))
validate_config = validator["validate_config"]


def config_for(worker):
    return tomllib.loads(Path("apps", worker, "wrangler.toml").read_text())


class CloudflareConfigTest(unittest.TestCase):
    def test_production_configs(self):
        for worker in ("dashboard", "billing", "captain", "dinein"):
            with self.subTest(worker=worker):
                config = config_for(worker)
                validate_config(worker, config)

    def test_rejects_nonmatching_or_noncustom_routes(self):
        for worker in ("dashboard", "billing", "captain", "dinein"):
            config = config_for(worker)
            route, = config["routes"]
            for routes in (
                [], [route, route], [{**route, "pattern": "other.outlett.in"}],
                [{**route, "custom_domain": False}], [{**route, "zone_name": "outlett.in"}],
            ):
                with self.subTest(worker=worker, routes=routes), self.assertRaises(ValueError):
                    validate_config(worker, {**config, "routes": routes})

        dashboard = config_for("dashboard")
        guest_route, = config_for("dinein")["routes"]
        with self.assertRaises(ValueError):
            validate_config("dashboard", {**dashboard, "routes": [*dashboard["routes"], guest_route]})

    def test_rejects_unsafe_configuration(self):
        original = config_for("dashboard")
        for key, value in (
            ("name", "other-worker"), ("main", "index.js"),
            ("workers_dev", True), ("preview_urls", True),
        ):
            with self.subTest(key=key), self.assertRaises(ValueError):
                validate_config("dashboard", {**original, key: value})
        for key, value in (
            ("directory", "./other"), ("not_found_handling", "none"), ("run_worker_first", True),
        ):
            config = copy.deepcopy(original)
            config["assets"][key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                validate_config("dashboard", config)


if __name__ == "__main__":
    unittest.main()
