# Local development and browser packages

## Load the source directly

The checkout is already an unpacked Chromium extension. Open `chrome://extensions`, enable Developer mode, choose **Load unpacked** and select the repository root. Reload the extension after changing its background script or manifest.

For Firefox, make a disposable copy of the source and replace that copy's `manifest.json` with `manifest(firefox).json`. Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and select the copy's `manifest.json`. You can also use the Firefox output described below. Leave both source manifests in place.

## Develop and check changes

The following commands were tested with Node.js 24.6.0 and npm 11.6.1. Run them from the repository root. The npm lockfile pins the development tools and their dependencies.

```sh
npm ci
npm run check
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts Vite. Open the local URL printed in the terminal to work on the page. Use an installed extension to test permissions, browser commands and background events. |
| `npm run typecheck:ts` | Checks only `dashboard/*.ts` and `dashboard/*.d.ts` without emitting files. |
| `npm run typecheck` | Also checks the widget catalog's JavaScript against the dashboard types, including its imports. It writes no files. |
| `npm test` | Runs the existing Node tests followed by Vitest, including package checks in a temporary directory. |
| `npm run test:watch` | Runs Vitest in watch mode. |
| `npm run check` | Runs the type check, both JavaScript test suites, browser builds and hosted demo build. |
| `npm run test:browser` | Runs the browser suite against the source and packages after a build. Requires Python, Playwright and the integration base in Git history. |

The [browser verification guide](../tests/README.md) covers the separate Python and Playwright checks.

## Build packages

`npm run build` creates unpacked folders and ZIPs. Each target command refreshes only its own output. Browser packages are unsigned local builds.

| Command | Load unpacked | Archive |
| --- | --- | --- |
| `npm run build:chromium` | `dist/chromium/` | `dist/chromium.zip` |
| `npm run build:firefox` | `dist/firefox/manifest.json` | `dist/firefox.zip` |
| `npm run build:demo` | Serve `dist/demo/` over HTTP or HTTPS | `dist/demo.zip` |

The [live demo](https://thunder-blaze.github.io/MaterialYou-NewTab/) is served from the root of the `gh-pages` branch. To update the site, run `npm run build:demo` and publish the contents of `dist/demo/` with a `.nojekyll` file. Pushing the source to `main` alone leaves the hosted build unchanged.

The demo supports deployment beneath a subdirectory. It includes the translation workbench and developer preview. The extension manifest and background worker are excluded. Use the [local release checks](release-checks.md) to test fresh and upgraded browser profiles.

Only the Chromium and demo targets include the isolated code widget runner. The Chromium manifest declares a dedicated sandbox page and a separate content security policy. Firefox and static cards use an iframe with scripts disabled. Shared files carry no executable JavaScript. See the [Studio guide](studio.md#code-widgets) for the capabilities of each target.

Vite checks the dashboard and widget module imports. The [packaging plugin](../tools/build.mjs) copies the classic scripts, native ES modules, styles, local assets, locale metadata, feedback and update pages, and license. It places the selected source manifest at the archive root as `manifest.json`. Tests, development tooling, TypeScript files and the other manifest stay out of the browser packages.

The checkout defers the individual locale scripts ahead of language initialization so source edits work without rebuilding. In the three outputs, the plugin rewrites just these script tags to load one local `scripts/packed-locales.js`. It reads the source records with the [data-only parser](../tools/localeParser.js), stores JSON strings and parses each language on first access. The browser builds omit the redundant source records. The web demo keeps them for the translation workbench. Always edit the files under `locales/` and rebuild. Package tests compare every decoded record to its original.

The archives use sorted source paths, forward slashes and a fixed timestamp. With the same source bytes and locked dependencies, rebuilding either browser gives the same ZIP. Keep line endings consistent when comparing checkouts. Add new runtime file types or directories to the plugin's allowlist and [package tests](../tests/build.test.js).

The [verification workflow](../.github/workflows/verify.yml) runs the locked install, type check, unit tests, packaging and browser suite on pull requests or a manual run. It reads repository contents and does not publish artifacts or submit packages to stores.

## Optional Bun runner

After `npm ci`, Bun 1.4.2 on Windows passed `bun run typecheck`, `bun run test` and `bun run build`. The builds produced the same ZIPs as npm. `bun test` also passed the Node and Vitest tests directly. Forcing `bun --bun run test` failed because the npm script invokes `node --test`. Keep Node available for the npm scripts and use the npm lockfile for installs.
