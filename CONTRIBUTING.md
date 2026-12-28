# Contributing

The most useful thing you can do is prove something wrong. You don't need to write code for that.

## Good places to start

- **Read some of the pieces yourself.** So far only AIs have sorted them. Pick 20 from [`math/data/experts.json`](math/data/experts.json), sort them with [`math/GUIDE.md`](math/GUIDE.md) before you look at [`labels.json`](math/data/labels.json), and open an issue with where you disagree.
- **Look at who gets left out.** [`math/data/left-out.json`](math/data/left-out.json) has every piece the rule skipped and why. Some of them lean toward yes. If the rule is unfair to somebody, say so.
- **Try it on an iPhone.** I couldn't, so these still need somebody to check them: sharing your result into Messages, saving the picture, scrolling with your thumb on a colored scale, the largest text size, and VoiceOver. Say what broke in [an issue](https://github.com/BilliamBaSH/is-it-skynet-yet/issues/new/choose) or in [the box on the site](https://is-it-skynet-yet.pages.dev/math#wrong). Finishing Who's home? counts as a real vote, so please only do that once.

## Things that don't change

- Every number and claim on the page has a real link and a date.
- Nobody changes a rule, a cutoff or a search to get the word they'd like. Any change to them is a new version in `math/data/method.json`, with what it did to the answer.
- Expert pieces are picked by the rule in `math/data/expert-rule.json`, never one by one.
- Visitor votes and the AIs' own answers never count toward the big word.
- Nothing is collected from X, Reddit or other social media.
- The front page has to make sense to somebody who knows nothing about AI. Anything that needs explaining goes on the math page.

## Working on the code

You need Node 22.22 or newer.

```
npm install
npm run lint
npm test
```

`npm run format` fixes the layout for you. A wrong number is fixed in `math/`, and the words, colors and layout are fixed in `site/`. If the site needs something new from the math, add it to `contract/check.mjs` first. Don't edit `math/out/` by hand, because `npm run math` writes it.

If you change the voting rules or `site/public/store.js`, run `npm run test:rules` too. It needs the Firebase tool and Java. If you change `model-panel/`, run `npm run test:panel`. The kit's own scripts keep their old layout on purpose: the saved plans hold a fingerprint of each one, so changing them breaks the check on the answers.

What you send in goes out under the same license as the rest of the code, [AGPL-3.0-or-later](LICENSE).

Using an AI to help is fine, since I did. Check what it gives you, and say so in the pull request.
