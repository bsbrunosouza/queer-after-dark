import { httpsUrl, imdbPattern } from './project.mjs';

export const cineBase = 'https://v3-cinemeta.strem.io/';
export const cineUrl = (type, imdb) => new URL('meta/' + type + '/' + imdb + '.json', cineBase).href;
export const imdbUrl = (imdb) => 'https://www.imdb.com/title/' + imdb + '/';
export const tmdbType = (type) => type === 'series' ? 'tv' : 'movie';
export const tmdbUrl = (type, id) => 'https://www.themoviedb.org/' + tmdbType(type) + '/' + id;
export const unique = (items) => [...new Set(items)];
export const normalize = (name) => name.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/gu, '')
  .replace(/&/gu, ' and ').replace(/[^\p{L}\p{N}]+/gu, '');

const genres = {
  Action: 'Ação', Adventure: 'Aventura', Animation: 'Animação', Biography: 'Biografia',
  Comedy: 'Comédia', Crime: 'Crime', Documentary: 'Documentário', Drama: 'Drama',
  Family: 'Família', Fantasy: 'Fantasia', History: 'História', Horror: 'Terror',
  Music: 'Música', Musical: 'Musical', Mystery: 'Mistério', News: 'Notícias',
  Reality: 'Reality Show', 'Reality-TV': 'Reality Show', Romance: 'Romance', 'Sci-Fi': 'Ficção científica',
  Sport: 'Esporte', 'Talk-Show': 'Entrevistas', Thriller: 'Suspense', War: 'Guerra', Western: 'Faroeste'
};

export function decoded(value = '') {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', ndash: '–', mdash: '—' };
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/giu, (match, name) => {
    if (!name.startsWith('#')) return Object.hasOwn(entities, name) ? entities[name] : match;
    const parsed = name[1].toLowerCase() === 'x' ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
    return parsed <= 0x10FFFF ? String.fromCodePoint(parsed) : match;
  }).trim();
}

function text(value) {
  return typeof value === 'string' ? decoded(value).replace(/\s+/gu, ' ').trim() : '';
}

export async function request(url, { auth, as = 'json', fetcher = fetch } = {}) {
  let failure;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetcher(url, {
        headers: { 'User-Agent': 'QueerAfterDark/1.0', Accept: as === 'json' ? 'application/json' : 'text/html',
          ...(auth ? { Authorization: 'Bearer ' + auth } : {}) },
        signal: AbortSignal.timeout(12_000)
      });
      if (response.status === 404) return null;
      if (response.ok) return await response[as]();
      failure = new Error('HTTP ' + response.status + ' em ' + new URL(url).origin);
      if (response.status < 500 && response.status !== 429) break;
    } catch (error) {
      failure = new Error('Falha de rede em ' + new URL(url).origin, { cause: error });
    }
    if (attempt === 0) await new Promise((done) => setTimeout(done, 750));
  }
  throw failure;
}

export async function mapLimited(values, limit, mapper) {
  const result = new Array(values.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(values.length, limit) }, async () => {
    while (next < values.length) {
      const index = next++;
      result[index] = await mapper(values[index]);
    }
  }));
  return result;
}

export async function cineMetadata(entry, fetcher) {
  const { imdb, type } = entry;
  const raw = (await request(cineUrl(type, imdb), { fetcher }))?.meta;
  if (!raw || raw.id !== imdb || raw.type !== type) return null;
  return raw;
}

function addSource(item, kind, url) {
  if (!item.sources.some((source) => source.url === url)) item.sources.push({ kind, url });
}

function assign(item, key, value) {
  if (value && (!Array.isArray(value) || value.length > 0)) item[key] = value;
}

