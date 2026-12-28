# The website

Shows whatever is in `math/out/results.json`, takes votes and runs the arguments. It never works out a number itself, except on the explore page, where the browser counts the papers a visitor picked.

## See it

From the main folder:

```
node site/build.mjs --preview
```

That writes `site/preview.html`, one file with everything inside. Votes in it stay on your device. To see the page on a very different, made-up day, in PowerShell:

```
$env:RESULTS='site/test/other-day.json'
node site/build.mjs --preview
Remove-Item Env:RESULTS
```

## The two pages

- **The front page** (`front.html`) has to work for somebody who knows nothing about AI: the word, four facts and the AI panel. Everything you can join in with sits in one section, "Your turn", that people can skip. If something needs explaining, it goes on the other page.
- **Check our math** (`math.html`) holds everything else, the shares first. Anything long starts closed, as one line you tap. A link to a closed part opens it. Each group keeps its own number. When they land on different levels the word is “They don’t agree.” (`SPLIT` in `public/core.js`), and the page says who says what.

**The dataset's spot** and the 90 days, 1 year and 3 years switch come from `math/data/dataset.json`. Neither one feeds the score. While `file` in there is null, the page says the papers aren't up yet. Set it to `dataset/papers.csv` and the build copies the main `dataset/` folder over.

Every claim on the front page has a "Says who?" that opens the source, the date, a link and a picture of the passage, right where you tap. Where the source doesn't let us show its page, there's our own table of the same numbers, or a short quote, instead (`table` or `quote` in `proof.json`). The pictures and what each one backs are in `proof.json` and `public/proof/`. No picture, table or quote, no claim. The expert pieces are the exception: they get a link to the real thing.

## When somebody says something broke

The front page and Explore both link to the box on the math page. What people send lands in `feedback` in Firestore, where only a moderator can read it, and `/mod.html` lists it. If they ticked "Something broke," the end of the note has their browser's own name for itself and the size of their window. On an iPhone, go by the `Version/` number. Since Safari 26, the iOS version next to it is stuck at 18.

## Put your own copy online

The page lives on Cloudflare Pages, which has no daily limit on visits to plain files. Firebase only counts the votes.

**Stage 1: the votes.** In the [Firebase console](https://console.firebase.google.com/), create a project on the free Spark plan. Turn on Firestore Database in production mode, and Authentication with the Anonymous and Google sign-in methods. Copy the project's web settings into `firebase` in `site.json`. They aren't secret. Swap out the ones that are there, because they're for the live site. Then, from the main folder:

```
cd site
firebase login
firebase use --add
firebase deploy --only firestore
cd ..
```

**Stage 2: the address.** Put your address in `url` in `site.json`, and an email you don't mind being public in `contact`. In Firebase, add the address under Authentication, Settings, Authorized domains.

**Stage 3: the page.** This puts the site online right away. In Cloudflare, go to Workers & Pages, Create application, and follow the link at the bottom to Pages. Import this repository. Project name `is-it-skynet-yet`, production branch `main`, build command `npm run cloudflare`, build output directory `site/public`. After that, every save to `main` puts a new version online. Then open Settings, Build, Branch control and set the preview branch to None, or every other branch gets a public address too.

**Stage 4: make yourself the moderator.** Open `/mod.html` on your site and sign in. It shows your ID and tells you which document to add in Firestore. Reload, then tap "Put the opening quotes up".

## Keep it fresh without you

**Vote totals.** Cloudflare copies them in each time it builds the site. The small Worker in `refresh/` asks for a new build every two hours. To switch it on, make a deploy hook for `main` in the Pages project's settings, then run these and paste the hook when it asks:

```
cd site/refresh
npx wrangler deploy
npx wrangler secret put DEPLOY_HOOK
cd ../..
```

Treat the hook like a password. Without the Worker, totals only change when something is saved to `main`. If the votes can't be read, the build stops and the last good version stays up.

**New expert pieces.** Nothing on GitHub or Cloudflare looks for them. The Monday and Thursday check in `../math/GUIDE.md` does, and the page rebuilds itself when that's merged to `main`.

## Keep the floor clean

- Nothing goes up until you approve it at `/mod.html`. If you're away for a week, nothing bad appears, the good ones just wait.
- 240 characters, no links, no replies, one argument per person per matchup, and you have to vote first.
- Only somebody from the other side can say "That moved me."
- Three reports take one down until you look at it.
- "Close the floor" stops new arguments with one tap.

## What it costs

Nothing on the free plans, and Firebase's Spark plan can't bill you. Visitors read the crowd's numbers from a plain file, so only votes use up Firebase.

| Free each day on Firebase | Runs out at about |
|---|---|
| 20,000 writes | 10,000 voters, or 5,000 if they all answer the panel question too |
| 50,000 reads | 25,000 voters |

When a limit runs out, the page keeps working and says the counter is full. Votes wait on the visitor's device and go in the next time they come back. Limits reset at midnight Pacific.

## What's where

| File | What it holds |
|---|---|
| `front.html`, `math.html`, `explore.html` | The three pages' layout and fixed text |
| `parts.mjs` | The tabs, the facts, the panel, the proof and the shares |
| `build.mjs` | Puts pages, results and pictures together |
| `quotes.json` | The three opening quotes in the arguments |
| `proof.json`, `public/proof/` | A picture, table or short quote for every claim, with its source, date and link |
| `site.json` | Your address, credit line, public code, your own pages, support links and Firebase settings |
| `public/core.js` | The word and color for each level, the windows, the 13 results, the rules for arguments |
| `public/render.js` | Draws the parts of the math page |
| `public/front.js`, `math.js` | What happens when somebody taps |
| `public/explore.js`, `explore-core.js`, `explore.css` | The explore page |
| `public/card.js` | The result picture people send |
| `public/og/` | The pictures a chat shows next to a link |
| `public/store.js` | Saves votes and arguments, on the device or in Firestore |
| `public/mod.html`, `mod.js` | Your moderation page |
| `crowd.mjs` | Copies the votes into a file for visitors to read |
| `firestore.rules` | Who can write what |

`npm run test:rules` checks the rules on a Firestore emulator. It needs the Firebase tool and Java 25 (or firebase-tools 14, which takes Java 21). Merging a change to the rules doesn't send it to Firebase. Run `firebase deploy --only firestore` from the `site` folder for that.

Overpass is used under the SIL Open Font License, in `public/fonts/OFL.txt`.
