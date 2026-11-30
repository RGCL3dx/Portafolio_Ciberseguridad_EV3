/**
 * Espera a que una URL responda correctamente.
 * Uso: node scripts/wait-for.mjs http://127.0.0.1:3000/healthz 90
 */
const url = process.argv[2] ?? 'http://127.0.0.1:3000/healthz';
const timeoutSeconds = Number(process.argv[3] ?? 60);
const deadline = Date.now() + timeoutSeconds * 1000;

async function check() {
  const response = await fetch(url, {
    headers: { connection: 'close' },
    signal: AbortSignal.timeout(5000)
  });
  return response.status >= 200 && response.status < 400;
}

async function main() {
  console.log(`Esperando ${url} (máximo ${timeoutSeconds}s)...`);

  while (Date.now() < deadline) {
    try {
      if (await check()) {
        console.log(`[OK] ${url} está disponible`);
        return;
      }
    } catch {
      // La aplicación aún no está lista.
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }

  throw new Error(`${url} no respondió dentro del tiempo límite`);
}

main().catch((error) => {
  console.error(`[FAIL] ${error.message}`);
  process.exitCode = 1;
});
