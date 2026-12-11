/**
 * Sauvegarde et restauration — base PostgreSQL + fichiers téléversés.
 *
 * Format : fichier gzip contenant un JSON { meta, data }.
 * meta.checksum = SHA-256 de JSON.stringify(data) ; les octets (bytea, fichiers)
 * sont encodés en base64. Les secrets (.env, JWT_SECRET, DATABASE_URL) ne sont
 * jamais inclus ; les comptes (hachages de mots de passe) le sont.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { pool } from '../db.js';

const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const FORMAT_NAME = 'sully-backup';
export const FORMAT_VERSION = 1;
// Nombre de migrations connues ; une sauvegarde plus récente est refusée.
export const SCHEMA_VERSION = 8;
export const MAX_BACKUP_BYTES = 200 * 1024 * 1024;
// Morceaux petits : la base gratuite de Render plante avec de gros paramètres bytea.
const CHUNK_BYTES = 512 * 1024;
const MAX_INSERT_BYTES = 1024 * 1024;
const MAX_UNCOMPRESSED_BYTES = 800 * 1024 * 1024;
const KEEP_AUTO_BACKUPS = 3;
const RESTORE_LOCK_KEY = 7_340_001;

export const UPLOADS_DIR = process.env.SULLY_UPLOADS_DIR || path.join(__dirname, '..', 'uploads');

// Ordre de dépendance (parents d'abord). La suppression se fait en ordre inverse.
const KNOWN_TABLES = [
  'roles', 'users', 'subjects', 'students', 'grades', 'archive', 'settings',
  'document_templates', 'exam_documents', 'bulletin_remarks', 'class_teachers',
];
const EXCLUDED_TABLES = new Set(['backups', 'backup_history', 'backup_chunks']);

export class BackupError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'BackupError';
    this.status = status;
  }
}

function appVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
    return pkg.version ?? 'inconnue';
  } catch {
    return 'inconnue';
  }
}

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const quote = (identifier) => `"${String(identifier).replace(/"/g, '""')}"`;
const TEXT_CAST_TYPES = new Set([
  'timestamp with time zone', 'timestamp without time zone', 'date', 'time without time zone',
  'time with time zone', 'interval',
]);

async function listTables(client) {
  const { rows } = await client.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`
  );
  const existing = new Set(rows.map(row => row.table_name).filter(name => !EXCLUDED_TABLES.has(name)));
  const ordered = KNOWN_TABLES.filter(name => existing.has(name));
  const extras = [...existing].filter(name => !KNOWN_TABLES.includes(name)).sort();
  return [...ordered, ...extras];
}

async function tableColumns(client, table) {
  const { rows } = await client.query(
    `SELECT column_name, data_type FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`,
    [table]
  );
  return rows.map(row => ({ name: row.column_name, type: row.data_type }));
}

function listUploadFiles(dir = UPLOADS_DIR, base = UPLOADS_DIR) {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listUploadFiles(full, base));
    else if (entry.isFile()) files.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return files.sort();
}

function configSnapshot() {
  const optional = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'NOTIFY_EMAIL', 'REMOVEBG_API_KEY', 'OLLAMA_URL', 'OLLAMA_MODEL'];
  return {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    nodeVersion: process.version,
    appVersion: appVersion(),
    optionalServicesConfigured: Object.fromEntries(optional.map(name => [name, Boolean(process.env[name])])),
    note: 'Informatif : les secrets et variables d\'environnement ne sont pas sauvegardés ni restaurés.',
  };
}

async function buildPayload(client, createdBy) {
  // Lecture cohérente de toutes les tables dans un même instantané.
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try {
    const tables = {};
    const counts = {};
    for (const table of await listTables(client)) {
      const columns = await tableColumns(client, table);
      const select = columns
        .map(column => (TEXT_CAST_TYPES.has(column.type)
          ? `${quote(column.name)}::text AS ${quote(column.name)}`
          : quote(column.name)))
        .join(', ');
      const { rows } = await client.query(`SELECT ${select} FROM ${quote(table)}`);
      const byteaColumns = columns.filter(column => column.type === 'bytea').map(column => column.name);
      for (const row of rows) {
        for (const name of byteaColumns) {
          if (Buffer.isBuffer(row[name])) row[name] = row[name].toString('base64');
        }
      }
      tables[table] = { columns, rows };
      counts[table] = rows.length;
    }
    await client.query('COMMIT');

    const files = listUploadFiles().map(relativePath => {
      const content = fs.readFileSync(path.join(UPLOADS_DIR, relativePath));
      return { path: relativePath, size: content.length, sha256: sha256(content), content: content.toString('base64') };
    });

    const data = { tables, files, config: configSnapshot() };
    const meta = {
      format: FORMAT_NAME,
      formatVersion: FORMAT_VERSION,
      schemaVersion: SCHEMA_VERSION,
      appVersion: appVersion(),
      createdAt: new Date().toISOString(),
      createdBy,
      counts,
      fileCount: files.length,
      checksum: sha256(Buffer.from(JSON.stringify(data))),
    };
    return { meta, data };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }
}

function timestampForFilename(date = new Date()) {
  return date.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
}

export async function logHistory({ action, backupId = null, filename = null, performedBy = null, status = 'success', details = null }) {
  try {
    await pool.query(
      `INSERT INTO backup_history (action, backup_id, filename, performed_by, status, details)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [action, backupId, filename, performedBy, status, details]
    );
  } catch (error) {
    console.error('Historique de sauvegarde non enregistré:', error);
  }
}

async function storeBackup({ kind, filename, buffer, meta, createdBy }) {
  const id = crypto.randomUUID();
  const summary = { counts: meta.counts, fileCount: meta.fileCount, createdAt: meta.createdAt };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO backups (id, filename, kind, created_by, size_bytes, sha256, app_version,
                            schema_version, format_version, summary)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING ${BACKUP_COLUMNS}`,
      [id, filename, kind, createdBy, buffer.length, sha256(buffer), meta.appVersion,
        meta.schemaVersion, meta.formatVersion, JSON.stringify(summary)]
    );
    for (let seq = 0, offset = 0; offset < buffer.length; seq += 1, offset += CHUNK_BYTES) {
      await client.query(
        'INSERT INTO backup_chunks (backup_id, seq, data) VALUES ($1, $2, $3)',
        [id, seq, buffer.subarray(offset, offset + CHUNK_BYTES)]
      );
    }
    await client.query('COMMIT');
    return rows[0];
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function pruneAutoBackups() {
  await pool.query(
    `DELETE FROM backups WHERE kind = 'auto-before-restore' AND id NOT IN (
       SELECT id FROM backups WHERE kind = 'auto-before-restore' ORDER BY created_at DESC LIMIT $1)`,
    [KEEP_AUTO_BACKUPS]
  );
}

export async function createBackup({ kind = 'manual', createdBy }) {
  const client = await pool.connect();
  let payload;
  try {
    payload = await buildPayload(client, createdBy);
  } finally {
    client.release();
  }
  const buffer = await gzip(Buffer.from(JSON.stringify(payload)), { level: 6 });
  if (buffer.length > MAX_BACKUP_BYTES) {
    throw new BackupError('La sauvegarde dépasse la taille maximale autorisée (200 Mo).', 413);
  }
  const prefix = kind === 'auto-before-restore' ? 'sully-avant-restauration' : 'sully-sauvegarde';
  const filename = `${prefix}-${timestampForFilename()}.sullybak`;
  const row = await storeBackup({ kind, filename, buffer, meta: payload.meta, createdBy });
  if (kind === 'auto-before-restore') await pruneAutoBackups();
  return row;
}

/** Décompresse et valide une sauvegarde ; lève BackupError si elle est inutilisable. */
export async function parseBackup(buffer) {
  let parsed;
  try {
    const raw = await gunzip(buffer, { maxOutputLength: MAX_UNCOMPRESSED_BYTES });
    parsed = JSON.parse(raw.toString('utf8'));
  } catch {
    throw new BackupError('Fichier invalide : ce n\'est pas une sauvegarde Sully lisible.');
  }
  const { meta, data } = parsed ?? {};
  if (!meta || !data || meta.format !== FORMAT_NAME) {
    throw new BackupError('Fichier invalide : format de sauvegarde non reconnu.');
  }
  if (meta.formatVersion !== FORMAT_VERSION) {
    throw new BackupError(`Format de sauvegarde incompatible (version ${meta.formatVersion}, attendue ${FORMAT_VERSION}).`);
  }
  if (!Number.isInteger(meta.schemaVersion) || meta.schemaVersion > SCHEMA_VERSION) {
    throw new BackupError('Cette sauvegarde provient d\'une version plus récente de l\'application. Mettez l\'application à jour avant de la restaurer.');
  }
  if (sha256(Buffer.from(JSON.stringify(data))) !== meta.checksum) {
    throw new BackupError('Intégrité compromise : la somme de contrôle ne correspond pas. Le fichier est corrompu ou modifié.');
  }
  if (!data.tables || typeof data.tables !== 'object' || !Array.isArray(data.files)) {
    throw new BackupError('Fichier invalide : contenu incomplet.');
  }
  for (const [name, table] of Object.entries(data.tables)) {
    if (!Array.isArray(table?.columns) || !Array.isArray(table?.rows)) {
      throw new BackupError(`Fichier invalide : table « ${name} » mal formée.`);
    }
    if (meta.counts?.[name] !== table.rows.length) {
      throw new BackupError(`Intégrité compromise : nombre de lignes incorrect pour « ${name} ».`);
    }
  }
  for (const file of data.files) {
    const content = Buffer.from(String(file.content ?? ''), 'base64');
    if (content.length !== file.size || sha256(content) !== file.sha256) {
      throw new BackupError(`Intégrité compromise : le fichier « ${file.path} » est altéré.`);
    }
  }
  return { meta, data };
}

