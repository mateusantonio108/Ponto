'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/database');

test('usuários, autenticação e horários por local', () => {
  const store = openDatabase(':memory:');
  try {
    const siteId = store.createSite({ name: 'Oficina', address: 'Endereço de teste', latitude: -3.7, longitude: -38.5, radiusM: 100 });
    const id = store.createUser({ name: 'Pessoa teste', username: 'teste', password: 'senha-forte-teste', siteId });
    assert.equal(store.authenticate('TESTE', 'senha-forte-teste').id, id);
    assert.equal(store.authenticate('teste', 'senha-errada'), null);
    assert.equal(store.authenticate('inexistente', 'senha-forte-teste'), null);
    assert.throws(() => store.createUser({ name: 'Outro', username: 'outro', password: 'curta' }));
    assert.throws(() => store.createUser({ name: 'Outro', username: 'TESTE', password: 'senha-forte-teste' }));
    assert.equal('password_hash' in store.listData().users[0], false);
    const row = store.db.prepare('SELECT password_hash FROM users WHERE id=?').get(id);
    assert.notEqual(row.password_hash, 'senha-forte-teste');
    store.setWorkHours({ siteId, weekday: 1, start: '08:00', end: '18:00', breaks: [{ start: '12:00', end: '13:00' }] });
    assert.equal(store.listData().hours[0].breaks[0].end, '13:00');
    assert.throws(() => store.setWorkHours({ siteId, weekday: 1, start: '08:00', end: '18:00', breaks: [{ start: '19:00', end: '20:00' }] }));
    assert.equal(store.listData().hours[0].breaks.length, 1);
    store.setWorkHours({ siteId, weekday: 2, start: '22:00', end: '06:00', breaks: [{ start: '01:00', end: '02:00' }] });
    assert.equal(store.listData().hours[1].end, '06:00 (+1 dia)');
    assert.throws(() => store.setWorkHours({ siteId, weekday: 3, start: '08:00', end: '18:00', breaks: [{ start: '12:00', end: '14:00' }, { start: '13:00', end: '15:00' }] }));
  } finally { store.close(); }
});
