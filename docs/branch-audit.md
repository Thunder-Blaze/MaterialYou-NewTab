# Branch audit and feature integration

Reviewed on 26 December 2026 UTC. The [fork](https://github.com/Thunder-Blaze/MaterialYou-NewTab) had 13 branches, including `main`. The [upstream repository](https://github.com/prem-k-r/MaterialYouNewTab) had nine. Remote HEAD pointers are aliases. The only local branch was `main`, the working tree was clean, and there were no stashes or other worktrees.

## What changed in Git

The fork's `main` at `04ae303` was 316 commits behind [upstream `b036d6a`](https://github.com/prem-k-r/MaterialYouNewTab/commit/b036d6a1786a0cb1027fe92b93ab47dc79016d3e) with no fork-only commits. A fast-forward preserved the shared history. The remote update and six branch deletions were one atomic push to the fork. Each reference was checked against its recorded tip. A subsequent remote listing confirmed the updated main branch and all six retained tips. No upstream references were changed.

Before cleanup, the original checkout saved and verified a full-history bundle at `.git/fork-before-upstream-04ae303.bundle`. This local safety copy is outside version control. To recover a branch in that checkout, list the saved references with `git bundle list-heads .git/fork-before-upstream-04ae303.bundle` and fetch the desired tip into a new local branch. For example, this restores the old shortcut work without changing the current checkout.

```sh
git fetch .git/fork-before-upstream-04ae303.bundle refs/remotes/origin/fix/Shortcuts:refs/heads/recovered-shortcuts
```

## Six completed fork branches removed

None of the 12 fork side tips was a direct ancestor of upstream main. Squash merges create new commit IDs, so ancestry and individual patch IDs alone would miss them. The evidence below comes from the combined branch changes, commit subjects preserved in squash messages, and current behavior. The historical issue numbers here refer to the original project's history. The commit links identify the actual changes in the surviving repository.

| Fork branch | Original tip | Evidence in the shared history | When available on fork main |
| --- | --- | --- | --- |
| `patch-1` | `8d85402` | [Bookmark sidebar, search and recent items, #349](https://github.com/prem-k-r/MaterialYouNewTab/commit/3a7bf50). The squash records all three original changes, followed by additional work. | Before update |
| `fix/Responsiveness` | `e031c0e` | [Responsive layout and weather visibility, #453](https://github.com/prem-k-r/MaterialYouNewTab/commit/3b44cc7) | Before update |
| `fix/Usertext` | `b6be1f2` | [Custom text positioning, #467](https://github.com/prem-k-r/MaterialYouNewTab/commit/57102d3) | Before update |
| `feature/Darkmode` | `5c920f2` | [Dark mode across existing themes, #465](https://github.com/prem-k-r/MaterialYouNewTab/commit/04ae303) | Before update |
| `fix/Shortcuts` | `fe4480c` | [Shortcut title overflow, #497](https://github.com/prem-k-r/MaterialYouNewTab/commit/50cef38) | Fast-forward |
| `Search-Mode-Categorization` | `ffadf1b` | [Search With / Search On categories, #474](https://github.com/prem-k-r/MaterialYouNewTab/commit/03580f9). The squash includes the original steps and subsequent fixes. | Fast-forward |

## Six fork branches retained

A feature can be present even when the branch tip has no verified merge. These branches remain available for comparison. The implementation ports useful behavior onto the current scripts and keeps both browser manifests.

| Fork branch | Original tip | Status at upstream main | Integration in this fork |
| --- | --- | --- | --- |
| `feature/CustomIcons` | `812e45c` | [Offline error fallback](https://github.com/prem-k-r/MaterialYouNewTab/commit/6cfacd6) and [custom icon support](https://github.com/prem-k-r/MaterialYouNewTab/commit/df6c17b) landed independently. The old change also displayed a local icon during loading. | Display the local initial until a custom icon or favicon loads. Avoid the old third-party connectivity probe. |
| `feature/NewThemeGeneration` | `944228f` | Single-color picker and theme modes present. Custom six-role editing and normalized shades absent. | Integrated the six roles, generated tones, palette persistence, cancellation and legacy storage with the upstream editor. |
| `firefox` | `aa61af0` | Firefox has a dedicated manifest. Matching the frame color of an installed Firefox theme was missing. | Added opt-in browser theme following. Fall back to the manual palette when Firefox supplies no color. |
| `patch` | `199075f` | [Persian and RTL, #645](https://github.com/prem-k-r/MaterialYouNewTab/commit/00c98b6) landed. GPS cache protection did not. | Removed old coordinate records, encrypted the filtered forecast, and excluded cache records and keys from backups. Automatic coordinates are used transiently. The original branch cleared its GPS flag before caching. |
| `patch-2` | `b113d0b` | The single-color theme already uses a white surface. A historical fork PR named `patch-2` had a different head and base. | Kept the white default and allowed a deliberate surface override in the editor. |
| `patch-3` | `af3b12d` | Same white surface and removal of a duplicate color helper already covered by later code. | Retained the shared picker calculation for preload and live changes. |

## Upstream branches

Only `experimental` was a direct ancestor of upstream main among its side branches. The remaining seven were reviewed as feature sources. None was deleted or merged wholesale. Their snapshots predate newer settings, command routing, translations and manifest versions.

| Upstream branch | Tip | Disposition |
| --- | --- | --- |
| `main` | `b036d6a` | Update base, version 3.3.1209. |
| `experimental` | `e5a41b1` | Already included. No additional port needed. |
| `edit-theme-refactor` | `6f8656a` | Combined live preview, color and hex inputs, reset, and saved variables with the fork editor. Retained the current Light/Dark/System controls and early paint. |
| `fade-wallpaper` | `1c1ebd5` | Fade the decoded image only. Respect reduced motion, preserve the previous image on failure, and release replaced object URLs. |
| `random-wallpaper-shortcut` | `1d23829` | Added the active-tab command. Firefox suggests Ctrl+Shift+U or Command+Shift+U on macOS. Chromium already uses [all four suggested keys](https://developer.chrome.com/docs/extensions/reference/api/commands), so its command is assignable. |
| `fallbackProxy` | `5211576` | Allow one retry via a distinct user-specified HTTPS proxy. Two synthetic checks of the branch's public fallback timed out. The second URL is blank by default to avoid forwarding private searches to an unchosen service. |
| `system-language` | `6397f2c` | Resolve language before dependent scripts, preserve manual overrides, and localize browser metadata. Included Armenian, added since the branch split. |
| `feat/translation-workbench` | `ff4db1f` | Added the [workbench](../tools/translationTool.html), draft recovery, import, editing and export. The old path redirects. A data-only parser replaces executable input. |
| `feedback-v2` | `300891b` | Integrated the [responsive feedback page](feedback.html). Replaced placeholder links and unsupported claims, preserved existing review and contact destinations, and attributed the upstream support link. |

## Boundaries

These ports do not assert that the original unmerged commits became ancestors of main. Keeping those references separates merge history from feature coverage. No browser store release, upstream pull request or change to store version numbers was part of this integration. See the [roadmap](roadmap.md) for next steps.
