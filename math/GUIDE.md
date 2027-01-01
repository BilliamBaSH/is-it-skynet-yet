# How to read an expert's piece

Every reader follows these, whether it's an AI or a person. Change one and the method gets a new version number.

`node math/experts.mjs` only saves pieces that already pass the first three parts of the rule: the author, free to read, the last 90 days. An author passes with an earlier paper, or a job printed on this one, in one of the fields in `data/expert-rule.json`. A reader settles the fourth: does it say whether today's AI is conscious?

## Three steps

1. **Is it about AI that exists today being conscious, sentient or having experiences?** If it isn't, it's `off`.
2. **What does the author say about it?** Go by what's in front of you, which is usually the title and the summary. Don't look the author up, and don't guess from their other work.
3. **Pick one.**

| Side | When | Made-up example |
|---|---|---|
| `yes` | They say, or clearly imply, that some AI today is conscious | "This model has experiences, and here's why." |
| `no` | They say it isn't, can't be, or very likely isn't | "It predicts the next word. Nobody's in there." |
| `unsure` | They say nobody knows, or that we can't tell yet | "No test we have can settle it." |
| `none` | It's on topic, but there's no answer in it | "A survey of 40 papers on AI consciousness." |
| `off` | It isn't about AI today being conscious | "AI will be conscious one day." |

`none` and `off` are saved and never counted. Give a short reason for each, in your own words.

## Hard ones

- **"Extremely unlikely"** is a no. A chance somewhere from 10 to 90 percent is unsure.
- **A reason no AI built this way could be conscious** is a no, if it covers today's AI.
- **Knocking down one argument for no**, without saying yes, is unsure.
- **"We should be careful in case it is"** is unsure.
- **Why people think AI is conscious** is `off`, unless the author also says if they're right.

## Two readers, kept apart

Each reader gets the same words and these same rules, and never sees what the other said. When both have read a piece, each one's answer is worth half. If one of them finds no answer in it, it stays out. Two AIs agreeing isn't proof. Nobody has checked their work yet.

When they disagree, they can talk it over afterward. What they said goes in `math/data/expert-talk.json`, in their own words, with where each one ended up. The page shows it next to the score. It never changes the score or either first answer.

## The Monday and Thursday check

From the main folder:

```
node math/experts.mjs
node math/experts.mjs --words claude
node math/experts.mjs --add claude read.json
node math/build.mjs
npm test
npm run build
```

The first one looks for new pieces. `--words` prints the ones that reader hasn't read, and `--add` saves what it said. Do those two for each reader in `data/expert-rule.json`.

- **Nothing new:** stop there. Nothing gets published.
- **The big word would change (“They don’t agree.” counts as a change), or a test fails:** stop there. A person looks at it before it goes up.
- **One reader can't be reached:** save the other's calls. The new pieces wait and don't count.
- **A run was missed:** nothing to fix. The search always covers the whole 90 days.
- **Merge to `main` at most once a day.** Every merge publishes the site.

## News about superintelligence

This one is my rule, from Dec 25, 2026. It's in `data/super-news.json`, with the outlets and the list. I treat "is superintelligence here?" as the same question as "is AI conscious?", and the page always says that's my view.

1. **The headline only gets an article in the door.** Add every one that fits the rule, not just the good ones, with its real headline, date and link. Never pick an answer from the headline.
2. **Then somebody reads the article.** Does it say superintelligence is here now?

| Side | When |
|---|---|
| `yes` | It says superintelligence is here now |
| `no` | It says not yet, never, or that it's hype |
| `unsure` | It says nobody can tell, or it goes both ways |
| `none` | It never says. It's saved and not counted |

The answer can be plain or clearly implied. Writing about it as something that may come one day is a `no`, because that means not yet. Using the word without placing it now or later is a `none`. A tool for one field, like "medical superintelligence," is `off`, unless the piece also answers for AI in general. Go by what's in front of you, and don't guess from a title.

3. **Check the outlet's terms first.** If they don't let AIs read its articles, don't open it. A person reads it, or it waits. If they do, Claude and Astra each read it alone and each one's answer is worth half.

Save an answer on the article in `list`: `"calls": { "claude": { "side": "no", "why": "Says it's years away." }, "astra": { ... } }`, or `"calls": { "person": { ... } }` when a person read it. A person's answer counts by itself.

**Free papers and essays** are in too. `node math/super.mjs` finds them, with the same sources and the same author check as the expert pieces, when the title or address says "superintelligence" or "superintelligent." They're in `data/super-pieces.json`. Each person counts once, with their latest one. Claude and Astra both read them by the table above:

```
node math/super.mjs
node math/super.mjs --words claude
node math/super.mjs --add claude read.json
```

The group sits out until 10 have been read. If that would change the big word, stop there. A person looks at it before it goes up.

## Real cases

`data/cases.json` has real cases of AI doing something nobody asked for. They're on the front page and never feed the score. The rule is in the file: start from the hacks that the Centre for Long-Term Resilience's report tells the story of, not ones it only names, and keep every one that whoever ran the AI, got hit by it, caught it or looked into it told first-hand, outside social media. Don't add or drop one because of how scary it is, and don't turn the list into a count or a trend.

Look again only when that group puts out a new report. Each case needs its catch, and an entry called `case-<id>` in `site/proof.json` with the same link, the same words and a short quote.

## Real cases

`data/cases.json` has real cases of AI doing something nobody asked for. They're on the front page and never feed the score. The rule is in the file: start from the hacks that the Centre for Long-Term Resilience's report tells the story of, not ones it only names, and keep every one that whoever ran the AI, got hit by it, caught it or looked into it told first-hand, outside social media. Don't add or drop one because of how scary it is, and don't turn the list into a count or a trend.

Look again only when that group puts out a new report. Each case needs its catch, and an entry called `case-<id>` in `site/proof.json` with the same link, the same words and a short quote.

## Surveys other people ran

`data/surveys.json` has published surveys that ask people about AI being conscious. They're on the math page and never feed the score. This looks for new ones, and it's free:

```
node math/surveys.mjs
```

It prints the last 30 days and saves nothing. Read a survey before you add it, and copy how people were asked, how many answered and what's wrong with it. Set `read` to `paper` or `summary`, whichever you read. Never put a "plain yes" number next to an "even a little" number as if they're the same question.

## Sorting the big list of papers

`dataset/papers.csv` is the long list, and `data/paper-labels.json` keeps what each AI called a paper, with the same five answers. It's a quick read of the title and a line or two of the summary. It never feeds the score.

```
node math/dataset.mjs --add claude read.json
node math/build.mjs
npm test
npm run cloudflare
```

`read.json` looks like `{ "W123": "no" }`. A bad ID or answer stops the whole batch. Read them in random order, so a half-done list is still a fair sample. To undo a bad one, revert its commit.
