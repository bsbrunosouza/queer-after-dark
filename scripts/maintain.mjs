import { rename } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { imdbPattern, readJson, root, saoPauloDay, types, writeJson } from './project.mjs';
import { cineMetadata, enrichTmdb, mapLimited, mergeCine } from './providers.mjs';
import { discover, verifyCandidate } from './releases.mjs';
import { validateData } from './validate.mjs';

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  write: { type: 'boolean' }, report: { type: 'string', default: 'work/maintenance.json' }
} });

const token = process.env.TMDB_READ_TOKEN?.trim();

if (positionals[0] === 'verify') {
  const [, imdb, type, ...extra] = positionals;
  if (!imdbPattern.test(imdb) || !types.includes(type) || extra.length) throw new Error('Use npm run maintain -- verify ttXXXXXXX movie|series');
  console.log(JSON.stringify(await verifyCandidate(imdb, type, { token }), null, 2));
} else {
  if (positionals.length) throw new Error('Comando desconhecido.');
  const day = saoPauloDay();
  const [curation, previous, excluded] = await Promise.all([
    readJson('data/curation.json'), readJson('data/metadata.json'), readJson('data/discovery-exclusions.json')
  ]);
  const validated = validateData(curation, previous, day);
  const releases = discover(day, validated, { token, excluded });
  const outcomes = await mapLimited(curation.titles, 8, async (entry) => {
    const existing = previous.titles[entry.imdb];
    let raw;
    try {
      raw = await cineMetadata(entry);
      if (!raw) return { item: existing, invalid: 'Identificador ou tipo não confirmado pelo Cinemeta.' };
    } catch (error) {
      return { item: existing, warning: error.message };
    }
    const sourceYear = Number(String(raw.releaseInfo ?? raw.year ?? '').slice(0, 4));
    if (sourceYear >= 1900 && Math.abs(sourceYear - entry.year) > 1) {
      return { item: existing, warning: 'Cinemeta informa ' + sourceYear + '. A estreia curada é ' + entry.year + '.' };
    }
    const item = mergeCine(entry, existing, raw);
    if (!token) return { item };
    try {
      return { item: await enrichTmdb(entry, item, token) };
    } catch (error) {
      return { item, warning: error.message };
    }
  });
  const { candidates, leads, warnings } = await releases;
  const proposed = { updatedAt: previous.updatedAt, titles: {} };
  const report = { day, checked: outcomes.length, tmdbEnabled: Boolean(token), invalid: [], warnings, changed: [], candidates, leads };
  for (const [index, outcome] of outcomes.entries()) {
    const { imdb } = curation.titles[index];
    proposed.titles[imdb] = outcome.item;
    if (outcome.invalid) report.invalid.push({ imdb, error: outcome.invalid });
    if (outcome.warning) report.warnings.push({ imdb, error: outcome.warning });
    if (JSON.stringify(outcome.item) !== JSON.stringify(previous.titles[imdb])) report.changed.push(imdb);
  }
  if (report.changed.length) proposed.updatedAt = day;
  await writeJson(resolve(root, values.report), report);
  await writeJson(join(root, 'work', 'proposed-metadata.json'), proposed);
  validateData(curation, proposed, day);
  if (values.write && report.changed.length) {
    // Atomic rename keeps readers from seeing a partial JSON file.
    await writeJson(join(root, 'data', 'metadata.json.tmp'), proposed);
    await rename(join(root, 'data', 'metadata.json.tmp'), join(root, 'data', 'metadata.json'));
  }
  console.log(JSON.stringify({ checked: report.checked, changed: report.changed.length, invalid: report.invalid.length,
    warnings: report.warnings.length, candidates: candidates.length }));
}
