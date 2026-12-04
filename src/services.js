'use strict';
const L = require('./logic');
const { ApiError } = L;

function makeServices(models) {
  const { Product, Order, Setting, Stock } = models;

  async function getSettings() {
    const doc = await Setting.findOne({ key: 'store' }).lean();
    return { ...L.DEFAULT_SETTINGS, ...((doc && doc.value) || {}) };
  }

  async function saveSettings(value) {
    await Setting.updateOne({ key: 'store' }, { $set: { value } }, { upsert: true });
    return getSettings();
  }

  async function stockMap() {
    const rows = await Stock.find({}).lean();
    const m = new Map();
    rows.forEach((r) => m.set(r.sku, r));
    return m;
  }

  // Shape the storefront expects. Never exposes stock counts, only sold-out flags.
  function toPublic(p, stocks) {
    return {
      id: p.slug,
      cat: p.cat,
      name: p.name,
      label: p.label,
      tag: p.tag || '',
      hot: !!p.hot,
      accent: p.accent,
      kind: p.kind,
      unit: p.unit || '',
      goals: p.goals,
      sub: p.sub,
      flavors: p.flavors,
      sizes: p.sizes.map((s) => {
        const st = stocks.get(`${p._id}:${s.sid}`);
        return { n: s.n, p: s.p, s: s.s || 0, soldOut: !!(st && st.tracked && st.qty <= 0) };
      }),
      facts: p.facts,
      photo: p.photo || ''
    };
  }

  async function listPublic() {
    const [products, stocks] = await Promise.all([
      Product.find({ active: true }).sort({ sort: 1, createdAt: 1 }).lean(),
      stockMap()
    ]);
    return products.map((p) => toPublic(p, stocks));
  }

  async function releaseStock(lines) {
    for (const l of lines) {
      await Stock.updateOne({ sku: l.sku, tracked: true }, { $inc: { qty: l.qty } });
    }
  }

  // One conditional update per line: "take qty if at least qty is left". MongoDB applies a single-document
  // update atomically, so two shoppers can never both take the last unit and stock never goes below zero.
  async function reserveStock(lines) {
    const done = [];
    for (const l of lines) {
      const took = await Stock.findOneAndUpdate(
        { sku: l.sku, tracked: true, qty: { $gte: l.qty } },
        { $inc: { qty: -l.qty } },
        { returnDocument: 'after' }
      ).lean();
      if (took) {
        done.push(l);
        continue;
      }
      const tracked = await Stock.exists({ sku: l.sku, tracked: true });
      if (!tracked) continue; // this size is not stock-tracked
      await releaseStock(done); // put back what earlier lines already took
      throw new ApiError(409, 'sold_out', `${l.name} (${l.size}) is sold out, or has fewer than ${l.qty} left.`);
    }
    return done;
  }

  async function placeOrder({ items, customer, payment }) {
    if (!L.PAYMENTS.includes(payment)) throw new ApiError(422, 'invalid_payment', 'Choose a payment method.');
    const { errors, value: cust } = L.validateCustomer(customer);
    if (Object.keys(errors).length) throw new ApiError(422, 'invalid_customer', 'Please check your details.', errors);

    const slugs = [...new Set((Array.isArray(items) ? items : []).map((i) => String(i && i.id)))];
    const products = await Product.find({ slug: { $in: slugs }, active: true }).lean();
    const lines = L.buildLines(items, new Map(products.map((p) => [p.slug, p])));
    const settings = await getSettings();
    const totals = L.computeTotals(lines, settings);

    const reserved = await reserveStock(lines);
    try {
      for (let attempt = 0; attempt < 6; attempt++) {
        try {
          const order = await Order.create({
            orderNo: L.makeOrderNo(),
            items: lines,
            ...totals,
            payment,
            customer: cust,
            history: [{ status: 'new', at: new Date(), note: 'Order placed' }]
          });
          return order.toObject();
        } catch (e) {
          if (e && e.code === 11000 && attempt < 5) continue; // order number collision, try another
          throw e;
        }
      }
    } catch (e) {
      await releaseStock(reserved);
      throw e;
    }
  }

  function publicOrderView(o) {
    const flow = ['new', 'confirmed', 'packed', 'shipped', 'delivered'];
    return {
      orderNo: o.orderNo,
      status: o.status,
      flow,
      payment: o.payment,
      paid: !!o.paid,
      total: o.total,
      courier: o.courier || '',
      trackingNo: o.trackingNo || '',
      placedAt: o.createdAt,
      history: (o.history || []).map((h) => ({ status: h.status, at: h.at }))
    };
  }

  return { getSettings, saveSettings, stockMap, toPublic, listPublic, reserveStock, releaseStock, placeOrder, publicOrderView };
}

module.exports = { makeServices };
