import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Verificación local completa: instalación, lint, pruebas y auditoría.
 * Uso: node scripts/verify.mjs
 */
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const reportsDir = path.resolve('reports', 'dependency');
fs.mkdirSync(reportsDir, { recursive: true });

function run(command, args, options = {}) {
  console.log(`\n$ ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    ...options
  });
  if (result.error) {
    console.error(`No fue posible ejecutar ${command}: ${result.error.message}`);
    process.exit(2);
  }
  if (result.status !== 0) {
    console.error(`\n[FAIL] El comando falló con código ${result.status}`);
    process.exit(result.status ?? 1);
  }
}

if (!fs.existsSync(path.resolve('app', 'node_modules'))) {
  run(npm, ['--prefix', 'app', 'ci', '--no-audit', '--no-fund']);
}

run(npm, ['--prefix', 'app', 'run', 'lint']);
run(npm, ['--prefix', 'app', 'test']);

console.log('\n$ npm --prefix app audit --json');
const audit = spawnSync(npm, ['--prefix', 'app', 'audit', '--json'], {
  encoding: 'utf8'
});
const auditFile = path.join(reportsDir, 'app-audit.json');
fs.writeFileSync(auditFile, audit.stdout ?? '{}', 'utf8');
run(process.execPath, ['scripts/audit-gate.mjs', auditFile]);

console.log('\n[OK] Verificación local completada.');
