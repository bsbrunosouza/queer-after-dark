import { imdbPattern } from './project.mjs';
import { cineMetadata, decoded, enrichTmdb, mapLimited, mergeCine, normalize, request, tmdbRequest, tmdbType, tmdbUrl } from './providers.mjs';

export const feeds = [
  { kind: 'here', name: 'Here TV Originals', url: 'https://watch.here.tv/originals/', route: /^\/titles\/[\w-]+\/?$/u },
  { kind: 'out', name: 'OUTtv', url: 'https://outtvglobal.com/press-releases/', route: /^\/press-releases\/[\w-]+\/?$/u },
  { kind: 'distributor', name: 'Strand Releasing', url: 'https://strandreleasing.com/portfolio_category/gay/', route: /^\/films\/[\w-]+\/?$/u }
];

export function parseReleaseLinks(html, { kind, name, url, route }, day) {
  const found = new Map();
  const base = new URL(url);
  for (const [, path, contents, sibling] of html.matchAll(/<a\b[^>]*?\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>(?:\s*<small>([^<]*)<\/small>)?/giu)) {
    let link;
    try { link = new URL(decoded(path), base); } catch { continue; }
    if (link.origin !== base.origin || !route.test(link.pathname)) continue;
    const slug = link.pathname.split('/').filter(Boolean).at(-1);
    if (kind === 'out' && !/(?:series|season|commissions?|premieres?|originals?|programming|lineup)/iu.test(slug)) continue;
    link.search = '';
    link.hash = '';
    const year = /(?:^|[^\d])(20\d{2})(?:$|[^\d])/u.exec(sibling ?? contents.replace(/<[^>]+>/gu, ' '))?.[1];
    if (kind === 'here' && (!year || Number(year) < Number(day.slice(0, 4)) - 1)) continue;
    let title = decoded(contents.replace(/<[^>]+>/gu, ' ').replace(/\s+/gu, ' '));
    if (year && kind === 'here') title = title.replace(new RegExp('\\s*' + year + '(?:\\s*·\\s*Series)?\\s*$', 'u'), '').trim();
    if (!title || /^(read (?:more|article)|saiba mais|learn more|watch now)$/iu.test(title)) {
      if (kind !== 'out' || found.has(link.href)) continue;
      title = slug.replace(/-/gu, ' ');
    }
    found.set(link.href, { title, source: name, url: link.href, ...(year ? { year: Number(year) } : {}) });
  }
  return [...found.values()].slice(0, kind === 'here' ? 60 : 18);
}

const bodySignals = /\b(?:naturis(?:m|ts?)|nudis(?:m|ts?)|nudity|nude (?:beach|resort|retreat|community)|body (?:autonomy|acceptance|freedom)|sexual (?:intimacy|freedom|exploration|desire|relationships?)|sex (?:work(?:ers?)?|club|life|lives|addiction)|(?:gay )?cruising (?:spot|area|culture)|bathhouses?|fetish(?:es|ism)?|BDSM|chemsex|go[- ]go dancers?|erotic (?:desire|encounters|obsession))\b/iu;
const adultSignals = /\b(?:adults?|adult men|partners|boyfriends|lovers|sex workers?|husbands?|boyfriend|grown men|gay men)\b/iu;
const youthSignals = /\b(?:teenagers?|teen(?:age)?|underage|high school|(?:1[0-7])[- ]year[- ]old)\b/iu;

