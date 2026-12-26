# Is it Skynet yet?

**[is-it-skynet-yet.pages.dev](https://is-it-skynet-yet.pages.dev)** asks one question: is AI conscious right now? It answers with a big word on a terror-alert scale, and the word moves when the numbers do.

<a href="https://is-it-skynet-yet.pages.dev">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/front-page-dark.png">
  <img src="docs/front-page-light.png" width="812" alt="The front page on December 25, 2026. The big word is “Not right now.” Under it, one dial says how much people think AI is conscious, 8.5 out of 100, and the other says how big a job it can do, 40 hours.">
</picture>
</a>

The answer is what people believe, not what's true. Nobody has a test for that, and this isn't one.

This is a student project. Claude, an AI made by Anthropic, wrote the code and most of the words, and no researcher has checked any of it. An AI helping to count who thinks AI is conscious is a little funny, and it's also a real problem, so every label it gave is in here for you to check.

## What it said on December 25, 2026

| What goes in | Yes | Not sure | No | Counts? |
|---|---|---|---|---|
| A poll of 1,344 US adults | 17% | 35% | 48% | Half the score |
| 30 papers and essays by experts, from the last 90 days | 0% | 47% | 53% | Half the score |
| 5 papers and essays on whether superintelligence is here | 0% | 0% | 100% | Not until there are 10 |
| ChatGPT, Claude and Gemini, asked 3 times each | | | | Shown, never counted |

The score is the average of the two yes numbers, so 17 and 0 make 8.5. Each word covers 20 points, and anything under 20 is "Not right now."

There's a second dial for what AI can do. METR, a group that tests AI, found the best one finishes a 40-hour computer job about half the time. Being good at work doesn't mean it's awake, so that number never touches the score.

## What's weak about it

- **The average is made up.** Nothing in statistics says a poll and a pile of papers should each get half. The site works it out eight other ways and shows you all of them.
- **AIs sorted the experts.** Claude and Astra, an AI made by OpenAI, each read the pieces without seeing the other's answers. They read the summary for most of them, not the whole paper. No person has checked their work.
- **The words don't match.** The poll asks about "sentient" and most experts write about "conscious." Philosophers don't treat those as the same thing.
- **Superintelligence is in there because of me.** I think arguing about whether it's here is arguing about consciousness. Plenty of people would say something can be smarter than us and still feel nothing.
- **The experts picked themselves.** These are people who chose to write about it, in English, somewhere free to read. That isn't what experts think in general.

The rest is under [Check our math](https://is-it-skynet-yet.pages.dev/math.html). Every change to the method since the first version, and what it did to the score, is in [`math/data/method.json`](math/data/method.json).

## The papers

[`dataset/`](dataset/README.md) lists 10,770 papers, preprints, books and chapters from 2018 to 2026 that mention AI and consciousness, with what each AI called the close matches. Many aren't really about it, and [the guide](dataset/README.md) says how many are likely to be. None of this feeds the score.

## How it's put together

| Folder | What it does |
|---|---|
| [`math/`](math/README.md) | Finds the expert and superintelligence pieces, keeps the polls, and works out the score |
| [`site/`](site/README.md) | The two pages, the votes and the arguments |
| [`contract/`](contract/check.mjs) | Checks the one file that passes between them, `math/out/results.json` |
| [`dataset/`](dataset/README.md) | The list of papers |
| [`model-panel/`](model-panel/README.md) | A separate kit that asks AI models the same questions and saves every answer |

The math never touches the page, and the page never works out a number. There's no framework, and the site is plain files. Firebase only counts votes and holds arguments until they're approved.

## Run it

You need Node 22.22 or newer.

```
npm install
npm run build
npm run preview
```

`build` works out the score and writes the site to `site/public`. `preview` writes `site/preview.html`, one file with both pages in it that you can open without a server. Votes in the preview stay on your computer.

To run the tests:

```
npm test
```

## Found a problem?

If a number, a source or a label looks wrong, [open an issue](https://github.com/BilliamBaSH/is-it-skynet-yet/issues/new/choose) with a link that shows it. For something private, like a security problem, use [the box on the site](https://is-it-skynet-yet.pages.dev/math.html#wrong), which only I can read.

Want to change something yourself? [CONTRIBUTING.md](CONTRIBUTING.md) says how.

## What you can reuse

- **The code** is AGPL-3.0-or-later. Use it and change it all you want, but if you share a changed version, or run one as a site, you share its source too. The full text is in [LICENSE](LICENSE).
- **The papers list and the labels** have their own terms, in [the guide](dataset/README.md#what-youre-allowed-to-do-with-it).
- **The pictures of sources** in `site/public/proof` belong to whoever made them.
- **The font** is Overpass, under the [SIL Open Font License](site/public/fonts/OFL.txt).

This is a copy of the code from December 25, 2026. The live site is built from a private one, so it can get ahead of this.
