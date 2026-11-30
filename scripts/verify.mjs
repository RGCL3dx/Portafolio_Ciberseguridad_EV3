import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Verificación local completa: instalación, lint, pruebas y auditoría.
 * Uso: node scripts/verify.mjs
 */
const reportsDir = path.resolve('reports', 'dependency');
fs.mkdirSync(reportsDir, { recursive: true });

// Se invoca npm a través de su CLI en Node para evitar problemas de shell en
// Windows y mantener el mismo comportamiento en Linux/macOS.
const npmCli = path.join(
  path.dirname(process.execPath),
  'node_modules',
  'npm',
  'bin',
  'npm-cli.js'
);
const npmCommand = fs.existsSync(npmCli) ? process.execPath : 'npm';

function npmArgs(args) {
  return fs.existsSync(npmCli) ? [npmCli, ...args] : args;
}

function run(command, args, options = {}) {
  console.log(`\n$ npm ${args.join(' ')}`);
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
  run(npmCommand, npmArgs(['--prefix', 'app', 'ci', '--no-audit', '--no-fund']));
}

run(npmCommand, npmArgs(['--prefix', 'app', 'run', 'lint']));
run(npmCommand, npmArgs(['--prefix', 'app', 'test']));

console.log('\n$ npm --prefix app audit --json');
const audit = spawnSync(npmCommand, npmArgs(['--prefix', 'app', 'audit', '--json']), {
  encoding: 'utf8'
});
const auditFile = path.join(reportsDir, 'app-audit.json');
fs.writeFileSync(auditFile, audit.stdout ?? '{}', 'utf8');
run(process.execPath, ['scripts/audit-gate.mjs', auditFile]);

console.log('\n[OK] Verificación local completada.');
