'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../src/logic');

test('normalizePhone accepts common Pakistani formats', () => {
  assert.equal(L.normalizePhone('0300 1234567'), '03001234567');
  assert.equal(L.normalizePhone('+92 300 1234567'), '03001234567');
  assert.equal(L.normalizePhone('923001234567'), '03001234567');
  assert.equal(L.normalizePhone('0092-300-1234567'), '03001234567');
  assert.equal(L.normalizePhone('0300123456'), null);
  assert.equal(L.normalizePhone('04001234567'), null);
  assert.equal(L.normalizePhone(12345), null);
});

test('validateCustomer reports each bad field and cleans values', () => {
  const bad = L.validateCustomer({ name: 'A', phone: '123', city: '', address: 'short' });
  assert.deepEqual(Object.keys(bad.errors).sort(), ['address', 'city', 'name', 'phone']);
  const ok = L.validateCustomer({ name: '  Ali   Khan ', phone: '+923001234567', city: 'Lahore', address: 'House 1, Street 2, Johar Town\n', note: 'ring\tbell' });
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.value.name, 'Ali Khan');
  assert.equal(ok.value.phone, '03001234567');
  assert.equal(ok.value.note, 'ring bell');
});

const product = (over = {}) => ({
  _id: 'p1', slug: 'whey', name: 'Whey', flavors: ['Chocolate', 'Vanilla'],
  sizes: [{ sid: 'aaaaaaaa', n: '2 lb', p: 7800 }, { sid: 'bbbbbbbb', n: '5 lb', p: 16500 }], ...over
});
const map = (...ps) => new Map(ps.map((p) => [p.slug, p]));

test('buildLines uses database prices and merges duplicates', () => {
  const lines = L.buildLines(
    [{ id: 'whey', size: '2 lb', flavor: 'Chocolate', qty: 1, price: 1 }, { id: 'whey', size: '2 lb', flavor: 'Chocolate', qty: 2 }],
    map(product())
  );
  assert.equal(lines.length, 1);
  assert.equal(lines[0].qty, 3);
  assert.equal(lines[0].price, 7800);
});

test('buildLines rejects bad carts', () => {
  const p = map(product());
  assert.throws(() => L.buildLines([], p), { code: 'invalid_cart' });
  assert.throws(() => L.buildLines([{ id: 'nope', size: '2 lb', flavor: 'Chocolate', qty: 1 }], p), { code: 'unavailable' });
  assert.throws(() => L.buildLines([{ id: 'whey', size: '9 lb', flavor: 'Chocolate', qty: 1 }], p), { code: 'unavailable' });
  assert.throws(() => L.buildLines([{ id: 'whey', size: '2 lb', flavor: 'Mango', qty: 1 }], p), { code: 'unavailable' });
  assert.throws(() => L.buildLines([{ id: 'whey', size: '2 lb', flavor: 'Chocolate', qty: 0 }], p), { code: 'invalid_cart' });
  assert.throws(() => L.buildLines([{ id: 'whey', size: '2 lb', flavor: 'Chocolate', qty: 1.5 }], p), { code: 'invalid_cart' });
  assert.throws(() => L.buildLines([{ id: 'whey', size: '2 lb', flavor: 'Chocolate', qty: 21 }], p), { code: 'invalid_cart' });
  assert.throws(
    () => L.buildLines([{ id: 'whey', size: '2 lb', flavor: 'Chocolate', qty: 15 }, { id: 'whey', size: '2 lb', flavor: 'Chocolate', qty: 10 }], p),
    { code: 'invalid_cart' }
  );
});

test('buildLines defaults the flavour when a product has only one', () => {
  const p = map(product({ flavors: ['Unflavoured'] }));
  const lines = L.buildLines([{ id: 'whey', size: '2 lb', qty: 1 }], p);
  assert.equal(lines[0].flavor, 'Unflavoured');
});

test('computeTotals applies free delivery at the threshold', () => {
  const s = { freeOver: 6000, deliveryFee: 300 };
  assert.deepEqual(L.computeTotals([{ price: 650, qty: 1 }], s), { subtotal: 650, deliveryFee: 300, total: 950 });
  assert.deepEqual(L.computeTotals([{ price: 3000, qty: 2 }], s), { subtotal: 6000, deliveryFee: 0, total: 6000 });
  assert.deepEqual(L.computeTotals([{ price: 5999, qty: 1 }], s), { subtotal: 5999, deliveryFee: 300, total: 6299 });
});

test('order status transitions follow the shop flow', () => {
  assert.ok(L.canTransition('new', 'confirmed'));
  assert.ok(L.canTransition('packed', 'shipped'));
  assert.ok(L.canTransition('shipped', 'returned'));
  assert.ok(!L.canTransition('new', 'shipped'));
  assert.ok(!L.canTransition('delivered', 'cancelled'));
  assert.ok(!L.canTransition('cancelled', 'new'));
});

test('makeOrderNo has the expected shape and uses Pakistan date', () => {
  const no = L.makeOrderNo(new Date('2026-11-29T20:30:00Z')); // already Nov 30 in Pakistan
  assert.match(no, /^NP-261130-[A-HJ-NP-Z2-9]{5}$/);
  assert.notEqual(L.makeOrderNo(), L.makeOrderNo());
});

test('cleanProduct validates and separates stock', () => {
  const bad = L.cleanProduct({ name: '', cat: '', flavors: [], sizes: [{ n: '2 lb', p: 0 }], photo: 'javascript:alert(1)' });
  assert.ok(bad.errors.name && bad.errors.cat && bad.errors.flavors && bad.errors['sizes.0'] && bad.errors.photo);
  const ok = L.cleanProduct({
    name: 'Test Whey', cat: 'Protein', flavors: ['Vanilla'], goals: ['muscle', 'bogus'], accent: 'red', kind: 'weird',
    sizes: [{ n: '1 lb', p: 4000, s: 15, stock: 10 }, { n: '2 lb', p: 7000, s: 30, stock: '' }]
  });
  assert.deepEqual(ok.errors, {});
  assert.deepEqual(ok.value.goals, ['muscle']);
  assert.equal(ok.value.accent, '#c8102e');
  assert.equal(ok.value.kind, 'tub');
  assert.equal(ok.value.sizes.length, 2);
  const [a, b] = ok.value.sizes;
  assert.equal(ok.stock[a.sid], 10);
  assert.equal(ok.stock[b.sid], null);
  assert.deepEqual(ok.value.label, ['TEST', 'WHEY']);
});

test('cleanProduct rejects protocol-relative and non-https photo links', () => {
  const base = { name: 'X Y', cat: 'Protein', flavors: ['A'], sizes: [{ n: '1', p: 10 }] };
  assert.ok(L.cleanProduct({ ...base, photo: '//evil.com/a.jpg' }).errors.photo);
  assert.ok(L.cleanProduct({ ...base, photo: 'http://x.com/a.jpg' }).errors.photo);
  assert.deepEqual(L.cleanProduct({ ...base, photo: '/img/whey.jpg' }).errors, {});
  assert.deepEqual(L.cleanProduct({ ...base, photo: 'https://x.com/a.jpg' }).errors, {});
});

test('cleanSettings checks the WhatsApp format', () => {
  assert.ok(L.cleanSettings({ whatsapp: '03486206695', freeOver: 6000, deliveryFee: 300 }).errors.whatsapp);
  assert.deepEqual(L.cleanSettings({ whatsapp: '923486206695', freeOver: 6000, deliveryFee: 300 }).errors, {});
});
