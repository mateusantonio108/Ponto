'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {openDatabase}=require('../src/database');
const {createApp}=require('../server');

test('login web e registro autenticado',async () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ponto-test-'));
  const oldPath=process.env.PONTO_DB_PATH;
  process.env.PONTO_DB_PATH=path.join(dir,'test.sqlite');
  let app;
  try {
    const store=openDatabase();
    const siteId=store.createSite({name:'Teste',address:'Teste',latitude:-3.7,longitude:-38.5,radiusM:100});
    store.createUser({name:'Teste',username:'teste',password:'senha-de-teste-123',siteId});
    store.close();
    app=createApp();
    await new Promise((resolve,reject)=>{app.server.once('error',reject);app.server.listen(0,'127.0.0.1',resolve);});
    const base='http://127.0.0.1:'+app.server.address().port;
    const post=(url,body,headers={})=>fetch(base+url,{method:'POST',headers:{Origin:base,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
    const login=await post('/api/login',{username:'teste',password:'senha-de-teste-123'});
    assert.equal(login.status,200);
    const cookie=login.headers.get('set-cookie').split(';')[0], {csrf}=await login.json();
    const headers={Cookie:cookie,'X-CSRF-Token':csrf};
    const jpeg=Buffer.concat([Buffer.from([255,216]),Buffer.alloc(120,1),Buffer.from([255,217])]);
    const body={latitude:-3.7,longitude:-38.5,accuracy:10,kind:'entrada',photo:'data:image/jpeg;base64,'+jpeg.toString('base64')};
    assert.equal((await post('/api/attendance',body,{Cookie:cookie})).status,403);
    assert.equal((await post('/api/attendance',body,headers)).status,201);
    const history=await fetch(base+'/api/attendance',{headers:{Cookie:cookie}});
    assert.equal((await history.json()).items.length,1);
    assert.equal((await post('/api/logout',{},headers)).status,200);
    assert.equal((await fetch(base+'/api/me',{headers:{Cookie:cookie}})).status,401);
  } finally {
    if(app) { if(app.server.listening) await new Promise(resolve=>app.server.close(resolve)); app.close(); }
    if(oldPath===undefined) delete process.env.PONTO_DB_PATH; else process.env.PONTO_DB_PATH=oldPath;
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
