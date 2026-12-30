"""Run the browser suites after npm run check. Optional arguments select suites by stem."""
import argparse
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
SUITES = (
    "browser_smoke", "dashboard", "native_cards", "custom", "community", "studio", "studio_code", "frame",
    "code_install", "search_picker", "home_layout", "classic_widgets", "demo", "widgetkit",
    "appearance", "settings", "ai_tools", "bookmarks", "backup", "privacy", "i18n", "productivity_widgets", "productivity_layout",
    "calendar_export", "time_weather", "time_tools", "wellness", "creative_widgets",
    "utilities", "media", "integrations", "chromium_extension", "upgrade", "upgrade_packages",
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("suites", nargs="*", metavar="suite", help=", ".join(SUITES))
    args = parser.parse_args()
    requested = args.suites or SUITES
    invalid = set(requested) - set(SUITES)
    if invalid:
        parser.error("Unknown suite " + ", ".join(sorted(invalid)))
    failed = []
    env = {**os.environ, "PYTHONUTF8": "1"}
    for name in requested:
        print(f"\n--- {name} ---", flush=True)
        result = subprocess.run([sys.executable, "-B", "-u", f"tests/{name}.py"], cwd=ROOT, env=env)
        if result.returncode:
            failed.append(name)
    if failed:
        sys.exit("Failed browser suites: " + ", ".join(failed))
    print(f"All {len(requested)} browser suites passed.")


if __name__ == "__main__":
    main()
