import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Ejecuta OWASP ZAP en Docker contra la aplicación en ejecución.
 *
 * Uso:
 *   node scripts/zap-scan.mjs [baseline|full]
 *
 * Variables:
 *   ZAP_TARGET      URL objetivo (default http://127.0.0.1:3000 o host.docker.internal)
 *   ZAP_MODE        baseline | full (alternativa al argumento)
 *   ZAP_REPORT_DIR  carpeta de reportes (default reports/zap)
 *   ZAP_NETWORK     red Docker a la que unir el contenedor de ZAP
 */
const mode = process.argv[2] ?? process.env.ZAP_MODE ?? 'baseline';
const isWindows = process.platform === 'win32';
const target =
  process.env.ZAP_TARGET ??
  (isWindows ? 'http://host.docker.internal:3000' : 'http://127.0.0.1:3000');

if (!['baseline', 'full'].includes(mode)) {
  console.error('Modo inválido. Use: baseline | full');
  process.exit(2);
}

const reportDir = path.resolve(process.env.ZAP_REPORT_DIR ?? path.join('reports', 'zap'));
fs.mkdirSync(reportDir, { recursive: true });

const script = mode === 'full' ? 'zap-full-scan.py' : 'zap-baseline.py';
const rulesFile = path.resolve('zap', 'rules.tsv');
const dockerArgs = [
  'run',
  '--rm',
  '-v',
  `${reportDir}:/zap/wrk:rw`,
  '-v',
  `${path.dirname(rulesFile)}:/zap/config:ro`,
  'ghcr.io/zaproxy/zaproxy:stable',
  script,
  '-t',
  target,
  '-r',
  'zap-report.html',
  '-J',
  'zap-report.json',
  '-w',
  'zap-report.md',
  '-c',
  '/zap/config/rules.tsv',
  '-I'
];

// Si se indica una red, ZAP se une a ella para alcanzar el objetivo por nombre.
// En Linux, sin red explícita, se usa la red del host.
if (process.env.ZAP_NETWORK) {
  dockerArgs.splice(2, 0, '--network', process.env.ZAP_NETWORK);
} else if (!isWindows) {
  dockerArgs.splice(2, 0, '--network', 'host');
}

console.log(`Ejecutando ZAP ${mode} contra ${target}...`);
const scan = spawnSync('docker', dockerArgs, { stdio: 'inherit' });

if (scan.error) {
  console.error(`No fue posible ejecutar Docker: ${scan.error.message}`);
  process.exit(2);
}

const jsonReport = path.join(reportDir, 'zap-report.json');
if (!fs.existsSync(jsonReport)) {
  console.error(
    'ZAP no generó el reporte JSON. Verifique que Docker esté activo y la app responda.'
  );
  process.exit(2);
}

console.log(`Reportes generados en ${reportDir}`);
const gate = spawnSync(
  process.execPath,
  [path.resolve('scripts', 'zap-gate.mjs'), jsonReport],
  { stdio: 'inherit' }
);

process.exit(gate.status ?? 1);
