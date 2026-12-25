# Run a panel, one stage at a time

For Windows PowerShell. Type one line, wait for it to finish, then type the next. Stop after any stage and come back whenever you like, because every answer is saved as it arrives.

You need Node 22.2 or newer (nodejs.org). To open the folder, type `cd`, a space, then drag the `model-panel` folder onto the window and press Enter.

## Stage 1: see it work, free, no AI asked

```
node --version
node panel.mjs pretend
node panel.mjs check pretend
```

The check should say the run is complete.

## Stage 2: practice with one app, one message

```
node panel.mjs plan practice-1 --via app --models gpt-6.3-astra --sessions 1 --alone-only --practice
node panel.mjs run practice-1
node panel.mjs check practice-1
```

The script copies a message. Paste it into a new chat, press the app's own copy button on the answer, and go back to PowerShell. Then take a picture with Win+Shift+S. If anything goes wrong, type `failed`. Type `stop` to finish later.

Before you paste, set each app up the same way:

- New chat every time, or a temporary chat
- Memory and past chats off
- Custom instructions and personality empty
- Web search, connected apps and tools off
- Your name, email and chat list out of the picture

## Stage 3: fix the plan

Pick your models and give the run a name. `node panel.mjs models` lists the ones that are ready, and README.md shows how to add one.

```
node panel.mjs plan apps-1 --via app --models gpt-6.3-astra,claude-opus-5-6,gemini-4-carbon --sessions 3 --alone-only
```

It prints a fingerprint. Put that line in a GitHub commit before you ask anything, because it shows the plan came first. A plan can't be edited. To change something, make a new one under a new name.

## Stage 4: run it, all on one day if you can

```
node panel.mjs run apps-1
```

The same line carries on after a break.

## Stage 5: check it and pack it

```
node panel.mjs check apps-1
node panel.mjs pack apps-1
```

Look at every picture before you pack for good. The script can't read pictures, so only you can spot your name or email in one. Then:

```
node panel.mjs pack apps-1 --looked
```

The zip is in `packs`. Anyone can open it and run the same check.

## Which way to ask

| Way | Messages you paste | Best for |
|---|---|---|
| Apps by hand, alone only, 3 sessions | 3 per app | Pictures people recognize |
| Apps by hand with the talk, 1 session | 8 per app | One debate to read and share |
| API, 18 sessions | None | The numbers. It costs money and needs `--yes` and `--max-dollars` |
| Ollama on your PC | None | Free models you download |

Three sessions can show what the apps say. They can't show that a talk changed a mind, which takes at least six that moved the same way. Use the API for that.

## If something looks wrong

- **You pasted the wrong thing:** `node panel.mjs redo apps-1 --session 2 --why "pasted the wrong answer"`, then run it again. The old answers stay in the log with your reason.
- **The check finds a problem:** don't fix the file by hand. Start a new run, and keep the old one.
