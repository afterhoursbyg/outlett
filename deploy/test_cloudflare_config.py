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
    def test_production_configs_and_route_order(self):
        for worker in ("dashboard", "billing", "captain"):
            with self.subTest(worker=worker):
                config = config_for(worker)
                validate_config(worker, config)
                config["routes"].reverse()
                validate_config(worker, config)

    def test_rejects_nonmatching_or_noncustom_routes(self):
        config = config_for("dashboard")
        first, second = config["routes"]
        unexpected = {**second, "pattern": "other.outlett.in"}
        for routes in (
            [first], [first, first], [first, second, second], [first, unexpected],
            [first, {**second, "custom_domain": False}], [first, {**second, "zone_name": "outlett.in"}],
        ):
            with self.subTest(routes=routes), self.assertRaises(ValueError):
                validate_config("dashboard", {**config, "routes": routes})
        for worker in ("billing", "captain"):
            config = config_for(worker)
            with self.subTest(worker=worker), self.assertRaises(ValueError):
                validate_config(worker, {**config, "routes": [*config["routes"], second]})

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
