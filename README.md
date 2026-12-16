# Bulk Unfollow

**Take back your feed.** Unfollow hundreds of X (Twitter) and Instagram accounts by category in a few clicks. Your data stays on your computer.

You import the data X or Instagram gives you, the extension sorts every account you follow into one of 55 categories (Memes, Cricket, Politics, AI, Food, …), you pick the categories you want less of, review the accounts one page at a time, and a single background tab unfollows them for you, with pause, resume and a report at the end.

- **Everything stays on your computer.** Your data download is read inside Chrome. The extension has no server, no analytics and calls no AI service. It only talks to x.com and instagram.com, as you, to open profiles and unfollow.
- **You stay in control.** Nothing is unfollowed until you have reviewed it. Mutual follows, people you talk to, Instagram close friends and small personal accounts are protected by default.
- **Easy for everyone.** Follows the latest design and accessibility guidelines for a clean, comfortable UI: large readable text with a size control, big buttons, and clear light and dark themes.
- **X and Instagram in one place.** Switch platforms from the panel header; each keeps its own list, picks and saved lists. Instagram support is in **beta**.

**Guide:** [step-by-step tutorial](https://ankitjain10.github.io/bulk-unfollow/) (served from [`docs/index.html`](docs/index.html) with GitHub Pages)
**Demo:** [`docs/demo.mp4`](docs/demo.mp4), 43 seconds, made-up accounts
**How it was made:** [`docs/CASE_STUDY.md`](docs/CASE_STUDY.md): the problem, the requirements, and how the idea was turned into a working tool by directing an AI coding assistant

> [!CAUTION]
> **Read the [disclaimer, terms and risks](DISCLAIMER.md) before use.** Bulk Unfollow is an independent project, **not affiliated with or endorsed by X Corp. or Meta**. X and Instagram restrict automated activity, including bulk unfollowing, and may limit, lock or suspend accounts that use tools like this. You use it at your own risk and are responsible for complying with each platform's terms. Start with a practice run and go slowly. Provided "as is", without warranty (MIT License). This is not legal advice.

## Goal

Cut a following list of about 900 accounts down to the people and topics that matter, without:
- giving a login or the archive to any third-party service or AI,
- unfollowing anyone by accident,
- tripping X's limits on automated actions,
- needing technical skills: the tool has to work for anyone who can install a Chrome extension, including older users.

## What was achieved

- **Offline discovery.** Who you follow, who follows you back, who you muted or blocked, and how often you talked to each account all come from X's official archive, read inside Chrome. Nothing is fetched from an API.
- **Enrichment by visiting profiles.** The archive only has account numbers, so a pinned background tab opens each profile once and reads the name, @handle, bio, follower count, blue tick and photo, writing them into your list.
- **Local categorising.** Every account gets one main category out of 55 (13 groups) from editable keyword rules, with no AI at run time.
- **Interactive picking.** Tap categories or whole groups, see the total grow, undo, and save named lists to reuse.
- **Review before anything happens.** One category per page, sort by followers or name, search by `@handle` or name, a one-tap keep toggle, and a practice-run mode.
- **One safe, paced queue.** Exactly one tab ever unfollows. Pause, save and stop, resume even after Chrome restarts, discard, and an automatic pause when X stops loading pages.
- **Reports.** A summary per category, plus a report CSV saved to a folder chosen once.
- **Re-import.** A newer archive updates the same list without losing any decision.
- **Accessibility.** Follows the latest design and accessibility guidelines: 17/19/21px text, large buttons, high contrast in light and dark, and no state shown by color alone.
- **Cross-platform.** Desktop Chrome on macOS, Windows, Linux and ChromeOS. No Python, no installs beyond the extension.

## Constraints and how they were handled

| Constraint | How it was handled |
|---|---|
| X offers no bulk-unfollow tool, and third-party services want your password | A browser extension that acts inside your own logged-in session, one click at a time, like you would |
| The archive lists followed accounts by numeric ID only | **Offline discovery** of every relationship signal from the archive, then **enrichment by visiting** each profile once in a background tab |
| Privacy: the archive contains DMs, email and phone number | The zip is read inside Chrome with the built-in `DecompressionStream`; only counts are kept, never message text; there is no server |
| No AI at run time | Categories come from keyword rules in `rules.js`, which anyone can read and edit |
| Users may not have Python or developer tools | The archive import was moved from a Python script into the extension itself |
| X shipped a new web layout without the `data-testid` hooks the first version used | Buttons are found by visible text and labels, and every profile is checked against the expected numeric account ID (from the banner URL) before any click |
| X limits fast or repeated unfollowing | Paced queue, automatic pause after 5 failed page loads, nothing restarts on its own, and the advice to spread large clean-ups over days |
| Opening a second x.com tab started a second worker in v1 | A background service worker owns the queue; only one pinned worker tab acts, other tabs are left alone |
| Some accounts are withheld in some countries and cannot be opened | Detected and marked `withheld`, then skipped, so a run never stalls |
| Chrome only lets extensions write files the user picked | The list file is picked once; reports go to a folder picked once; Chrome's per-session permission prompt is a single "Reconnect" button |
| Keyword rules will misfile some accounts | A Review step always comes before the queue, and mutual follows sit in their own group that is never included unless you pick it |
| Long runs get interrupted | The queue lives in extension storage and the waiting accounts are also marked `queued` in your list, so it survives closing Chrome |
| Readability for older users | A design phase before the build, following current accessibility guidelines: contrast measured for every color pair, large buttons, an in-panel text size control |

## Contents

| Path | What it is |
|---|---|
| [`DISCLAIMER.md`](DISCLAIMER.md) | Terms of use, platform rules, risks, privacy and liability. Read before use. |
| [`extension/`](extension) | The Chrome extension (Manifest V3). Load this folder in Chrome. It asks you to accept these terms once before first use. |
| [`docs/index.html`](docs/index.html) | The interactive guide, for GitHub Pages |
| [`docs/CASE_STUDY.md`](docs/CASE_STUDY.md) | Background, requirements, prompting approach, decisions |
| [`docs/demo.mp4`](docs/demo.mp4) | Screen recording of the side panel with sample data |
| [`tools/build_x_following_csv.py`](tools/build_x_following_csv.py) | Optional command-line version of the archive import (Python 3, standard library only). The extension does not need it. |

## Requirements

- Google Chrome 114 or newer on macOS, Windows, Linux or ChromeOS. Other Chromium browsers (Edge, Brave) may work. Firefox, Safari and phones are not supported.
- Your data download:
  - **X:** on x.com, **Settings and privacy → Your account → Download an archive of your data**. X emails you when it is ready, usually within a day.
  - **Instagram:** **Settings → Accounts Center → Your information and permissions → Export your information**, choose **Followers and following**, format **JSON**. Optionally add likes and comments so accounts you engage with are kept automatically.

## Install

1. Download this repository (Code → Download ZIP) and unzip it somewhere permanent.
2. Open `chrome://extensions`, switch on **Developer mode**, press **Load unpacked** and choose the `extension` folder.
3. Pin **Bulk Unfollow** from the puzzle-piece menu and click it. The side panel opens.

To update later, replace the folder and press ↻ on the extension card. Don't remove and re-add the extension: that deletes your saved lists and queue.

## Use

1. **Import.** Choose **X** or **Instagram** in the panel header, press **Choose archive .zip** (X) or **Choose download .zip** (Instagram), then **Save the list**. This creates `x_following.csv` or `instagram_following.csv`, your list from now on.
2. **Look up names.** The download does not include bios (and on X not even names), so press **Look them up**. A pinned background tab visits each profile and saves the name, bio, follower count and verified badge into your list.
3. **Pick.** Tap categories, or switch on **All** for a whole group. Save your picks as a named list to reuse later.
4. **Review.** Every account in a picked category is set to be unfollowed. Tap the person icon on anyone you want to keep. Sort by followers or name, or search by `@handle`.
5. **Unfollow.** Tick **Practice run** the first time. Then press **Unfollow N**. Pause, **Save & stop**, Resume and Discard are on the Queue tab.
6. **Report.** When the queue finishes you get a summary per category and a report CSV, saved to a folder you choose once.

Re-import a newer archive months later with **Update my current list**: your decisions stay, new follows are added, and accounts you no longer follow are marked.

## How it works

```
X archive .zip ─────────► archive.js   ──► x_following.csv          (on your computer)
Instagram download .zip ─► igarchive.js ──► instagram_following.csv
                                     │
                     rules.js ──► one category per account (keyword rules, no AI)
                                     │
side panel: Pick ► Review ──► background.js queue ──► one pinned worker tab (content.js on x.com / instagram.com)
                                     ▲                              │
                                     └────── results written back ◄─┘
```

- **archive.js** reads the zip with Chrome's built-in `DecompressionStream`, so no library is needed. It reads who you follow, who follows you, mutes and blocks, and counts your replies, mentions, reposts and DMs per account (message text is never stored).
- **igarchive.js** does the same for Instagram's JSON export: following, followers, close friends, blocked and restricted accounts, and your likes and comments per account. It also repairs the garbled emoji and accents in Meta's exports.
- **rules.js** holds the taxonomy (55 categories in 13 groups) and the keyword rules. Edit it to change categories or keywords, then press ↻.
- **background.js** owns the queue and makes sure exactly one tab ever unfollows. It pauses after 5 failed page loads in a row, keeps the queue across Chrome restarts, and records results for the report.
- **content.js** runs only in the worker tab. It reads X's current page structure by visible text and labels, because X removed its old `data-testid` hooks in late 2026. If X changes its layout again, this is the file to update.

## Categories

10 interest groups with 50 categories, plus Account status (muted or blocked, suspended or withheld, inactive), a separate **Mutuals** group that is only unfollowed when you pick it, and **Unsorted** for accounts no rule matches. Full list in [`extension/rules.js`](extension/rules.js) and in the case study.

Keyword rules are simple and will misfile some accounts. That is why the Review step always comes before anything is unfollowed.

## Privacy

- No data leaves your computer except normal page visits and unfollow clicks on x.com and instagram.com in your own browser session.
- Your list and reports are plain CSV files you choose the location of.
- The extension asks Chrome for `storage`, `sidePanel` and `tabs`, and only runs on `x.com`, `twitter.com` and `www.instagram.com`.

## Known limits

- **Instagram is in beta.** The import is tested with a real Instagram data download; looking up profiles and unfollowing on instagram.com have not yet been tested on the live site. Start with a practice run.
- Instagram limits unfollowing more strictly than X, so the queue waits 20–40 seconds between Instagram unfollows and pauses as soon as Instagram says "Try again later".
- "Inactive for a year or more" stays empty for now: the profile look-up does not read the date of the last post yet.
- X's limits on unfollowing are not published. The pacing here (about 2–3 seconds per account) is a cautious guess.

## Credits

Idea, requirements, design direction and testing: [@ankitjain10](https://github.com/ankitjain10).
Code, design system and documentation written with [Claude Code](https://claude.com/claude-code) (Anthropic's Claude Opus) under that direction. See the [case study](docs/CASE_STUDY.md).

Licensed under the MIT License, see [LICENSE](LICENSE). X, Twitter, Instagram and Meta are trademarks of their respective owners; see [DISCLAIMER.md](DISCLAIMER.md).
