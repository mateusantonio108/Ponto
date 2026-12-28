'use strict';
const { openDatabase } = require('../src/database');
const { createInterface } = require('node:readline/promises');

const command = process.argv[2] || 'help';
const help = `Uso
  npm run db -- init       Criar o banco vazio
  npm run db -- local      Cadastrar local e coordenadas
  npm run db -- usuario    Cadastrar funcionário ou administrador
  npm run db -- horario    Cadastrar ou substituir horário de um dia
  npm run db -- listar     Consultar cadastros sem mostrar senhas`;

async function main() {
  if (!['init','local','usuario','horario','listar'].includes(command)) {
    console.log(help);
    if (command !== 'help') process.exitCode = 1;
    return;
  }
  const store = openDatabase();
  let rl;
  try {
    if (command === 'init') { console.log('Banco inicializado.'); return; }
    if (command === 'listar') { console.log(JSON.stringify(store.listData(), null, 2)); return; }
    if (!process.stdin.isTTY) throw new Error('Execute este cadastro em um terminal interativo.');
    rl = createInterface({ input: process.stdin, output: process.stdout });
    const ask = async label => (await rl.question(label)).trim();
    async function secret(label) {
      const original = rl._writeToOutput;
      rl._writeToOutput = function () {};
      process.stdout.write(label);
      try { return await rl.question(''); }
      finally { rl._writeToOutput = original; process.stdout.write('\n'); }
    }
    function number(value) {
      if (!value.trim()) throw new Error('Informe um número.');
      const result = Number(value.replace(',', '.'));
      if (!Number.isFinite(result)) throw new Error('Número inválido.');
      return result;
    }
    if (command === 'local') {
      const name = await ask('Nome do local: ');
      const address = await ask('Endereço: ');
      const latitude = number(await ask('Latitude decimal: '));
      const longitude = number(await ask('Longitude decimal: '));
      const radiusM = number(await ask('Raio permitido em metros: '));
      const timezone = (await ask('Fuso IANA [America/Fortaleza]: ')) || 'America/Fortaleza';
      console.log('Local cadastrado. ID:', store.createSite({ name, address, latitude, longitude, radiusM, timezone }));
    } else if (command === 'usuario') {
      const name = await ask('Nome completo: ');
      const username = await ask('Login: ');
      const role = (await ask('Perfil (employee ou admin) [employee]: ')) || 'employee';
      const siteText = await ask('ID do local (vazio para nenhum): ');
      const siteId = siteText ? number(siteText) : null;
      const password = await secret('Senha (mínimo 12 caracteres): ');
      if (password !== await secret('Repita a senha: ')) throw new Error('As senhas não conferem.');
      console.log('Usuário cadastrado. ID:', store.createUser({ name, username, password, role, siteId }));
    } else {
      const siteId = number(await ask('ID do local: '));
      const weekday = number(await ask('Dia (1=segunda, 2=terça, ... 7=domingo): '));
      const start = await ask('Entrada (HH:MM): ');
      const end = await ask('Saída (HH:MM): ');
      const breaks = [];
      while (true) {
        const breakStart = await ask('Início do intervalo (HH:MM, vazio para concluir): ');
        if (!breakStart) break;
        breaks.push({ start: breakStart, end: await ask('Fim do intervalo (HH:MM): ') });
      }
      store.setWorkHours({ siteId, weekday, start, end, breaks });
      console.log('Horário salvo.');
    }
  } finally { rl?.close(); store.close(); }
}
main().catch(error => { console.error('Erro:', error.message); process.exitCode = 1; });
