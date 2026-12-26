// Looks for new surveys that ask people about AI being conscious. It prints what it finds and saves nothing.
//   node math/surveys.mjs            the last 30 days
//   node math/surveys.mjs 2026-01-01 since that day
// Read one before it goes in data/surveys.json. Nothing in there feeds the score.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ask, words, plain } from './experts.mjs';

const SEARCH =
  '(survey OR surveyed OR respondents OR participants OR poll) AND (consciousness OR conscious OR sentience OR sentient OR "subjective experience") AND ("artificial intelligence" OR AI OR chatbots OR "language models" OR ChatGPT)';
const AI = '(?:AIs?|artificial intelligence|LLMs?|language models?|machines?|robots?|chatbots?|ChatGPT|digital minds?)';
const MIND = '(?<!-)(?:conscious(?:ness)?|sentien(?:t|ce)|subjective experiences?)';
// The two ideas have to sit close together, it has to be about what people think, and it has to say how many answered.
// That drops things like "health-conscious shoppers."
const NEAR = new RegExp(
  `\\b${AI}\\b(?:\\W+[\\w’'-]+){0,4}\\W+${MIND}\\b|\\b${MIND}\\b(?:\\W+[\\w’'-]+){0,4}\\W+${AI}\\b`,
  'i',
);
const PEOPLE =
  /\bN\s?=\s?[\d,]{2,}|\b\d[\d,]+ (?:[\w-]+ ){0,4}(?:participants|respondents|adults|people|researchers|experts|students|users)\b/i;
const THINK = /attribut|percei|percept|belie|judg|think|opinion|attitude/i;
export const isSurvey = (title, text) =>
  NEAR.test(`${title}. ${text}`) && THINK.test(`${title}. ${text}`) && PEOPLE.test(text);
export const people = (text) => text.match(PEOPLE)?.[0] || '';

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const from = process.argv[2] || new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const known = fs.readFileSync(new URL('data/surveys.json', import.meta.url), 'utf8').toLowerCase();
  let seen = 0;
  let found = 0;
  for (let page = 1; page <= 10; page++) {
    const r = await ask(
      `https://api.openalex.org/works?filter=${encodeURIComponent(`title_and_abstract.search:${SEARCH},from_publication_date:${from},language:en`)}&per-page=100&page=${page}&sort=publication_date:desc&select=id,doi,title,publication_date,primary_location,abstract_inverted_index`,
    );
    for (const w of r.results) {
      const title = plain(w.title);
      const text = plain(words(w));
      const link = w.doi || w.id;
      seen++;
      if (!title || !isSurvey(title, text) || known.includes(link.toLowerCase())) continue;
      found++;
      console.log(
        `${w.publication_date}  ${title}\n  ${people(text)}, ${w.primary_location?.source?.display_name || 'no journal listed'}\n  ${link}\n`,
      );
    }
    if (page * 100 >= r.meta.count) break;
    await new Promise((r) => setTimeout(r, 1100));
  }
  console.log(`${found} to look at, out of ${seen} since ${from}. Nothing was saved.`);
}
