'use strict';
// Pure helpers: validation, pricing and order rules. No database access here.
const crypto = require('crypto');

class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const STATUSES = ['new', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'returned'];
const TRANSITIONS = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['delivered', 'returned'],
  delivered: ['returned'],
  cancelled: [],
  returned: []
};
const RESTOCK_STATUSES = ['cancelled', 'returned'];
const PAYMENTS = ['Cash on delivery', 'Bank transfer', 'JazzCash / Easypaisa'];
const GOAL_IDS = ['muscle', 'lean', 'energy', 'recover'];
const KINDS = ['tub', 'box', 'jar', 'shaker'];
const MAX_QTY = 20;
const DEFAULT_SETTINGS = { shopName: 'Nutrix Prime Nutrition', whatsapp: '923486206695', freeOver: 6000, deliveryFee: 300 };

function clean(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function isInt(n, min, max) {
  return Number.isInteger(n) && n >= min && n <= max;
}

// Accepts 03XXXXXXXXX, +923XXXXXXXXX, 923XXXXXXXXX, 00923XXXXXXXXX. Returns 03XXXXXXXXX or null.
function normalizePhone(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.replace(/[\s\-().]/g, '');
  if (/^03\d{9}$/.test(s)) return s;
  if (/^\+?923\d{9}$/.test(s)) return '0' + s.replace('+', '').slice(2);
  if (/^00923\d{9}$/.test(s)) return '0' + s.slice(4);
  return null;
}

function validateCustomer(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const value = {
    name: clean(c.name, 80),
    phone: normalizePhone(typeof c.phone === 'string' ? c.phone : ''),
    city: clean(c.city, 40),
    address: clean(c.address, 250),
    note: clean(c.note, 200)
  };
  const errors = {};
  if (value.name.length < 3) errors.name = 'Enter your full name.';
  if (!value.phone) errors.phone = 'Enter a valid mobile number, like 03XX XXXXXXX.';
  if (value.city.length < 2) errors.city = 'Enter your city.';
  if (value.address.length < 10) errors.address = 'Enter your full delivery address.';
  return { errors, value };
}

// items: [{ id (product slug), size (label), flavor, qty }]
// Prices always come from the database, never from the client.
function buildLines(items, productsBySlug) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 30) {
    throw new ApiError(422, 'invalid_cart', 'Your cart is empty or too large.');
  }
  const merged = new Map();
  for (const it of items) {
    if (!it || typeof it !== 'object') throw new ApiError(422, 'invalid_cart', 'Invalid cart item.');
    const p = productsBySlug.get(String(it.id));
    if (!p) throw new ApiError(409, 'unavailable', 'One of the products in your cart is no longer available.');
    const size = p.sizes.find((s) => s.n === it.size);
    if (!size) throw new ApiError(409, 'unavailable', `${p.name} is no longer available in that size.`);
    let flavor = typeof it.flavor === 'string' ? it.flavor : '';
    if (!p.flavors.includes(flavor)) {
      if (p.flavors.length === 1 && !flavor) flavor = p.flavors[0];
      else throw new ApiError(409, 'unavailable', `${p.name} is no longer available in that flavour.`);
    }
    const qty = Number(it.qty);
    if (!isInt(qty, 1, MAX_QTY)) throw new ApiError(422, 'invalid_cart', `Quantity must be between 1 and ${MAX_QTY}.`);
    const key = `${p.slug}|${size.sid}|${flavor}`;
    const prev = merged.get(key);
    const total = (prev ? prev.qty : 0) + qty;
    if (total > MAX_QTY) throw new ApiError(422, 'invalid_cart', `You can order up to ${MAX_QTY} of one item.`);
    merged.set(key, {
      productId: String(p._id),
      slug: p.slug,
      name: p.name,
      size: size.n,
      sid: size.sid,
      sku: `${p._id}:${size.sid}`,
      flavor,
      qty: total,
      price: size.p
    });
  }
  return [...merged.values()];
}

function computeTotals(lines, settings) {
  const subtotal = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const deliveryFee = subtotal === 0 || subtotal >= settings.freeOver ? 0 : settings.deliveryFee;
  return { subtotal, deliveryFee, total: subtotal + deliveryFee };
}

function canTransition(from, to) {
  return (TRANSITIONS[from] || []).includes(to);
}

// Order numbers use Pakistan time for the date part and a random suffix that is hard to guess.
const NO_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function makeOrderNo(now = new Date()) {
  const pkt = new Date(now.getTime() + 5 * 3600 * 1000);
  const d = pkt.toISOString().slice(2, 10).replace(/-/g, '');
  let s = '';
  for (let i = 0; i < 5; i++) s += NO_ALPHABET[crypto.randomInt(NO_ALPHABET.length)];
  return `NP-${d}-${s}`;
}

function slugify(name) {
  return (
    String(name)
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50) || 'product'
  );
}

function newSid() {
  return crypto.randomBytes(4).toString('hex');
}

