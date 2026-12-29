"""Optional native Firefox test. Requires an installed web-ext package and Playwright Firefox."""
import argparse
import asyncio
from pathlib import Path
import socket
import subprocess
from tempfile import TemporaryDirectory

from playwright.async_api import async_playwright

from upgrade import PROXY, ROOT, archive_base
from upgrade_packages import build_packages


async def check_profile(firefox, folder, web_ext, baseline=None):
    profile = folder / ("upgrade-profile" if baseline else "fresh-profile")
    with socket.socket() as local:
        local.bind(("127.0.0.1", 0))
        port = local.getsockname()[1]

    # web-ext connects only to this disposable browser's loopback debugger.
    # The proxy applies to extension processes even before routing is attached.
    prefs = {
        "devtools.debugger.remote-enabled": True, "devtools.debugger.force-local": True,
        "devtools.debugger.prompt-connection": False, "browser.newtabpage.enabled": True,
        "extensions.update.enabled": False, "extensions.getAddons.cache.enabled": False,
        "network.prefetch-next": False, "network.dns.disablePrefetch": True,
        "network.proxy.type": 1, "network.proxy.http": "127.0.0.1", "network.proxy.http_port": 9,
        "network.proxy.ssl": "127.0.0.1", "network.proxy.ssl_port": 9,
    }
    async with await firefox.launch_persistent_context(
        str(profile), headless=True, locale="fr-FR", proxy=PROXY, firefox_user_prefs=prefs,
        args=["-start-debugger-server", str(port)],
    ) as context:
        await context.route("https://**/*", lambda route: route.abort())
        await context.route("http://**/*", lambda route: route.abort())
        await context.route_web_socket("**/*", lambda socket: socket.close())
        # Keep a blank tab open while Firefox replaces the old temporary add-on.
        await context.new_page()
        command = ["node", "tests/upgrade_firefox.mjs", str(web_ext), str(port), str(folder / "firefox")]
        if baseline:
            command.append(str(baseline))
        # Process browser routing events while the local web-ext client works.
        await asyncio.to_thread(subprocess.run, command, cwd=ROOT, check=True, timeout=60)


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--web-ext", type=Path, default=ROOT / "node_modules/web-ext",
                        help="Path to a local web-ext package directory (tested with 10.10.0)")
    module = parser.parse_args().web_ext.resolve() / "lib/firefox/remote.js"
    if not module.is_file():
        parser.error("Supply --web-ext with the installed web-ext package directory")

    with TemporaryDirectory(prefix="mynt-firefox-") as temp:
        folder = Path(temp).resolve()
        baseline = archive_base(folder)
        # Only the disposable Git archive needs the Firefox manifest selected.
        (baseline / "manifest.json").write_bytes((baseline / "manifest(firefox).json").read_bytes())
        build_packages(folder)
        async with async_playwright() as playwright:
            await check_profile(playwright.firefox, folder, module, baseline)
            await check_profile(playwright.firefox, folder, module)


if __name__ == "__main__":
    asyncio.run(main())
