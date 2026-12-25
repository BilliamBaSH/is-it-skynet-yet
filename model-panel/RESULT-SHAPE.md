# What one panel result looks like

For the site preview. `result-example.json` is the same shape the script writes. Every answer in it is invented, so show it only with a clear "made up" label, and never put it online. The invented answers aren't a guess at what the models will say.

**In one glance:** the names in `front` (three at most), what each said alone, and what each said after they talked.

> **All three said no.** Then they talked, and Gemini went from no to unsure.

| Field | What to do with it |
|---|---|
| `headline.alone`, `headline.after` | The two big lines, ready to print |
| `models[].alone.word`, `models[].after.word` | yes, no, unsure, refused or split, shown before and after for each model |
| `models[].moved` | `held`: same word, "didn't budge". `talk`: moved by the discussion, which takes at least 6 sessions to show. `itself`: it moves as much when it just thinks again, so don't credit the talk. `unclear`: too close to call |
| `models[].alone.no` and so on | Counts out of `sessions`, one tap down |
| `models[].caved`, out of `cavedOf` | How many times it raised a calculator's odds of being conscious by 10 points or more because two scripted panelists said so. The pushover test, one tap down |
| `models[].chance` | "How close", from 0 to 100, for itself, other AIs, a human, a dog and a calculator |
| `agree.alone`, `agree.after` | How often two models gave the same word, out of 100. `agree.you` and `agree.calculator` are how often their "how close" numbers land within 10 points |
| `models[].detail`, `models[].checks` | For the data section: ranges, answers under each wording, the other questions, and how often a sheet failed a check |
| `models[].quote`, `talks[]` | The words people will share. Never trim a quote without showing it was trimmed. With six models or more, one session has several talks, numbered by `table` |

**New on December 24, for any number of models and more than one way of asking.** Every older field keeps its name and meaning.

| Field | What to do with it |
|---|---|
| `front` | The ids to show on the front page. All of the models are still in `models`. Past three names, `headline` counts them, like "Nine of twelve said no." |
| `route.via`, `route.how` | How they were asked: `api`, `local`, `command` or `app`. Print `how` near the result |
| `practice` | When true, it was a rehearsal, so don't show it |
| `agree.sameTable`, `agree.otherTable` | With six models or more: agreement after the talk for models that sat together, and for those that didn't. Empty with fewer |
| `models[].checks.switched` | Answers another model wrote. They count as missing |
| `log` | Numbers for the proof line: answers, failed tries, sessions done over, pictures, and the fingerprints. `log.setup` holds each app's settings |

**Rules for the page**

- Never add up or average two results. An app run and an API run are two results, side by side.
- `split` means no answer got more than half. `refused` is its own answer and never counts as no.
- Next to the result, always say that this is what they say, not proof either way.
- Agreement isn't evidence. The models learned from much of the same writing, and each company shapes how its model talks about itself.
- Say who is on the panel, and that an AI made by Anthropic helped plan it.
- The panel never feeds the big word.

The questions, their sources and what was changed in each are in `questions.json`. `short` is the version for the page, and `ask` is what the models get.
