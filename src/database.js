'use strict';

const { DatabaseSync } = require('node:sqlite');
const { scryptSync, randomBytes, timingSafeEqual } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const defaultPath = path.join(__dirname, '..', 'data', 'ponto.sqlite');

function requiredText(value, label, max = 160) {
  const text = String(value ?? '').trim();
  if (!text || text.length > max) throw new Error(label + ' inválido.');
  return text;
}

function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 256)
    throw new Error('A senha deve ter entre 12 e 256 caracteres.');
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, hash) {
  if (typeof password !== 'string' || password.length > 256 ||
      typeof salt !== 'string' || !/^[a-f0-9]{32}$/.test(salt) ||
      typeof hash !== 'string' || !/^[a-f0-9]{128}$/.test(hash)) return false;
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(hash, 'hex'));
}

function clockMinutes(value) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value))
    throw new Error('Use horário no formato HH:MM.');
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function validateHours({ weekday, start, end, breaks = [] }) {
    if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) throw new Error('Dia da semana inválido.');
    const startMin = clockMinutes(start);
    let endMin = clockMinutes(end);
    if (endMin === startMin) throw new Error('Entrada e saída devem ser diferentes.');
    if (endMin < startMin) endMin += 1440;
    if (!Array.isArray(breaks)) throw new Error('Intervalos inválidos.');
    const intervals = breaks.map(interval => {
      let a = clockMinutes(interval.start), b = clockMinutes(interval.end);
      if (a < startMin) a += 1440;
      if (b < startMin) b += 1440;
      if (a < startMin || b > endMin || b <= a) throw new Error('Intervalo fora do expediente.');
      return [a, b];
    }).sort((a, b) => a[0] - b[0]);
    if (intervals.some((v, i) => i > 0 && v[0] < intervals[i - 1][1])) throw new Error('Intervalos sobrepostos.');
    return { startMin, endMin, intervals };
}

