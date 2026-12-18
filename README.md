# Bulk Unfollow

**Take back your feed.** Unfollow hundreds of X (Twitter) and Instagram accounts by category in a few clicks. Your data stays on your computer.

Over the years, most of us end up following meme pages, celebrities, brands and news accounts we no longer care about, and the people we actually want to hear from get lost. Bulk Unfollow is a free Chrome extension that sorts everyone you follow into simple groups (Memes, Cricket, Politics, Food, and so on), lets you choose which groups you want less of, shows you every account before anything happens, and then unfollows them for you, slowly and safely.

[📖 Step-by-step guide](https://ankitjaincse10.github.io/bulk-unfollow/) · [▶️ 43-second demo](docs/demo.mp4) · [📝 How it was made](docs/CASE_STUDY.md) · [⚠️ Terms and risks](DISCLAIMER.md)

> [!CAUTION]
> Bulk Unfollow is an independent tool, **not made by or affiliated with X or Meta (Instagram)**. Both platforms restrict automated activity and may limit or suspend accounts that use tools like this. **Use it at your own risk**, start with a practice run, and go slowly. Please read the [terms and risks](DISCLAIMER.md) first.

## Install

You need **Google Chrome** on a computer (Mac, Windows, Linux or Chromebook). Phones are not supported.

1. **Download** this project: click the green **Code** button at the top of this page → **Download ZIP**, then unzip it somewhere you'll keep it, such as Documents.
2. **Add it to Chrome:** open `chrome://extensions` in the address bar, switch on **Developer mode** (top right), click **Load unpacked**, and choose the **`extension`** folder inside what you unzipped.
3. **Pin it:** click the puzzle-piece icon in Chrome's toolbar and pin **Bulk Unfollow**. Click it to open the panel on the right side of your browser.

The first time, the panel shows a short **Before you start** note that you need to accept.

## How to use it

**Before you begin, ask X or Instagram for a copy of your data.** It's free and usually arrives within a day.
- **X:** on x.com, open **Settings and privacy → Your account → Download an archive of your data**. [▶️ Watch how (31s)](https://youtu.be/Ir4jTd3_YeI)
- **Instagram:** open **Settings → Accounts Center → Your information and permissions → Export your information**, choose **Followers and following**, and pick the **JSON** format. [▶️ Watch how (52s)](https://youtu.be/r4JI19VrjlE)

Then, in the Bulk Unfollow panel:

1. **Import:** choose **X** or **Instagram** at the top, open the file you downloaded, and save your list.
2. **Look them up:** the panel visits each profile once to fetch names and bios, so it can sort them properly.
3. **Pick:** tap the groups you want less of (for example Memes, Celebrities, Politics). The total updates as you go, and you can save your picks for next time.
4. **Review:** see every account before anything happens. Tap the person icon on anyone you'd like to keep.
5. **Unfollow:** tick **Practice run** the first time to see it work without unfollowing anyone. Then press **Unfollow**. You can pause, save and continue later at any time.
6. **Report:** when it's done, you get a summary of what was unfollowed, plus a file you can keep.
7. **Changed your mind?** Press **Undo** on the report, or open **Re-follow** on the Pick screen to follow accounts again. **Check all** finds anyone you no longer follow, whatever unfollowed them.

The [guide](https://ankitjaincse10.github.io/bulk-unfollow/) walks through each step with pictures and a practice panel.

## Why it's safe to try

- **Your data stays on your computer.** Your download is opened inside Chrome. Nothing is uploaded, there is no account to create, and no AI service is involved.
- **Nothing happens without you.** Every account is shown to you before it's unfollowed, and there's a practice mode.
- **The people who matter are protected.** People you talk to, Instagram close friends and small personal accounts are kept automatically; **See them** shows who, and lets you switch protection off for anyone. Mutual follows are only included if you choose them.
- **Mistakes can be undone.** Re-follow puts accounts back with one press.
- **It goes slowly on purpose.** It unfollows one account at a time and stops by itself if X or Instagram starts pushing back.
- **Easy to read.** It follows the latest design guidelines: large text with a size control, big buttons, and light and dark themes.

<details>
<summary><b>The goal and what was achieved</b></summary>

### Goal

Cut a following list of about 900 accounts down to the people and topics that matter, without:
- giving a login or personal data to any outside service or AI,
- unfollowing anyone by accident,
- getting the account limited for doing too much too fast,
- needing technical skills, so that anyone who can install a Chrome extension can use it, including older users.

### What was achieved

- **Works from your own data.** Who you follow, who follows you back, who you muted or blocked, and how often you interact with each account all come from the copy of your data that X or Instagram gives you.
- **Fills in the gaps.** That copy often lacks names and bios, so the extension visits each profile once in a background tab and adds them to your list.
- **Sorts accounts without AI.** Every account goes into one of 55 categories using simple, editable keyword rules.
- **Easy picking.** Tap categories or whole groups, watch the total grow, undo, and save your picks for next time.
- **Review first.** One category per page, sorting by followers or name, search, a one-tap keep button and a practice mode.
- **One safe, steady queue.** Only one browser tab ever unfollows. Pause, save and stop, resume even after closing Chrome, and an automatic stop when the platform pushes back.
- **Reports.** A summary per category, plus a file saved to a folder you choose once.
- **Stays up to date.** Importing newer data later updates the same list without losing any of your choices.
- **X and Instagram** in one extension, each with its own list.
- **Works everywhere Chrome does** on a computer, with nothing else to install.

</details>

<details>
<summary><b>Challenges and how they were solved</b></summary>

| Challenge | How it was solved |
|---|---|
| X and Instagram have no "bulk unfollow" option, and outside services ask for your password | The extension works inside your own browser, where you're already logged in, clicking just like you would |
| X's data copy lists followed accounts by number only, with no names | The extension reads everything else useful from the copy, then visits each profile once to add names and bios |
| Your data copy contains private messages, email and phone number | It's opened inside Chrome on your computer. Only counts are kept, never message text, and nothing is uploaded |
| Avoiding AI | Categories come from plain keyword rules that anyone can read and change |
| Not everyone has developer tools installed | Everything, including reading the data file, happens inside the extension |
| X redesigned its website midway, which broke the first version | The extension now finds buttons by their visible text, and double-checks it's on the right profile before every click |
| Platforms limit how fast you can unfollow | One account at a time, with a short pause between each; it stops by itself if pages stop loading or Instagram says "Try again later", and never restarts on its own |
| Opening a second tab used to start a second unfollow run | A single background coordinator now makes sure only one tab ever unfollows |
| Some accounts can't be opened in some countries | They're detected and skipped, so a run never gets stuck |
| Keyword sorting will sometimes get it wrong | You always review before anything happens, and mutual follows are never included unless you choose them |
| Long runs get interrupted | Your queue is saved, both in the extension and in your list, so it survives closing Chrome |
| Readable for everyone, including older users | The design was finalised before building: strong contrast, large buttons and a text size control |

</details>

<details>
<summary><b>The 55 categories</b></summary>

| Group | Categories |
|---|---|
| News & public life | Politics & politicians, News outlets, Journalists & anchors, Government & officials, Activism & causes, World affairs & defence |
| Entertainment | Indian film actors, International celebrities, Music & singers, TV shows & hosts, Movie & OTT pages, Comedy & stand-up, Fan accounts |
| Sports | Cricket, Football, Other sports & athletes, Esports & gaming |
| Internet culture | Memes, Viral videos, Parody & satire, Cute animals, Bots & automated |
| Adult | Adult / NSFW, Glamour & thirst pages |
| Technology | AI & AI influencers, Software developers, Gadgets & reviews, Crypto & Web3, Tech companies |
| Business & money | Founders & startups, Investing & markets, Trading tips & finfluencers, Brands & companies, Real estate |
| Lifestyle | Food & cooking, Travel, Fashion & beauty, Fitness & health, Home & gardening, Parenting, Cars & bikes |
| Mind & belief | Motivation & self-help, Astrology & spiritual, Religion, Dating & relationships |
| Knowledge & arts | Science & space, History, Education & exams, Books & writers, Art & photography |
| Account status | Muted or blocked by you, Suspended or withheld, Inactive for a year or more |
| Mutuals | Mutual follows (only included if you pick it) |
| Unsorted | No category matched |

Keyword sorting is simple and will sometimes put an account in the wrong group. That's why you always review before anything is unfollowed.

</details>

<details>
<summary><b>Privacy</b></summary>

- Nothing leaves your computer except the normal page visits and unfollow clicks on x.com and instagram.com, in your own browser.
- Your list and reports are ordinary spreadsheet files (CSV) saved where you choose.
- The extension only runs on x.com, twitter.com and instagram.com, and asks Chrome only for what it needs: saving its settings, the side panel, and opening the background tab.

</details>

<details>
<summary><b>Known limits</b></summary>

- **Instagram is in beta.** Reading Instagram's data file is tested; looking up profiles and unfollowing on instagram.com hasn't been tested on the live site yet. Start with a practice run.
- Both platforms use the same pace: about half a second to a second between accounts. Instagram tends to say "Try again later" sooner than X; the queue then pauses until you press Resume, so work in smaller batches there.
- "Inactive for a year or more" stays empty for now.
- Neither platform publishes its limits, so the pacing is a cautious guess. Spread large clean-ups over a few days.

</details>

<details>
<summary><b>For developers: how it works and what's in this repository</b></summary>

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

- **archive.js** reads the X archive zip with Chrome's built-in `DecompressionStream` (no library). It reads follows, followers, mutes and blocks, and counts replies, mentions, reposts and DMs per account; message text is never stored.
- **igarchive.js** does the same for Instagram's JSON export (following, followers, close friends, blocked, restricted, likes and comments) and repairs the garbled emoji in Meta's exports.
- **rules.js** holds the 55-category taxonomy and keyword rules. Edit it, then press ↻ on the extension card.
- **background.js** is a Manifest V3 service worker that owns the queue and the single pinned worker tab. It pauses after 5 failed page loads or on "Try again later", and keeps the queue across restarts.
- **content.js** runs only in the worker tab and finds buttons by visible text and labels, since X removed its `data-testid` hooks in late 2026. If a platform changes its layout, this is the file to update.

| Path | What it is |
|---|---|
| [`extension/`](extension) | The Chrome extension (Manifest V3). Load this folder in Chrome. |
| [`docs/index.html`](docs/index.html) | The interactive guide, served by GitHub Pages |
| [`docs/CASE_STUDY.md`](docs/CASE_STUDY.md) | Background, requirements, prompting approach and decisions |
| [`docs/demo.mp4`](docs/demo.mp4) | Screen recording of the panel with made-up accounts |
| [`docs/x-download.mp4`](docs/x-download.mp4) | How to request your data archive from X (Twitter), with personal details blurred |
| [`docs/instagram-download.mp4`](docs/instagram-download.mp4) | How to request your data (JSON export) from Instagram, with personal details blurred |
| [`DISCLAIMER.md`](DISCLAIMER.md) | Terms of use, platform rules, risks, privacy and liability |
| [`tools/build_x_following_csv.py`](tools/build_x_following_csv.py) | Optional command-line version of the X import (Python 3). The extension doesn't need it. |

Updating: replace the folder and press ↻ on the extension card. Don't remove and re-add it, which deletes saved lists and the queue.

</details>

## Credits

Idea, requirements, design direction and testing: [@ankitjaincse10](https://github.com/ankitjaincse10).
Built with [Claude Code](https://claude.com/claude-code) (Anthropic's Claude Opus) under that direction. The [case study](docs/CASE_STUDY.md) explains how.

Free and open source under the [MIT License](LICENSE). X, Twitter, Instagram and Meta are trademarks of their respective owners; see the [disclaimer](DISCLAIMER.md).
