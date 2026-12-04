'use strict';
// Loads the starter catalogue. Prices, sizes and servings are placeholders: replace them from the admin panel.
// Usage: npm run seed          (adds products that are missing)
//        npm run seed -- --reset   (wipes products and stock first)
const mongoose = require('mongoose');
const { build } = require('./models');
const { newSid, DEFAULT_SETTINGS } = require('./logic');

const SEED = [
  { slug: 'whey', cat: 'Protein', name: 'Prime Whey Protein', label: ['PRIME', 'WHEY'], tag: 'Bestseller', accent: '#c8102e', goals: ['muscle', 'recover'],
    sub: 'Everyday whey concentrate for recovery and muscle gain.', flavors: ['Chocolate', 'Vanilla', 'Cookies & Cream', 'Strawberry'],
    sizes: [{ n: '2 lb', p: 7800, s: 30 }, { n: '5 lb', p: 16500, s: 74 }], facts: ['Mixes smoothly in water or milk', 'Full nutrition panel is on the pack'] },
  { slug: 'isolate', cat: 'Protein', name: 'Prime Whey Isolate', label: ['PRIME', 'ISOLATE'], accent: '#aab3bd', goals: ['muscle', 'lean'],
    sub: 'Higher-protein isolate for lean, low-carb days.', flavors: ['Chocolate', 'Vanilla'],
    sizes: [{ n: '2 lb', p: 11500, s: 30 }, { n: '5 lb', p: 24000, s: 74 }], facts: ['Lighter on the stomach for many people', 'Full nutrition panel is on the pack'] },
  { slug: 'gainer', cat: 'Gainers', name: 'Prime Mass Gainer', label: ['PRIME', 'MASS'], accent: '#d98a1f', goals: ['muscle'],
    sub: 'High-calorie shake for hard gainers.', flavors: ['Chocolate', 'Banana'],
    sizes: [{ n: '6 lb', p: 9800, s: 18 }, { n: '12 lb', p: 17500, s: 36 }], facts: ['Built for a calorie surplus', 'Full nutrition panel is on the pack'] },
  { slug: 'creatine', cat: 'Creatine', name: 'Creatine Monohydrate', label: ['CREATINE', 'MONO'], tag: 'Top pick', hot: true, accent: '#6f9ac4', goals: ['muscle', 'energy'],
    sub: 'Plain micronised creatine, one ingredient.', flavors: ['Unflavoured'],
    sizes: [{ n: '100 g', p: 2200, s: 20 }, { n: '300 g', p: 4900, s: 60 }, { n: '500 g', p: 7500, s: 100 }], facts: ['Unflavoured, mixes into any drink', 'Take daily and drink enough water'] },
  { slug: 'pre', cat: 'Pre and intra', name: 'Prime Pre-Workout', label: ['PRIME', 'PRE'], accent: '#e8590c', goals: ['energy'],
    sub: 'Caffeinated pre-workout for gym sessions.', flavors: ['Fruit Punch', 'Blue Raspberry'],
    sizes: [{ n: '30 servings', p: 4600, s: 30 }], facts: ['Contains caffeine. Do not take late in the evening', 'Not for anyone under 18'] },
  { slug: 'bcaa', cat: 'Pre and intra', name: 'BCAA 2:1:1', label: ['BCAA', '2:1:1'], accent: '#2f9e8f', goals: ['recover', 'lean'],
    sub: 'Amino drink to sip through training.', flavors: ['Watermelon', 'Lemon Lime'],
    sizes: [{ n: '30 servings', p: 3800, s: 30 }], facts: ['Light and fruity, easy to sip', 'Full nutrition panel is on the pack'] },
  { slug: 'glut', cat: 'Pre and intra', name: 'L-Glutamine', label: ['L-GLUT', 'AMINE'], accent: '#8b7ec8', goals: ['recover'],
    sub: 'Unflavoured glutamine powder for recovery.', flavors: ['Unflavoured'],
    sizes: [{ n: '300 g', p: 4100, s: 60 }], facts: ['Unflavoured, mixes into any drink', 'Full nutrition panel is on the pack'] },
  { slug: 'bars', cat: 'Bars', name: 'Prime Protein Bars', label: ['PRIME', 'BARS'], tag: 'New', hot: true, accent: '#a8683c', kind: 'box', unit: 'bar', goals: ['energy'],
    sub: 'Box of 12 high-protein bars for on the go.', flavors: ['Peanut Butter Choc', 'Almond Crunch'],
    sizes: [{ n: 'Box of 12', p: 4200, s: 12 }], facts: ['Easy to carry in a gym bag', 'Full nutrition panel is on the pack'] },
  { slug: 'multi', cat: 'Vitamins', name: 'Daily Multivitamin', label: ['DAILY', 'MULTI'], accent: '#6a9a3a', kind: 'jar', unit: 'tablet', goals: ['recover'],
    sub: 'Once-a-day multivitamin tablets.', flavors: ['Tablets'],
    sizes: [{ n: '60 tablets', p: 2400, s: 60 }], facts: ['Not a replacement for a varied diet', 'Dosage is on the pack'] },
  { slug: 'shaker', cat: 'Accessories', name: 'Prime Shaker', label: ['PRIME', 'SHAKER'], accent: '#c8102e', kind: 'shaker', goals: [],
    sub: '700 ml shaker bottle with mixing ball.', flavors: ['Black / Red'],
    sizes: [{ n: '700 ml', p: 650, s: 0 }], facts: ['Leak-resistant screw lid', 'Hand wash recommended'] }
];

async function seed(models, { reset = false } = {}) {
  const { Product, Stock, Setting } = models;
  if (reset) {
    await Product.deleteMany({});
    await Stock.deleteMany({});
  }
  let added = 0;
  for (let i = 0; i < SEED.length; i++) {
    const p = SEED[i];
    if (await Product.exists({ slug: p.slug })) continue;
    await Product.create({ ...p, sort: i, sizes: p.sizes.map((s) => ({ ...s, sid: newSid() })) });
    added++;
  }
  if (!(await Setting.exists({ key: 'store' }))) await Setting.create({ key: 'store', value: DEFAULT_SETTINGS });
  return added;
}

module.exports = { seed, SEED };

if (require.main === module) {
  (async () => {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGODB_URI is not set. Copy .env.example to .env and fill it in.');
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    const models = build(mongoose);
    await Promise.all(Object.values(models).map((m) => m.init()));
    const added = await seed(models, { reset: process.argv.includes('--reset') });
    console.log(`Seed finished. ${added} product(s) added.`);
    await mongoose.disconnect();
  })().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
