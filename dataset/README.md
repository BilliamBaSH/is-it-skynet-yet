# Papers that mention AI and consciousness, 2018 to 2026

A list of 10,770 papers, preprints, books and chapters whose title or summary talks about AI and consciousness. It's a student project by BilliamBaSH, made for "Is it Skynet yet?" (https://is-it-skynet-yet.pages.dev). No researcher has checked it.

**Who did what:** I'm BilliamBaSH, and "I" in here is me. Scripts collected the papers and wrote the files. Claude, an AI made by Anthropic, wrote the scripts and most of this guide, and it sorted the papers. Astra, an AI made by OpenAI, reviewed the dataset on Dec 24, 2026. It sorted the papers too, and so did Gemini, an AI made by Google. Each one has its own column in `sorted.csv`. All Gemini does here is sort papers.

**Version:** the papers were collected on 2026-12-24. A second search on 2026-12-25 added 21 that never say "conscious" or "sentient," only "subjective experience," and moved 17 from loose to close. All three AIs have sorted the first 4,524 close matches. Only Claude has read those 38 so far, so the other two say `not read`.

## Read this first

**This is a list of papers that use the words. It isn't a list of papers that say AI is conscious, and many aren't about that at all.** Claude, an AI, read a random 200 to see how good the match is:

| `match` | Papers | Really about AI consciousness, in that sample | So in the whole file, probably |
|---|---|---|---|
| `close` | 4,562 | 77 of 150 | 2,000 to 2,700 |
| `loose` | 6,208 | 4 of 50 | 200 to 1,200 |

The sample is from before the second search. It read mostly from titles and short extracts. Then it read 45 of the 200 again in full and changed 3 of them. No person has checked it, so treat the last column as a rough guess.

## The files

- **`papers.csv`** has one row for each paper.
- **`abstracts.csv`** has the summaries I'm allowed to share, 5,504 of them. Join it to `papers.csv` by `id`.
- **`sorted.csv`** has the close matches an AI has read so far, and what it called each one.

They all open in Excel and Google Sheets. They're UTF-8.

| Column | What it means |
|---|---|
| `id` | OpenAlex's ID for the paper, or `arxiv:` and arXiv's ID |
| `title` | The title |
| `authors` | Up to 20 names, split by semicolons. "and others" means there were more |
| `date` | The day it came out, as the source lists it. Some sources only know the year and put January 1 |
| `type` | What OpenAlex calls it: article, preprint, book-chapter and so on |
| `where` | The journal, publisher or archive. Blank if it isn't listed |
| `link` | Where to read it. It's the free copy if there is one |
| `doi` | The paper's permanent ID, if it has one |
| `free_to_read` | `yes` if OpenAlex or arXiv says there's a free copy |
| `match` | `close` if it has a phrase like "AI consciousness" or "sentient AI", the title names both, or it talks about AI having or lacking subjective experience. `loose` if both ideas only turn up somewhere in the title or summary |
| `licence` | The license listed for a free copy, or `not listed` |
| `abstract_shared` | `yes` if the summary is in `abstracts.csv`. If not, why |
| `record_from` | OpenAlex or arXiv |
| `abstract` | The summary (only in `abstracts.csv`) |

## How the papers are sorted

`sorted.csv` has `id`, `date`, `title` and `link`, then a column for each AI: `claude` is Claude Opus 5.6, made by Anthropic, `astra` is GPT-6.3 Astra, made by OpenAI, and `gemini` is Gemini Helium on high, made by Google. Each one got the same rules and never saw the others' answers. If it says `not read`, that AI hasn't gotten to it.

| Label | When |
|---|---|
| `yes` | It says, or clearly implies, that some AI today is conscious |
| `no` | It says today's AI isn't, can't be, or very likely isn't |
| `unsure` | It says nobody knows, or it's too early to tell |
| `none` | It's about AI and consciousness, but there's no answer to that in the part the AI read |
| `off` | It isn't about AI being conscious |

