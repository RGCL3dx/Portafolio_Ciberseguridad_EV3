/* =============================================================================
 * CÓDIGO INTENCIONALMENTE VULNERABLE - EVALUACIÓN PARCIAL N°3
 * -----------------------------------------------------------------------------
 * Este archivo es la línea base "antes" de la revisión de seguridad.
 * Contiene fallas deliberadas con fines académicos. NO EJECUTAR EN PRODUCCIÓN.
 * La versión corregida está en /app y cada hallazgo se documenta en
 * docs/03-revision-seguridad.md.
 * ========================================================================== */

'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { exec } = require('node:child_process');
const express = require('express');
const mysql = require('mysql');
const jwt = require('jsonwebtoken');
const axios = require('axios');
const lodash = require('lodash');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors()); // VULNERABILIDAD: CORS abierto a cualquier origen.

// VULNERABILIDAD: secreto y credenciales codificados en el repositorio.
const JWT_SECRET = 'super_secret_123';
const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: 'root',
  database: 'securenotes'
});

// VULNERABILIDAD: SQL Injection por concatenación de cadenas.
app.get('/api/login', (req, res) => {
  const { email, password } = req.query;
  const sql = `SELECT * FROM users WHERE email = '${email}' AND password = '${password}'`;
  db.query(sql, (error, rows) => {
    if (error) {
      // VULNERABILIDAD: fuga de stack trace e información interna.
      return res.status(500).send(error.stack);
    }
    const user = rows[0];
    if (!user) return res.status(401).send('Credenciales inválidas');

    // VULNERABILIDAD: token sin expiración ni algoritmo restringido.
    const token = jwt.sign({ email: user.email, role: user.role }, JWT_SECRET);
    return res.json({ token });
  });
});

// VULNERABILIDAD: XSS reflejado.
app.get('/api/hello', (req, res) => {
  res.send(`<h1>Hola ${req.query.name}</h1>`);
});

// VULNERABILIDAD: Command Injection por uso de shell.
app.get('/api/ping', (req, res) => {
  exec(`ping -c 1 ${req.query.host}`, (error, stdout, stderr) => {
    res.send(stdout || stderr);
  });
});

// VULNERABILIDAD: Path Traversal.
app.get('/api/download', (req, res) => {
  const file = path.join(__dirname, 'reports', req.query.file);
  res.sendFile(file);
});

// VULNERABILIDAD: SSRF sin allowlist de destinos.
app.get('/api/fetch', async (req, res) => {
  const response = await axios.get(req.query.url);
  res.send(response.data);
});

// VULNERABILIDAD: JWT acepta el algoritmo "none" y no valida emisor/audiencia.
app.get('/api/me', (req, res) => {
  const decoded = jwt.verify(req.headers.authorization, JWT_SECRET, {
    algorithms: ['HS256', 'none']
  });
  res.json(decoded);
});

// VULNERABILIDAD: Prototype Pollution a través de lodash.merge.
app.get('/api/preferences', (req, res) => {
  const target = {};
  lodash.merge(target, JSON.parse(req.query.config || '{}'));
  res.json(target);
});

// VULNERABILIDAD: IDOR, no se valida el dueño del recurso.
app.get('/api/notes/:id', (req, res) => {
  db.query(`SELECT * FROM notes WHERE id = ${req.params.id}`, (error, rows) => {
    if (error) return res.status(500).send(error.stack);
    res.json(rows);
  });
});

// VULNERABILIDAD: XSS almacenado y hash de contraseña débil (MD5).
app.post('/api/users', (req, res) => {
  const { email, password, bio } = req.body;
  const hash = crypto.createHash('md5').update(password).digest('hex');
  db.query(
    `INSERT INTO users (email, password, bio) VALUES ('${email}', '${hash}', '${bio}')`,
    (error) => {
      if (error) return res.status(500).send(error.stack);
      res.send(`<div>Usuario ${email} creado: ${bio}</div>`);
    }
  );
});

// VULNERABILIDAD: lectura de archivos sin validar ruta ni tamaño.
app.get('/api/logs', (req, res) => {
  const content = fs.readFileSync(req.query.file, 'utf8');
  res.send(content);
});

const PORT = Number(process.env.PORT ?? 3001);

app.listen(PORT, () => {
  // VULNERABILIDAD: información interna en logs y sin logging estructurado.
  console.log(`Legacy vulnerable app en http://localhost:${PORT}`);
});
