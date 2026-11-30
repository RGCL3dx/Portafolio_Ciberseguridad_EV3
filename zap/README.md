# OWASP ZAP en el pipeline

## Escaneo baseline (pasivo)

```bash
docker compose up -d --build
node scripts/zap-scan.mjs baseline
```

Genera en `reports/zap/`:

- `zap-report.html`
- `zap-report.json`
- `zap-report.md`

El gate `scripts/zap-gate.mjs` falla el pipeline ante alertas de riesgo **Alto**.
Se puede endurecer con `ZAP_FAIL_ON_MEDIUM=true`.

## Escaneo full (activo)

```bash
node scripts/zap-scan.mjs full
```

El escaneo activo puede crear/eliminar recursos; **solo debe ejecutarse contra
staging**, nunca contra producción.

## Escaneo autenticado con Automation Framework

El archivo `zap/automation.yaml` define contexto, autenticación JSON, spider,
passive scan, active scan y reportes. Para ejecutarlo:

```bash
docker run --rm --network securenotes_securenet \
  -v "$PWD/zap:/zap/wrk:ro" \
  -v "$PWD/reports/zap:/zap/wrk-out:rw" \
  ghcr.io/zaproxy/zaproxy:stable \
  zap.sh -cmd -autorun /zap/wrk/automation.yaml
```

> Ajuste la red (`securenotes_securenet`) al nombre real que muestre
> `docker network ls`. El target interno es `http://app:3000`.

## Reglas y falsos positivos

Todo hallazgo debe clasificarse en `docs/04-pruebas-zap.md`. No se deben ignorar
alertas sin justificación técnica y evidencia de la mitigación aplicada.
