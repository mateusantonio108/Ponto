'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {openDatabase}=require('../src/database');
const {initAttendance,recordAttendance}=require('../src/attendance');
const {initAdmin,reportData,generateReport}=require('../src/admin');
const {initRecords,addJustification,listJustifications,addAdjustment,listAdjustments,receiptPdf}=require('../src/records');

test('justificativas, ajustes, exceções e comprovantes preservam originais e acesso',()=>{
  const store=openDatabase(':memory:'), db=store.db;
  try {
    initAttendance(db);initAdmin(db);initRecords(db);
    const siteId=store.createSite({name:'Local',address:'Rua',latitude:-3.7,longitude:-38.5,radiusM:100});
    const id=store.createUser({name:'Pessoa',username:'pessoa',password:'senha-teste-123',siteId});
    const admin=store.createUser({name:'Admin',username:'admin',password:'senha-admin-123',role:'admin'});
    const user={id,siteId,role:'employee'};
    const r=recordAttendance(db,user,{kind:'entrada',latitude:null,longitude:null,accuracy:null,photo:null,exceptionReason:'GPS e câmera indisponíveis'});
    assert.ok(r.id);
    assert.throws(()=>db.prepare('DELETE FROM attendance WHERE id=?').run(r.id));
    assert.throws(()=>db.prepare("UPDATE attendance SET kind='saida' WHERE id=?").run(r.id));
    assert.equal(receiptPdf(db,r.id,user).subarray(0,4).toString(),'%PDF');
    assert.throws(()=>receiptPdf(db,r.id,{id:999,role:'employee'}));
    const pdf='data:application/pdf;base64,'+Buffer.from('%PDF-1.4\n%%EOF').toString('base64');
    addJustification(db,admin,{userId:id,date:'2027-01-01',description:'Atestado',pdf});
    assert.equal(listJustifications(db).length,1);
    assert.throws(()=>addJustification(db,admin,{userId:id,date:'2027-02-31',description:'X',pdf}));
    assert.throws(()=>addJustification(db,admin,{userId:id,date:'2027-01-01',description:'X',pdf:'data:application/pdf;base64,YWJj'}));
    const adjustment={userId:id,attendanceId:r.id,kind:'entrada',effectiveAt:'2027-01-01T08:00-03:00',reason:'Revisão documentada'};
    addAdjustment(db,admin,adjustment);
    assert.throws(()=>addAdjustment(db,admin,adjustment));
    assert.equal(listAdjustments(db).length,1);
    assert.equal(reportData(db,id,'2027-01').adjustments.length,1);
    assert.equal(generateReport(db,admin,id,'2027-01').subarray(0,4).toString(),'%PDF');
  } finally {store.close();}
});
