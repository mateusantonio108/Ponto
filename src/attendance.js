'use strict';
const crypto = require('node:crypto');

function distanceMeters(a, b, c, d) {
  const rad = n => n * Math.PI / 180;
  const h = Math.sin(rad(c-a)/2)**2 + Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(rad(d-b)/2)**2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}
function validPosition(lat, lng, accuracy) {
  return typeof lat === 'number' && Number.isFinite(lat) && Math.abs(lat) <= 90 &&
    typeof lng === 'number' && Number.isFinite(lng) && Math.abs(lng) <= 180 &&
    typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0;
}
function initAttendance(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS web_sessions (
      token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
      csrf TEXT NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
      work_site_id INTEGER NOT NULL REFERENCES work_sites(id),
      kind TEXT NOT NULL CHECK(kind IN ('entrada','inicio_intervalo','fim_intervalo','saida')),
      recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      latitude REAL NOT NULL, longitude REAL NOT NULL, accuracy_m REAL NOT NULL,
      distance_m REAL NOT NULL, photo BLOB NOT NULL
    );
    CREATE INDEX IF NOT EXISTS attendance_user_date ON attendance(user_id,recorded_at);
  `);
  if(!db.prepare('PRAGMA table_info(attendance)').all().some(c=>c.name==='exception_reason'))
    db.exec('ALTER TABLE attendance ADD COLUMN exception_reason TEXT');
}
function tokenHash(token) { return crypto.createHash('sha256').update(token).digest('hex'); }
function createSession(db, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const csrf = crypto.randomBytes(32).toString('base64url');
  db.prepare('DELETE FROM web_sessions WHERE expires_at <= ?').run(Date.now());
  db.prepare('INSERT INTO web_sessions VALUES(?,?,?,?)').run(tokenHash(token), userId, csrf, Date.now()+8*3600000);
  return { token, csrf };
}
function getSession(db, token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return db.prepare(`SELECT u.id,u.name,u.username,u.role,u.work_site_id AS siteId,s.csrf
    FROM web_sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>? AND u.active=1`).get(tokenHash(token), Date.now()) || null;
}
function recordAttendance(db, user, body) {
  let { latitude, longitude, accuracy, kind, photo } = body;
  const reason=typeof body.exceptionReason==='string' ? body.exceptionReason.trim() : '';

  const fail = (message, status=400) => { throw Object.assign(new Error(message), { status }); };
  if(reason.length>1000) fail('Motivo muito longo.');
  if (!['entrada','inicio_intervalo','fim_intervalo','saida'].includes(kind)) fail('Tipo de batida inválido.');
  const hasLocation=validPosition(latitude, longitude, accuracy);
  if (!hasLocation && !(reason && latitude==null && longitude==null && accuracy==null)) fail('Localização inválida.');
  const site = db.prepare('SELECT * FROM work_sites WHERE id=? AND active=1').get(user.siteId);
  if (!site) fail('Seu local de trabalho ainda não foi cadastrado.', 403);
  const distance = hasLocation ? distanceMeters(latitude, longitude, site.latitude, site.longitude) : -1;
  if (!reason && accuracy > site.radius_m) fail('GPS impreciso. Tente novamente em um local com melhor sinal.');
  if (!reason && distance > site.radius_m) fail('Você está fora do raio permitido da empresa.', 403);
  let bytes=Buffer.alloc(0);
  if(photo) {
    if (typeof photo !== 'string' || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(photo) || photo.length > 2800000)
      fail('Foto JPEG inválida ou muito grande.');
    bytes=Buffer.from(photo.slice('data:image/jpeg;base64,'.length), 'base64');
    if (bytes.length < 100 || bytes.length > 2000000 || bytes[0] !== 0xff || bytes[1] !== 0xd8 ||
        bytes[bytes.length-2] !== 0xff || bytes[bytes.length-1] !== 0xd9) fail('Arquivo de foto inválido.');
  } else if(!reason) fail('Foto necessária ou informe o motivo da exceção.');
  // -1 identifica precisão e distância desconhecidas em bancos antigos com colunas NOT NULL.
  const result = db.prepare(`INSERT INTO attendance(user_id,work_site_id,kind,latitude,longitude,accuracy_m,distance_m,photo,exception_reason)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(user.id, site.id, kind, hasLocation?latitude:0, hasLocation?longitude:0,
      hasLocation?accuracy:-1, distance, bytes, reason||null);
  return db.prepare('SELECT id,kind,recorded_at AS recordedAt FROM attendance WHERE id=?').get(Number(result.lastInsertRowid));
}
module.exports = { initAttendance, createSession, getSession, tokenHash, recordAttendance, distanceMeters };