export function mergeCine(entry, previous, raw) {
  const item = { ...previous, sources: [...(previous.sources ?? [])] };
  addSource(item, 'imdb', imdbUrl(entry.imdb));
  addSource(item, 'cinemeta', cineUrl(entry.type, entry.imdb));
  assign(item, 'titleEn', text(raw.name));
  // Keep independently sourced and localized values when Cinemeta lacks them.
  if (!item.originalTitle) item.originalTitle = text(raw.name) || entry.title;
  if (!item.descriptionPtBr) assign(item, 'description', text(raw.description));
  const rawGenres = raw.genres ?? raw.genre;
  if (!item.genres && Array.isArray(rawGenres)) assign(item, 'genres', unique(rawGenres.map((genre) => genres[genre] || genre).filter(Boolean)));
  if (!item.countries && typeof raw.country === 'string') assign(item, 'countries', unique(raw.country.split(',').map(text).filter(Boolean)));
  if (!item.poster && httpsUrl(raw.poster)) item.poster = raw.poster;
  if (!item.background && httpsUrl(raw.background)) item.background = raw.background;
  const confirmedTmdb = Number(raw.moviedb_id);
  if (!item.tmdb && Number.isSafeInteger(confirmedTmdb) && confirmedTmdb > 0) item.tmdb = confirmedTmdb;
  return item;
}

const apiRoot = 'https://api.themoviedb.org/3/';
const image = (path, resolution) => typeof path === 'string' && /^\/[A-Za-z0-9_.-]+$/u.test(path)
  ? 'https://image.tmdb.org/t/p/' + resolution + path : null;

export async function tmdbRequest(path, params, token, fetcher) {
  const url = new URL(path, apiRoot);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return request(url, { auth: token, fetcher });
}

export async function enrichTmdb(entry, item, token, fetcher) {
  const type = tmdbType(entry.type);
  let id = item.tmdb;
  if (!id) {
    const found = await tmdbRequest('find/' + entry.imdb, { external_source: 'imdb_id' }, token, fetcher);
    const data = found?.[type + '_results'] ?? [];
    if (data.length !== 1) return item;
    id = data[0].id;
  }
  const extras = entry.type === 'series' ? 'content_ratings' : 'release_dates';
  const data = await tmdbRequest(type + '/' + id, { language: 'pt-BR', append_to_response: 'external_ids,translations,' + extras }, token, fetcher);
  if (!data) return item;
  if (data.external_ids?.imdb_id !== entry.imdb) throw new Error('TMDB não confirmou o IMDb associado: ' + id);
  const next = { ...item, tmdb: data.id, sources: [...item.sources] };
  const source = tmdbUrl(entry.type, data.id);
  addSource(next, 'tmdb', source);
  const translation = data.translations?.translations?.find((row) => row.iso_639_1 === 'pt' && row.iso_3166_1 === 'BR')?.data;
  assign(next, 'originalTitle', text(data.original_title || data.original_name));
  assign(next, 'titlePtBr', text(translation?.title || translation?.name));
  assign(next, 'descriptionPtBr', text(translation?.overview));
  assign(next, 'genres', unique((data.genres ?? []).map((genre) => text(genre.name)).filter(Boolean)));
  assign(next, 'countries', unique((data.production_countries ?? []).map((country) => country.iso_3166_1).filter(Boolean)));
  assign(next, 'poster', image(data.poster_path, 'w342'));
  assign(next, 'background', image(data.backdrop_path, 'w780'));
  if (entry.type === 'series') assign(next, 'distributor', (data.networks ?? []).map((network) => text(network.name)).filter(Boolean).join(' / '));
  const ratings = new Map((next.certifications ?? []).map((rating) => [rating.region, rating]));
  for (const region of ['BR', 'US', 'GB']) {
    const releases = data[extras]?.results?.find((part) => part.iso_3166_1 === region);
    const rating = text(releases?.rating || releases?.release_dates?.find((release) => text(release.certification))?.certification);
    if (rating && !/^(?:nr|not rated|unrated|n\/a|—|-)$/iu.test(rating)) ratings.set(region, { region, rating, source });
  }
  if (ratings.size) next.certifications = [...ratings.values()].sort((a, b) => a.region.localeCompare(b.region));
  return next;
}
