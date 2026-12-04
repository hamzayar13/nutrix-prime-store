'use strict';
const mongoose = require('mongoose');
const { Schema } = mongoose;

const sizeSchema = new Schema(
  {
    sid: { type: String, required: true }, // stable id, used for stock records
    n: { type: String, required: true }, // label, e.g. "2 lb"
    p: { type: Number, required: true }, // price in PKR
    s: { type: Number, default: 0 } // servings (or bars/tablets) in this size
  },
  { _id: false }
);

const productSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true },
    cat: { type: String, required: true },
    name: { type: String, required: true },
    label: { type: [String], default: [] },
    tag: { type: String, default: '' },
    hot: { type: Boolean, default: false },
    accent: { type: String, default: '#c8102e' },
    kind: { type: String, default: 'tub' },
    unit: { type: String, default: '' },
    goals: { type: [String], default: [] },
    sub: { type: String, default: '' },
    flavors: { type: [String], default: [] },
    sizes: { type: [sizeSchema], default: [] },
    facts: { type: [String], default: [] },
    photo: { type: String, default: '' },
    active: { type: Boolean, default: true },
    sort: { type: Number, default: 0 }
  },
  { timestamps: true }
);

const lineSchema = new Schema(
  {
    productId: String,
    slug: String,
    name: String,
    size: String,
    sid: String,
    sku: String,
    flavor: String,
    qty: Number,
    price: Number // unit price at the time of the order
  },
  { _id: false }
);

const orderSchema = new Schema(
  {
    orderNo: { type: String, required: true, unique: true },
    items: { type: [lineSchema], default: [] },
    subtotal: Number,
    deliveryFee: Number,
    total: Number,
    payment: String,
    paid: { type: Boolean, default: false },
    status: { type: String, default: 'new', index: true },
    courier: { type: String, default: '' },
    trackingNo: { type: String, default: '' },
    adminNote: { type: String, default: '' },
    restocked: { type: Boolean, default: false },
    customer: {
      name: String,
      phone: String, // normalised 03XXXXXXXXX
      city: String,
      address: String,
      note: { type: String, default: '' }
    },
    history: {
      type: [new Schema({ status: String, at: Date, note: { type: String, default: '' } }, { _id: false })],
      default: []
    }
  },
  { timestamps: true }
);
orderSchema.index({ createdAt: -1 });

const settingSchema = new Schema({ key: { type: String, required: true, unique: true }, value: Schema.Types.Mixed });

// One record per product size that has a stock count. Kept separate so the
// count can be decremented atomically.
const stockSchema = new Schema({
  sku: { type: String, required: true, unique: true }, // `${productId}:${sid}`
  tracked: { type: Boolean, default: true },
  qty: { type: Number, default: 0 }
});

function build(conn = mongoose) {
  return {
    Product: conn.models.Product || conn.model('Product', productSchema),
    Order: conn.models.Order || conn.model('Order', orderSchema),
    Setting: conn.models.Setting || conn.model('Setting', settingSchema),
    Stock: conn.models.Stock || conn.model('Stock', stockSchema)
  };
}

module.exports = { build };
