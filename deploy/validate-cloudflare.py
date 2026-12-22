import sys
import tomllib
from pathlib import Path

DOMAINS = {
    "dashboard": ("dashboard.outlett.in",),
    "billing": ("billing.outlett.in",),
    "captain": ("captain.outlett.in",),
    "dinein": ("dinein.outlett.in",),
}


def validate_config(worker, config):
    assets = config.get("assets", {})
    routes = config.get("routes")
    if (
        "main" in config
        or assets.get("run_worker_first")
        or config.get("name") != f"outlett-{worker}"
        or config.get("workers_dev") is not False
        or config.get("preview_urls") is not False
        or assets.get("directory") != "./dist"
        or assets.get("not_found_handling") != "single-page-application"
        or not isinstance(routes, list)
        or not all(
            isinstance(route, dict)
            and route.keys() == {"pattern", "custom_domain"}
            and isinstance(route["pattern"], str)
            and route["custom_domain"] is True
            for route in routes
        )
        or sorted(route["pattern"] for route in routes) != sorted(DOMAINS[worker])
    ):
        raise ValueError(f"Unexpected static deployment configuration for {worker}")


def validate_deployment(worker):
    app = Path("apps") / worker
    with (app / "wrangler.toml").open("rb") as file:
        validate_config(worker, tomllib.load(file))
    required = ("index.html", "_headers", "icon-192.svg") if worker == "dinein" else (
        "index.html", "_headers", "sw.js", "manifest.webmanifest"
    )
    for file in required:
        if not (app / "dist" / file).is_file():
            raise ValueError(f"Missing {worker} asset: {file}")


if __name__ == "__main__":
    for worker in sys.argv[1:]:
        if worker not in DOMAINS:
            sys.exit(f"Unexpected Worker: {worker}")
        try:
            validate_deployment(worker)
        except ValueError as error:
            sys.exit(str(error))