async function fromTmdb(day, token, fetcher) {
  const keywords = await tmdbRequest('search/keyword', { query: 'gay' }, token, fetcher);
  const chosen = (keywords?.results ?? []).filter(({ name }) => ['gay', 'gay theme', 'gay relationship', 'gay romance'].includes(name));
  if (!chosen.length) throw new Error('TMDB não retornou as palavras-chave selecionadas');
  const from = new Date(day);
  from.setUTCDate(from.getUTCDate() - 56);
  const start = from.toISOString().slice(0, 10);
  const results = await Promise.all(['movie', 'series'].map(async (type) => {
    const tv = type === 'movie' ? 'primary_release_date' : 'first_air_date';
    const params = { with_keywords: chosen.map(({ id }) => id).join('|'), include_adult: 'false',
      [tv + '.gte']: start, [tv + '.lte']: day, sort_by: tv + '.desc', language: 'en-US' };
    const entries = [];
    for (let page = 1; page <= 3; page++) {
      const data = await tmdbRequest('discover/' + tmdbType(type), { ...params, page }, token, fetcher);
      for (const result of data?.results ?? []) {
        const releaseDate = result.release_date ?? result.first_air_date;
        const title = result.title ?? result.name;
        const overview = result.overview ?? '';
        const signal = bodySignals.exec(overview)?.[0];
        if (title && releaseDate && signal && adultSignals.test(overview) && !youthSignals.test(overview)) {
          entries.push({ title, type, tmdb: result.id, releaseDate, source: 'TMDB', url: tmdbUrl(type, result.id),
            signal, review: 'Confirmar a idade adulta e a função recorrente do tema em uma fonte editorial da obra.' });
        }
      }
      if (page >= (data?.total_pages ?? 0)) break;
    }
    return entries;
  }));
  return results.flat();
}

export async function discover(day, titles, { token, fetcher, excluded = [] } = {}) {
  const knownSources = new Set(titles.flatMap((item) => item.editorial ?? []).map((value) => {
    const url = new URL(value);
    url.search = '';
    url.hash = '';
    return url.href;
  }));
  const knownTitles = new Set(titles.map((item) => normalize(item.title)));
  const knownImdb = new Set([...titles, ...excluded].map(({ imdb }) => imdb));
  const knownTmdb = new Set([...titles, ...excluded].filter((item) => item.tmdb).map((item) => item.type + ':' + item.tmdb));
  const reports = await Promise.allSettled([
    ...feeds.map(async (feed) => {
      const html = await request(feed.url, { as: 'text', fetcher });
      if (!html) throw new Error('Fonte oficial indisponível');
      const links = parseReleaseLinks(html, feed, day);
      if (!links.length) throw new Error('Fonte sem links reconhecidos para revisão');
      return links;
    }),
    ...(token ? [fromTmdb(day, token, fetcher)] : [])
  ]);
  const leads = new Map();
  const qualified = new Map();
  const warnings = [];
  for (const [index, result] of reports.entries()) {
    if (result.status === 'rejected') {
      warnings.push({ source: feeds[index]?.name ?? 'TMDB', error: result.reason.message });
      continue;
    }
    for (const item of result.value) {
      if (knownSources.has(item.url) || (item.tmdb ? knownTmdb.has(item.type + ':' + item.tmdb) : knownTitles.has(normalize(item.title)))) continue;
      (item.signal ? qualified : leads).set(item.url, item);
    }
  }
  const checked = await mapLimited([...qualified.values()], 4, async (item) => {
    const path = tmdbType(item.type) + '/' + item.tmdb + '/external_ids';
    try {
      const { imdb_id: imdb } = (await tmdbRequest(path, {}, token, fetcher)) ?? {};
      return imdbPattern.test(imdb ?? '') && !knownImdb.has(imdb) ? { ...item, imdb } : null;
    } catch (error) {
      return { error: error.message };
    }
  });
  const candidates = new Map();
  for (const item of checked.filter(Boolean)) {
    if (item.error) warnings.push({ source: 'TMDB', error: item.error });
    else if (!candidates.has(item.imdb)) candidates.set(item.imdb, item);
  }
  return { candidates: [...candidates.values()], leads: [...leads.values()], warnings };
}

export async function verifyCandidate(imdb, type, { token, fetcher } = {}) {
  const raw = await cineMetadata({ imdb, type }, fetcher);
  if (!raw?.name) throw new Error('IMDb e tipo não confirmados no Cinemeta.');
  const year = Number(String(raw.releaseInfo ?? raw.year ?? '').slice(0, 4));
  if (!Number.isInteger(year) || year < 1900) throw new Error('Cinemeta não retornou um ano válido.');
  const curation = { imdb, type, year, title: decoded(raw.name), status: 'review', reason: '', tags: [], editorial: [] };
  const metadata = mergeCine(curation, {}, raw);
  return { curation, metadata: { [imdb]: token ? await enrichTmdb(curation, metadata, token, fetcher) : metadata } };
}
