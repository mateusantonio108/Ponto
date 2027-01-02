'use strict';
const {DatabaseSync,backup}=require('node:sqlite');
const fs=require('node:fs');
const path=require('node:path');
async function main() {
  const source=path.resolve(process.env.PONTO_DB_PATH || path.join(__dirname,'../data/ponto.sqlite'));
  const dir=path.resolve(process.env.PONTO_BACKUP_DIR || path.join(__dirname,'../backups'));
  if(!fs.existsSync(source)) throw new Error('Banco de origem não encontrado.');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const name='ponto-'+new Date().toISOString().replace(/[:.]/g,'-')+'.sqlite';
  const target=path.join(dir,name), temp=target+'.partial';
  const db=new DatabaseSync(source,{readOnly:true});
  try {
    fs.writeFileSync(temp,'',{flag:'wx',mode:0o600});
    await backup(db,temp);
    const check=new DatabaseSync(temp);
    try {
      check.exec('PRAGMA journal_mode=DELETE');
      const result=check.prepare('PRAGMA integrity_check').all();
      if(result.length!==1 || result[0].integrity_check!=='ok') throw new Error('Backup com falha de integridade.');
      if(check.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Backup com referências inválidas.');
    } finally {check.close();}
    fs.chmodSync(temp,0o600);fs.renameSync(temp,target);
    console.log('Backup verificado: '+target);
  } catch(e) {try {fs.unlinkSync(temp);} catch {} throw e;}
  finally {db.close();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
