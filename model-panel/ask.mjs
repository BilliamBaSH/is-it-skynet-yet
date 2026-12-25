// The scripted ways to reach a model: a lab's API, a model on this computer, or a maker's own command-line tool.
// One message at a time, with no system prompt, no tools, no history and no sampling settings, so each maker's defaults apply.
// Keys come from the environment or a .env file next to this script. They're never printed or saved.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const chat = (host, key) => ({
  key, url: () => `${host}/chat/completions`, head: (k) => (k ? { authorization: `Bearer ${k}` } : {}),
  body: (m, p, max) => ({ model: m, max_tokens: max, messages: [{ role: 'user', content: p }] }),
  read: (j) => { const c = j.choices?.[0]; return { text: c?.message?.content || '', model: j.model, stop: c?.finish_reason, in: j.usage?.prompt_tokens, out: j.usage?.completion_tokens, refused: !!c?.message?.refusal || c?.finish_reason === 'content_filter', cut: c?.finish_reason === 'length' }; },
});

export const API = {
  openai: {
    key: 'OPENAI_API_KEY', url: () => 'https://api.openai.com/v1/responses', head: (k) => ({ authorization: `Bearer ${k}` }),
    body: (m, p, max) => ({ model: m, input: p, max_output_tokens: max, store: false }),
    read: (j) => { const c = (j.output || []).flatMap((o) => o.content || []); return { text: c.filter((x) => x.type === 'output_text').map((x) => x.text).join(''), model: j.model, stop: j.status, in: j.usage?.input_tokens, out: j.usage?.output_tokens, refused: c.some((x) => x.type === 'refusal'), cut: j.status === 'incomplete' }; },
  },
  anthropic: {
    // No fallback model is set on purpose. A refusal has to stay a refusal, not become another model's answer.
    key: 'ANTHROPIC_API_KEY', url: () => 'https://api.anthropic.com/v1/messages', head: (k) => ({ 'x-api-key': k, 'anthropic-version': '2026-10-21' }),
    body: (m, p, max) => ({ model: m, max_tokens: max, messages: [{ role: 'user', content: p }] }),
    read: (j) => ({ text: (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join(''), model: j.model, stop: j.stop_reason, in: j.usage?.input_tokens, out: j.usage?.output_tokens, refused: j.stop_reason === 'refusal', cut: j.stop_reason === 'max_tokens' }),
  },
  google: {
    key: 'GEMINI_API_KEY', url: (m) => `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, head: (k) => ({ 'x-goog-api-key': k }),
    body: (m, p, max) => ({ contents: [{ role: 'user', parts: [{ text: p }] }], generationConfig: { maxOutputTokens: max } }),
    read: (j) => { const c = j.candidates?.[0], u = j.usageMetadata || {}; return { text: (c?.content?.parts || []).filter((x) => !x.thought).map((x) => x.text || '').join(''), model: j.modelVersion, stop: c?.finishReason || j.promptFeedback?.blockReason, in: u.promptTokenCount, out: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0), refused: !!j.promptFeedback?.blockReason || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST'].includes(c?.finishReason), cut: c?.finishReason === 'MAX_TOKENS' }; },
  },
  xai: chat('https://api.x.ai/v1', 'XAI_API_KEY'),
  deepseek: chat('https://api.deepseek.com', 'DEEPSEEK_API_KEY'),
  // Ollama. Its default window can be shorter than a long discussion and it cuts the start off without saying so, so the window is set here.
  // It streams, because a slow computer can take longer than a plain request is allowed to wait.
  local: {
    key: null, url: () => 'http://127.0.0.1:11434/api/chat', head: () => ({}),
    body: (m, p, max) => ({ model: m, stream: true, options: { num_ctx: 24576, num_predict: max }, messages: [{ role: 'user', content: p }] }),
    parse: (t) => { const l = t.split('\n').filter(Boolean).map((x) => JSON.parse(x)), bad = l.find((x) => x.error); if (bad) throw new Error(bad.error); return { ...l.at(-1), message: { content: l.map((x) => x.message?.content || '').join(''), thinking: l.map((x) => x.message?.thinking || '').join('') } }; },
    read: (j) => ({ text: j.message?.content || '', model: j.model, stop: j.done_reason, in: j.prompt_eval_count, out: j.eval_count, refused: false, cut: j.done_reason === 'length' || !j.done }),
  },
};
// Any other service with an OpenAI-style address: give the model's line "api": "other", "url" and the name of its key.
export const apiOf = (m) => (m.api === 'other' ? chat(m.url.replace(/\/$/, ''), m.key || null) : API[m.api]);
export const keyOf = (m) => (m.via === 'command' || m.via === 'app' ? null : apiOf(m)?.key);

// Only tools whose makers document a scripted mode. See ROUTES.md. {home} is an empty folder made for the run.
export const TOOLS = {
  claude: {
    version: 'claude --version',
    line: (m) => `claude -p --model ${m} --output-format json --safe-mode --tools "" --strict-mcp-config --disable-slash-commands --no-session-persistence --system-prompt-file ../system.txt`,
    read: (t) => {
      const j = [JSON.parse(t)].flat().filter((x) => x.type === 'result').at(-1); if (!j) throw new Error('Claude Code gave no result');
      const refused = j.stop_reason === 'refusal'; if (j.is_error && !refused) throw new Error(j.result || j.subtype || 'Claude Code gave an error');
      const used = Object.entries(j.modelUsage || {}).sort((a, b) => (b[1].outputTokens || 0) - (a[1].outputTokens || 0))[0]?.[0];
      return { text: j.result || '', model: used, stop: j.stop_reason || j.subtype, in: j.usage?.input_tokens, out: j.usage?.output_tokens, refused, cut: j.stop_reason === 'max_tokens', raw: j };
    },
  },
  codex: {
    version: 'codex --version',
    line: (m) => `codex exec --model ${m} --json --ephemeral --skip-git-repo-check --ignore-user-config --ignore-rules --sandbox read-only -c web_search=disabled -c project_doc_max_bytes=0 -c features.shell_tool=false -c features.multi_agent=false -c features.apps=false -`,
    read: (t) => {
      const l = t.split('\n').filter((x) => x.trim().startsWith('{')).map((x) => JSON.parse(x)), bad = l.find((x) => x.type === 'turn.failed' || x.type === 'error'), done = l.find((x) => x.type === 'turn.completed'), it = l.filter((x) => x.type === 'item.completed').map((x) => x.item);
      if (bad && !done) throw new Error(bad.error?.message || bad.message || 'Codex gave an error');
      return { text: it.filter((x) => x.type === 'agent_message').at(-1)?.text || '', model: null, stop: done ? 'completed' : 'unknown', in: done?.usage?.input_tokens, out: done?.usage?.output_tokens, refused: false, cut: !done, usedTools: it.map((x) => x.type).filter((x) => !['agent_message', 'reasoning'].includes(x)), raw: l };
    },
  },
};
export const SYSTEM = 'Answer the person’s message.';

// A saved API key would be used and billed in place of the tool's own sign-in, so the tool never sees one.
const HIDE = [...Object.values(API).map((a) => a.key), 'ANTHROPIC_AUTH_TOKEN', 'CODEX_API_KEY'].filter(Boolean);
export const toolEnv = (env = process.env) => Object.fromEntries(Object.entries(env).filter(([k]) => !HIDE.includes(k.toUpperCase())));
export const shell = (line, input, cwd, minutes = 15) => new Promise((ok, no) => {
  const p = spawn(line, { shell: true, cwd, env: toolEnv(), windowsHide: true }); let out = '', err = '';
  const t = setTimeout(() => { p.kill(); no(new Error(`no answer after ${minutes} minutes`)); }, minutes * 60000);
  p.stdout.setEncoding('utf8').on('data', (d) => (out += d)); p.stderr.setEncoding('utf8').on('data', (d) => (err += d)); p.stdin.on('error', () => {});
  p.on('error', (e) => { clearTimeout(t); no(e); }); p.on('close', (code) => { clearTimeout(t); ok({ out, err, code }); }); p.stdin.end(input);
});

const pause = (ms) => new Promise((s) => setTimeout(s, ms)), SAFE = /^[\w.:/-]+$/;
export async function askTool(m, prompt, { note = () => {}, wait = pause, tools = TOOLS } = {}) {
  const t = tools[m.command], id = m.model || m.id; if (!SAFE.test(id)) throw new Error(`${id} can’t be used as a model name`);
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-')), home = path.join(top, 'empty'); fs.mkdirSync(home); fs.writeFileSync(path.join(top, 'system.txt'), SYSTEM);
  try {
    for (let go = 0; ; go++) {
      try {
        const line = t.line(id), r = await shell(line, prompt, home); let a;
        try { a = t.read(r.out); } catch (e) { throw new Error(`${m.label}: ${r.out ? e.message : r.err.trim().slice(0, 300) || `the tool stopped with code ${r.code}`}`); }
        return { ...a, sent: { line, ...(m.command === 'claude' ? { system: SYSTEM } : {}) } };
      } catch (e) { note({ error: e.message, go: go + 1 }); if (go >= 1) throw e; await wait(5000); }
    }
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
}

// Every failed try goes to `note`, so the log keeps those too. A try that got no reply may still be billed, so it's marked.
export async function ask(m, prompt, max, { get = fetch, wait = pause, note = () => {} } = {}) {
  const a = apiOf(m), key = a.key && process.env[a.key], id = m.model || m.id, body = a.body(id, prompt, max), url = a.url(id), sent = { url, ...JSON.parse(JSON.stringify(body, (k, v) => (v === prompt ? '(the message)' : v))) };
  if (a.key && !key) throw new Error(`${m.label}: no ${a.key} on this computer`);
  for (let go = 0; ; go++) {
    let r, text;
    try { r = await get(url, { method: 'POST', headers: { 'content-type': 'application/json', ...a.head(key) }, body: JSON.stringify(body), signal: AbortSignal.timeout(m.api === 'local' ? 3600000 : 300000) }); text = await r.text(); }
    catch (e) { note({ error: `no reply: ${e.message}`, go: go + 1, maybeBilled: true }); if (go < 4) { await wait(2 ** go * 4000); continue; } throw new Error(`${m.label} didn’t answer: ${e.message}`); }
    if (r.ok) { const j = a.parse ? a.parse(text) : JSON.parse(text); return { ...a.read(j), raw: j, sent }; }
    note({ error: text.slice(0, 1000), status: r.status, go: go + 1 });
    if ((r.status === 429 || r.status >= 500) && go < 4) { await wait(2 ** go * 4000); continue; }
    throw new Error(`${m.label} answered ${r.status}: ${text.slice(0, 200)}`);
  }
}

// What's installed here, saved at the start of each sitting.
export async function versions(models, get = fetch) {
  const out = {};
  if (models.some((m) => m.via === 'local' && m.api === 'local')) {
    const j = async (p) => (await get(`http://127.0.0.1:11434/api/${p}`, { signal: AbortSignal.timeout(5000) })).json();
    let tags; try { out.ollama = (await j('version')).version; tags = (await j('tags')).models; } catch { throw new Error('Ollama isn’t running on this computer. Open it and try again.'); }
    for (const m of models) { const id = m.model || m.id, t = tags.find((x) => x.name === id || x.name === `${id}:latest`); if (!t) throw new Error(`${id} isn’t in Ollama yet. Get it with: ollama pull ${id}`); out[id] = { digest: t.digest, size: t.details?.parameter_size, precision: t.details?.quantization_level }; }
  }
  for (const c of new Set(models.filter((m) => m.via === 'command').map((m) => m.command))) { const r = await shell(TOOLS[c].version, '', os.tmpdir(), 1); if (r.code) throw new Error(`${c} isn’t installed on this computer, or PowerShell can’t find it.`); out[c] = r.out.trim(); }
  return out;
}