export async function importBackup({ buffer, originalName, createdBy }) {
  if (!buffer?.length) throw new BackupError('Aucun fichier reçu.');
  if (buffer.length > MAX_BACKUP_BYTES) throw new BackupError('Fichier trop volumineux (200 Mo maximum).', 413);
  const { meta } = await parseBackup(buffer);
  const safeName = path.basename(String(originalName || '')).replace(/[^\w.\- ]/g, '_').slice(0, 120)
    || `sully-import-${timestampForFilename()}.sullybak`;
  return storeBackup({ kind: 'imported', filename: safeName, buffer, meta, createdBy });
}

const BACKUP_COLUMNS = `id, filename, kind, created_at, created_by, size_bytes, sha256, app_version,
  schema_version, format_version, summary`;

export async function listBackups() {
  const { rows } = await pool.query(`SELECT ${BACKUP_COLUMNS} FROM backups ORDER BY created_at DESC`);
  return rows;
}

export async function listHistory(limit = 100) {
  const { rows } = await pool.query(
    `SELECT id, occurred_at, action, backup_id, filename, performed_by, status, details
     FROM backup_history ORDER BY occurred_at DESC, id DESC LIMIT $1`,
    [limit]
  );
  return rows;
}

export async function getBackupContent(id) {
  const { rows } = await pool.query(`SELECT ${BACKUP_COLUMNS} FROM backups WHERE id = $1`, [id]);
  if (!rows[0]) throw new BackupError('Sauvegarde introuvable.', 404);
  const parts = [];
  const { rows: seqs } = await pool.query('SELECT seq FROM backup_chunks WHERE backup_id = $1 ORDER BY seq', [id]);
  for (const { seq } of seqs) {
    const chunk = await pool.query('SELECT data FROM backup_chunks WHERE backup_id = $1 AND seq = $2', [id, seq]);
    parts.push(chunk.rows[0].data);
  }
  const content = Buffer.concat(parts);
  if (content.length !== Number(rows[0].size_bytes) || sha256(content) !== rows[0].sha256) {
    throw new BackupError('Sauvegarde stockée corrompue : l\'empreinte ne correspond pas.', 500);
  }
  return { ...rows[0], content };
}

