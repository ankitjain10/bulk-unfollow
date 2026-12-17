# Case study: building Bulk Unfollow by directing an AI coding assistant

## Summary

I follow roughly 900 accounts on X. Over the years the list filled up with meme pages, celebrities, brands and political accounts I no longer wanted, and the people I actually cared about got buried. X has no bulk tools for this, and the third-party services that offer them want your login.

I did not write the code. I defined the problem, the requirements and the constraints, judged every intermediate result, and made the product decisions; the implementation was written by [Claude Code](https://claude.com/claude-code) (Anthropic's Claude Opus) working on my computer. This document describes what I asked for, how the requirements changed as I saw results, and the prompting approach that got a usable tool out of it.

**Result:** a Chrome extension that imports the official X archive, sorts every followed account into one of 55 categories with local rules, lets you pick categories and review them account by account, and unfollows through a single paced queue with pause, resume and a report. No server, no AI service at run time, and designed to WCAG 2.2 for readability.

## 1. Starting point

The project began as a clean-up of my Instagram following, done with a small Chrome extension: a floating panel that listed accounts from a CSV in batches of 50, let me mark the ones to keep, and unfollowed the rest. It worked, so I asked for the same on X.

**The first request, in short:**

> I downloaded my Twitter data. Like we did for Instagram, find who I follow, convert it to CSV with the relevant columns (add any extra columns you find useful), and build a similar tool so I can do the unfollowing myself.

## 2. Initial requirements

| Requirement | Why |
|---|---|
| Start from the official X archive, not a scraper or an API key | No third party gets my login or data |
| A CSV I can open and edit, with useful columns | The file is the record of every decision |
| Reuse the Instagram workflow: review in batches, keep some, unfollow the rest | It had already proven itself |
| I press the button; nothing is unfollowed without my review | Mistakes are hard to undo, re-following people is awkward |

The archive turned out to list followed accounts by **number only**: no names, no bios. So the first design added an "enrich" step: a background tab visits each profile and saves name, bio, follower count and blue tick into the CSV. The archive does contain useful signals, though: who follows me back, who I muted or blocked, and how often I replied to, mentioned, reposted or messaged each account. Those became columns and, later, the "always keep" rules.

## 3. How the requirements evolved

Each row is something I noticed while testing, what I asked for, and what changed.

| What I saw | What I asked | Outcome |
|---|---|---|
| Unfollowing failed for every account | "Maybe the button is in a different place when the account has a Subscribe button." Then: "It is not due to rate limit." | Investigation showed X had shipped a new web layout without the `data-testid` hooks the tool relied on. The worker was rewritten to find buttons by visible text and labels, and to verify the account by its numeric id. |
| A second x.com tab showed the same unfollow run | "Don't change code yet. Give me your opinion and mock-ups of the options." | Three options were mocked up. I chose a Chrome **side panel** plus one pinned **worker tab** fed by a **queue**: only one tab ever acts, and adding more accounts just extends the queue. |
| Batches of 50 were awkward | "Each page should hold one category, not just 50." | One page per category. |
| Hard to find a specific account | "Sort by followers, by name, show the blue tick, and let me search by @handle or name." | Sorting, search across categories, verified badge. |
| Some accounts are withheld in my country and cannot be opened | "Delete those accounts from the list." | Removed, and the worker now recognises "withheld" pages so a run never gets stuck on them. |
| The categories had been assigned by the AI reading bios during our session | "I should not be asking AI to create this CSV. The tool should import the archive itself." | The archive import was moved into the extension (reads the zip inside Chrome), and categorising became local keyword rules. No AI and no Python needed at run time. |
| Picking categories should feel interactive | "Let users tap categories, see the count grow, see what they added in a side area, and undo." | A category picker with whole-group switches, a running total, undo and saved lists. |
| Low contrast and small text | "Follow WCAG 2.2: contrast, font size, button sizes. It should work for older people too." | A redesign: 17px text with larger options, 44px targets, every color pair checked, states never shown by color alone. |
| Some screens wasted space; the dropdown opened in the wrong place | Detailed review notes with screenshots | Collapsing review header, search on one row, category and sort side by side, custom dropdowns, icon toggle for keep / unfollow. |
| X may stop a long run | "Let me pause, save the queue, resume later, and give me a report at the end." | Pause, Save & stop, resume after a Chrome restart, report screen and report CSV. |

## 4. Prompting approach

What worked, in order of impact:

1. **Ask for opinions and mock-ups before code.** For every structural change I said "don't change the code yet, explain the options and show mock-ups". Picking between concrete pictures is faster than reviewing code, and it avoided building the wrong thing twice.
2. **Describe the symptom, not the fix.** "Unfollowing isn't working" plus a log was more useful than guessing a cause. When the assistant assumed rate limiting, I pushed back with what I saw, and the real cause (a new X layout) was found by inspecting the live page.
3. **Answer decision questions explicitly.** The assistant ended proposals with numbered questions (pick whole groups or single categories? can mutuals be unfollowed?). Short, direct answers ("both; whole group overrides", "yes, but in a separate Mutuals group") became fixed requirements and were written into the code and the design.
4. **Set constraints as non-negotiable.** "Nothing goes to an AI service." "Follow WCAG 2.2." "Use this icon; you may resize it but don't change how it looks." Clear constraints removed whole classes of wrong answers.
5. **Review with screenshots.** Annotated screenshots of the design ("remove the tick", "the count shouldn't have a background", "this takes two rows") produced precise changes.
6. **Pause development to finalise design.** Once the feature list was clear, I stopped the build, iterated only on an interactive design prototype in light and dark themes, approved it, and then asked for the build. The build then needed almost no rework.
7. **Ask for honesty about evidence.** The assistant was instructed to verify claims against code or command output, mark unverified ones, and never call something "fixed" without running it. Every round ended with what was tested and what was not.

**Example prompts** (lightly edited):

> "If a user has a subscription option the button is in a different position, otherwise it's beside the Message button. I believe unfollowing is not working because of that."

> "Don't make any changes in code yet. Tell me your opinion, and create mock-ups of these two options or some other option you would suggest."

> "Once the user has saved categories, save them locally so they don't have to choose again, with an option to edit or delete a saved group."

> "Use WCAG 2.2 for accessibility, color contrast, font size and accessibility of the buttons. It should be easy to use for seniors."

> "This single tool will be used for Instagram as well. Show a parallel screen for Instagram in the same design."

## 5. Key decisions

| Decision | Choice |
|---|---|
| Where the UI lives | Chrome side panel (never reloads), one pinned worker tab |
| Data source | Official X archive, read inside Chrome |
| Categorising | Local keyword rules, one main category per account, no AI |
| Picking | Single categories and whole groups; a group overrides its categories |
| Always kept | People you interact with (3+ replies, mentions, reposts or DMs) and small personal accounts |
| Mutual follows | Can be unfollowed, but only through their own Mutuals group |
| Before unfollowing | Always a Review step, with everything pre-selected |
| Paused queue | Waits for the user; no notifications, no automatic restart |
| Report | Asks for a folder once, then saves every report there |
| Look | System font, one theme button (light / dark / auto), text size button, 17px base |
| Platforms | One extension; Instagram next, sharing the same screens |

## 6. Categories

55 categories in 13 groups. Each account gets exactly one.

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
| Mutuals | Mutual follows |
| Unsorted | No category matched |

The size was chosen deliberately: fewer than about 20 categories lumps unrelated accounts together (cricket fans rarely want football gone too), while hundreds would be too many to pick from on one screen.

## 7. The finished flow

1. Install the extension (Chrome 114+, Developer mode, Load unpacked).
2. Download your X archive.
3. Import it in the side panel and save the list.
4. Look up names and bios.
5. Pick categories or whole groups; save the picks as a list.
6. Review each category; keep anyone you want.
7. Unfollow through the queue; pause, save and resume as needed.
8. Read the report; re-import a newer archive months later to update the same list.

## 8. Testing

- Archive import was checked against the original Python version on a real archive: identical output for every account.
- The queue logic was tested with a simulated Chrome API: pause, save and stop, resume after a browser restart, auto-pause after five failed loads, discard.
- The side panel was tested end to end in a browser with the real queue code and simulated file pickers and worker tab: import, picking, saved lists, review, sorting, search, keeping, queueing, pausing, finishing, saving the report, merging a newer archive, and an injection attempt through a display name.
- Every color pair was measured for WCAG contrast in both themes; every control was measured for the 44px target size.

## 9. What I would tell someone trying this

- Treat the assistant like a capable engineer who has never seen your screen: show it what you see.
- Decide on the experience first, in a prototype, then build.
- Write constraints down once and repeat them when they matter.
- Keep a single source of truth on your side (here, a CSV) so every step is inspectable and reversible.

## 10. Instagram (beta)

The same extension now handles Instagram. The platform is chosen in the panel header, and each platform keeps its own list, picks and saved lists.

- **Import:** Instagram's own data download in JSON format. Followed accounts, followers, close friends, blocked and restricted accounts come from `connections/followers_and_following/`; likes and comments per account come from `your_instagram_activity/`. Meta's exports encode emoji and accents incorrectly, so the importer repairs them.
- **Always kept:** close friends, accounts whose posts you liked or commented on three or more times, and small personal accounts. Mutuals stay a separate group.
- **Pacing:** the same timings as X (about 0.5–1 seconds between accounts, set in one place). Instagram limits unfollowing sooner than X, so the worker pauses immediately on "Try again later" or when the browser is not logged in.
- **Status:** the import is tested on a real download; the live unfollow steps on instagram.com still need testing, hence "beta".

## What's next

- Test Instagram on the live site and take it out of beta.
- Reading the last-post date during look-up so "Inactive for a year or more" can be filled.
- Publishing to the Chrome Web Store, which needs its own icon (the current one shows platform logos) and a privacy policy.
