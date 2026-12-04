import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { dist, editorialStatuses, pageSize, projectCatalogs, readJson, root, saoPauloDay, types, writeJson } from './project.mjs';
import { loadValidated } from './validate.mjs';

const day = process.env.BUILD_DAY || saoPauloDay();
const { version } = await readJson('package.json');
const { titles, updatedAt } = await loadValidated(day);
const collections = projectCatalogs(titles, day);
const site = process.env.SITE_URL ? new URL(process.env.SITE_URL) : null;
if (site && (site.protocol !== 'https:' || site.username || site.password || site.search || site.hash)) {
  throw new Error('SITE_URL deve ser a URL HTTPS da raiz da implantação.');
}
if (site && !site.pathname.endsWith('/')) site.pathname += '/';

const manifest = {
  id: 'org.queerafterdark.catalogs',
  version,
  name: 'Queer After Dark',
  description: 'Cinema e televisão queer para adultos com foco em nudez frontal masculina recorrente.',
  resources: ['catalog'],
  types,
  idPrefixes: ['tt'],
  ...(site ? { logo: new URL('assets/mark.svg', site).href } : {}),
  catalogs: collections.flatMap(({ sections }) => sections.map(({ descriptor }) => descriptor))
};

function preview(item) {
  return Object.fromEntries(Object.entries({
    id: item.imdb,
    type: item.type,
    name: item.titlePtBr || item.originalTitle || item.titleEn,
    poster: item.poster,
    posterShape: 'poster',
    background: item.background,
    description: item.descriptionPtBr || item.description,
    releaseInfo: String(item.year),
    genres: item.genres
  }).filter(([, value]) => value !== undefined));
}

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await cp(join(root, 'site'), dist, { recursive: true });
await writeJson(join(dist, 'manifest.json'), manifest);
await writeFile(join(dist, '.nojekyll'), '');
await writeFile(join(dist, '_headers'), "/*\n  Access-Control-Allow-Origin: *\n");

for (const { sections } of collections) {
  for (const { descriptor: { type, id }, items } of sections) {
    const records = items.map(preview);
    const path = join(dist, 'catalog', type, id);
    await writeJson(path + '.json', { metas: records.slice(0, pageSize) });
    // Include the final empty page. Stremio stops requesting when a page is empty.
    for (let skip = 0; skip <= Math.ceil(records.length / pageSize) * pageSize; skip += pageSize) {
      const page = { metas: records.slice(skip, skip + pageSize) };
      await writeJson(join(path, 'skip=' + skip + '.json'), page);
    }
    if (records.length % pageSize !== 0) {
      // Some clients use the number of received items as the offset.
      await writeJson(join(path, 'skip=' + records.length + '.json'), { metas: [] });
    }
  }
}

const escape = (value) => String(value).replace(/[&<>"']/gu, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const labels = new Intl.NumberFormat('pt-BR');
const lastUpdate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(updatedAt));
const rows = collections.map(({ name, description, icon, counts }) =>
  '<li class="catalog-row"><svg aria-hidden="true" class="catalog-icon"><use href="assets/icons.svg#' + icon +
  '"></use></svg><div><h3>' + escape(name) + '</h3><p>' + escape(description) + '</p></div><dl class="catalog-counts">' +
  Object.entries(editorialStatuses).filter(([status]) => counts[status] > 0)
    .map(([status, { label }]) => '<div><dt>' + label + '</dt><dd class="count">' +
    labels.format(counts[status]) + '</dd></div>').join('') + '</dl></li>').join('\n');
const template = await readFile(join(root, 'site', 'index.html'), 'utf8');
const replacements = {
  '@@ROWS@@': rows,
  '@@APPROVED@@': labels.format(titles.filter(({ status }) => status === 'approved').length),
  '@@REVIEW@@': labels.format(titles.filter(({ status }) => status === 'review').length),
  '@@COLLECTIONS@@': labels.format(collections.length),
  '@@DATE@@': updatedAt,
  '@@DATE_LABEL@@': escape(lastUpdate),
  '@@MANIFEST@@': site ? escape(new URL('manifest.json', site).href) : 'manifest.json',
  '@@INSTALL@@': site ? escape('stremio://' + site.host + site.pathname + 'manifest.json') : 'manifest.json'
};
const html = template.replace(/@@[A-Z_]+@@/gu, (token) => {
  if (!Object.hasOwn(replacements, token)) throw new Error('Marcador desconhecido: ' + token);
  return replacements[token];
});
await writeFile(join(dist, 'index.html'), html);
console.log(titles.length + ' títulos, ' + collections.length + ' catálogos editoriais, ' + manifest.catalogs.length + ' seções no Stremio.');
