'use strict';
const {makePdf}=require('./admin');
function fail(message,status=400) { throw Object.assign(new Error(message),{status}); }
function initRecords(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS justifications (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
      reference_date TEXT NOT NULL, description TEXT NOT NULL, pdf BLOB NOT NULL,
      created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE TABLE IF NOT EXISTS attendance_adjustments (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
      attendance_id INTEGER REFERENCES attendance(id), kind TEXT NOT NULL,
      effective_at TEXT NOT NULL, reason TEXT NOT NULL, created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE TRIGGER IF NOT EXISTS attendance_no_update BEFORE UPDATE ON attendance
      BEGIN SELECT RAISE(ABORT,'Batidas originais são imutáveis'); END;
    CREATE TRIGGER IF NOT EXISTS attendance_no_delete BEFORE DELETE ON attendance
      BEGIN SELECT RAISE(ABORT,'Batidas originais são imutáveis'); END;
  `);
  for(const table of ['justifications','attendance_adjustments']) {
    for(const operation of ['UPDATE','DELETE']) db.exec(`CREATE TRIGGER IF NOT EXISTS ${table}_no_${operation.toLowerCase()}
      BEFORE ${operation} ON ${table} BEGIN SELECT RAISE(ABORT,'Registro imutável'); END;`);
  }
}
function employee(db,id) {
  if(!Number.isSafeInteger(id) || !db.prepare("SELECT id FROM users WHERE id=? AND role='employee'").get(id))
    fail('Funcionário não encontrado.',404);
}
function validDate(value) {
  return typeof value==='string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value+'T00:00:00Z')) && new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
}
function description(value) {
  if(typeof value!=='string' || !value.trim() || value.length>1000) fail('Informe uma descrição de até 1000 caracteres.');
  return value.trim();
}
function addJustification(db,adminId,body) {
  employee(db,body.userId);
  if(!validDate(body.date)) fail('Data inválida.');
  const text=description(body.description);
  if(typeof body.pdf!=='string' || !/^data:application\/pdf;base64,[A-Za-z0-9+/]+={0,2}$/.test(body.pdf) || body.pdf.length>7000000)
    fail('Envie um PDF de até 5 MB.');
  const bytes=Buffer.from(body.pdf.split(',')[1],'base64');
  if(bytes.length>5242880 || bytes.length<10 || bytes.subarray(0,5).toString()!=='%PDF-' ||
     !bytes.subarray(-1024).includes(Buffer.from('%%EOF'))) fail('PDF inválido.');
  return Number(db.prepare('INSERT INTO justifications(user_id,reference_date,description,pdf,created_by) VALUES(?,?,?,?,?)')
    .run(body.userId,body.date,text,bytes,adminId).lastInsertRowid);
}
function listJustifications(db) {
  return db.prepare(`SELECT j.id,j.user_id AS userId,u.name,j.reference_date AS date,j.description,j.created_at AS createdAt
    FROM justifications j JOIN users u ON u.id=j.user_id ORDER BY j.id DESC`).all();
}
function addAdjustment(db,adminId,body) {
  employee(db,body.userId);
  if(!['entrada','inicio_intervalo','fim_intervalo','saida'].includes(body.kind)) fail('Tipo inválido.');
  if(typeof body.effectiveAt!=='string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?(Z|[+-]\d\d:\d\d)$/.test(body.effectiveAt) ||
      !Number.isFinite(Date.parse(body.effectiveAt))) fail('Informe data e hora com fuso horário.');
  const original=body.attendanceId ?? null;
  if(original!==null && (!Number.isSafeInteger(original) ||
      !db.prepare('SELECT id FROM attendance WHERE id=? AND user_id=?').get(original,body.userId))) fail('Batida original inválida.');
  if(original!==null && db.prepare('SELECT id FROM attendance_adjustments WHERE attendance_id=?').get(original))
    fail('Esta batida já possui ajuste. Registre a revisão com justificativa em novo lançamento.',409);
  return Number(db.prepare(`INSERT INTO attendance_adjustments(user_id,attendance_id,kind,effective_at,reason,created_by)
    VALUES(?,?,?,?,?,?)`).run(body.userId,original,body.kind,new Date(body.effectiveAt).toISOString(),description(body.reason),adminId).lastInsertRowid);
}
function listAdjustments(db) {
  return db.prepare(`SELECT a.id,a.user_id AS userId,u.name,a.attendance_id AS attendanceId,a.kind,
    a.effective_at AS effectiveAt,a.reason,a.created_at AS createdAt
    FROM attendance_adjustments a JOIN users u ON u.id=a.user_id ORDER BY a.id DESC`).all();
}
function receiptPdf(db,id,user) {
  if(!Number.isSafeInteger(id)) fail('Registro inválido.');
  const r=db.prepare(`SELECT a.id,a.user_id,a.kind,a.recorded_at,a.exception_reason,u.name,u.username,s.name AS site,s.timezone
    FROM attendance a JOIN users u ON u.id=a.user_id JOIN work_sites s ON s.id=a.work_site_id WHERE a.id=?`).get(id);
  if(!r || (user.role!=='admin' && r.user_id!==user.id)) fail('Registro não encontrado.',404);
  const date=new Intl.DateTimeFormat('pt-BR',{timeZone:r.timezone,dateStyle:'short',timeStyle:'medium'}).format(new Date(r.recorded_at));
  return makePdf(['TOTÓ AUTO CENTER - Comprovante de registro','Número: '+r.id,'Funcionário: '+r.name,
    'Login: '+r.username,'Local: '+r.site,'Data e hora: '+date+' ('+r.timezone+')','Tipo: '+r.kind,...(r.exception_reason?['Exceção informada: '+r.exception_reason]:[])]);
}
module.exports={initRecords,addJustification,listJustifications,addAdjustment,listAdjustments,receiptPdf};
