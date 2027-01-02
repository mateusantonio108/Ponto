'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {DatabaseSync}=require('node:sqlite');
const {openDatabase}=require('../src/database');

test('backup online verificado pode ser aberto para restauração',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ponto-backup-test-'));
  try {
    const source=path.join(dir,'source.sqlite'), dest=path.join(dir,'backups');
    const store=openDatabase(source);
    try {
      store.createUser({name:'Teste',username:'teste',password:'senha-de-teste-123'});
      execFileSync(process.execPath,[path.join(__dirname,'../scripts/backup.js')],{
        env:{...process.env,PONTO_DB_PATH:source,PONTO_BACKUP_DIR:dest}
      });
      const files=fs.readdirSync(dest);assert.equal(files.length,1);
      const restored=new DatabaseSync(path.join(dest,files[0]),{readOnly:true});
      try {
        assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
        assert.equal(restored.prepare('SELECT COUNT(*) AS n FROM users').get().n,1);
      } finally {restored.close();}
    } finally {store.close();}
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
