'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { openDatabase } = require('./src/database');
const { initAttendance, createSession, getSession, tokenHash, recordAttendance } = require('./src/attendance');
const { initRecords,addJustification,listJustifications,addAdjustment,listAdjustments,receiptPdf } = require('./src/records');
const { initAdmin, adminData, saveEmployee, saveEmployeeHours, generateReport, reportData, checked } = require('./src/admin');

function createApp() {
  const store = openDatabase();
  const db = store.db;
  initAttendance(db);
  initAdmin(db);
  initRecords(db);
  const production = process.env.NODE_ENV === 'production';
  const publicOrigin = process.env.PUBLIC_ORIGIN;
  if (production && (!publicOrigin || !publicOrigin.startsWith('https://'))) {
    store.close(); throw new Error('Em produção configure PUBLIC_ORIGIN com HTTPS.');
  }
  const attempts = new Map();
  const staticFiles = { '/':['index.html','text/html; charset=utf-8'], '/index.html':['index.html','text/html; charset=utf-8'],
    '/images/logo-toto.webp':['images/logo-toto.webp','image/webp'], '/app.js':['app.js','text/javascript; charset=utf-8'], '/admin.js':['admin.js','text/javascript; charset=utf-8'], '/styles.css':['styles.css','text/css; charset=utf-8'] };
  function send(res, status, body, headers={}) {
    res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store', ...headers });
    res.end(JSON.stringify(body));
  }
  function error(message, status=400) { throw Object.assign(new Error(message), { status }); }
  async function read(req) {
    if (!req.headers['content-type']?.startsWith('application/json')) error('Envie JSON.', 415);
    let size=0; const chunks=[];
    for await (const chunk of req) { size+=chunk.length; if(size>7400000) error('Requisição muito grande.', 413); chunks.push(chunk); }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { error('JSON inválido.'); }
  }
  function cookie(req) { return (req.headers.cookie || '').split(';').map(s=>s.trim()).find(s=>s.startsWith('ponto_session='))?.slice(14); }
  function setCookie(token, age=28800) {
    return `ponto_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${production?'; Secure':''}`;
  }
  const server = http.createServer(async (req,res) => {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy','camera=(self), geolocation=(self), microphone=()');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; frame-src https://www.openstreetmap.org; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'");
    try {
      const url = new URL(req.url, 'http://localhost');
      if (req.method==='GET' && staticFiles[url.pathname]) {
        const [file,type]=staticFiles[url.pathname];
        res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'});
        return res.end(fs.readFileSync(path.join(__dirname,file)));
      }
      if (!url.pathname.startsWith('/api/')) return send(res,404,{error:'Página não encontrada.'});
      if (req.method==='POST') {
        const origin = req.headers.origin;
        const expected = publicOrigin || `http://${req.headers.host}`;
        if (!origin || origin !== expected) error('Origem não autorizada.',403);
      }
      if (req.method==='POST' && url.pathname==='/api/login') {
        const ip=req.socket.remoteAddress;
        const now=Date.now();
        for (const [key,value] of attempts) if(value.until<now) attempts.delete(key);
        const entry=attempts.get(ip) || { count:0, until:now+15*60000 };
        if(entry.count>=10) error('Muitas tentativas. Tente novamente em 15 minutos.',429);
        const body=await read(req);
        const user=store.authenticate(body.username,body.password);
        if (!user) { entry.count++; attempts.set(ip,entry); error('Login ou senha incorretos.',401); }
        attempts.delete(ip);
        const session=createSession(db,user.id);
        return send(res,200,{user,csrf:session.csrf},{'Set-Cookie':setCookie(session.token)});
      }
      const token=cookie(req);
      const user=getSession(db,token);
      if (!user) return send(res,401,{error:'Entre para continuar.'});
      if (req.method==='POST' && req.headers['x-csrf-token']!==user.csrf) error('Sessão inválida. Entre novamente.',403);
      if (req.method==='GET' && url.pathname==='/api/me') return send(res,200,{user,csrf:user.csrf});
      if (req.method==='POST' && url.pathname==='/api/logout') {
        db.prepare('DELETE FROM web_sessions WHERE token_hash=?').run(tokenHash(token));
        return send(res,200,{ok:true},{'Set-Cookie':setCookie('',0)});
      }
      if(req.method==='GET' && url.pathname==='/api/clock') {
        const zone=db.prepare('SELECT timezone FROM work_sites WHERE id=?').get(user.siteId)?.timezone || 'America/Fortaleza';
        return send(res,200,{now:Date.now(),zone});
      }
      if(req.method==='GET' && /^\/api\/receipts\/\d+$/.test(url.pathname)) {
        const id=Number(url.pathname.split('/').pop()), pdf=receiptPdf(db,id,user);
        res.writeHead(200,{'Content-Type':'application/pdf','Cache-Control':'no-store',
          'Content-Disposition':'attachment; filename="comprovante-'+id+'.pdf"'}); return res.end(pdf);
      }
      if (url.pathname.startsWith('/api/admin/')) {
        if(user.role!=='admin') error('Acesso exclusivo do administrador.',403);
        if(req.method==='GET' && url.pathname==='/api/admin/justifications') return send(res,200,{items:listJustifications(db)});
        if(req.method==='GET' && /^\/api\/admin\/justifications\/\d+$/.test(url.pathname)) {
          const id=Number(url.pathname.split('/').pop()), row=db.prepare('SELECT pdf FROM justifications WHERE id=?').get(id);
          if(!row) error('Justificativa não encontrada.',404);
          res.writeHead(200,{'Content-Type':'application/pdf','Cache-Control':'no-store','Content-Disposition':'attachment; filename="justificativa-'+id+'.pdf"'});
          return res.end(row.pdf);
        }
        if(req.method==='GET' && url.pathname==='/api/admin/adjustments') return send(res,200,{items:listAdjustments(db)});
        if(req.method==='GET' && url.pathname==='/api/admin/attendance') {
          const id=Number(url.searchParams.get('userId'));
          const items=db.prepare(`SELECT id,kind,recorded_at AS recordedAt FROM attendance WHERE user_id=? ORDER BY id DESC LIMIT 200`).all(id);
          return send(res,200,{items});
        }
        if(req.method==='GET' && url.pathname==='/api/admin/data') return send(res,200,adminData(db));
        if(req.method==='GET' && url.pathname==='/api/admin/report-preview') {
          const userId=Number(url.searchParams.get('userId'));
          return send(res,200,reportData(db,userId,url.searchParams.get('month')));
        }
        if(req.method==='POST') {
          const body=await read(req);
          if(url.pathname==='/api/admin/justifications') return send(res,201,{id:addJustification(db,user.id,body)});
          if(url.pathname==='/api/admin/adjustments') return send(res,201,{id:addAdjustment(db,user.id,body)});
          if(url.pathname==='/api/admin/site') {
            const id=checked(()=>store.createSite(body.site,body.id ?? null));
            return send(res,200,{id});
          }
          if(url.pathname==='/api/admin/employee') {
            const id=saveEmployee(store,body.employee,body.id ?? null);
            return send(res,200,{id});
          }
          if(url.pathname==='/api/admin/hours') {
            saveEmployeeHours(db,body);
            return send(res,200,{ok:true});
          }
          if(url.pathname==='/api/admin/report') {
            const pdf=generateReport(db,user.id,body.userId,body.month);
            res.writeHead(200,{'Content-Type':'application/pdf','Cache-Control':'no-store',
              'Content-Disposition':'attachment; filename="relatorio-'+body.userId+'-'+body.month+'.pdf"'});
            return res.end(pdf);
          }
        }
        return send(res,404,{error:'Rota não encontrada.'});
      }
      if (req.method==='GET' && url.pathname==='/api/work-site') {
        const site=db.prepare('SELECT id,name,address,latitude,longitude,radius_m,timezone FROM work_sites WHERE id=? AND active=1').get(user.siteId);
        return send(res,200,{site:site || null});
      }
      if (req.method==='POST' && url.pathname==='/api/attendance') {
        if(user.role!=='employee') error('Use uma conta de funcionário para registrar ponto.',403);
        const receipt=recordAttendance(db,user,await read(req));
        return send(res,201,{receipt});
      }
      if (req.method==='GET' && url.pathname==='/api/attendance') {
        const rows=user.role==='admin'
          ? db.prepare('SELECT a.id,u.name,a.kind,a.recorded_at AS recordedAt,a.distance_m AS distanceM,a.exception_reason AS exceptionReason,s.timezone FROM attendance a JOIN users u ON u.id=a.user_id JOIN work_sites s ON s.id=a.work_site_id ORDER BY a.id DESC LIMIT 200').all()
          : db.prepare('SELECT a.id,a.kind,a.recorded_at AS recordedAt,a.distance_m AS distanceM,a.exception_reason AS exceptionReason,s.timezone FROM attendance a JOIN work_sites s ON s.id=a.work_site_id WHERE a.user_id=? ORDER BY a.id DESC LIMIT 100').all(user.id);
        return send(res,200,{items:rows});
      }
      return send(res,404,{error:'Rota não encontrada.'});
    } catch (e) { return send(res,e.status || 500,{error:e.status ? e.message : 'Erro interno.'}); }
  });
  return { server, close:()=>store.close() };
}
if (require.main===module) {
  const app=createApp();
  const port=Number(process.env.PORT || 8080);
  app.server.listen(port,process.env.HOST || '127.0.0.1',()=>console.log('Ponto disponível na porta '+port));
  for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>app.server.close(()=>{app.close();process.exit(0);}));
}
module.exports={createApp};