- **It's a quick read.** They go by the title and up to two sentences of the summary, not the paper. They miss answers that are deeper in, and some calls are wrong.
- **No person has checked any of it.** A label is an AI's guess about a paper, not what the author told us.
- **The order is random,** so the part that's done is a fair sample of the close matches.
- **Anybody can upload a paper.** Several of the yes papers are by people writing about an AI they built or talked to, and most of these were never reviewed. So don't read the count as what scientists think.
- **It doesn't feed the site's score.** That only uses the expert pieces.

If a title or summary starts with `=`, `+`, `-` or `@`, a script put a `'` in front so a spreadsheet doesn't run it as a formula.

## How it was collected

On Dec 24, 2026, a script asked OpenAlex for everything in English since Jan 1, 2018 that matched any of these. Papers that need a subscription are in too.

- **Title or summary has one of these phrases:** AI consciousness, artificial consciousness, machine consciousness, conscious AI, AI sentience, sentient AI, LLM consciousness, conscious machines, machine sentience, artificial sentience, AI welfare, digital minds, synthetic consciousness, conscious robots, digital sentience.
- **Title or summary has** consciousness or sentience, and "artificial intelligence" or "language models".
- **Title has** consciousness, conscious, sentience or sentient, and one of: AI, artificial, machine(s), robot(s), chatbots, LLM(s), "language models", ChatGPT, computational. A few of those pairs were only searched with some forms of the word.

On Dec 25, 2026, a second script asked OpenAlex and arXiv for "subjective experience" along with AI, language models, machines, robots or chatbots. That turns up a lot of papers about people's experience of using AI, so it only kept the ones with wording like "subjective experience in AI," "artificial subjective experience" or "AI systems lack subjective experience."

The first script also asked arXiv for papers with consciousness or sentience in the summary, or "conscious" in the title, along with AI, language models or machines.

Then it:

1. dropped copies, meaning the same title and first author,
2. dropped papers where the words for AI and for consciousness didn't both turn up,
3. took out email addresses and phone numbers from titles and summaries.

## Known gaps

- **English only,** and OpenAlex sometimes gets the language wrong.
- **Lots of false matches.** "Privacy-conscious AI" and "disorders of consciousness" both get in.
- **Copies slip through.** The same paper under a new title counts twice, and so do some new versions.
- **Many papers were never reviewed by anybody.** About a third of the close matches are on Zenodo, where people upload their own work.
- **2026 looks bigger than it may be.** More than half the file is from this year. Some of that is more interest, and some is more people uploading things.
- **Other wording gets missed.** A paper that only says "moral patienthood" or "what it's like to be" an AI isn't in here.
- **No news, blogs, podcasts or social media.**
- **The script didn't search** Semantic Scholar or PubMed directly.
- **Names can be wrong.** OpenAlex sometimes mixes up people with the same name.

## What you're allowed to do with it

| Part | Terms |
|---|---|
| Titles, names, dates, links and the rest from OpenAlex | [CC0](https://creativecommons.org/publicdomain/zero/1.0/), so no limits |
| The same fields from arXiv | [CC0](https://info.arxiv.org/help/api/tou.html). Thank you to arXiv for its open data |
| Each summary in `abstracts.csv` | Its own license, in the `licence` column. For `cc-by` and `cc-by-sa`, credit the authors and link the paper. For `cc-by-sa`, share your version the same way |
| `match`, the labels in `sorted.csv`, and the choice of what's in | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Use it for anything, just credit "BilliamBaSH, Is it Skynet yet?", link https://is-it-skynet-yet.pages.dev and say if you changed it |

I only share a summary if the license OpenAlex lists is CC BY, CC BY-SA or public domain. Everything marked non-commercial, no changes, "other" or not listed is left out. Nobody checked each license by hand. If yours is here and shouldn't be, tell me through the box on the site and I'll take it out.

## How to cite it

> BilliamBaSH (2026). *Papers that mention AI and consciousness, 2018 to 2026* (version 2026-12-25) [Data set]. Is it Skynet yet? https://is-it-skynet-yet.pages.dev

Please cite OpenAlex too, since most of the records are theirs:

> Priem, J., Piwowar, H., & Orr, R. (2022). *OpenAlex: A fully-open index of scholarly works, authors, venues, institutions, and concepts.* arXiv. https://arxiv.org/abs/2205.01833