export async function deleteBackup(id) {
  const { rows } = await pool.query('DELETE FROM backups WHERE id = $1 RETURNING id, filename', [id]);
  if (!rows[0]) throw new BackupError('Sauvegarde introuvable.', 404);
  return rows[0];
}

function toParam(value, type) {
  if (value === null || value === undefined) return null;
  if (type === 'bytea') return Buffer.from(String(value), 'base64');
  if (type === 'jsonb' || type === 'json') return JSON.stringify(value);
  return value;
}

async function insertRows(client, table, backupColumns, rows, currentColumns) {
  if (rows.length === 0) return;
  const byName = new Map(currentColumns.map(column => [column.name, column.type]));
  const unknown = backupColumns.map(column => column.name).filter(name => !byName.has(name));
  if (unknown.length > 0) {
    throw new BackupError(`Colonnes inconnues pour « ${table} » : ${unknown.join(', ')}. Sauvegarde incompatible.`);
  }
  const names = backupColumns.map(column => column.name);
  const maxRows = Math.max(1, Math.floor(60000 / names.length));
  let start = 0;
  while (start < rows.length) {
    // Lots limités en octets : de gros INSERT (photos) font planter la base gratuite.
    let end = start;
    let bytes = 0;
    while (end < rows.length && end - start < maxRows && (end === start || bytes < MAX_INSERT_BYTES)) {
      bytes += JSON.stringify(rows[end]).length;
      end += 1;
    }
    const batch = rows.slice(start, end);
    start = end;
    const params = [];
    const tuples = batch.map(row => {
      const placeholders = names.map(name => {
        params.push(toParam(row[name], byName.get(name)));
        return `$${params.length}`;
      });
      return `(${placeholders.join(', ')})`;
    });
    await client.query(
      `INSERT INTO ${quote(table)} (${names.map(quote).join(', ')}) VALUES ${tuples.join(', ')}`,
      params
    );
  }
}

