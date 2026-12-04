'use strict';
// Integration tests. They need a MongoDB to talk to, so they only run when TEST_MONGODB_URI is set.
// The database name must end in "_test" because the tests wipe it.
//   TEST_MONGODB_URI=mongodb://127.0.0.1:27017/nutrix_test npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const URI = process.env.TEST_MONGODB_URI;
const dbName = URI ? new URL(URI).pathname.replace('/', '') : '';
const skip = !URI ? 'set TEST_MONGODB_URI to run API tests' : !dbName.endsWith('_test') ? 'TEST_MONGODB_URI database name must end in _test' : false;

test('API', { skip }, async (t) => {
  const { build } = require('../src/models');
  const { createApp } = require('../src/app');
  const { seed } = require('../src/seed');
  const L = require('../src/logic');

  await mongoose.connect(URI);
  const models = build(mongoose);
  await Promise.all(Object.values(models).map((m) => m.init()));
  for (const m of Object.values(models)) await m.deleteMany({});
  await seed(models);

  const config = { isProd: false, jwtSecret: 'x'.repeat(40), adminPassword: 'correct-horse-battery', disableRateLimit: true };
  const server = createApp({ config, models }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.close();
    await mongoose.disconnect();
  });

  async function api(method, path, { body, cookie, csrf = true } = {}) {
    const headers = { 'content-type': 'application/json' };
    if (cookie) headers.cookie = cookie;
    if (csrf && method !== 'GET') headers['x-np-csrf'] = '1';
    const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (e) { /* not json */ }
    return { status: res.status, json, headers: res.headers };
  }

  const customer = { name: 'Ali Khan', phone: '0300 1234567', city: 'Lahore', address: 'House 1, Street 2, Johar Town' };
  const order = (items, over = {}) => api('POST', '/api/orders', { body: { items, customer, payment: 'Cash on delivery', ...over } });
  const whey = (qty = 1, size = '2 lb') => ({ id: 'whey', size, flavor: 'Chocolate', qty });

  async function login() {
    const r = await api('POST', '/api/admin/login', { body: { password: config.adminPassword } });
    assert.equal(r.status, 200);
    return r.headers.get('set-cookie').split(';')[0];
  }

  await t.test('store lists active products with settings and no stock numbers', async () => {
    const r = await api('GET', '/api/store');
    assert.equal(r.status, 200);
    assert.equal(r.json.products.length, 10);
    assert.equal(r.json.settings.freeOver, 6000);
    const w = r.json.products.find((p) => p.id === 'whey');
    assert.deepEqual(w.sizes.map((s) => [s.n, s.p, s.soldOut]), [['2 lb', 7800, false], ['5 lb', 16500, false]]);
    assert.equal(JSON.stringify(r.json).includes('"stock"'), false);
    assert.match(r.headers.get('content-security-policy'), /script-src 'self'/);
  });

  await t.test('order totals come from the server, not the client', async () => {
    const r = await order([{ ...whey(1), price: 1 }, { id: 'shaker', size: '700 ml', flavor: 'Black / Red', qty: 1, price: 1 }], { total: 1 });
    assert.equal(r.status, 201);
    assert.equal(r.json.subtotal, 8450);
    assert.equal(r.json.deliveryFee, 0);
    assert.equal(r.json.total, 8450);
    assert.match(r.json.orderNo, /^NP-\d{6}-[A-Z2-9]{5}$/);
    const small = await order([{ id: 'shaker', size: '700 ml', flavor: 'Black / Red', qty: 1 }]);
    assert.equal(small.json.deliveryFee, 300);
    assert.equal(small.json.total, 950);
  });

  await t.test('bad orders are rejected with useful errors', async () => {
    let r = await order([whey()], { customer: { ...customer, phone: '123' } });
    assert.equal(r.status, 422);
    assert.ok(r.json.details.phone);
    r = await order([{ id: 'nope', size: '2 lb', flavor: 'x', qty: 1 }]);
    assert.equal(r.status, 409);
    r = await order([whey(0)]);
    assert.equal(r.status, 422);
    r = await order([whey(21)]);
    assert.equal(r.status, 422);
    r = await order([whey()], { payment: 'Bitcoin' });
    assert.equal(r.status, 422);
    r = await order([whey()], { website: 'http://spam' });
    assert.equal(r.status, 400);
    r = await order([]);
    assert.equal(r.status, 422);
    const bad = await fetch(base + '/api/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' });
    assert.equal(bad.status, 400);
  });

  await t.test('admin routes need a login and the request header', async () => {
    assert.equal((await api('GET', '/api/admin/orders')).status, 401);
    assert.equal((await api('POST', '/api/admin/login', { body: { password: 'wrong' } })).status, 401);
    const cookie = await login();
    assert.equal((await api('GET', '/api/admin/orders', { cookie })).status, 200);
    assert.equal((await api('PUT', '/api/admin/settings', { cookie, csrf: false, body: {} })).status, 403);
    assert.equal((await api('GET', '/api/admin/orders', { cookie: 'np_admin=garbage' })).status, 401);
  });

  await t.test('tracking needs the matching phone number', async () => {
    const placed = await order([whey()]);
    const no = placed.json.orderNo;
    let r = await api('GET', `/api/orders/track?orderNo=${no}&phone=${encodeURIComponent('+92 300 1234567')}`);
    assert.equal(r.status, 200);
    assert.equal(r.json.status, 'new');
    assert.equal(r.json.customer, undefined);
    assert.equal(r.json.items, undefined);
    r = await api('GET', `/api/orders/track?orderNo=${no.toLowerCase()}&phone=03001234567`);
    assert.equal(r.status, 200);
    r = await api('GET', `/api/orders/track?orderNo=${no}&phone=03007654321`);
    assert.equal(r.status, 404);
    r = await api('GET', '/api/orders/track?orderNo=NP-000000-AAAAA&phone=03001234567');
    assert.equal(r.status, 404);
  });

  await t.test('order status flow, history and payment flag', async () => {
    const cookie = await login();
    const placed = await order([whey()]);
    const list = await api('GET', `/api/admin/orders?q=${placed.json.orderNo}`, { cookie });
    assert.equal(list.json.orders.length, 1);
    const id = list.json.orders[0]._id;
    let r = await api('PATCH', `/api/admin/orders/${id}`, { cookie, body: { status: 'shipped' } });
    assert.equal(r.status, 422);
    r = await api('PATCH', `/api/admin/orders/${id}`, { cookie, body: { status: 'confirmed', paid: true } });
    assert.equal(r.status, 200);
    assert.equal(r.json.status, 'confirmed');
    assert.equal(r.json.paid, true);
    r = await api('PATCH', `/api/admin/orders/${id}`, { cookie, body: { status: 'packed' } });
    r = await api('PATCH', `/api/admin/orders/${id}`, { cookie, body: { status: 'shipped', courier: 'Leopards', trackingNo: 'LP123' } });
    assert.equal(r.json.trackingNo, 'LP123');
    assert.deepEqual(r.json.history.map((h) => h.status), ['new', 'confirmed', 'packed', 'shipped']);
    const t2 = await api('GET', `/api/orders/track?orderNo=${placed.json.orderNo}&phone=03001234567`);
    assert.equal(t2.json.status, 'shipped');
    assert.equal(t2.json.trackingNo, 'LP123');
  });

  await t.test('stock: tracked sizes sell out, cancelling restocks once', async () => {
    const cookie = await login();
    const prods = (await api('GET', '/api/admin/products', { cookie })).json.products;
    const p = prods.find((x) => x.slug === 'whey');
    const sizes = p.sizes.map((s) => ({ ...s, stock: s.n === '2 lb' ? 2 : null }));
    let r = await api('PUT', `/api/admin/products/${p._id}`, { cookie, body: { ...p, sizes } });
    assert.equal(r.status, 200);

    const a = await order([whey(2)]);
    assert.equal(a.status, 201);
    r = await order([whey(1)]);
    assert.equal(r.status, 409);
    const pub = (await api('GET', '/api/store')).json.products.find((x) => x.id === 'whey');
    assert.equal(pub.sizes[0].soldOut, true);
    assert.equal(pub.sizes[1].soldOut, false);

    const id = (await api('GET', `/api/admin/orders?q=${a.json.orderNo}`, { cookie })).json.orders[0]._id;
    r = await api('PATCH', `/api/admin/orders/${id}`, { cookie, body: { status: 'cancelled' } });
    assert.equal(r.status, 200);
    r = await api('PATCH', `/api/admin/orders/${id}`, { cookie, body: { status: 'cancelled' } });
    assert.equal(r.status, 200); // no change, must not restock twice
    const again = (await api('GET', '/api/admin/products', { cookie })).json.products.find((x) => x.slug === 'whey');
    assert.equal(again.sizes.find((s) => s.n === '2 lb').stock, 2);
    assert.equal((await order([whey(2)])).status, 201);
  });

  await t.test('stock: a failed multi-item order leaves earlier stock untouched', async () => {
    const cookie = await login();
    const prods = (await api('GET', '/api/admin/products', { cookie })).json.products;
    const set = async (slug, n) => {
      const p = prods.find((x) => x.slug === slug);
      await api('PUT', `/api/admin/products/${p._id}`, { cookie, body: { ...p, sizes: p.sizes.map((s) => ({ ...s, stock: n })) } });
    };
    await set('bcaa', 5);
    await set('glut', 0);
    const r = await order([
      { id: 'bcaa', size: '30 servings', flavor: 'Lemon Lime', qty: 2 },
      { id: 'glut', size: '300 g', flavor: 'Unflavoured', qty: 1 }
    ]);
    assert.equal(r.status, 409);
    const after = (await api('GET', '/api/admin/products', { cookie })).json.products.find((x) => x.slug === 'bcaa');
    assert.equal(after.sizes[0].stock, 5);
  });

  // Real MongoDB applies single-document updates atomically. Some MongoDB look-alikes used for quick local
  // testing do not, so probe the database first and skip this check (with a reason) if it cannot serialise them.
  async function databaseIsAtomic() {
    for (let round = 0; round < 3; round++) {
      const sku = `probe-${round}`;
      await models.Stock.create({ sku, tracked: true, qty: 10 });
      const r = await Promise.all(
        Array.from({ length: 20 }, () => models.Stock.findOneAndUpdate({ sku, qty: { $gte: 1 } }, { $inc: { qty: -1 } }, { returnDocument: 'after' }).lean())
      );
      const taken = r.filter(Boolean).length;
      const left = (await models.Stock.findOne({ sku }).lean()).qty;
      await models.Stock.deleteOne({ sku });
      if (taken !== 10 || left !== 0) return false;
    }
    return true;
  }

  await t.test('stock: five simultaneous orders for three units sell exactly three', async (t2) => {
    if (!(await databaseIsAtomic())) return t2.skip('this database does not apply concurrent updates atomically; run against real MongoDB');
    const cookie = await login();
    const prods = (await api('GET', '/api/admin/products', { cookie })).json.products;
    const p = prods.find((x) => x.slug === 'pre');
    await api('PUT', `/api/admin/products/${p._id}`, { cookie, body: { ...p, sizes: p.sizes.map((s) => ({ ...s, stock: 3 })) } });
    const results = await Promise.all(Array.from({ length: 5 }, () => order([{ id: 'pre', size: '30 servings', flavor: 'Fruit Punch', qty: 1 }])));
    const ok = results.filter((x) => x.status === 201).length;
    assert.equal(ok, 3);
    assert.equal(results.filter((x) => x.status === 409).length, 2);
    const after = (await api('GET', '/api/admin/products', { cookie })).json.products.find((x) => x.slug === 'pre');
    assert.equal(after.sizes[0].stock, 0);
  });

  await t.test('products: create, hide, delete, and validation', async () => {
    const cookie = await login();
    let r = await api('POST', '/api/admin/products', { cookie, body: { name: '', cat: '', flavors: [], sizes: [] } });
    assert.equal(r.status, 422);
    const body = { name: 'Test Bar Box', cat: 'Bars', flavors: ['Choc'], goals: ['energy'], sizes: [{ n: 'Box', p: 3000, s: 10, stock: null }], tag: 'New' };
    r = await api('POST', '/api/admin/products', { cookie, body });
    assert.equal(r.status, 201);
    assert.equal(r.json.slug, 'test-bar-box');
    const dup = await api('POST', '/api/admin/products', { cookie, body });
    assert.equal(dup.json.slug, 'test-bar-box-2');
    assert.ok((await api('GET', '/api/store')).json.products.some((x) => x.id === 'test-bar-box'));
    await api('PUT', `/api/admin/products/${r.json._id}`, { cookie, body: { ...r.json, active: false } });
    assert.ok(!(await api('GET', '/api/store')).json.products.some((x) => x.id === 'test-bar-box'));
    assert.equal((await order([{ id: 'test-bar-box', size: 'Box', flavor: 'Choc', qty: 1 }])).status, 409);
    assert.equal((await api('DELETE', `/api/admin/products/${r.json._id}`, { cookie })).status, 200);
    assert.equal((await api('DELETE', '/api/admin/products/not-an-id', { cookie })).status, 404);
  });

  await t.test('settings changes the delivery fee on new orders', async () => {
    const cookie = await login();
    let r = await api('PUT', '/api/admin/settings', { cookie, body: { shopName: 'X', whatsapp: '0300', freeOver: 1, deliveryFee: 1 } });
    assert.equal(r.status, 422);
    r = await api('PUT', '/api/admin/settings', { cookie, body: { shopName: 'Nutrix Prime Nutrition', whatsapp: '923486206695', freeOver: 10000, deliveryFee: 500 } });
    assert.equal(r.status, 200);
    const o = await order([{ id: 'shaker', size: '700 ml', flavor: 'Black / Red', qty: 1 }]);
    assert.equal(o.json.deliveryFee, 500);
    await api('PUT', '/api/admin/settings', { cookie, body: { shopName: 'Nutrix Prime Nutrition', whatsapp: '923486206695', freeOver: 6000, deliveryFee: 300 } });
  });

  await t.test('storefront and admin pages are served', async () => {
    for (const p of ['/', '/assets/store.js', '/assets/store.css', '/admin/']) {
      const res = await fetch(base + p);
      assert.equal(res.status, 200, p);
    }
    assert.equal((await fetch(base + '/api/nope')).status, 404);
  });
});
