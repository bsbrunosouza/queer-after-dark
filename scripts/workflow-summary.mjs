import { readJson } from './project.mjs';

const report = await readJson('work/maintenance.json');
const safe = (value) => String(value).replace(/[\\[\]<>_\r\n]/gu, ' ');
console.log('## Revisão editorial semanal\n');
console.log('- Entradas verificadas: ' + report.checked);
console.log('- Metadados com alterações: ' + report.changed.length);
console.log('- Identidades a conferir: ' + report.invalid.length);
console.log('- Alertas de fontes: ' + report.warnings.length);
console.log('- Candidatos a revisar: ' + report.candidates.length);
if (report.candidates.length) {
  console.log('\n### Candidatos\n');
  for (const item of report.candidates) console.log('- [' + safe(item.title) + '](' + new URL(item.url).href + ') · ' + safe(item.source));
}