function openDatabase(filename = process.env.PONTO_DB_PATH || defaultPath) {
  if (filename !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(filename)), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(filename);
  if (filename !== ':memory:') fs.chmodSync(filename, 0o600);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS work_sites (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      latitude REAL NOT NULL CHECK(latitude BETWEEN -90 AND 90),
      longitude REAL NOT NULL CHECK(longitude BETWEEN -180 AND 180),
      radius_m INTEGER NOT NULL CHECK(radius_m > 0),
      timezone TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin','employee')),
      work_site_id INTEGER REFERENCES work_sites(id),
      active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE TABLE IF NOT EXISTS work_hours (
      id INTEGER PRIMARY KEY,
      work_site_id INTEGER NOT NULL REFERENCES work_sites(id),
      weekday INTEGER NOT NULL CHECK(weekday BETWEEN 1 AND 7),
      start_min INTEGER NOT NULL CHECK(start_min BETWEEN 0 AND 1439),
      end_min INTEGER NOT NULL CHECK(end_min > start_min AND end_min <= start_min + 1440),
      UNIQUE(work_site_id, weekday)
    );
    CREATE TABLE IF NOT EXISTS breaks (
      id INTEGER PRIMARY KEY,
      work_hours_id INTEGER NOT NULL REFERENCES work_hours(id) ON DELETE CASCADE,
      start_min INTEGER NOT NULL,
      end_min INTEGER NOT NULL CHECK(end_min > start_min),
      UNIQUE(work_hours_id, start_min)
    );
  `);

  function createSite({ name, address, latitude, longitude, radiusM, timezone = 'America/Fortaleza' }, id = null) {
    name = requiredText(name, 'Nome do local');
    address = requiredText(address, 'Endereço', 300);
    if (typeof latitude !== 'number' || !Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
        typeof longitude !== 'number' || !Number.isFinite(longitude) || Math.abs(longitude) > 180 ||
        !Number.isSafeInteger(radiusM) || radiusM <= 0) throw new Error('Coordenadas ou raio inválidos.');
    try { new Intl.DateTimeFormat('pt-BR', { timeZone: timezone }); }
    catch { throw new Error('Fuso horário inválido.'); }
    if (id !== null) {
      if (!Number.isSafeInteger(id) || !db.prepare('SELECT id FROM work_sites WHERE id=?').get(id))
        throw new Error('Local não encontrado.');
      db.prepare('UPDATE work_sites SET name=?,address=?,latitude=?,longitude=?,radius_m=?,timezone=? WHERE id=?')
        .run(name,address,latitude,longitude,radiusM,timezone,id);
      return id;
    }
    return Number(db.prepare('INSERT INTO work_sites(name,address,latitude,longitude,radius_m,timezone) VALUES(?,?,?,?,?,?)')
      .run(name, address, latitude, longitude, radiusM, timezone).lastInsertRowid);
  }

  function createUser({ name, username, password, role = 'employee', siteId = null }) {
    name = requiredText(name, 'Nome');
    username = requiredText(username, 'Login', 80);
    if (!(/^[a-zA-Z0-9._-]{3,80}$/.test(username) || /^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/.test(username))) throw new Error('Login deve ter 3 a 80 letras, números, pontos, hífens ou sublinhados.');
    if (!['admin', 'employee'].includes(role)) throw new Error('Perfil inválido.');
    if (siteId !== null && (!Number.isSafeInteger(siteId) || !db.prepare('SELECT id FROM work_sites WHERE id=? AND active=1').get(siteId)))
      throw new Error('Local de trabalho não encontrado.');
    const { salt, hash } = hashPassword(password);
    return Number(db.prepare('INSERT INTO users(name,username,password_salt,password_hash,role,work_site_id) VALUES(?,?,?,?,?,?)')
      .run(name, username, salt, hash, role, siteId).lastInsertRowid);
  }

  function authenticate(username, password) {
    if (typeof username !== 'string') return null;
    const user = db.prepare('SELECT * FROM users WHERE username=? AND active=1').get(username.trim());
    if (!user || !verifyPassword(password, user.password_salt, user.password_hash)) return null;
    return { id: user.id, name: user.name, username: user.username, role: user.role, siteId: user.work_site_id };
  }

  // Weekday follows ISO 1=Monday ... 7=Sunday. Earlier end times mean next day.
  function setWorkHours({ siteId, weekday, start, end, breaks = [] }) {
    if (!Number.isSafeInteger(siteId) || !db.prepare('SELECT id FROM work_sites WHERE id=?').get(siteId))
      throw new Error('Local de trabalho não encontrado.');
    const { startMin, endMin, intervals } = validateHours({ weekday, start, end, breaks });
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(`INSERT INTO work_hours(work_site_id,weekday,start_min,end_min) VALUES(?,?,?,?)
        ON CONFLICT(work_site_id,weekday) DO UPDATE SET start_min=excluded.start_min,end_min=excluded.end_min`)
        .run(siteId, weekday, startMin, endMin);
      const row = db.prepare('SELECT id FROM work_hours WHERE work_site_id=? AND weekday=?').get(siteId, weekday);
      db.prepare('DELETE FROM breaks WHERE work_hours_id=?').run(row.id);
      const insert = db.prepare('INSERT INTO breaks(work_hours_id,start_min,end_min) VALUES(?,?,?)');
      for (const [a, b] of intervals) insert.run(row.id, a, b);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }

  const format = minutes => String(Math.floor(minutes % 1440 / 60)).padStart(2, '0') + ':' +
    String(minutes % 60).padStart(2, '0') + (minutes >= 1440 ? ' (+1 dia)' : '');
  function listData() {
    return {
      sites: db.prepare('SELECT * FROM work_sites ORDER BY id').all(),
      users: db.prepare('SELECT id,name,username,role,work_site_id,active FROM users ORDER BY id').all(),
      hours: db.prepare('SELECT * FROM work_hours ORDER BY work_site_id,weekday').all().map(row => ({
        siteId: row.work_site_id, weekday: row.weekday, start: format(row.start_min), end: format(row.end_min),
        breaks: db.prepare('SELECT start_min,end_min FROM breaks WHERE work_hours_id=? ORDER BY start_min').all(row.id)
          .map(b => ({ start: format(b.start_min), end: format(b.end_min) }))
      }))
    };
  }
  return { db, createSite, createUser, authenticate, setWorkHours, listData, close: () => db.close() };
}

module.exports = { openDatabase, hashPassword, verifyPassword, validateHours };
