# Is it Skynet yet?

**[is-it-skynet-yet.pages.dev](https://is-it-skynet-yet.pages.dev)** asks one question: is AI conscious right now? It answers with a big word on a terror-alert scale, and the word moves when the numbers do.

<a href="https://is-it-skynet-yet.pages.dev">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/front-page-dark.png">
  <img src="docs/front-page-light.png" width="812" alt="The front page on January 1, 2027. The big word is “Not right now.” Under it, two dials say how many people think AI is conscious, 17% of US adults and 0% of 29 expert pieces. A third says how big a job it can do, 40 hours.">
</picture>
</a>

The answer is what people believe, not what's true. Nobody has a test for that, and this isn't one.

This is a student project. Claude, an AI made by Anthropic, wrote the code and most of the words, and no researcher has checked any of it. An AI helping to count who thinks AI is conscious is a little funny, and it's also a real problem, so every label it gave is in here for you to check.

## What it said on January 1, 2027

| What goes in | Yes | Not sure | No | Counts? |
|---|---|---|---|---|
| A poll of 1,344 US adults | 17% | 35% | 48% | Yes |
| 29 papers and essays by experts, from the last 90 days | 0% | 52% | 48% | Yes |
| 6 papers and essays on whether superintelligence is here | 0% | 0% | 100% | Not until there are 10 |
| ChatGPT, Claude and Gemini, asked 3 times each | | | | Shown, never counted |

Each group gets its own number, and nothing gets averaged. The scale has five steps of 20 points, and the number that counts is how many said yes. 17 and 0 are both under 20, so they land on the same step and the word is "Not right now." If they ever land on different steps, it says "They don't agree."

There's another dial for what AI can do. METR, a group that tests AI, found the best one finishes a 40-hour computer job about half the time. Being good at work doesn't mean it's awake, so that number never touches the big word.

## What's weak about it

- **The poll is close to the line.** It's 3 points from the next step, and it's only good to about 3 points either way. So the next poll could split the word by luck, without anybody changing their mind. The site also works the word out eight other ways, and two of them change it.
- **AIs sorted the experts.** Claude and Astra, an AI made by OpenAI, each read the pieces without seeing the other's answers. They read the summary for most of them, not the whole paper. No person has checked their work.
- **The words don't match.** The poll asks about "sentient" and most experts write about "conscious." Philosophers don't treat those as the same thing.
- **Superintelligence is in there because of me.** I think arguing about whether it's here is arguing about consciousness. Plenty of people would say something can be smarter than us and still feel nothing.
- **The experts picked themselves.** These are people who chose to write about it, in English, somewhere free to read. That isn't what experts think in general.

The rest is under [Check our math](https://is-it-skynet-yet.pages.dev/math.html). Every change to the method since the first version, and what it did to the answer, is in [`math/data/method.json`](math/data/method.json).

## The papers

[`dataset/`](dataset/README.md) lists 10,770 papers, preprints, books and chapters from 2018 to 2026 that mention AI and consciousness, with what each AI called the close matches. Many aren't really about it, and [the guide](dataset/README.md) says how many are likely to be. None of this counts toward the big word.

You can also [explore them on the site](https://is-it-skynet-yet.pages.dev/explore), by date, by where they were posted and by which AI read them. 161 are left out of that page for now. They're also expert or superintelligence pieces, and those are held back so a person can read some of them without seeing what the AIs said.

## How it's put together

| Folder | What it does |
|---|---|
| [`math/`](math/README.md) | Finds the expert and superintelligence pieces, keeps the polls, and works out the answer |
| [`site/`](site/README.md) | The pages, the votes and the arguments |
| [`contract/`](contract/check.mjs) | Checks the two files that pass between them, `results.json` and `papers.json` in `math/out/` |
| [`dataset/`](dataset/README.md) | The list of papers |
| [`model-panel/`](model-panel/README.md) | A separate kit that asks AI models the same questions and saves every answer |

The math never touches the page, and the page never works out a number, except on the explore page, where your browser counts the papers you picked. There's no framework, and the site is plain files. Firebase only counts votes and holds arguments until they're approved.

## Run it

You need Node 22.22 or newer.

```
npm install
npm run build
npm run preview
```

`build` works out the answer and writes the site to `site/public`. `preview` writes `site/preview.html`, one file with the front page and the math page in it that you can open without a server. Votes in the preview stay on your computer.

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

This is a copy of the code from January 1, 2027, with the same data as commit `de6f38c` of the private one that the live site is built from. The site's [version file](https://is-it-skynet-yet.pages.dev/version.json) says which commit, method and date it's on, so you can tell if it's gotten ahead of this.
