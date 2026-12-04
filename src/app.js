'use strict';
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const L = require('./logic');
const { ApiError } = L;
const { makeServices } = require('./services');
const { makeAuth } = require('./auth');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PAGE_SIZE = 30;

function createApp({ config, models }) {
  const { Product, Order, Stock } = models;
  const svc = makeServices(models);
  const auth = makeAuth(config);
  const app = express();

  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ['https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'https:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: config.isProd ? [] : null
        }
      }
    })
  );
  app.use(express.json({ limit: '20kb' }));
  app.use(cookieParser());

  const limiter = (windowMs, limit, message) =>
    rateLimit({
      windowMs,
      limit,
      standardHeaders: true,
      legacyHeaders: false,
      skip: () => config.disableRateLimit,
      handler: (req, res) => res.status(429).json({ error: 'rate_limited', message })
    });
  const orderLimit = limiter(60 * 60 * 1000, 12, 'Too many orders from this connection. Please try again later or message us on WhatsApp.');
  const trackLimit = limiter(15 * 60 * 1000, 40, 'Too many lookups. Please wait a few minutes.');
  const loginLimit = limiter(15 * 60 * 1000, 8, 'Too many login attempts. Please wait 15 minutes.');
  const apiLimit = limiter(60 * 1000, 240, 'Too many requests. Please slow down.');

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Robots-Tag', 'noindex');
    next();
  });
  app.use('/api', apiLimit);

  app.get('/api/health', (req, res) => res.json({ ok: true, db: mongoose.connection.readyState === 1 }));

  /* ---------- Public ---------- */

  app.get('/api/store', wrap(async (req, res) => {
    const [products, settings] = await Promise.all([svc.listPublic(), svc.getSettings()]);
    res.json({
      settings: { shopName: settings.shopName, whatsapp: settings.whatsapp, freeOver: settings.freeOver, deliveryFee: settings.deliveryFee },
      products
    });
  }));

  app.post('/api/orders', orderLimit, wrap(async (req, res) => {
    const b = req.body || {};
    if (b.website) throw new ApiError(400, 'rejected', 'Request rejected.'); // honeypot field, humans leave it empty
    const order = await svc.placeOrder({ items: b.items, customer: b.customer, payment: b.payment });
    res.status(201).json({
      orderNo: order.orderNo,
      subtotal: order.subtotal,
      deliveryFee: order.deliveryFee,
      total: order.total,
      payment: order.payment,
      status: order.status
    });
  }));

  app.get('/api/orders/track', trackLimit, wrap(async (req, res) => {
    const orderNo = String(req.query.orderNo || '').toUpperCase().replace(/\s+/g, '').slice(0, 30);
    const phone = L.normalizePhone(String(req.query.phone || ''));
    const notFound = new ApiError(404, 'not_found', 'No order found for that order number and phone number.');
    if (!orderNo || !phone) throw notFound;
    const o = await Order.findOne({ orderNo }).lean();
    if (!o || o.customer.phone !== phone) throw notFound; // same answer for both, so order numbers cannot be probed
    res.json(svc.publicOrderView(o));
  }));

  /* ---------- Admin ---------- */

  app.post('/api/admin/login', loginLimit, wrap(async (req, res) => {
    const token = auth.login(req.body && req.body.password);
    res.cookie(auth.COOKIE, token, auth.cookieOptions());
    res.json({ ok: true });
  }));

  app.post('/api/admin/logout', (req, res) => {
    res.clearCookie(auth.COOKIE, { ...auth.cookieOptions(), maxAge: undefined });
    res.json({ ok: true });
  });

  const admin = express.Router();
  admin.use(auth.requireAdmin);

  admin.get('/me', (req, res) => res.json({ ok: true }));

  admin.get('/orders', wrap(async (req, res) => {
    const filter = {};
    const status = String(req.query.status || '');
    if (L.STATUSES.includes(status)) filter.status = status;
    const q = String(req.query.q || '').trim().slice(0, 40);
    if (q) {
      const re = new RegExp(escapeRe(q), 'i');
      filter.$or = [{ orderNo: re }, { 'customer.phone': re }, { 'customer.name': re }, { 'customer.city': re }];
    }
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const [orders, total, ...counts] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
      Order.countDocuments(filter),
      ...L.STATUSES.map((s) => Order.countDocuments({ status: s }))
    ]);
    const countMap = {};
    L.STATUSES.forEach((s, i) => (countMap[s] = counts[i]));
    res.json({ orders, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), counts: countMap, statuses: L.STATUSES, transitions: L.TRANSITIONS });
  }));

  admin.patch('/orders/:id', wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(404, 'not_found', 'Order not found.');
    const o = await Order.findById(req.params.id).lean();
    if (!o) throw new ApiError(404, 'not_found', 'Order not found.');
    const b = req.body || {};
    const set = {};
    const update = {};
    let newStatus = null;

    if (b.status !== undefined && b.status !== o.status) {
      if (!L.canTransition(o.status, b.status)) {
        throw new ApiError(422, 'bad_transition', `An order that is "${o.status}" cannot be changed to "${b.status}".`);
      }
      newStatus = b.status;
      set.status = newStatus;
      update.$push = { history: { status: newStatus, at: new Date(), note: L.clean(b.historyNote, 120) } };
    }
    if (b.paid !== undefined) set.paid = !!b.paid;
    if (b.courier !== undefined) set.courier = L.clean(b.courier, 40);
    if (b.trackingNo !== undefined) set.trackingNo = L.clean(b.trackingNo, 60);
    if (b.adminNote !== undefined) set.adminNote = L.clean(b.adminNote, 300);
    if (!Object.keys(set).length) return res.json(o);
    update.$set = set;

    // The status in the filter stops two admins (or two taps) from applying the same change twice.
    const updated = await Order.findOneAndUpdate({ _id: o._id, status: o.status }, update, { returnDocument: 'after' }).lean();
    if (!updated) throw new ApiError(409, 'conflict', 'This order was just changed. Reload and try again.');

    if (newStatus && L.RESTOCK_STATUSES.includes(newStatus)) {
      const claim = await Order.updateOne({ _id: o._id, restocked: false }, { $set: { restocked: true } });
      if (claim.modifiedCount === 1) await svc.releaseStock(o.items);
    }
    res.json(await Order.findById(o._id).lean());
  }));

  async function writeStock(productId, stock) {
    for (const [sid, qty] of Object.entries(stock)) {
      await Stock.updateOne(
        { sku: `${productId}:${sid}` },
        { $set: { tracked: qty !== null, qty: qty === null ? 0 : qty } },
        { upsert: true }
      );
    }
  }

  async function uniqueSlug(name) {
    const base = L.slugify(name);
    let slug = base;
    for (let i = 2; await Product.exists({ slug }); i++) slug = `${base}-${i}`;
    return slug;
  }

  function adminProduct(p, stocks) {
    return {
      ...p,
      sizes: p.sizes.map((s) => {
        const st = stocks.get(`${p._id}:${s.sid}`);
        return { ...s, stock: st && st.tracked ? st.qty : null };
      })
    };
  }

  admin.get('/products', wrap(async (req, res) => {
    const [products, stocks] = await Promise.all([Product.find({}).sort({ sort: 1, createdAt: 1 }).lean(), svc.stockMap()]);
    res.json({ products: products.map((p) => adminProduct(p, stocks)), goals: L.GOAL_IDS, kinds: L.KINDS });
  }));

  admin.post('/products', wrap(async (req, res) => {
    const { errors, value, stock } = L.cleanProduct(req.body);
    if (Object.keys(errors).length) throw new ApiError(422, 'invalid_product', 'Please check the highlighted fields.', errors);
    const p = await Product.create({ ...value, slug: await uniqueSlug(value.name) });
    await writeStock(p._id, stock);
    res.status(201).json(adminProduct(p.toObject(), await svc.stockMap()));
  }));

  admin.put('/products/:id', wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(404, 'not_found', 'Product not found.');
    const existing = await Product.findById(req.params.id).lean();
    if (!existing) throw new ApiError(404, 'not_found', 'Product not found.');
    const { errors, value, stock } = L.cleanProduct(req.body);
    if (Object.keys(errors).length) throw new ApiError(422, 'invalid_product', 'Please check the highlighted fields.', errors);
    const keep = new Set(value.sizes.map((s) => s.sid));
    const removed = existing.sizes.filter((s) => !keep.has(s.sid)).map((s) => `${existing._id}:${s.sid}`);
    const p = await Product.findByIdAndUpdate(existing._id, { $set: value }, { returnDocument: 'after' }).lean();
    if (removed.length) await Stock.deleteMany({ sku: { $in: removed } });
    await writeStock(existing._id, stock);
    res.json(adminProduct(p, await svc.stockMap()));
  }));

  admin.delete('/products/:id', wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(404, 'not_found', 'Product not found.');
    const p = await Product.findById(req.params.id).lean();
    if (!p) throw new ApiError(404, 'not_found', 'Product not found.');
    await Product.deleteOne({ _id: p._id });
    await Stock.deleteMany({ sku: { $in: p.sizes.map((s) => `${p._id}:${s.sid}`) } });
    res.json({ ok: true });
  }));

  admin.get('/settings', wrap(async (req, res) => res.json(await svc.getSettings())));

  admin.put('/settings', wrap(async (req, res) => {
    const { errors, value } = L.cleanSettings(req.body);
    if (Object.keys(errors).length) throw new ApiError(422, 'invalid_settings', 'Please check the highlighted fields.', errors);
    res.json(await svc.saveSettings(value));
  }));

  app.use('/api/admin', admin);
  app.use('/api', (req, res) => res.status(404).json({ error: 'not_found', message: 'Not found.' }));

  /* ---------- Static site ---------- */

  const pub = path.join(__dirname, '..', 'public');
  app.use('/admin', (req, res, next) => {
    res.set('X-Robots-Tag', 'noindex');
    next();
  });
  app.use(express.static(pub, { maxAge: config.isProd ? '1h' : 0, extensions: ['html'] }));

  /* ---------- Errors ---------- */

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof ApiError) {
      return res.status(err.status).json({ error: err.code, message: err.message, details: err.details });
    }
    if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json', message: 'Invalid request.' });
    if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'too_large', message: 'Request too large.' });
    if (err && err.name === 'ValidationError') return res.status(400).json({ error: 'invalid', message: 'Invalid data.' });
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'server_error', message: 'Something went wrong on our side. Please try again.' });
  });

  return app;
}

module.exports = { createApp };
