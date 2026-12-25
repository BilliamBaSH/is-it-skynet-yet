# The model panel

Any number of AI models answer the same 13 questions alone, talk it over, then answer alone again. The script keeps every word and works out who said what, who agreed and who changed their mind.

**Three real models have been asked by hand,** GPT, Claude and Gemini, on Dec 24, 2026. Their answers are in `results`. The paid route has only run on made-up answers.

Start with `RUN-GUIDE.md`. It needs Node 22.2 or newer and nothing else to install.

## Add a model

Each model is one line in `panel.json`, under `models`:

```
{ "id": "example-5", "label": "Example 5", "short": "Example", "lab": "Example Lab", "app": "Example", "api": "other", "url": "https://api.example.com/v1", "key": "EXAMPLE_API_KEY", "in": 2, "out": 6 },
```

| Part | What it is |
|---|---|
| `id` | The exact name the API uses |
| `label`, `short` | The full name, and the short one for headlines |
| `app` | The app's name, for asking by hand. An app-only model needs just `id`, `label`, `short`, `lab` and `app` |
| `api` | `openai`, `anthropic`, `google`, `xai` or `deepseek`. Use `other` with `url` and `key` for any service with an OpenAI-style address |
| `in`, `out` | Dollars for a million tokens, from the maker's price page |

A model in Ollama needs no line: `--via local --models llama3.2`. Up to five models share one table. From six, they split into tables of three or four that change every session, so the talk stays short.

## Runs that cost money

Keys go in a file called `.env` in this folder, one to a line, like `OPENAI_API_KEY=` and then the key. Open it with `notepad .env`. Never put a key in a chat.

```
node panel.mjs plan small-1 --set cheap --sessions 3
node panel.mjs run small-1 --yes --max-dollars 3
```

Nothing paid starts without both `--yes` and a limit, and the script stops before a message could pass it.

| Run | Plan it with | Guess |
|---|---|---|
| Free try, three copies of one model | `--twins gemini-helium --free --sessions 1` | Free, on a Gemini key with no billing |
| Small panel | `--set cheap --sessions 3` | $1.05 |
| Full, cheaper models | `--set cheap` | $6.31 |
| Full, newest models | `--set newest` | $18.36 |

The real price could be half or double, because nobody knows yet how long the models will think. On Gemini's free tier, Google may use what's sent to improve its products.

## What's saved

Each run is a folder in `runs`:

| File | What it holds |
|---|---|
| `plan.json` | Who's asked, what, in which order and how it's counted. Made before the first answer, and never changed |
| `log.jsonl` | Every message and answer, plus every failed try, refusal, setup and session done over. Lines are only added. Each one carries the fingerprint of the line before it |
| `pictures/` | Your screenshots. Each one's fingerprint is saved with its answer |
| `answers.csv` | One row per answer, for a spreadsheet, R or Python |
| `result.json` | What the site shows. Worked out from the log, and always the same |

`check` finds missing, doubled or changed data, and plays the run again to show that every message was the one planned. It can't show that a person was honest. The dated plan and the pictures are there for that.

## Sorting the written answers

`node panel.mjs score NAME` writes `for-people.csv`, 30 answers with the names hidden for a person to sort. It also prints what two outside models would cost. They have to come from labs that aren't on the panel: `--by grok-4.7,deepseek-v4-pro`. Add `--yes --max-dollars 1` to run them. Then `node panel.mjs people NAME` compares the two.

## What's where

| File | What it holds |
|---|---|
| `questions.json` | The 13 questions, their sources, what was changed, and the three lead-in wordings |
| `panel.json` | The models, prices and settings |
| `prompts.mjs` | Every message the models get, who sits where, and how answers are read |
| `result.mjs` | Every scoring rule. No AI decides anything here |
| `core.mjs`, `log.mjs` | The plan, the run and the record |
| `ask.mjs`, `hand.mjs`, `ROUTES.md` | The ways to reach a model, and what each maker allows |
| `check.mjs`, `pack.mjs` | The check and the reviewer's zip |
| `RESULT-SHAPE.md`, `result-example.json` | The result the site shows, with invented answers |

Tests: `node --test`

An AI made by Anthropic helped write this kit, so an Anthropic model on the panel should never be the one that sorts the answers.
