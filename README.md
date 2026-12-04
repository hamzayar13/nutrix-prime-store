# Nutrix Prime Nutrition

Online store for Nutrix Prime Nutrition (Lahore): protein, creatine and other supplements, delivered across Pakistan.

## What is here
- **Storefront** (`public/`): products, cart, checkout, order tracking. Works with the server; with no server it falls back to a built-in demo catalogue and WhatsApp ordering.
- **Admin panel** (`/admin`): orders (confirm, pack, ship, cancel, courier and tracking), products (prices, sizes, stock, photos), settings (WhatsApp number, delivery fee).
- **API** (`src/`): Node + Express + MongoDB. Prices and totals are always calculated on the server; stock is reserved atomically per order.
- Payments: cash on delivery, bank transfer, JazzCash / Easypaisa (manual confirmation). Card payments are not included yet.

## Run locally
```
npm install
cp .env.example .env     # then edit the values
npm run seed             # loads the placeholder products (use -- --reset to wipe first)
npm run dev
```
Shop: http://localhost:3000 · Admin: http://localhost:3000/admin

## Environment variables
| Name | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB connection string (Atlas free cluster works) |
| `ADMIN_PASSWORD` | Admin login, 10+ characters |
| `JWT_SECRET` | Random string, 32+ characters |
| `NODE_ENV` | `production` on the live site |
| `SITE_URL` | Public address of the shop |

In production the server refuses to start if any secret is missing or too short.

## Deploy (free tier)
1. Create a free cluster on MongoDB Atlas, add a database user, allow network access (0.0.0.0/0 for a start), copy the connection string.
2. Push this repo to GitHub, then on Render choose New > Blueprint and select it (`render.yaml` is included). Fill in `MONGODB_URI`, `ADMIN_PASSWORD`, `SITE_URL`.
3. Run `npm run seed` once against the live database (locally, with the live `MONGODB_URI` in `.env`), then replace the placeholder products from `/admin`.
4. Free Render services sleep when idle, so the first visit after a quiet spell is slow. A paid instance removes that.

## Tests
```
TEST_MONGODB_URI=mongodb://127.0.0.1:27017/nutrix_test npm test
```
The database name must end in `_test`; the tests wipe it. The concurrent-stock test skips itself on databases that are not atomic (it needs real MongoDB).

## Before going live
- Replace placeholder products, prices, servings and photos.
- The WhatsApp number in the footer and announcement bar of `public/index.html` is still typed in directly; orders use the one in Settings.
