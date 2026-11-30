import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { TestClient, createUser, startTestApp } from './helpers.js';

describe('Notas: autorización, validación y XSS', () => {
  let ctx;

  before(async () => {
    ctx = await startTestApp();
  });

  after(async () => {
    await ctx.close();
  });

  test('requiere autenticación para listar notas', async () => {
    const client = new TestClient(ctx.baseUrl);
    const response = await client.request('GET', '/api/notes', { csrf: false });

    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'AUTH_REQUIRED');
  });

  test('requiere token CSRF para crear notas', async () => {
    const { client } = await createUser(ctx, 'csrf@example.com');
    const response = await client.request('POST', '/api/notes', {
      body: { title: 'Sin CSRF', content: 'Contenido' },
      csrf: false
    });

    assert.equal(response.status, 403);
    assert.equal(response.body.error.code, 'CSRF_TOKEN_INVALID');
  });

  test('crea una nota y sanitiza XSS almacenado', async () => {
    const { client } = await createUser(ctx, 'xss@example.com');
    const response = await client.createNote(
      'Título <b>seguro</b>',
      '<script>alert("xss")</script>Contenido visible <img src=x onerror=alert(1)>'
    );

    assert.equal(response.status, 201);
    assert.equal(response.body.note.title, 'Título seguro');
    assert.equal(response.body.note.content, 'Contenido visible');

    const stored = ctx.db
      .prepare('SELECT content FROM notes WHERE id = ?')
      .get(response.body.note.id);
    assert.equal(stored.content, 'Contenido visible');
    assert.equal(stored.content.includes('<script>'), false);
  });

  test('impide leer la nota de otro usuario (IDOR)', async () => {
    const owner = await createUser(ctx, 'owner@example.com');
    const intruder = await createUser(ctx, 'intruder@example.com');

    const created = await owner.client.createNote(
      'Privada',
      'Solo el dueño debe leer esto'
    );
    assert.equal(created.status, 201);

    const read = await intruder.client.request(
      'GET',
      `/api/notes/${created.body.note.id}`,
      { csrf: false }
    );
    assert.equal(read.status, 404);
    assert.equal(read.body.error.code, 'NOTE_NOT_FOUND');

    const ownList = await intruder.client.request('GET', '/api/notes', {
      csrf: false
    });
    assert.equal(ownList.status, 200);
    assert.equal(ownList.body.notes.length, 0);
  });

  test('impide modificar o eliminar notas ajenas', async () => {
    const owner = await createUser(ctx, 'owner2@example.com');
    const intruder = await createUser(ctx, 'intruder2@example.com');
    const created = await owner.client.createNote('Original', 'Contenido');

    const update = await intruder.client.request(
      'PUT',
      `/api/notes/${created.body.note.id}`,
      { body: { title: 'Hackeada', content: 'Cambio' } }
    );
    assert.equal(update.status, 404);

    const deletion = await intruder.client.request(
      'DELETE',
      `/api/notes/${created.body.note.id}`
    );
    assert.equal(deletion.status, 404);

    const stillThere = await owner.client.request(
      'GET',
      `/api/notes/${created.body.note.id}`,
      { csrf: false }
    );
    assert.equal(stillThere.status, 200);
    assert.equal(stillThere.body.note.title, 'Original');
  });

  test('valida título y contenido vacíos', async () => {
    const { client } = await createUser(ctx, 'validation@example.com');

    const emptyTitle = await client.createNote('   ', 'Contenido válido');
    assert.equal(emptyTitle.status, 400);
    assert.equal(emptyTitle.body.error.code, 'VALIDATION_ERROR');

    const emptyContent = await client.createNote(
      'Título válido',
      '<script>alert(1)</script>'
    );
    assert.equal(emptyContent.status, 400);
  });

  test('actualiza y elimina notas propias', async () => {
    const { client } = await createUser(ctx, 'crud@example.com');
    const created = await client.createNote('Título', 'Contenido inicial');
    const id = created.body.note.id;

    const updated = await client.request('PUT', `/api/notes/${id}`, {
      body: { title: 'Actualizada', content: 'Contenido final' }
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.note.title, 'Actualizada');

    const deleted = await client.request('DELETE', `/api/notes/${id}`);
    assert.equal(deleted.status, 204);

    const missing = await client.request('GET', `/api/notes/${id}`, {
      csrf: false
    });
    assert.equal(missing.status, 404);
  });
});
