import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import { pageSize, projectCatalogs, readJson, root, saoPauloDay } from '../scripts/project.mjs';
import { createPreview } from '../scripts/preview.mjs';
import { discover, parseReleaseLinks, feeds } from '../scripts/releases.mjs';
import { cineMetadata, enrichTmdb, mergeCine } from '../scripts/providers.mjs';
import { smoke } from '../scripts/smoke.mjs';
import { validateData } from '../scripts/validate.mjs';

const [curation, metadata] = await Promise.all([readJson('data/curation.json'), readJson('data/metadata.json')]);
const day = saoPauloDay();

test('valida a decisão editorial e deduplica por IMDb', () => {
  const items = validateData(curation, metadata, day);
  assert.equal(new Set(items.map(({ imdb }) => imdb)).size, items.length);
  assert.throws(() => validateData({ ...curation, titles: [...curation.titles, curation.titles[0]] }, metadata, day), /duplicado/u);
  assert.throws(() => validateData({ ...curation, titles: [{ ...curation.titles[0], imdb: 'tmdb:1' }, ...curation.titles.slice(1)] }, metadata, day), /inválido/u);
  assert.throws(() => validateData({ ...curation, titles: [{ ...curation.titles[0], status: 'rejected' }, ...curation.titles.slice(1)] }, metadata, day), /decisão editorial/u);
  assert.throws(() => validateData({ ...curation, titles: [{ ...curation.titles[0], frontalNuditySource: undefined }, ...curation.titles.slice(1)] }, metadata, day), /fonte específica/u);
});

test('projeta coleções sem seções vazias e sem misturar tipos ou decisões', () => {
  const projected = projectCatalogs(validateData(curation, metadata, day), day);
  assert.ok(projected.every(({ sections }) => sections.length > 0));
  assert.ok(projected.every(({ count, sections }) => count === sections.reduce((sum, { items }) => sum + items.length, 0)));
  for (const { id, types, counts, sections } of projected) {
    assert.ok(counts.approved + counts.review === sections.reduce((sum, { items }) => sum + items.length, 0));
    for (const { descriptor, items } of sections) {
      const { type, id: sectionId } = descriptor;
      assert.ok(types.includes(type) && items.length > 0);
      assert.ok(items.every((item) => item.type === type && sectionId === (item.status === 'approved' ? id : id + '-em-revisao')));
    }
  }
  const onlyMovie = { type: 'movie', tags: [], year: 2000, status: 'approved' };
  const single = projectCatalogs([onlyMovie], day);
  assert.deepEqual(single.map(({ id }) => id), ['filmes']);
  assert.deepEqual(single[0].sections.map(({ descriptor: { type, id } }) => [type, id]), [['movie', 'filmes']]);
  const recent = projected.find(({ id }) => id === 'lancamentos');
  const firstYear = Number(day.slice(0, 4)) - 2;
  assert.ok(!recent || recent.sections.flatMap(({ items }) => items).every(({ year }) => year >= firstYear));
});

test('preserva campos anteriores se o fornecedor não os retornar', async () => {
  const entry = curation.titles[0];
  const original = metadata.titles[entry.imdb];
  const added = mergeCine(entry, original, { name: original.titleEn, genre: ['Romance'] });
  assert.equal(added.originalTitle, original.originalTitle);
  assert.equal(added.titlePtBr, original.titlePtBr);
  assert.equal(added.poster, original.poster);
  const wrongType = () => Promise.resolve(Response.json({ meta: { id: entry.imdb, type: 'series' } }));
  assert.equal(await cineMetadata(entry, wrongType), null);
  const missing = () => Promise.resolve(new Response(null, { status: 404 }));
  assert.equal(await cineMetadata(entry, missing), null);
});

test('só incorpora tradução brasileira e classificação com região e fonte', async () => {
  const entry = curation.titles[0];
  const item = metadata.titles[entry.imdb];
  const data = {
    id: item.tmdb, original_title: item.originalTitle, external_ids: { imdb_id: entry.imdb },
    translations: { translations: [
      { iso_639_1: 'pt', iso_3166_1: 'PT', data: { title: 'Português europeu' } },
      { iso_639_1: 'pt', iso_3166_1: 'BR', data: { title: 'Português brasileiro' } }
    ] },
    release_dates: { results: [{ iso_3166_1: 'BR', release_dates: [{ certification: '18' }] }] }
  };
  const enriched = await enrichTmdb(entry, item, 'token-ficticio', () => Promise.resolve(Response.json(data)));
  assert.equal(enriched.titlePtBr, 'Português brasileiro');
  assert.equal(enriched.certifications.find(({ region }) => region === 'BR').rating, '18');
  await assert.rejects(enrichTmdb(entry, item, 'token-ficticio',
    () => Promise.resolve(Response.json({ ...data, external_ids: { imdb_id: 'tt0000001' } }))), /não confirmou/u);
});

