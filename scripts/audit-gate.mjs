import fs from 'node:fs';

/**
 * Quality gate de dependencias: falla si npm audit reporta vulnerabilidades
 * HIGH o CRITICAL que no estén justificadas en el allowlist.
 *
 * Uso: node scripts/audit-gate.mjs reports/dependency/app-audit.json [allowlist.json]
 */
const reportPath = process.argv[2];
const allowlistPath = process.argv[3];

if (!reportPath) {
  console.error('Uso: node scripts/audit-gate.mjs <npm-audit.json> [allowlist.json]');
  process.exit(2);
}

let report;
try {
  report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
} catch (error) {
  console.error(`No fue posible leer ${reportPath}: ${error.message}`);
  process.exit(2);
}

if (report.error) {
  console.error(`npm audit falló: ${report.error.summary ?? 'error desconocido'}`);
  process.exit(2);
}

const allowlist = new Set();
if (allowlistPath && fs.existsSync(allowlistPath)) {
  try {
    const data = JSON.parse(fs.readFileSync(allowlistPath, 'utf8'));
    for (const entry of data.allow ?? []) {
      if (entry.package) allowlist.add(entry.package);
    }
  } catch (error) {
    console.error(`Allowlist inválida: ${error.message}`);
    process.exit(2);
  }
}

const blocking = [];
for (const [packageName, info] of Object.entries(report.vulnerabilities ?? {})) {
  if (!['high', 'critical'].includes(info.severity)) continue;
  if (allowlist.has(packageName)) continue;
  const advisories = (info.via ?? [])
    .map((via) => (typeof via === 'string' ? via : via.title))
    .filter(Boolean);
  blocking.push({
    package: packageName,
    severity: info.severity,
    range: info.range,
    advisories
  });
}

const totals = report.metadata?.vulnerabilities ?? {};
console.log(
  `Auditoría de dependencias: ${totals.critical ?? 0} críticas, ` +
    `${totals.high ?? 0} altas, ${totals.moderate ?? 0} medias, ` +
    `${totals.low ?? 0} bajas`
);

if (blocking.length > 0) {
  console.error('\nHallazgos HIGH/CRITICAL que bloquean el pipeline:');
  for (const finding of blocking) {
    console.error(
      `- ${finding.package} (${finding.severity}): ${finding.advisories.join('; ')}`
    );
  }
  process.exit(1);
}

console.log('[OK] No hay vulnerabilidades HIGH/CRITICAL sin justificar.');
