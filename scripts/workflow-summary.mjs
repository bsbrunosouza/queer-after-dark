import { readJson } from './project.mjs';

const report = await readJson('work/maintenance.json');
console.log('## Revisão editorial semanal\n');
console.log('- Entradas verificadas: ' + report.checked);
console.log('- Metadados com alterações: ' + report.changed.length);
console.log('- Identidades a conferir: ' + report.invalid.length);
console.log('- Alertas de fontes: ' + report.warnings.length);
console.log('- Candidatos qualificados para avaliação humana: ' + report.candidates.length);
console.log('- Pistas de pesquisa no artefato: ' + report.leads.length);