test('separa pistas de candidatos e exige indício de nudez e contexto adulto no TMDB', async () => {
  const fixtureDay = '2026-12-01';
  const known = { title: 'Obra presente' };
  const here = '<li><a href="/titles/obra-presente/">Obra presente</a><small>2026 · Series</small></li>' +
    '<li><a href="/titles/obra-nova/">Obra nova</a><small>2026</small></li>' +
    '<li><a href="/titles/antiga/">Antiga</a><small>2014</small></li>' +
    '<li><a href="https://test.invalid/titles/terceira/">Terceira</a><small>2026</small></li>';
  assert.equal(parseReleaseLinks(here, feeds[0], fixtureDay).length, 2);
  const release_date = '2026-11-17';
  const result = await discover(fixtureDay, [known], { token: 'ficticio', excluded: [{ imdb: 'tt0000012', type: 'movie' }],
    fetcher: async (url) => {
      const { hostname, pathname } = new URL(url);
      if (hostname === 'watch.here.tv') return new Response(here);
      if (hostname === 'outtvglobal.com') {
        return new Response('<a href="/press-releases/series-announce/">Anúncio oficial</a><a href="/press-releases/series-announce/">Read Article</a>');
      }
      if (hostname === 'strandreleasing.com') return new Response('<a href="/films/estreia/">Estreia da distribuidora</a>');
      if (pathname.endsWith('/search/keyword')) return Response.json({ results: [{ name: 'gay', id: 7 }] });
      if (pathname.endsWith('/discover/tv')) return Response.json({ results: [] });
      if (pathname.endsWith('/discover/movie')) return Response.json({ total_pages: 1, results: [
        { id: 11, title: 'Obra qualificada', release_date, overview: 'Two adult men run a nudist community.' },
        { id: 12, title: 'Obra já descartada', release_date, overview: 'Adult lovers visit a nude beach.' },
        { id: 13, title: 'Trama genérica', release_date, overview: 'Two boyfriends go on a trip.' },
        { id: 14, title: 'Adolescência', release_date, overview: 'Two teenagers and their boyfriends visit a nude beach.' },
        { id: 15, title: 'Intimidade sem evidência visual', release_date, overview: 'Adult lovers explore sexual freedom.' }
      ] });
      return Response.json({ imdb_id: 'tt00000' + pathname.split('/').at(-2) });
    }
  });
  assert.deepEqual(result.leads.map(({ title }) => title), ['Obra nova', 'Anúncio oficial', 'Estreia da distribuidora']);
  assert.deepEqual(result.candidates.map(({ title, imdb }) => [title, imdb]), [['Obra qualificada', 'tt0000011']]);
  assert.deepEqual(result.warnings, []);
  assert.equal(known.title, 'Obra presente');
});

test('instala e copia o manifesto com o subdiretório da hospedagem', async () => {
  const js = await readFile(new URL('../site/assets/install.js', import.meta.url), 'utf8');
  const baseURI = 'https://example.invalid/queer-after-dark/';
  const elements = Object.fromEntries(['#install-link', '#manifest-url', '#copy-button', '#copy-status'].map((id) => [
    id, { addEventListener(event, action) { this[event] = action; } }
  ]));
  let clipboard;
  const document = { baseURI, querySelector: (id) => elements[id] };
  const navigator = { clipboard: { async writeText(value) { clipboard = value; } } };
  runInNewContext(js, { URL, document, navigator });
  assert.equal(elements['#install-link'].href, 'stremio://example.invalid/queer-after-dark/manifest.json');
  assert.equal(elements['#copy-button'].hidden, false);
  await elements['#copy-button'].click();
  assert.equal(clipboard, baseURI + 'manifest.json');
  assert.equal(elements['#copy-status'].textContent, 'URL do manifesto copiada.');
});

test('serve manifesto, catálogos, paginação, página e ativos com CORS', async (t) => {
  const build = spawnSync(process.execPath, ['scripts/build.mjs'], { cwd: root, env: { ...process.env, BUILD_DAY: day,
    SITE_URL: 'https://example.invalid/queer-after-dark/' }, encoding: 'utf8' });
  assert.equal(build.status, 0, build.stderr);
  const server = createPreview().listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const result = await smoke(base, { allFiles: true });
  assert.equal(result.titles, curation.titles.length);
  assert.equal(result.approved, curation.titles.filter(({ status }) => status === 'approved').length);
  assert.equal(result.review, curation.titles.filter(({ status }) => status === 'review').length);
  const projected = projectCatalogs(validateData(curation, metadata, day), day);
  const descriptors = projected.flatMap(({ sections }) => sections.map(({ descriptor }) => descriptor));
  assert.deepEqual((await (await fetch(base + 'manifest.json')).json()).catalogs, descriptors);
  const count = projected[0].counts.approved;
  const pageOffset = count > pageSize ? pageSize : count;
  const encoded = await fetch(base + 'catalog/movie/filmes/skip%3D' + pageOffset + '.json');
  assert.equal(encoded.status, 200);
  assert.equal((await encoded.json()).metas.length, Math.min(pageSize, count - pageOffset));
  assert.equal((await fetch(base + 'stream/movie/tt2852458.json')).status, 404);
  assert.equal((await fetch(base + 'meta/movie/tt2852458.json')).status, 404);
  for (const filename of ['styles.css', 'install.js', 'icons.svg', 'mark.svg', 'hero.webp', 'tmdb.svg']) {
    assert.equal((await fetch(base + 'assets/' + filename)).status, 200);
  }
  const html = await (await fetch(base)).text();
  assert.match(html, /href="stremio:\/\/example\.invalid\/queer-after-dark\/manifest\.json"/u);
});
