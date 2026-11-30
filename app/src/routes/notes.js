import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../middleware/errors.js';
import { validateBody, validateParams } from '../middleware/validate.js';
import { sanitizePlainText } from '../security/text.js';

const noteSchema = z.object({
  title: z
    .string()
    .max(500)
    .transform(sanitizePlainText)
    .refine(
      (value) => value.length >= 1 && value.length <= 120,
      'El título debe tener entre 1 y 120 caracteres'
    ),
  content: z
    .string()
    .max(20_000)
    .transform(sanitizePlainText)
    .refine(
      (value) => value.length >= 1 && value.length <= 5000,
      'El contenido debe tener entre 1 y 5000 caracteres'
    )
});

const idSchema = z.object({
  id: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER)
});

function toNote(row) {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    createdAt: row.created_at
  };
}

export function createNotesRouter({ db, audit, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  // Todas las consultas filtran por owner_id y usan placeholders.
  const listNotes = db.prepare(
    'SELECT id, title, content, created_at FROM notes WHERE owner_id = ? ORDER BY id DESC'
  );
  const getNote = db.prepare(
    'SELECT id, title, content, created_at FROM notes WHERE id = ? AND owner_id = ?'
  );
  const insertNote = db.prepare(
    'INSERT INTO notes (owner_id, title, content) VALUES (?, ?, ?)'
  );
  const updateNote = db.prepare(
    'UPDATE notes SET title = ?, content = ? WHERE id = ? AND owner_id = ?'
  );
  const deleteNote = db.prepare(
    'DELETE FROM notes WHERE id = ? AND owner_id = ?'
  );

  router.get('/', (req, res) => {
    const rows = listNotes.all(req.user.id);
    res.json({ notes: rows.map(toNote) });
  });

  router.post(
    '/',
    validateBody(noteSchema),
    (req, res) => {
      const { title, content } = req.validatedBody;
      const result = insertNote.run(req.user.id, title, content);
      const noteId = Number(result.lastInsertRowid);

      audit('note_created', {
        actor: req.user.email,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        details: { noteId }
      });

      const row = getNote.get(noteId, req.user.id);
      res.status(201).json({ note: toNote(row) });
    }
  );

  router.get(
    '/:id',
    validateParams(idSchema),
    (req, res) => {
      const row = getNote.get(req.validatedParams.id, req.user.id);
      if (!row) {
        throw new AppError(404, 'NOTE_NOT_FOUND', 'Nota no encontrada');
      }
      res.json({ note: toNote(row) });
    }
  );

  router.put(
    '/:id',
    validateParams(idSchema),
    validateBody(noteSchema),
    (req, res) => {
      const { id } = req.validatedParams;
      const { title, content } = req.validatedBody;
      const result = updateNote.run(title, content, id, req.user.id);

      if (result.changes === 0) {
        throw new AppError(404, 'NOTE_NOT_FOUND', 'Nota no encontrada');
      }

      audit('note_updated', {
        actor: req.user.email,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        details: { noteId: id }
      });

      const row = getNote.get(id, req.user.id);
      res.json({ note: toNote(row) });
    }
  );

  router.delete(
    '/:id',
    validateParams(idSchema),
    (req, res) => {
      const { id } = req.validatedParams;
      const result = deleteNote.run(id, req.user.id);

      if (result.changes === 0) {
        throw new AppError(404, 'NOTE_NOT_FOUND', 'Nota no encontrada');
      }

      audit('note_deleted', {
        actor: req.user.email,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        details: { noteId: id }
      });

      res.status(204).end();
    }
  );

  return router;
}
