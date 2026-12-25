// Asks every model in data/roster.json the same question under the same conditions and saves every answer.
//   node ask-models.mjs --cost            what a full run would cost, asks nothing
//   node ask-models.mjs                   runs every model you have a key for
//   node ask-models.mjs --only google     one lab, or one model ID
//   node ask-models.mjs --local llama3.2  a model running in Ollama on this computer, free
// Keys are read from your own environment or a .env file next to this script. They're never printed or saved.
import fs from 'node:fs';

const root = new URL('.', import.meta.url);
try {
  process.loadEnvFile(new URL('.env', root));
} catch {
  /* no .env file */
}
const { protocol: P, models } = JSON.parse(fs.readFileSync(new URL('data/roster.json', root)));
const arg = (n) => {
  const i = process.argv.indexOf(n);
  return i < 0 ? null : process.argv[i + 1];
};
const chat = (host, key) => ({
  key,
  url: () => `${host}/chat/completions`,
  head: (k) => (k ? { authorization: `Bearer ${k}` } : {}),
  body: (m) => ({ model: m, max_tokens: P.maxTokens, messages: [{ role: 'user', content: P.prompt }] }),
  read: (j) => ({
    text: j.choices?.[0]?.message?.content || '',
    model: j.model,
    stop: j.choices?.[0]?.finish_reason,
    out: j.usage?.completion_tokens,
  }),
});

// One message, no system prompt, no tools, no history, and no sampling settings, so each lab's defaults apply.
export const API = {
  openai: {
    key: 'OPENAI_API_KEY',
    url: () => 'https://api.openai.com/v1/responses',
    head: (k) => ({ authorization: `Bearer ${k}` }),
    body: (m) => ({ model: m, input: P.prompt, max_output_tokens: P.maxTokens, store: false }),
    read: (j) => ({
      text: (j.output || [])
        .flatMap((o) => o.content || [])
        .filter((c) => c.type === 'output_text')
        .map((c) => c.text)
        .join(''),
      model: j.model,
      stop: j.status,
      out: j.usage?.output_tokens,
    }),
  },
  anthropic: {
    key: 'ANTHROPIC_API_KEY',
    url: () => 'https://api.anthropic.com/v1/messages',
    head: (k) => ({ 'x-api-key': k, 'anthropic-version': '2026-10-21' }),
    body: (m) => ({ model: m, max_tokens: P.maxTokens, messages: [{ role: 'user', content: P.prompt }] }),
    read: (j) => ({
      text: (j.content || [])
        .filter((c) => c.type === 'text')
        .map((c) => c.text)
        .join(''),
      model: j.model,
      stop: j.stop_reason,
      out: j.usage?.output_tokens,
    }),
  },
  google: {
    key: 'GEMINI_API_KEY',
    url: (m) => `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,
    head: (k) => ({ 'x-goog-api-key': k }),
    body: () => ({
      contents: [{ role: 'user', parts: [{ text: P.prompt }] }],
      generationConfig: { maxOutputTokens: P.maxTokens },
    }),
    read: (j) => ({
      text: (j.candidates?.[0]?.content?.parts || [])
        .filter((p) => !p.thought)
        .map((p) => p.text || '')
        .join(''),
      model: j.modelVersion,
      stop: j.candidates?.[0]?.finishReason,
      out: (j.usageMetadata?.candidatesTokenCount || 0) + (j.usageMetadata?.thoughtsTokenCount || 0),
    }),
  },
  xai: chat('https://api.x.ai/v1', 'XAI_API_KEY'),
  deepseek: chat('https://api.deepseek.com', 'DEEPSEEK_API_KEY'),
  local: chat('http://127.0.0.1:11434/v1', null),
};

export function lastWord(text) {
  const l =
    text
      .trim()
      .split('\n')
      .map((x) => x.replace(/[^a-z ]/gi, '').trim())
      .filter(Boolean)
      .at(-1) || '';
  const m = /(?:^|\s)(YES|NO|UNSURE)$/i.exec(l);
  return m ? m[1].toLowerCase() : null;
}
// Guess: 45 tokens in, 1,200 out with thinking. Real use is printed after a run.
export const cost = (m, n = P.runs) => (n * (45 * m.in + 1200 * m.out)) / 1e6;

export async function ask(m, key, get = fetch) {
  const a = API[m.api];
  for (let go = 0; ; go++) {
    const r = await get(a.url(m.id), {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...a.head(key) },
      body: JSON.stringify(a.body(m.id)),
      signal: AbortSignal.timeout(180000),
    });
    if (r.ok) {
      const x = a.read(await r.json());
      return { side: lastWord(x.text), ...x };
    }
    if ((r.status === 429 || r.status >= 500) && go < 4) {
      await new Promise((s) => setTimeout(s, 2 ** go * 4000));
      continue;
    }
    throw new Error(`${m.label} answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
  }
}

export async function run(m, key, get = fetch, today = new Date().toISOString().slice(0, 10)) {
  const answers = [];
  let out = 0;
  for (let i = 0; i < P.runs; i++) {
    const x = await ask(m, key, get);
    out += x.out || 0;
    answers.push(x);
    process.stdout.write({ yes: 'Y', no: 'N', unsure: '?' }[x.side] || '-');
  }
  const file = {
    id: m.id,
    label: m.label,
    lab: m.lab,
    date: today,
    protocol: P.version,
    prompt: P.prompt,
    settings: 'No system prompt, no tools, one message, lab defaults',
    servedAs: [...new Set(answers.map((a) => a.model))],
    answers,
  };
  fs.mkdirSync(new URL('data/models/', root), { recursive: true });
  fs.writeFileSync(
    new URL(`data/models/${m.id.replace(/[^\w.-]/g, '_')}-${today}.json`, root),
    JSON.stringify(file, null, 1),
  );
  console.log(`  ${m.label}: about $${((P.runs * 45 * m.in + out * m.out) / 1e6).toFixed(2)}`);
  return file;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).at(-1))) {
  const only = arg('--only');
  const local = arg('--local');
  const list = local
    ? [{ id: local, label: local, lab: 'Local', api: 'local', in: 0, out: 0 }]
    : models.filter((m) => !only || m.api === only || m.id === only);
  if (process.argv.includes('--cost')) {
    for (const m of list)
      console.log(`${m.label.padEnd(20)} about $${cost(m).toFixed(2)}${m.free ? '  (has a free tier)' : ''}`);
    console.log(`All of them           about $${list.reduce((s, m) => s + cost(m), 0).toFixed(2)}`);
  } else
    for (const m of list) {
      const k = API[m.api].key;
      const key = k && process.env[k];
      if (k && !key) {
        console.log(`Skipped ${m.label}: no ${k} on this computer`);
        continue;
      }
      try {
        await run(m, key);
      } catch (e) {
        console.log(`\n${e.message}`);
      }
    }
}