function stageFiles(files) {
  const stagingDir = `${UPLOADS_DIR}.restore-${Date.now()}`;
  fs.mkdirSync(stagingDir, { recursive: true });
  try {
    for (const file of files) {
      const target = path.resolve(stagingDir, file.path);
      if (!target.startsWith(path.resolve(stagingDir) + path.sep)) {
        throw new BackupError(`Chemin de fichier refusé : ${file.path}`);
      }
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, Buffer.from(file.content, 'base64'));
    }
  } catch (error) {
    fs.rmSync(stagingDir, { recursive: true, force: true });
    throw error;
  }
  return stagingDir;
}

function swapUploads(stagingDir) {
  const previousDir = `${UPLOADS_DIR}.previous-${Date.now()}`;
  if (fs.existsSync(UPLOADS_DIR)) fs.renameSync(UPLOADS_DIR, previousDir);
  try {
    fs.renameSync(stagingDir, UPLOADS_DIR);
  } catch (error) {
    if (fs.existsSync(previousDir)) fs.renameSync(previousDir, UPLOADS_DIR);
    throw error;
  }
  fs.rmSync(previousDir, { recursive: true, force: true });
}

/**
 * Restaure intégralement base + fichiers. Une sauvegarde de sécurité de l'état actuel
 * est créée d'abord ; la base est remplacée dans une seule transaction (tout ou rien).
 */
export async function restoreBackup({ id, performedBy }) {
  const stored = await getBackupContent(id);
  const { meta, data } = await parseBackup(stored.content);

  const safety = await createBackup({ kind: 'auto-before-restore', createdBy: performedBy });
  const stagingDir = stageFiles(data.files);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: lock } = await client.query('SELECT pg_try_advisory_xact_lock($1) AS ok', [RESTORE_LOCK_KEY]);
    if (!lock[0].ok) throw new BackupError('Une restauration est déjà en cours.', 409);

    const currentTables = await listTables(client);
    const unknownTables = Object.keys(data.tables).filter(name => !currentTables.includes(name));
    if (unknownTables.length > 0) {
      throw new BackupError(`Tables inconnues dans la sauvegarde : ${unknownTables.join(', ')}.`);
    }

    for (const table of [...currentTables].reverse()) {
      await client.query(`DELETE FROM ${quote(table)}`);
    }
    for (const table of currentTables) {
      const saved = data.tables[table];
      if (!saved) continue;
      await insertRows(client, table, saved.columns, saved.rows, await tableColumns(client, table));
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    fs.rmSync(stagingDir, { recursive: true, force: true });
    throw error;
  } finally {
    client.release();
  }

  let filesRestored = true;
  try {
    swapUploads(stagingDir);
  } catch (error) {
    filesRestored = false;
    console.error('Restauration des fichiers échouée après restauration de la base:', error);
  }
  return { safetyBackup: safety, restoredAt: new Date().toISOString(), counts: meta.counts, fileCount: meta.fileCount, filesRestored };
}
