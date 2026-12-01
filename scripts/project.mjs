import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const dist = join(root, 'dist');
export const pageSize = 100;
export const types = ['movie', 'series'];
export const imdbPattern = /^tt[0-9]{7,10}$/u;
export const isoDay = /^\d{4}-\d{2}-\d{2}$/u;
export const sources = {
  imdb: 'IMDb',
  tmdb: 'TMDB',
  trakt: 'Trakt',
  letterboxd: 'Letterboxd',
  wikidata: 'Wikidata',
  cinemeta: 'Cinemeta',
  editorial: 'Fonte editorial'
};

export const collections = [
  { id: 'filmes', name: 'Filmes', types: ['movie'], icon: 'film', description: 'Longas de ficção sobre desejo, intimidade e relações queer.',
    includes: (tags) => !tags.includes('doc') && !tags.includes('reality') },
  { id: 'series', name: 'Séries', types: ['series'], icon: 'series', description: 'Do romance contemporâneo às novelas sobrenaturais.',
    includes: (tags) => !tags.includes('doc') && !tags.includes('reality') },
  { id: 'reality-shows', name: 'Reality Shows', types: ['series'], icon: 'reality', description: 'Encontros, competição e performance diante das câmeras.', tag: 'reality' },
  { id: 'documentarios', name: 'Documentários e especiais', types, icon: 'doc', description: 'Memória, vida noturna, ativismo e histórias reais.', tag: 'doc' },
  { id: 'cinema-independente', name: 'Cinema independente', types: ['movie'], icon: 'indie', description: 'Vozes autorais, festivais e produções fora dos grandes estúdios.', tag: 'indie' },
  { id: 'suspense-erotico', name: 'Suspense erótico', types, icon: 'thriller', description: 'Mistério, horror e histórias em que a atração traz perigo.', tag: 'thriller' },
  { id: 'outtv-originals', name: 'OUTtv Originals', types: ['series'], icon: 'network', description: 'Séries e formatos originais da rede OUTtv.', tag: 'out' },
  { id: 'here-tv-originals', name: 'Here TV Originals', types, icon: 'network', description: 'Produções que a Here TV reúne em seu catálogo de originais.', tag: 'here' },
  { id: 'lancamentos', name: 'Lançamentos recentes', types, icon: 'recent', description: 'Estreias do ano corrente e dos dois anos anteriores.', recent: true }
];

export const tagNames = new Set(collections.map(({ tag }) => tag).filter(Boolean));
export const readJson = async (path) => JSON.parse(await readFile(join(root, path), 'utf8'));

export async function writeJson(path, value) {
  const target = resolve(root, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, JSON.stringify(value, null, 2) + '\n');
}

export function isDay(value) {
  return typeof value === 'string' && isoDay.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

export function saoPauloDay(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(date);
}

export function httpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function compareRecent(a, b) {
  const release = (item) => item.premiereDate ?? String(item.year);
  return release(b).localeCompare(release(a));
}

export const sectionName = (collection, type) => 'Queer After Dark — ' + collection.name +
  (collection.types.length === 1 ? '' : type === 'movie' ? ' (Filmes)' : ' (Séries)');

export function projectCatalogs(titles, day) {
  return collections.map((collection) => {
    const eligible = titles.filter((item) => {
      if (!collection.types.includes(item.type)) return false;
      if (collection.recent) {
        const year = Number(day.slice(0, 4));
        return item.year >= year - 2 && item.year <= year && (!item.premiereDate || item.premiereDate <= day);
      }
      return collection.includes?.(item.tags) ?? item.tags.includes(collection.tag);
    });
    const ordered = collection.recent ? eligible.sort(compareRecent) : eligible;
    const sections = collection.types.map((type) => ({
      descriptor: { type, id: collection.id, name: sectionName(collection, type), extra: [{ name: 'skip', isRequired: false }] },
      items: ordered.filter((item) => item.type === type)
    }));
    return { ...collection, count: ordered.length, sections };
  });
}
