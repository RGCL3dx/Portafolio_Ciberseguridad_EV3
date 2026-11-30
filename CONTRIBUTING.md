# Contribución

## Flujo de trabajo

1. Crear rama `feature/...`, `fix/...` o `deps/...` desde `main`.
2. Implementar cambios con enfoque de seguridad.
3. Ejecutar la verificación local:

   ```bash
   node scripts/verify.mjs
   ```

4. Abrir Pull Request usando la plantilla y completar el checklist.
5. El pipeline de Jenkins/GitHub Actions debe pasar.
6. Revisión por CODEOWNERS y merge con squash.

## Estándares de codificación segura

- Validar toda entrada con Zod en el borde del sistema.
- Usar sentencias preparadas; prohibido concatenar SQL.
- No ejecutar comandos de shell con datos del usuario.
- No construir rutas de archivo con entrada no validada.
- Mantener autenticación, autorización por objeto y CSRF en cada endpoint.
- Sanitizar salida HTML y escapar JSON.
- No registrar contraseñas, tokens, cookies ni datos personales.
- Agregar una prueba de seguridad por cada corrección de vulnerabilidad.

## Commits

Usar mensajes simples y en español, preferentemente Conventional Commits:

- `feat: ...`
- `fix: ...`
- `test: ...`
- `ci: ...`
- `docs: ...`
- `chore: ...`
- `deps: ...`

## Documentación

Toda revisión, hallazgo o cambio de control debe reflejarse en:

- `docs/03-revision-seguridad.md`
- `docs/07-trazabilidad.md`
- `CHANGELOG.md`
