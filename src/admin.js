'use strict';
const { hashPassword, validateHours } = require('./database');

function initAdmin(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS employee_hours (
      user_id INTEGER NOT NULL REFERENCES users(id),
      weekday INTEGER NOT NULL CHECK(weekday BETWEEN 1 AND 7),
      start_min INTEGER NOT NULL, end_min INTEGER NOT NULL,
      breaks_json TEXT NOT NULL,
      PRIMARY KEY(user_id,weekday)
    );
    CREATE TABLE IF NOT EXISTS report_generations (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
      reference_month TEXT NOT NULL, generated_by INTEGER NOT NULL REFERENCES users(id),
      generated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE INDEX IF NOT EXISTS reports_user_month ON report_generations(user_id,reference_month);
  `);
}
function fail(message,status=400) { throw Object.assign(new Error(message),{status}); }
function checked(fn) {
  try { return fn(); } catch(e) {
    if(e.status) throw e;
    if(e.code?.startsWith('ERR_SQLITE') || /UNIQUE constraint/.test(e.message)) {
      if(/UNIQUE constraint/.test(e.message)) fail('Este login já está cadastrado.',409);
      throw e;
    }
    fail(e.message);
  }
}
function employee(db,id) {
  if(!Number.isSafeInteger(id)) fail('Funcionário inválido.');
  const row=db.prepare("SELECT id,name,username,role,work_site_id AS siteId,active FROM users WHERE id=? AND role='employee'").get(id);
  if(!row) fail('Funcionário não encontrado.',404);
  return row;
}
function saveEmployee(store,body,id=null) {
  const db=store.db;
  if(!Number.isSafeInteger(body.siteId) || !db.prepare('SELECT id FROM work_sites WHERE id=? AND active=1').get(body.siteId))
    fail('Selecione um local de trabalho ativo.');
  if(id===null) return checked(()=>store.createUser({name:body.name,username:body.username,password:body.password,role:'employee',siteId:body.siteId}));
  employee(db,id);
  const name=String(body.name || '').trim(), username=String(body.username || '').trim();
  if(!name || name.length>160 || !(/^[a-zA-Z0-9._-]{3,80}$/.test(username) || /^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/.test(username)))
    fail('Nome ou login inválido.');
  if(![true,false].includes(body.active)) fail('Estado inválido.');
  const password=body.password ? checked(()=>hashPassword(body.password)) : null;
  db.exec('BEGIN IMMEDIATE');
  try {
    checked(()=>db.prepare('UPDATE users SET name=?,username=?,work_site_id=?,active=? WHERE id=?').run(name,username,body.siteId,body.active?1:0,id));
    if(password) db.prepare('UPDATE users SET password_salt=?,password_hash=? WHERE id=?').run(password.salt,password.hash,id);
    if(password || !body.active) db.prepare('DELETE FROM web_sessions WHERE user_id=?').run(id);
    db.exec('COMMIT'); return id;
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
function saveEmployeeHours(db,body) {
  employee(db,body.userId);
  if(!Number.isInteger(body.weekday) || body.weekday<1 || body.weekday>7) fail('Dia inválido.');
  if(body.dayOff === true) {
    db.prepare('DELETE FROM employee_hours WHERE user_id=? AND weekday=?').run(body.userId,body.weekday);
    return;
  }
  const {startMin,endMin,intervals}=checked(()=>validateHours(body));
  db.prepare(`INSERT INTO employee_hours(user_id,weekday,start_min,end_min,breaks_json) VALUES(?,?,?,?,?)
    ON CONFLICT(user_id,weekday) DO UPDATE SET start_min=excluded.start_min,end_min=excluded.end_min,breaks_json=excluded.breaks_json`)
    .run(body.userId,body.weekday,startMin,endMin,JSON.stringify(intervals));
}
function clock(min) { return String(Math.floor((min%1440)/60)).padStart(2,'0')+':'+String(min%60).padStart(2,'0'); }
function adminData(db) {
  return {
    sites:db.prepare('SELECT id,name,address,latitude,longitude,radius_m AS radiusM,timezone,active FROM work_sites ORDER BY name').all(),
    employees:db.prepare("SELECT id,name,username,work_site_id AS siteId,active FROM users WHERE role='employee' ORDER BY name").all(),
    hours:db.prepare('SELECT * FROM employee_hours ORDER BY user_id,weekday').all().map(r=>({
      userId:r.user_id,weekday:r.weekday,start:clock(r.start_min),end:clock(r.end_min),
      nextDay:r.end_min>=1440,breaks:JSON.parse(r.breaks_json).map(([a,b])=>({start:clock(a),end:clock(b)}))
    }))
  };
}
function pdfEscape(value) {
  const bytes=Buffer.from(String(value).replace(/[\r\n]/g,' ').normalize('NFC'),'latin1');
  return Array.from(bytes,b=>b<32 || b>126 ? '\\'+b.toString(8).padStart(3,'0') :
    b===40 || b===41 || b===92 ? '\\'+String.fromCharCode(b) : String.fromCharCode(b)).join('');
}
function makePdf(lines) {
  const pages=[];
  for(let i=0;i<lines.length;i+=46) pages.push(lines.slice(i,i+46));
  const objects=['','']; // Catalog and page tree are filled after page allocation.
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const ids=[];
  for(const page of pages) {
    const pageId=objects.length+1, contentId=pageId+1;
    ids.push(pageId);
    const stream='BT /F1 11 Tf 42 800 Td 16 TL\n'+page.map(line=>'('+pdfEscape(line)+') Tj T*').join('\n')+'\nET';
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents '+contentId+' 0 R >>');
    objects.push('<< /Length '+Buffer.byteLength(stream,'latin1')+' >>\nstream\n'+stream+'\nendstream');
  }
  objects[0]='<< /Type /Catalog /Pages 2 0 R >>';
  objects[1]='<< /Type /Pages /Kids ['+ids.map(id=>id+' 0 R').join(' ')+'] /Count '+ids.length+' >>';
  let out='%PDF-1.4\n'; const offsets=[0];
  objects.forEach((obj,i)=>{offsets.push(Buffer.byteLength(out,'latin1'));out+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';});
  const xref=Buffer.byteLength(out,'latin1');
  out+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n';
  for(const offset of offsets.slice(1)) out+=String(offset).padStart(10,'0')+' 00000 n \n';
  out+='trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
  return Buffer.from(out,'latin1');
}
function reportData(db,userId,month) {
  const user=employee(db,userId);
  if(typeof month!=='string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) fail('Mês de referência inválido.');
  const zone=db.prepare('SELECT timezone FROM work_sites WHERE id=?').get(user.siteId)?.timezone || 'America/Fortaleza';
  const dateFormat=new Intl.DateTimeFormat('pt-BR',{timeZone:zone,day:'2-digit',month:'2-digit',year:'numeric'});
  const timeFormat=new Intl.DateTimeFormat('pt-BR',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const monthFormat=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit'});
  const rows=db.prepare('SELECT id,kind,recorded_at,exception_reason FROM attendance WHERE user_id=? ORDER BY recorded_at,id').all(userId);
  const kinds={entrada:'Entrada',inicio_intervalo:'Início do intervalo',fim_intervalo:'Fim do intervalo',saida:'Saída'};
  const records=[];
  for(const row of rows) {
    const date=new Date(row.recorded_at);
    const parts=Object.fromEntries(monthFormat.formatToParts(date).map(p=>[p.type,p.value]));
    if(parts.year+'-'+parts.month!==month) continue;
    records.push({id:row.id,date:dateFormat.format(date),time:timeFormat.format(date),kind:kinds[row.kind],exceptionReason:row.exception_reason||null});
  }
  const adjustments=db.prepare('SELECT * FROM attendance_adjustments WHERE user_id=? ORDER BY effective_at,id').all(userId)
    .filter(r=>{const parts=Object.fromEntries(monthFormat.formatToParts(new Date(r.effective_at)).map(p=>[p.type,p.value]));
      return parts.year+'-'+parts.month===month;})
    .map(r=>({id:r.id,attendanceId:r.attendance_id,date:dateFormat.format(new Date(r.effective_at)),
      time:timeFormat.format(new Date(r.effective_at)),kind:kinds[r.kind],reason:r.reason,createdAt:r.created_at}));
  // Indicadores informativos por dia civil. Jornadas noturnas exigem revisão humana.
  const grouped=new Map();
  for(const r of records) {if(!grouped.has(r.date)) grouped.set(r.date,[]); grouped.get(r.date).push(r.kind);}
  const warnings=[];
  for(const [date,sequence] of grouped) {
    const expected=['Entrada','Início do intervalo','Fim do intervalo','Saída'];
    let last=-1, unusual=false;
    for(const kind of sequence) {const n=expected.indexOf(kind); if(n<=last) unusual=true; last=n;}
    if(!sequence.includes('Entrada') || !sequence.includes('Saída') ||
      sequence.includes('Início do intervalo')!==sequence.includes('Fim do intervalo') || unusual)
      warnings.push(date+' · Verificar sequência de batidas.');
  }
  // Dias previstos sem batida são sinalizados para conferência de feriados, folgas e jornadas noturnas.
  const weekdays=new Set(db.prepare('SELECT weekday FROM employee_hours WHERE user_id=?').all(userId).map(r=>r.weekday));
  const localDate=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
  const isoLocal=date=>{const p=Object.fromEntries(localDate.formatToParts(date).map(v=>[v.type,v.value]));
    return p.year+'-'+p.month+'-'+p.day;};
  const today=isoLocal(new Date());
  const created=isoLocal(new Date(db.prepare('SELECT created_at FROM users WHERE id=?').get(userId).created_at));
  const [year,monthNumber]=month.split('-').map(Number);
  const recordedDates=new Set(rows.map(r=>isoLocal(new Date(r.recorded_at))));
  const adjustmentDates=new Set(db.prepare('SELECT effective_at FROM attendance_adjustments WHERE user_id=?').all(userId)
    .map(r=>isoLocal(new Date(r.effective_at))));
  for(let day=1;day<=new Date(Date.UTC(year,monthNumber,0)).getUTCDate();day++) {
    const iso=month+'-'+String(day).padStart(2,'0');
    const weekday=new Date(iso+'T12:00:00Z').getUTCDay() || 7;
    if(iso>=created && iso<today && weekdays.has(weekday) && !recordedDates.has(iso) && !adjustmentDates.has(iso))
      warnings.push(iso+' · Jornada prevista sem batidas. Conferir folga ou ausência.');
  }
  const generations=db.prepare('SELECT COUNT(*) AS n FROM report_generations WHERE user_id=? AND reference_month=?').get(userId,month).n;
  return {employee:{id:user.id,name:user.name,username:user.username},month,zone,records,adjustments,warnings,generations};
}
function generateReport(db,adminId,userId,month) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const data=reportData(db,userId,month);
    const lines=['TOTÓ AUTO CENTER - Relatório individual','Funcionário: '+data.employee.name,'Login: '+data.employee.username,
      'Referência: '+month+'   |   Fuso: '+data.zone,'','Data        Horário     Tipo'];
    for(const row of data.records) {
      lines.push(row.date+'     '+row.time+'     '+row.kind);
      if(row.exceptionReason) lines.push('Exceção: '+row.exceptionReason);
    }
    if(!data.records.length) lines.push('Nenhuma batida neste mês.');
    lines.push('','Total de batidas originais: '+data.records.length);
    if(data.adjustments.length) {
      lines.push('','Ajustes administrativos (originais preservados)');
      for(const a of data.adjustments) lines.push(a.date+' '+a.time+' '+a.kind+
        (a.attendanceId?' · Ref. #'+a.attendanceId:' · Inclusão')+' · '+a.reason);
    }
    if(data.warnings.length) {lines.push('','Alertas para revisão'); for(const w of data.warnings) lines.push(w);}

    const pdf=makePdf(lines);
    db.prepare('INSERT INTO report_generations(user_id,reference_month,generated_by) VALUES(?,?,?)').run(userId,month,adminId);
    db.exec('COMMIT'); return pdf;
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
module.exports={makePdf,initAdmin,adminData,saveEmployee,saveEmployeeHours,generateReport,reportData,checked};
