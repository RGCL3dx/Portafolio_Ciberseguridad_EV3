import fs from 'node:fs';

/**
 * Quality gate de OWASP ZAP.
 * Falla si existen alertas de riesgo Alto (riskcode 3).
 * Con ZAP_FAIL_ON_MEDIUM=true también falla por riesgo Medio (riskcode 2).
 *
 * Uso: node scripts/zap-gate.mjs reports/zap/zap-report.json
 */
const reportPath = process.argv[2];
const failOnMedium = String(process.env.ZAP_FAIL_ON_MEDIUM ?? 'false') === 'true';

if (!reportPath) {
  console.error('Uso: node scripts/zap-gate.mjs <zap-report.json>');
  process.exit(2);
}

let report;
try {
  report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
} catch (error) {
  console.error(`No fue posible leer el reporte ZAP: ${error.message}`);
  process.exit(2);
}

const sites = Array.isArray(report.site)
  ? report.site
  : Array.isArray(report.alerts)
    ? [{ alerts: report.alerts }]
    : [];

const alerts = sites.flatMap((site) => site.alerts ?? []);
const riskNames = { 0: 'Informativo', 1: 'Bajo', 2: 'Medio', 3: 'Alto' };
const counts = { 0: 0, 1: 0, 2: 0, 3: 0 };
const findings = [];

for (const alert of alerts) {
  const risk = Number(alert.riskcode ?? 0);
  counts[risk] = (counts[risk] ?? 0) + 1;
  if (risk >= 2) {
    findings.push({
      risk,
      name: alert.alert ?? alert.name ?? 'Sin nombre',
      confidence: alert.confidence ?? 'n/d',
      instances: Array.isArray(alert.instances) ? alert.instances.length : 0,
      solution: alert.solution ?? ''
    });
  }
}

console.log(
  `OWASP ZAP: ${counts[3]} altas, ${counts[2]} medias, ` +
    `${counts[1]} bajas, ${counts[0]} informativas`
);

for (const finding of findings) {
  console.log(
    `- [${riskNames[finding.risk]}] ${finding.name} ` +
      `(confianza ${finding.confidence}, ${finding.instances} instancias)`
  );
}

const high = counts[3] ?? 0;
const medium = counts[2] ?? 0;
const shouldFail = high > 0 || (failOnMedium && medium > 0);

if (shouldFail) {
  console.error('\n[FAIL] ZAP detectó hallazgos que bloquean el pipeline.');
  process.exit(1);
}

console.log('[OK] ZAP no reporta hallazgos de riesgo Alto' + (failOnMedium ? ' ni Medio.' : '.'));
