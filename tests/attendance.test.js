'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/database');
const { initAttendance, createSession, getSession, recordAttendance, distanceMeters } = require('../src/attendance');

test('sessão e registro exigem local, foto e tipo válidos', () => {
  const store=openDatabase(':memory:');
  try {
    initAttendance(store.db);
    const siteId=store.createSite({name:'Teste',address:'Teste',latitude:-3.7,longitude:-38.5,radiusM:100});
    const id=store.createUser({name:'Teste',username:'teste',password:'senha-de-teste-123',siteId});
    const session=createSession(store.db,id);
    assert.equal(getSession(store.db,session.token).id,id);
    assert.equal(getSession(store.db,'token-invalido'),null);
    const user={id,siteId};
    // Bytes sintéticos apenas para testar a validação básica do servidor.
    const jpeg=Buffer.concat([Buffer.from([255,216]),Buffer.alloc(120,1),Buffer.from([255,217])]);
    const body={latitude:-3.7,longitude:-38.5,accuracy:10,kind:'entrada',photo:'data:image/jpeg;base64,'+jpeg.toString('base64')};
    assert.equal(distanceMeters(-3.7,-38.5,-3.7,-38.5),0);
    const receipt=recordAttendance(store.db,user,body);
    assert.equal(receipt.kind,'entrada');
    assert.ok(receipt.recordedAt);
    assert.throws(()=>recordAttendance(store.db,user,{...body,latitude:0}));
    assert.throws(()=>recordAttendance(store.db,user,{...body,accuracy:101}));
    assert.throws(()=>recordAttendance(store.db,user,{...body,photo:''}));
    assert.throws(()=>recordAttendance(store.db,user,{...body,kind:'outro'}));
    assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM attendance').get().n,1);
  } finally { store.close(); }
});