function deriveLabel(name) {
  const w = String(name).toUpperCase().split(/\s+/).filter(Boolean);
  const a = (w[0] || 'NUTRIX').slice(0, 10);
  const b = (w.slice(1).join(' ') || w[0] || 'PRIME').slice(0, 10);
  return [a, b];
}

// Validates a product coming from the admin panel.
// Returns { errors, value, stock } where stock maps size id -> number | null.
function cleanProduct(body) {
  const b = body && typeof body === 'object' ? body : {};
  const errors = {};
  const name = clean(b.name, 80);
  if (name.length < 2) errors.name = 'Enter a product name.';
  const cat = clean(b.cat, 30);
  if (cat.length < 2) errors.cat = 'Enter a category.';

  const lbl = Array.isArray(b.label) ? b.label.map((x) => clean(x, 12).toUpperCase()).filter(Boolean) : [];
  const label = lbl.length === 2 ? lbl : deriveLabel(name);

  const accent = typeof b.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.accent) ? b.accent : '#c8102e';
  const kind = KINDS.includes(b.kind) ? b.kind : 'tub';
  const goals = (Array.isArray(b.goals) ? b.goals : []).filter((g) => GOAL_IDS.includes(g));

  const flavors = (Array.isArray(b.flavors) ? b.flavors : []).map((x) => clean(x, 30)).filter(Boolean).slice(0, 12);
  if (!flavors.length) errors.flavors = 'Add at least one flavour (use "Unflavoured" if there is none).';

  const facts = (Array.isArray(b.facts) ? b.facts : []).map((x) => clean(x, 120)).filter(Boolean).slice(0, 6);

  const sizes = [];
  const stock = {};
  const rawSizes = Array.isArray(b.sizes) ? b.sizes.slice(0, 6) : [];
  const seen = new Set();
  rawSizes.forEach((s, i) => {
    const n = clean(s && s.n, 24);
    const p = Number(s && s.p);
    const sv = s && s.s !== undefined && s.s !== null && s.s !== '' ? Number(s.s) : 0;
    if (!n) errors['sizes.' + i] = 'Each size needs a name.';
    else if (seen.has(n.toLowerCase())) errors['sizes.' + i] = 'Size names must be different.';
    else if (!isInt(p, 1, 1000000)) errors['sizes.' + i] = 'Enter a price in rupees.';
    else if (!isInt(sv, 0, 10000)) errors['sizes.' + i] = 'Servings must be a whole number.';
    else {
      seen.add(n.toLowerCase());
      const sid = typeof s.sid === 'string' && /^[a-f0-9]{8}$/.test(s.sid) ? s.sid : newSid();
      sizes.push({ sid, n, p, s: sv });
      if (s.stock === null || s.stock === '' || s.stock === undefined) stock[sid] = null;
      else if (isInt(Number(s.stock), 0, 100000)) stock[sid] = Number(s.stock);
      else errors['sizes.' + i] = 'Stock must be a whole number, or empty for untracked.';
    }
  });
  if (!sizes.length && !Object.keys(errors).some((k) => k.startsWith('sizes'))) errors.sizes = 'Add at least one size with a price.';

  let photo = clean(b.photo, 300);
  if (photo && !(photo.startsWith('/') || photo.startsWith('https://'))) errors.photo = 'Photo must be a path like /img/whey.jpg or an https link.';
  if (photo.startsWith('//')) errors.photo = 'Photo must be a path like /img/whey.jpg or an https link.';

  const sort = Number.isFinite(Number(b.sort)) ? Math.max(-1000, Math.min(1000, Math.trunc(Number(b.sort)))) : 0;

  const value = {
    cat, name, label, accent, kind, goals, flavors, facts, sizes, photo, sort,
    tag: clean(b.tag, 16),
    hot: !!b.hot,
    unit: clean(b.unit, 12),
    sub: clean(b.sub, 160),
    active: b.active === undefined ? true : !!b.active
  };
  return { errors, value, stock };
}

function cleanSettings(body) {
  const b = body && typeof body === 'object' ? body : {};
  const errors = {};
  const freeOver = Number(b.freeOver);
  const deliveryFee = Number(b.deliveryFee);
  const whatsapp = String(b.whatsapp || '').replace(/\D/g, '');
  if (!isInt(freeOver, 0, 10000000)) errors.freeOver = 'Enter an amount in rupees.';
  if (!isInt(deliveryFee, 0, 100000)) errors.deliveryFee = 'Enter an amount in rupees.';
  if (!/^923\d{9}$/.test(whatsapp)) errors.whatsapp = 'Use the format 923XXXXXXXXX (country code, no plus or zero).';
  const shopName = clean(b.shopName, 60) || DEFAULT_SETTINGS.shopName;
  return { errors, value: { shopName, whatsapp, freeOver, deliveryFee } };
}

module.exports = {
  ApiError, STATUSES, TRANSITIONS, RESTOCK_STATUSES, PAYMENTS, GOAL_IDS, KINDS, MAX_QTY, DEFAULT_SETTINGS,
  clean, normalizePhone, validateCustomer, buildLines, computeTotals, canTransition, makeOrderNo,
  slugify, newSid, cleanProduct, cleanSettings
};
