import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { collections, editorialStatuses, imdbPattern, pageSize, sectionName } from './project.mjs';

export async function smoke(base, { allFiles = false } = {}) {
  const routes = [];
  async function json(path) {
    const response = await fetch(new URL(path, base), {
      headers: { Origin: 'https://web.stremio.com' },
      signal: AbortSignal.timeout(20_000)
    });
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type') || '', /application\/json/u, path);
    assert.equal(response.headers.get('access-control-allow-origin'), '*', path);
    routes.push(path);
    return response.json();
  }

  const manifest = await json('manifest.json');
  assert.deepEqual(manifest.resources, ['catalog']);
  assert.deepEqual(manifest.types, ['movie', 'series']);
  assert.deepEqual(manifest.idPrefixes, ['tt']);
  const expectedSections = collections.flatMap((collection) => Object.entries(editorialStatuses)
    .flatMap(([status, { suffix }]) => collection.types.map((type) => ({
      key: type + '/' + collection.id + suffix, name: sectionName(collection, type, status), status
    }))));
  const expected = new Map(expectedSections.map((section) => [section.key, section]));
  const keys = manifest.catalogs.map(({ type, id }) => type + '/' + id);
  assert.ok(keys.length > 0 && new Set(keys).size === keys.length, 'Manifesto sem catálogos ou com seções duplicadas');
  const statusById = new Map();

  await Promise.all(manifest.catalogs.map(async ({ type, id, name, extra }) => {
    assert.ok(manifest.types.includes(type));
    assert.deepEqual(extra, [{ name: 'skip', isRequired: false }]);
    const section = expected.get(type + '/' + id);
    assert.ok(section, 'Catálogo desconhecido: ' + type + '/' + id);
    assert.equal(name, section.name);
    const path = 'catalog/' + type + '/' + id;
    let page = await json(path + '.json');
    const first = page;
    assert.ok(Array.isArray(first.metas) && first.metas.length > 0, 'Catálogo vazio no manifesto: ' + path);
    const ids = new Set();
    let offset = 0;
    while (page.metas.length) {
      assert.ok(page.metas.length <= pageSize);
      for (const item of page.metas) {
        assert.ok(imdbPattern.test(item.id) && item.type === type && item.name && !ids.has(item.id), path + ': ' + item.id);
        ids.add(item.id);
        const existing = statusById.get(item.id);
        assert.ok(!existing || existing === section.status, item.id + ' em dois estados editoriais');
        statusById.set(item.id, section.status);
      }
      offset += page.metas.length;
      page = await json(path + '/skip=' + offset + '.json');
    }
    if (allFiles) {
      assert.deepEqual(await json(path + '/skip=0.json'), first);
      if (offset % pageSize !== 0) {
        assert.deepEqual(await json(path + '/skip=' + (Math.ceil(offset / pageSize) * pageSize) + '.json'), { metas: [] });
      }
    }
  }));
  const page = await fetch(base, { signal: AbortSignal.timeout(20_000) });
  assert.equal(page.status, 200);
  const html = await page.text();
  for (const element of ['Queer After Dark', 'Instalar no Stremio', 'Copiar URL do Manifesto', 'Aprovados', 'Em revisão']) {
    assert.ok(html.includes(element), element);
  }
  assert.doesNotMatch(html, /@@[A-Z_]+@@/u);
  return { routes: routes.length, catalogs: manifest.catalogs.length, titles: statusById.size,
    approved: [...statusById.values()].filter((status) => status === 'approved').length,
    review: [...statusById.values()].filter((status) => status === 'review').length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = new URL(process.argv[2] || 'http://127.0.0.1:4173/');
  if (!base.pathname.endsWith('/')) base.pathname += '/';
  const output = await smoke(base, { allFiles: true });
  console.log(output);
}
