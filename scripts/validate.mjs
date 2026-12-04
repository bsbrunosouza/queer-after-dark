import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { editorialStatuses, httpsUrl, imdbPattern, isDay, readJson, saoPauloDay, sources, tagNames, types } from './project.mjs';

const string = (value) => typeof value === 'string' && value.trim().length > 0;
const strings = (value) => Array.isArray(value) && value.length > 0 && value.every(string) &&
  new Set(value).size === value.length;

function validateMetadata(item, label) {
  assert.ok(string(item.originalTitle), label + ' sem título original');
  for (const field of ['titlePtBr', 'titleEn', 'descriptionPtBr', 'description', 'distributor']) {
    if (item[field] !== undefined) assert.ok(string(item[field]), label + ' campo inválido: ' + field);
  }
  for (const field of ['countries', 'genres']) {
    if (item[field] !== undefined) assert.ok(strings(item[field]), label + ' campo inválido: ' + field);
  }
  for (const field of ['poster', 'background']) {
    if (item[field] !== undefined) assert.ok(httpsUrl(item[field]), label + ' URL inválida: ' + field);
  }
  if (item.tmdb !== undefined) assert.ok(Number.isSafeInteger(item.tmdb) && item.tmdb > 0, label + ' TMDB inválido');
  if (item.premiereDate !== undefined) assert.ok(isDay(item.premiereDate), label + ' estreia inválida');
  if (item.certifications !== undefined) {
    assert.ok(Array.isArray(item.certifications) && item.certifications.length > 0, label + ' classificações inválidas');
    const regions = new Set();
    for (const { region, rating, source } of item.certifications) {
      assert.ok(/^[A-Z]{2}$/u.test(region) && string(rating) && httpsUrl(source), label + ' classificação sem região, fonte ou valor');
      assert.ok(!regions.has(region), label + ' região de classificação duplicada');
      regions.add(region);
    }
  }
  assert.ok(Array.isArray(item.sources) && item.sources.length >= 1, label + ' sem fontes');
  for (const { kind, url } of item.sources) {
    assert.ok(Object.hasOwn(sources, kind) && httpsUrl(url), label + ' fonte inválida');
  }
  assert.ok(new Set(item.sources.map(({ url }) => url)).size === item.sources.length, label + ' fontes duplicadas');
}

export function validateData(curation, metadata, day = saoPauloDay()) {
  assert.ok(isDay(curation.updatedAt) && isDay(metadata.updatedAt), 'Datas de atualização inválidas');
  assert.ok(Array.isArray(curation.titles) && curation.titles.length > 0, 'Curadoria vazia');
  assert.ok(metadata.titles && typeof metadata.titles === 'object' && !Array.isArray(metadata.titles), 'Metadados inválidos');
  const ids = new Set();
  const tmdb = new Set();
  const titles = curation.titles.map((entry) => {
    const { imdb, type, year, title, status, reason, tags, editorial = [], frontalNuditySource, overrides = {} } = entry;
    const label = String(imdb);
    assert.ok(imdbPattern.test(label) && !ids.has(imdb), label + ' IMDb inválido ou duplicado');
    assert.ok(types.includes(type), label + ' tipo inválido');
    assert.ok(Number.isInteger(year) && year >= 1900 && year <= Number(day.slice(0, 4)), label + ' ano inválido');
    assert.ok(string(title), label + ' sem nome para revisão');
    assert.ok(Object.hasOwn(editorialStatuses, status) && string(reason), label + ' sem decisão editorial válida');
    assert.ok(Array.isArray(tags) && new Set(tags).size === tags.length && tags.every((tag) => tagNames.has(tag)), label + ' etiquetas inválidas');
    assert.ok(Array.isArray(editorial) && editorial.length && editorial.every(httpsUrl), label + ' sem fonte editorial válida');
    assert.ok(editorial.includes(frontalNuditySource), label + ' sem fonte específica sobre nudez frontal masculina');
    assert.ok(!tags.includes('reality') || type === 'series', label + ' reality requer series');
    assert.ok(!tags.includes('indie') || type === 'movie', label + ' cinema independente requer movie');
    assert.ok(overrides && typeof overrides === 'object' && !Array.isArray(overrides), label + ' correções inválidas');
    for (const key of Object.keys(overrides)) {
      assert.ok(['originalTitle','titlePtBr','titleEn','poster','background','descriptionPtBr','description','genres',
        'certifications','countries','distributor','premiereDate'].includes(key), label + ' correção desconhecida: ' + key);
    }
    const facts = metadata.titles[imdb];
    assert.ok(facts, label + ' sem metadados');
    assert.ok(facts.sources?.some(({ kind, url }) => kind === 'imdb' && url === 'https://www.imdb.com/title/' + imdb + '/') &&
      facts.sources?.some(({ kind, url }) => kind === 'cinemeta' &&
        ['v3-cinemeta.strem.io', 'cinemeta-live.strem.io'].some((host) =>
          url === 'https://' + host + '/meta/' + type + '/' + imdb + '.json')), label + ' sem fontes de identidade');
    const item = { ...facts, ...overrides, ...entry };
    validateMetadata(item, label);
    if (item.tmdb) {
      const key = type + ':' + item.tmdb;
      assert.ok(!tmdb.has(key), label + ' TMDB duplicado no mesmo tipo');
      tmdb.add(key);
    }
    ids.add(imdb);
    return item;
  });
  assert.deepEqual(Object.keys(metadata.titles).filter((id) => !ids.has(id)), [], 'Registros órfãos nos metadados');
  return titles;
}

export async function loadValidated(day) {
  const [curation, metadata] = await Promise.all([readJson('data/curation.json'), readJson('data/metadata.json')]);
  return { titles: validateData(curation, metadata, day), updatedAt: [curation.updatedAt, metadata.updatedAt].sort().at(-1) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { titles } = await loadValidated();
  console.log('Curadoria e metadados válidos: ' + titles.length + ' títulos.');
}
