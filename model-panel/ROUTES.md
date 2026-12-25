# How each model may be asked

Checked on December 24, 2026. Terms change, so look again before a big run. This is a plain reading, not legal advice.

**The rule here:** a script only talks to an API, to a model on your own computer, or to a command-line tool whose maker documents a scripted mode. Every app is by hand.

| Maker | App or website | Command-line tool |
|---|---|---|
| OpenAI | By hand. Its [terms](https://openai.com/policies/terms-of-use/) bar pulling out answers "automatically or programmatically" | Codex has a documented [scripted mode](https://learn.chatgpt.com/docs/non-interactive-mode.md). OpenAI calls an API key the right default for it, and a ChatGPT sign-in an option for private use |
| Anthropic | By hand. Its [consumer terms](https://www.anthropic.com/legal/consumer-terms) bar "automated or non-human" access except by API key or where it says so | Claude Code's [`claude -p`](https://code.claude.com/docs/en/headless) is made for scripts and works on a subscription, within ordinary personal use |
| Google | By hand. Its [terms](https://policies.google.com/terms) bar automated access that goes against a page's robots.txt. I couldn't settle how that reads for the Gemini app | Not set up here. The [Antigravity terms](https://antigravity.google/terms) allow its headless mode but bar using it as a "raw model proxy", and a panel comes close to that |
| Microsoft | By hand. Its [Copilot terms](https://www.microsoft.com/en-us/microsoft-copilot/for-individuals/termsofuse) say not to use bots or scrapers | Not checked |
| DeepSeek | By hand. Its [terms](https://cdn.deepseek.com/policies/en-US/deepseek-terms-of-use.html) bar copying content with "robots, spiders, or other automatic setups". Anything you publish has to be marked as made by AI | None set up |
| Mistral | By hand. Its [terms](https://legal.mistral.ai/terms/row-consumer-terms) bar extracting content other than the ways the product offers | None set up |
| xAI (Grok) | By hand. Its terms page points to a use policy I couldn't read, which is reported to bar automated access | None set up |
| Meta AI, Perplexity, anything else | By hand, not checked | None set up |

## Why the routes are never mixed

An app and an API aren't the same measurement, even with the same model. An app adds its maker's own instructions, and can add your memory, your settings and web search. So:

- One run uses one route. The script refuses to add up answers from two.
- To compare them, make two runs and use `node panel.mjs compare one-run other-run`. It shows them side by side and adds nothing up.

**The command-line route is the weakest comparison.** Claude Code runs here with its own instructions replaced by one plain line and its tools off. Codex keeps OpenAI's coding instructions, and doesn't say which model answered. Use it for a quick look, not for the main result. Neither has been tried on a real model yet.

## What each route sends

- **API:** the message and a length limit. No system prompt, tools, history or temperature. Claude gets no fallback model, so a refusal stays a refusal.
- **Ollama:** the same, with the memory window set to 24,576 tokens. The usual window can be shorter than a long talk, and Ollama cuts the start off without saying so. The exact model version is saved.
- **Command line:** the message on its own, in an empty folder. Saved API keys are hidden from the tool, so it can't quietly bill them.
- **App:** you paste the message. The script never touches the app.
