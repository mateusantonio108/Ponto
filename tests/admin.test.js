'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {openDatabase}=require('../src/database');
const {createApp}=require('../server');

test('painel administrativo cadastra, configura horários e gera PDF individual',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ponto-admin-'));
  const old=process.env.PONTO_DB_PATH;
  process.env.PONTO_DB_PATH=path.join(dir,'test.sqlite');
  let app;
  try {
    const store=openDatabase();
    store.createUser({name:'Admin teste',username:'admin',password:'senha-admin-teste',role:'admin'});
    store.close();
    app=createApp();
    await new Promise((resolve,reject)=>{app.server.once('error',reject);app.server.listen(0,'127.0.0.1',resolve);});
    const base='http://127.0.0.1:'+app.server.address().port;
    async function post(route,body,auth={}) {
      return fetch(base+route,{method:'POST',headers:{Origin:base,'Content-Type':'application/json',...auth},body:JSON.stringify(body)});
    }
    async function login(username,password) {
      const r=await post('/api/login',{username,password});
      assert.equal(r.status,200);
      return {Cookie:r.headers.get('set-cookie').split(';')[0],'X-CSRF-Token':(await r.json()).csrf};
    }
    const admin=await login('admin','senha-admin-teste');
    const site={name:'Local teste',address:'Endereço teste',latitude:-3.7,longitude:-38.5,radiusM:100,timezone:'America/Fortaleza'};
    const sr=await post('/api/admin/site',{site},admin);assert.equal(sr.status,200);
    const siteId=(await sr.json()).id;
    assert.equal((await post('/api/admin/site',{id:siteId,site:{...site,name:'Local editado'}},admin)).status,200);
    const employee={name:'Funcionário teste',username:'funcionario',password:'senha-func-teste',siteId};
    const er=await post('/api/admin/employee',{employee},admin);assert.equal(er.status,200);
    const userId=(await er.json()).id;
    assert.equal((await post('/api/admin/hours',{userId,weekday:1,start:'08:00',end:'18:00',breaks:[{start:'12:00',end:'13:00'}]},admin)).status,200);
    assert.equal((await post('/api/admin/hours',{userId,weekday:2,start:'08:00',end:'18:00',breaks:[{start:'20:00',end:'21:00'}]},admin)).status,400);
    const data=await (await fetch(base+'/api/admin/data',{headers:admin})).json();
    assert.equal(data.sites[0].name,'Local editado');assert.equal(data.hours[0].breaks[0].end,'13:00');
    assert.equal('password_hash' in data.employees[0],false);
    const staff=await login('funcionario','senha-func-teste');
    assert.equal((await fetch(base+'/api/admin/data',{headers:staff})).status,403);
    assert.equal((await post('/api/admin/report',{userId,month:'2027-01'},staff)).status,403);
    assert.equal((await fetch(base+'/api/admin/report-preview?userId='+userId+'&month=2027-01',{headers:staff})).status,403);
    const jpeg=Buffer.concat([Buffer.from([255,216]),Buffer.alloc(120,1),Buffer.from([255,217])]);
    assert.equal((await post('/api/attendance',{latitude:-3.7,longitude:-38.5,accuracy:10,kind:'entrada',
      photo:'data:image/jpeg;base64,'+jpeg.toString('base64')},staff)).status,201);
    const clock=await (await fetch(base+'/api/clock',{headers:staff})).json();
    assert.equal(clock.zone,'America/Fortaleza');assert.ok(Math.abs(clock.now-Date.now())<5000);
    const history=await (await fetch(base+'/api/attendance',{headers:staff})).json();
    const attendanceId=history.items[0].id;
    const receipt=await fetch(base+'/api/receipts/'+attendanceId,{headers:staff});
    assert.equal(receipt.headers.get('content-type'),'application/pdf');
    const justification={userId,date:'2027-01-01',description:'Teste',
      pdf:'data:application/pdf;base64,'+Buffer.from('%PDF-1.4\n%%EOF').toString('base64')};
    assert.equal((await post('/api/admin/justifications',justification,staff)).status,403);
    const jr=await post('/api/admin/justifications',justification,admin);assert.equal(jr.status,201);
    const jid=(await jr.json()).id;
    assert.equal((await fetch(base+'/api/admin/justifications/'+jid,{headers:staff})).status,403);
    assert.equal((await fetch(base+'/api/admin/justifications/'+jid,{headers:admin})).headers.get('content-type'),'application/pdf');
    assert.equal((await post('/api/admin/adjustments',{userId,attendanceId,kind:'entrada',
      effectiveAt:'2027-01-01T08:00-03:00',reason:'Teste'},admin)).status,201);
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit'})
      .formatToParts(new Date()).map(p=>[p.type,p.value]));
    const currentMonth=parts.year+'-'+parts.month;
    const preview=await (await fetch(base+'/api/admin/report-preview?userId='+userId+'&month='+currentMonth,{headers:admin})).json();
    assert.equal(preview.records.length,1);assert.equal(preview.records[0].kind,'Entrada');assert.equal(preview.generations,0);

    for(let i=0;i<5;i++) {
      const pdf=await post('/api/admin/report',{userId,month:'2027-01'},admin);
      assert.equal(pdf.status,200);assert.equal(pdf.headers.get('content-type'),'application/pdf');
      assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,8).toString(),'%PDF-1.4');
    }
    const after=await (await fetch(base+'/api/admin/report-preview?userId='+userId+'&month=2027-01',{headers:admin})).json();
    assert.equal(after.generations,5);
    assert.equal((await post('/api/admin/employee',{id:userId,employee:{...employee,password:'nova-senha-func',active:true}},admin)).status,200);
    assert.equal((await fetch(base+'/api/me',{headers:staff})).status,401);
    await login('funcionario','nova-senha-func');
  } finally {
    if(app) { if(app.server.listening) await new Promise(resolve=>app.server.close(resolve));app.close(); }
    if(old===undefined) delete process.env.PONTO_DB_PATH;else process.env.PONTO_DB_PATH=old;
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
