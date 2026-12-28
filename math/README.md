# The math

Works out the answer and saves it in `out/results.json`. It knows nothing about the page.

**The formula:** take the share of each group that says yes and see which fifth of 0 to 100 it lands in. If every group that counts lands in the same one, that’s the word. If they don’t, the level is `split` and the page says who says what. Nothing gets averaged across groups. A group counts once it has 10 pieces or answers from the last 90 days. The poll always counts. The AIs’ own answers never do.

## Commands

From the main folder:

```
node math/build.mjs
node math/experts.mjs
node math/ask-models.mjs --cost
node math/ask-models.mjs
```

- **build** turns `data/` into `out/`. Add `--dry` to print the answer and save nothing.
- **experts** looks for new pieces by experts and checks each author. The first run takes several minutes, and later ones only check what's new. `GUIDE.md` has the rest of its commands. It needs no key. If a proxy stands between you and the web, set `NODE_USE_ENV_PROXY=1`.
- **ask-models** asks every model the same question 20 times. All eight cost about $3.32 at prices checked Dec 23, 2026, guessing 1,200 tokens an answer.

To see another day's answer in PowerShell:

```
$env:TODAY='2027-01-20'
node math/build.mjs --dry
Remove-Item Env:TODAY
```

## Asking the models

Make a file called `.env` in this folder with a line for each key you have. It's ignored by Git.

```
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
GEMINI_API_KEY=
XAI_API_KEY=
DEEPSEEK_API_KEY=
```

Free ways in: Gemini Helium has a free tier (`node math/ask-models.mjs --only gemini-helium`), and any model you run in Ollama is free (`node math/ask-models.mjs --local llama3.2`).

## What's where

| File | What it holds |
|---|---|
| `score.mjs` | Every rule: the levels, the 90 days, when the groups agree, the other ways to do it, the job scale |
| `experts.mjs` | Finds expert pieces, checks their authors, and saves what each reader says |
| `super.mjs` | Does the same for papers and essays about superintelligence |
| `surveys.mjs` | Looks for new surveys that ask people about AI being conscious. It only prints them |
| `GUIDE.md` | How to read a piece, and the Monday and Thursday check |
| `data/expert-rule.json` | The rule, the search words, the fields, the AI companies and who reads |
| `data/experts.json` | Every piece whose author passed |
| `data/left-out.json` | Every piece we found and left out, and why |
| `data/author-checks.json` | Authors checked by hand because their record was thin or mixed up |
| `data/super-news.json`, `super-pieces.json` | The superintelligence rule, its news list, and the free papers and essays |
| `data/surveys.json` | Surveys other people ran. They never feed the score |
| `data/labels.json` | What each reader said, and why |
| `data/reads.json` | When each place was last looked at |
| `data/panel.json` | What the AIs said when I asked them |
| `data/method.json` | The method's version, what changed and what to poke at |
| `build.mjs` | Puts data and rules together into the results |
| `data/hidden.json` | Optional. A list of item IDs to leave out, like `["W7123456789"]` |
| `data/polls.json`, `skills.json`, `press.json` | Polls, METR's task lengths, press counts. Updated by hand |
| `data/releases.json` | Model launches. A new line starts a new round of votes on the site |
| `data/roster.json` | The models to ask, the exact question and the prices |
| `data/sources.json` | Every other source, and whether its link opened when we checked |
| `data/history.json` | The answer for each day it was worked out |

## When a new model ships

1. Add a line to `data/releases.json`.
2. Add it to `data/roster.json` and ask it.
3. `node math/build.mjs`

## Where expert pieces come from

- **OpenAlex**, a free index of research papers. It gives us the summary, the free link and what else the author has published.
- **The Conversation**, where people with university jobs write for everybody. We read its public feeds.

An author passes with at least one earlier paper, in a journal or at a conference, that OpenAlex files under one of the four fields. That's strict in one way that matters: a philosopher or a lawyer whose earlier papers sit in another field is left out, and so is anybody writing their first paper. `data/left-out.json` has them all.

We save links and our own short reasons, never the author's words.

Until Dec 24, 2026 this was news from 13 outlets. Only one of the articles we had came from an outlet on that list, most outlets don't let programs read their stories, and several have paywalls. X, Reddit, Hacker News and Bluesky were in earlier versions and came out the same day. X's developer guidelines say "Non-API automation (scraping, browser automation) results in permanent suspension." Reddit's user agreement doesn't allow collecting its content without permission.
