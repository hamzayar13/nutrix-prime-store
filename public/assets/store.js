/* ===== Store settings: edit these ===== */
var STORE = { whatsapp: "923486206695", freeOver: 6000, deliveryFee: 300 };

/* ===== Goals ===== */
var GOALS = [
  { id: "muscle", name: "Build muscle", line: "Whey, gainers, creatine", pid: "whey" },
  { id: "lean", name: "Lean and cut", line: "Isolate and amino drinks", pid: "isolate" },
  { id: "energy", name: "Train harder", line: "Pre-workout and bars", pid: "pre" },
  { id: "recover", name: "Recover faster", line: "Aminos, glutamine, vitamins", pid: "bcaa" }
];

/* ===== Catalogue: edit names, prices, sizes. s = servings (or bars/tablets) in that size ===== */
var PRODUCTS = [
  { id: "whey", cat: "Protein", name: "Prime Whey Protein", label: ["PRIME", "WHEY"], tag: "Bestseller", accent: "#c8102e", goals: ["muscle", "recover"],
    sub: "Everyday whey concentrate for recovery and muscle gain.",
    flavors: ["Chocolate", "Vanilla", "Cookies & Cream", "Strawberry"],
    sizes: [{ n: "2 lb", p: 7800, s: 30 }, { n: "5 lb", p: 16500, s: 74 }],
    facts: ["Mixes smoothly in water or milk", "Full nutrition panel is on the pack"] },
  { id: "isolate", cat: "Protein", name: "Prime Whey Isolate", label: ["PRIME", "ISOLATE"], accent: "#aab3bd", goals: ["muscle", "lean"],
    sub: "Higher-protein isolate for lean, low-carb days.",
    flavors: ["Chocolate", "Vanilla"],
    sizes: [{ n: "2 lb", p: 11500, s: 30 }, { n: "5 lb", p: 24000, s: 74 }],
    facts: ["Lighter on the stomach for many people", "Full nutrition panel is on the pack"] },
  { id: "gainer", cat: "Gainers", name: "Prime Mass Gainer", label: ["PRIME", "MASS"], accent: "#d98a1f", goals: ["muscle"],
    sub: "High-calorie shake for hard gainers.",
    flavors: ["Chocolate", "Banana"],
    sizes: [{ n: "6 lb", p: 9800, s: 18 }, { n: "12 lb", p: 17500, s: 36 }],
    facts: ["Built for a calorie surplus", "Full nutrition panel is on the pack"] },
  { id: "creatine", cat: "Creatine", name: "Creatine Monohydrate", label: ["CREATINE", "MONO"], tag: "Top pick", hot: true, accent: "#6f9ac4", goals: ["muscle", "energy"],
    sub: "Plain micronised creatine, one ingredient.",
    flavors: ["Unflavoured"],
    sizes: [{ n: "100 g", p: 2200, s: 20 }, { n: "300 g", p: 4900, s: 60 }, { n: "500 g", p: 7500, s: 100 }],
    facts: ["Unflavoured, mixes into any drink", "Take daily and drink enough water"] },
  { id: "pre", cat: "Pre and intra", name: "Prime Pre-Workout", label: ["PRIME", "PRE"], accent: "#e8590c", goals: ["energy"],
    sub: "Caffeinated pre-workout for gym sessions.",
    flavors: ["Fruit Punch", "Blue Raspberry"],
    sizes: [{ n: "30 servings", p: 4600, s: 30 }],
    facts: ["Contains caffeine. Do not take late in the evening", "Not for anyone under 18"] },
  { id: "bcaa", cat: "Pre and intra", name: "BCAA 2:1:1", label: ["BCAA", "2:1:1"], accent: "#2f9e8f", goals: ["recover", "lean"],
    sub: "Amino drink to sip through training.",
    flavors: ["Watermelon", "Lemon Lime"],
    sizes: [{ n: "30 servings", p: 3800, s: 30 }],
    facts: ["Light and fruity, easy to sip", "Full nutrition panel is on the pack"] },
  { id: "glut", cat: "Pre and intra", name: "L-Glutamine", label: ["L-GLUT", "AMINE"], accent: "#8b7ec8", goals: ["recover"],
    sub: "Unflavoured glutamine powder for recovery.",
    flavors: ["Unflavoured"],
    sizes: [{ n: "300 g", p: 4100, s: 60 }],
    facts: ["Unflavoured, mixes into any drink", "Full nutrition panel is on the pack"] },
  { id: "bars", cat: "Bars", name: "Prime Protein Bars", label: ["PRIME", "BARS"], tag: "New", hot: true, accent: "#a8683c", kind: "box", unit: "bar", goals: ["energy"],
    sub: "Box of 12 high-protein bars for on the go.",
    flavors: ["Peanut Butter Choc", "Almond Crunch"],
    sizes: [{ n: "Box of 12", p: 4200, s: 12 }],
    facts: ["Easy to carry in a gym bag", "Full nutrition panel is on the pack"] },
  { id: "multi", cat: "Vitamins", name: "Daily Multivitamin", label: ["DAILY", "MULTI"], accent: "#6a9a3a", kind: "jar", unit: "tablet", goals: ["recover"],
    sub: "Once-a-day multivitamin tablets.",
    flavors: ["Tablets"],
    sizes: [{ n: "60 tablets", p: 2400, s: 60 }],
    facts: ["Not a replacement for a varied diet", "Dosage is on the pack"] },
  { id: "shaker", cat: "Accessories", name: "Prime Shaker", label: ["PRIME", "SHAKER"], accent: "#c8102e", kind: "shaker", goals: [],
    sub: "700 ml shaker bottle with mixing ball.",
    flavors: ["Black / Red"],
    sizes: [{ n: "700 ml", p: 650 }],
    facts: ["Leak-resistant screw lid", "Hand wash recommended"] }
];

/* ===== Helpers ===== */
var $ = function (s) { return document.querySelector(s); };
var fmt = function (n) { return "PKR " + Number(n).toLocaleString("en-PK"); };
var esc = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
var state = { cat: "All", goal: "", q: "", sort: "feat", cart: [], sel: null };
var DEMO = PRODUCTS.slice(); // built-in catalogue, used for hero art and when no server is reachable
var API = { live: false };
function demoFind(id) { for (var i = 0; i < DEMO.length; i++) if (DEMO[i].id === id) return DEMO[i]; return null; }
var UID = 0;

function save() { try { localStorage.setItem("np_cart2", JSON.stringify(state.cart)); } catch (e) {} }
function load() {
  try { var c = JSON.parse(localStorage.getItem("np_cart2") || "[]"); if (Array.isArray(c)) state.cart = c.filter(function (l) { var p = find(l.id); return p && l.qty > 0 && p.sizes.some(function (s) { return s.n === l.size; }); }); } catch (e) {}
}
function find(id) { for (var i = 0; i < PRODUCTS.length; i++) if (PRODUCTS[i].id === id) return PRODUCTS[i]; return null; }
function minPrice(p) { return Math.min.apply(null, p.sizes.map(function (s) { return s.p; })); }
function sizeOf(p, n) { return p.sizes.filter(function (x) { return x.n === n; })[0] || p.sizes[0]; }
function unitOf(p) { return p.unit || "serving"; }
function bestPer(p) {
  var z = p.sizes.slice().sort(function (a, b) { return a.p - b.p; })[0];
  return z.s ? Math.round(z.p / z.s) : 0;
}

/* ===== Brand mark and pack art (drawn in code until real photos exist) ===== */
var NP_N = "M6 44 L15 8 L25 8 L33 29 L38 8 L47 8 L38 44 L29 44 L21 23 L15 44 Z";
var NP_P = "M44 44 L53 8 L68 8 Q77 8 75.5 16.5 Q73.5 26 63 26 L55.5 26 L52.5 44 Z M60 15 L66 15 Q69.5 15 69 18.2 Q68.5 21.5 65 21.5 L58.5 21.5 Z";
function mark(w) {
  var u = "m" + (++UID);
  return '<svg class="mk" viewBox="0 0 80 48" aria-hidden="true"' + (w ? ' style="width:' + w + '"' : '') + '><defs><linearGradient id="' + u + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#8e949d"/></linearGradient></defs>' +
    '<path d="' + NP_N + '" fill="url(#' + u + ')"/><path d="' + NP_P + '" fill="url(#' + u + ')" fill-rule="evenodd"/>' +
    '<path d="M0 41 Q30 34 56 22 Q70 15 80 3 Q66 21 36 33 Q16 40 0 41 Z" fill="#e0213f"/></svg>';
}
function pack(p) {
  var u = "k" + (++UID), a = p.accent, kind = p.kind || "tub";
  var l1 = p.label[0], l2 = p.label[1], fs = l2.length > 8 ? 24 : l2.length > 6 ? 29 : 35;
  var net = p.sizes[0].n.toUpperCase();
  var d = '<defs>' +
    '<linearGradient id="' + u + 'b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#08090a"/><stop offset=".16" stop-color="#30343a"/><stop offset=".34" stop-color="#1b1d21"/><stop offset=".78" stop-color="#101113"/><stop offset="1" stop-color="#050506"/></linearGradient>' +
    '<linearGradient id="' + u + 'l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#15171a"/><stop offset=".2" stop-color="#3b4047"/><stop offset=".4" stop-color="#23262a"/><stop offset="1" stop-color="#0d0e10"/></linearGradient>' +
    '<radialGradient id="' + u + 's"><stop offset="0" stop-color="#000" stop-opacity=".34"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>';
  var out = '<svg viewBox="0 0 200 240" role="img" aria-label="' + esc(p.name) + '">' + d +
    '<ellipse cx="100" cy="228" rx="78" ry="9" fill="url(#' + u + 's)"/>';
  var body = "", lid = "";
  if (kind === "box") {
    body = '<rect x="28" y="44" width="144" height="180" rx="3" fill="url(#' + u + 'b)"/>';
    lid = '<rect x="28" y="44" width="144" height="14" fill="#262a2f"/><rect x="28" y="58" width="144" height="2" fill="#07080a"/>';
  } else if (kind === "shaker") {
    body = '<path d="M54 52 L146 52 L152 74 L152 214 Q152 226 140 226 L60 226 Q48 226 48 214 L48 74 Z" fill="url(#' + u + 'b)"/>';
    lid = '<rect x="64" y="16" width="72" height="26" rx="5" fill="' + a + '"/><rect x="58" y="40" width="84" height="14" rx="3" fill="url(#' + u + 'l)"/>';
  } else {
    body = '<path d="M34 58 L34 212 Q34 226 100 226 Q166 226 166 212 L166 58 Z" fill="url(#' + u + 'b)"/>';
    lid = '<rect x="36" y="22" width="128" height="36" rx="5" fill="url(#' + u + 'l)"/><ellipse cx="100" cy="22" rx="64" ry="6" fill="#3a3f46"/>';
    for (var i = 0; i < 14; i++) lid += '<rect x="' + (45 + i * 8.7) + '" y="27" width="1.3" height="26" fill="#fff" fill-opacity=".07"/>';
    lid += '<rect x="34" y="56" width="132" height="3" fill="#060607"/>';
  }
  var labelTxt;
  if (kind === "shaker") {
    labelTxt = '<g transform="translate(83 72) scale(.43)">' + markInner() + '</g>' +
      '<text x="100" y="124" text-anchor="middle" fill="#fff" font-family="Big Shoulders Display, Arial Narrow, sans-serif" font-weight="900" font-size="30">' + esc(l2) + '</text>' +
      '<rect x="48" y="156" width="104" height="9" fill="' + a + '"/><rect x="48" y="165" width="104" height="2" fill="#c9ced4"/>' +
      '<text x="100" y="204" text-anchor="middle" fill="#9aa1ab" font-family="IBM Plex Mono, monospace" font-size="8" letter-spacing="1.5">NET ' + esc(net) + '</text>';
  } else {
    labelTxt = '<g transform="translate(80 66) scale(.5)">' + markInner() + '</g>' +
      '<text x="100" y="100" text-anchor="middle" fill="#b9bec5" font-family="IBM Plex Mono, monospace" font-size="7.5" letter-spacing="3">NUTRIX PRIME</text>' +
      '<text x="100" y="119" text-anchor="middle" fill="#e6e8eb" font-family="Big Shoulders Display, Arial Narrow, sans-serif" font-weight="800" font-size="13" letter-spacing="4">' + esc(l1) + '</text>' +
      '<text x="100" y="' + (119 + fs - 2) + '" text-anchor="middle" fill="#fff" font-family="Big Shoulders Display, Arial Narrow, sans-serif" font-weight="900" font-size="' + fs + '">' + esc(l2) + '</text>' +
      '<polygon points="34,184 166,154 166,174 34,204" fill="' + a + '"/><polygon points="34,204 166,174 166,177 34,207" fill="#cfd3d8"/>' +
      '<text x="100" y="219" text-anchor="middle" fill="#9aa1ab" font-family="IBM Plex Mono, monospace" font-size="7.5" letter-spacing="1.2">NET ' + esc(net) + '</text>';
  }
  var sheen = kind === "shaker" ? '' : '<rect x="' + (kind === "box" ? 28 : 34) + '" y="60" width="' + (kind === "box" ? 144 : 132) + '" height="164" fill="#fff" fill-opacity=".03"/>';
  out += body + lid + sheen + labelTxt + '</svg>';
  if (kind === "jar") out = out.replace('viewBox="0 0 200 240"', 'viewBox="-14 -20 228 270"');
  return out;
}
function markInner() {
  return '<path d="' + NP_N + '" fill="#e9ebee"/><path d="' + NP_P + '" fill="#e9ebee" fill-rule="evenodd"/><path d="M0 41 Q30 34 56 22 Q70 15 80 3 Q66 21 36 33 Q16 40 0 41 Z" fill="#e0213f"/>';
}
function art(p) { return p.photo ? '<img src="' + esc(p.photo) + '" alt="' + esc(p.name) + '">' : pack(p); }

/* ===== Render: home ===== */
function renderHero() {
  $("#logoMk").innerHTML = mark();
  var hp = function (id, c) { return '<div class="p ' + c + '">' + pack(demoFind(id)) + '</div>'; };
  $("#stage").innerHTML = '<div class="ghost">' + mark("100%") + '</div>' + hp("creatine", "p1") + hp("whey", "p2") + hp("pre", "p3");
}
function renderStatic() {
  $("#gtiles").innerHTML = GOALS.map(function (g) {
    return '<button class="gt" data-goal="' + g.id + '"><h3>' + g.name + '</h3><p>' + g.line + '</p><span class="go">See products &rarr;</span><span class="tp">' + pack(find(g.pid) || demoFind(g.pid)) + '</span></button>';
  }).join("");
  $("#feeTxt").textContent = fmt(STORE.deliveryFee) + " per order. Free when your order is " + fmt(STORE.freeOver) + " or more.";
}
function goalName(id) { var g = GOALS.filter(function (x) { return x.id === id; })[0]; return g ? g.name : ""; }
function renderCats() {
  var cats = ["All"]; PRODUCTS.forEach(function (p) { if (cats.indexOf(p.cat) < 0) cats.push(p.cat); });
  $("#cats").innerHTML = cats.map(function (c) { return '<button class="chip" data-cat="' + esc(c) + '" aria-pressed="' + (state.cat === c) + '">' + esc(c) + '</button>'; }).join("");
}
function renderGrid() {
  var q = state.q.trim().toLowerCase();
  var list = PRODUCTS.filter(function (p) {
    return (state.cat === "All" || p.cat === state.cat) && (!state.goal || p.goals.indexOf(state.goal) >= 0) &&
      (!q || (p.name + " " + p.cat + " " + p.sub).toLowerCase().indexOf(q) >= 0);
  });
  if (state.sort === "lo") list.sort(function (a, b) { return minPrice(a) - minPrice(b); });
  if (state.sort === "hi") list.sort(function (a, b) { return minPrice(b) - minPrice(a); });
  $("#count").textContent = list.length + (list.length === 1 ? " product" : " products");
  var f = $("#flt");
  if (state.goal) { f.hidden = false; f.innerHTML = '<span>Goal: ' + goalName(state.goal) + '</span><button data-cleargoal>Clear</button>'; } else { f.hidden = true; f.innerHTML = ""; }
  $("#grid").innerHTML = list.length ? list.map(function (p) {
    var per = bestPer(p);
    return '<article class="card"><button class="pic" data-open="' + p.id + '" aria-label="View ' + esc(p.name) + '">' + (p.sizes.every(function (s) { return s.soldOut; }) ? '<span class="tag">Sold out</span>' : p.tag ? '<span class="tag' + (p.hot ? ' hot' : '') + '">' + esc(p.tag) + '</span>' : '') + art(p) + '</button>' +
      '<div class="meta"><span class="cat">' + esc(p.cat) + '</span><h3>' + esc(p.name) + '</h3><p class="sub">' + esc(p.sub) + '</p>' +
      '<div class="pr">' + (p.sizes.length > 1 ? '<s>from</s>' : '') + '<b>' + fmt(minPrice(p)) + '</b>' + (per ? '<span class="ps">' + fmt(per) + ' / ' + unitOf(p) + '</span>' : '') + '</div>' +
      '<button class="btn sm" data-open="' + p.id + '">Choose options</button></div></article>';
  }).join("") : '<div class="empty">Nothing matches that. Try another word, or clear the filters.</div>';
}

/* ===== Product sheet ===== */
function openProduct(id) {
  var p = find(id); if (!p) return;
  var first = p.sizes.filter(function (z) { return !z.soldOut; })[0] || p.sizes[0];
  state.sel = { id: id, flavor: p.flavors[0], size: first.n, qty: 1 };
  paintModal(); overlay("modal");
}
function paintModal() {
  var p = find(state.sel.id), s = state.sel, z = sizeOf(p, s.size);
  var fl = p.flavors.length > 1 || p.flavors[0] !== "Unflavoured";
  var flLabel = p.cat === "Accessories" ? "Colour" : p.cat === "Vitamins" ? "Form" : "Flavour";
  $("#modal").innerHTML =
    '<div class="art">' + art(p) + '</div>' +
    '<button class="x" data-close aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button>' +
    '<div class="bd"><span class="cat">' + esc(p.cat) + '</span><h3>' + esc(p.name) + '</h3><p class="ds">' + esc(p.sub) + '</p>' +
    '<ul class="ft">' + p.facts.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join("") + '</ul>' +
    '<div class="og"><span class="lg">Size</span><div class="pills">' +
    p.sizes.map(function (x) { return '<button class="pill" data-size="' + esc(x.n) + '" aria-pressed="' + (s.size === x.n) + '"' + (x.soldOut ? ' disabled' : '') + '>' + esc(x.n) + '<small>' + (x.soldOut ? 'Sold out' : fmt(x.p)) + '</small></button>'; }).join("") + '</div></div>' +
    (fl ? '<div class="og"><span class="lg">' + flLabel + '</span><div class="pills">' + p.flavors.map(function (f) { return '<button class="pill" data-flavor="' + esc(f) + '" aria-pressed="' + (s.flavor === f) + '">' + esc(f) + '</button>'; }).join("") + '</div></div>' : '') +
    '<div class="mf"><div class="tot"><b>' + fmt(z.p * s.qty) + '</b><span>' + (z.s ? fmt(Math.round(z.p / z.s)) + ' / ' + unitOf(p) + ' &middot; ' + z.s + ' ' + unitOf(p) + 's' : '&nbsp;') + '</span></div>' +
    '<div class="row"><div class="qty"><button data-m aria-label="Less">&minus;</button><span>' + s.qty + '</span><button data-p aria-label="More">+</button></div>' + (z.soldOut ? '<button class="btn" disabled>Sold out</button>' : '<button class="btn" data-add>Add to cart</button>') + '</div></div></div>';
}

/* ===== Cart ===== */
function lineKey(l) { return l.id + "|" + l.size + "|" + l.flavor; }
function addToCart(l) {
  var k = lineKey(l), ex = state.cart.filter(function (x) { return lineKey(x) === k; })[0];
  if (ex) ex.qty = Math.min(20, ex.qty + l.qty); else state.cart.push(l);
  save(); updateCount();
}
function totals() {
  var sub = state.cart.reduce(function (a, l) { return a + sizeOf(find(l.id), l.size).p * l.qty; }, 0);
  var fee = sub === 0 ? 0 : (sub >= STORE.freeOver ? 0 : STORE.deliveryFee);
  return { sub: sub, fee: fee, total: sub + fee };
}
function updateCount() {
  var n = state.cart.reduce(function (a, l) { return a + l.qty; }, 0), t = totals();
  $("#cartN").textContent = n;
  $("#cartN").hidden = n === 0;
  $("#cbN").textContent = n + (n === 1 ? " item" : " items");
  $("#cbT").textContent = fmt(t.total);
  syncBar();
}
function syncBar() {
  var open = !$("#scrim").hidden, show = state.cart.length > 0 && !open;
  $("#cartbar").hidden = !show;
  document.body.classList.toggle("has-bar", show && window.matchMedia("(max-width: 720px)").matches);
}
function sumHtml(t) {
  return '<div class="sr2"><span>Subtotal</span><span>' + fmt(t.sub) + '</span></div><div class="sr2"><span>Delivery</span><span>' + (t.fee ? fmt(t.fee) : 'Free') + '</span></div><div class="sr2 t"><span>Total</span><span>' + fmt(t.total) + '</span></div>';
}
function paintCart() {
  $("#dTitle").textContent = "Your cart";
  var c = $("#dc");
  if (!state.cart.length) {
    c.innerHTML = '<div class="db"><p style="font-weight:700;margin-top:6px">Your cart is empty.</p><p class="note" style="margin-top:6px">Add a product and it appears here.</p></div><div class="df"><button class="btn block" data-close>Continue shopping</button></div>';
    return;
  }
  var t = totals(), left = Math.max(0, STORE.freeOver - t.sub), pct = Math.min(100, Math.round(t.sub / STORE.freeOver * 100));
  c.innerHTML = '<div class="db"><div class="ship">' + (left ? 'Add <b>' + fmt(left) + '</b> more for free delivery' : '<b>You have free delivery</b>') + '<i><b style="width:' + pct + '%"></b></i></div>' +
    state.cart.map(function (l, i) {
      var p = find(l.id), z = sizeOf(p, l.size);
      return '<div class="ln"><div class="th">' + art(p) + '</div><div style="min-width:0"><h4>' + esc(p.name) + '</h4><div class="op">' + esc(l.size) + (l.flavor !== "Unflavoured" ? ' &middot; ' + esc(l.flavor) : '') + '</div>' +
        '<div class="qty"><button data-lm="' + i + '" aria-label="Less">&minus;</button><span>' + l.qty + '</span><button data-lp="' + i + '" aria-label="More">+</button></div></div>' +
        '<div><div class="lp">' + fmt(z.p * l.qty) + '</div><button class="rm" data-rm="' + i + '">Remove</button></div></div>';
    }).join("") + '</div><div class="df">' + sumHtml(t) + '<button class="btn block" data-checkout style="margin-top:14px">Checkout</button></div>';
}
function paintCheckout() {
  $("#dTitle").textContent = "Delivery details";
  var t = totals();
  $("#dc").innerHTML = '<form id="form" novalidate class="dc"><div class="db"><div class="warn" id="formErr" role="alert" hidden></div>' +
    '<div class="hp" aria-hidden="true"><label for="f-web">Website</label><input id="f-web" tabindex="-1" autocomplete="off"></div>' +
    '<div class="fld"><label for="f-name">Full name</label><input id="f-name" autocomplete="name"><div class="err" data-e="name"></div></div>' +
    '<div class="fld"><label for="f-phone">Mobile number</label><input id="f-phone" inputmode="tel" autocomplete="tel" placeholder="03XX XXXXXXX"><div class="err" data-e="phone"></div></div>' +
    '<div class="fld"><label for="f-city">City</label><input id="f-city" autocomplete="address-level2"><div class="err" data-e="city"></div></div>' +
    '<div class="fld"><label for="f-addr">Full address</label><textarea id="f-addr" autocomplete="street-address" placeholder="House, street, area, landmark"></textarea><div class="err" data-e="addr"></div></div>' +
    '<span class="lg">Payment</span><div class="pay">' +
    '<label><input type="radio" name="pay" value="Cash on delivery" checked><div><b>Cash on delivery</b><span>Pay the rider when the parcel arrives.</span></div></label>' +
    '<label><input type="radio" name="pay" value="Bank transfer"><div><b>Bank transfer</b><span>We send the account details on WhatsApp.</span></div></label>' +
    '<label><input type="radio" name="pay" value="JazzCash / Easypaisa"><div><b>JazzCash / Easypaisa</b><span>We send the account number on WhatsApp.</span></div></label></div>' +
    '<div class="fld"><label for="f-note">Note (optional)</label><input id="f-note" placeholder="Delivery instructions"></div></div>' +
    '<div class="df">' + sumHtml(t) + '<button class="btn block" type="submit" style="margin-top:14px">Place order</button><button class="rm" type="button" data-back style="margin:10px auto 0">Back to cart</button></div></form>';
}
function orderId() {
  var d = new Date(), z = function (n) { return String(n).padStart(2, "0"); };
  return "NP-" + String(d.getFullYear()).slice(2) + z(d.getMonth() + 1) + z(d.getDate()) + "-" + String(Math.floor(1000 + Math.random() * 9000));
}
function submitOrder(e) {
  e.preventDefault();
  var v = { name: $("#f-name").value.trim(), phone: $("#f-phone").value.replace(/[\s-]/g, ""), city: $("#f-city").value.trim(), addr: $("#f-addr").value.trim() };
  var errs = {};
  if (v.name.length < 3) errs.name = "Enter your full name.";
  if (!/^(03\d{9}|\+923\d{9}|923\d{9})$/.test(v.phone)) errs.phone = "Enter a valid mobile number, like 03XX XXXXXXX.";
  if (v.city.length < 2) errs.city = "Enter your city.";
  if (v.addr.length < 10) errs.addr = "Enter your full delivery address.";
  var ids = { name: "f-name", phone: "f-phone", city: "f-city", addr: "f-addr" };
  document.querySelectorAll("[data-e]").forEach(function (el) { el.textContent = errs[el.dataset.e] || ""; });
  Object.keys(ids).forEach(function (k) { $("#" + ids[k]).setAttribute("aria-invalid", errs[k] ? "true" : "false"); });
  var first = Object.keys(errs)[0];
  if (first) { $("#" + ids[first]).focus(); return; }
  var pay = document.querySelector('input[name="pay"]:checked').value, note = $("#f-note").value.trim();
  if (API.live) return placeLiveOrder(v, pay, note);
  demoOrder(v, pay, note);
}

/* Server mode: the order is saved on the server and gets a real order number. */
function showFormError(m) { var e = $("#formErr"); if (!e) return; e.textContent = m; e.hidden = false; e.scrollIntoView({ block: "nearest" }); }
function placeLiveOrder(v, pay, note) {
  var btn = document.querySelector('#form button[type="submit"]');
  btn.disabled = true; btn.textContent = "Placing order…"; $("#formErr").hidden = true;
  var payload = {
    items: state.cart.map(function (l) { return { id: l.id, size: l.size, flavor: l.flavor, qty: l.qty }; }),
    customer: { name: v.name, phone: v.phone, city: v.city, address: v.addr, note: note },
    payment: pay, website: $("#f-web").value
  };
  fetch("/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, json: j }; }); })
    .then(function (res) {
      if (res.status === 201) return liveDone(res.json, v, pay);
      btn.disabled = false; btn.textContent = "Place order";
      var j = res.json || {};
      if (res.status === 422 && j.details) {
        var map = { name: "name", phone: "phone", city: "city", address: "addr" };
        Object.keys(j.details).forEach(function (k) { var el = document.querySelector('[data-e="' + map[k] + '"]'); if (el) el.textContent = j.details[k]; });
        return showFormError("Please check the highlighted details.");
      }
      showFormError(j.message || "We could not place your order. Please try again, or message us on WhatsApp.");
      if (res.status === 409) fetchStore().then(function () { renderGrid(); updateCount(); });
    })
    .catch(function () {
      btn.disabled = false; btn.textContent = "Place order";
      showFormError("We could not reach the shop. Check your connection and try again, or message us on WhatsApp.");
    });
}
function liveDone(o, v, pay) {
  state.cart = []; save(); updateCount();
  $("#dTitle").textContent = "Order placed";
  var wa = waLink("Hello, I placed order " + o.orderNo + " (" + fmt(o.total) + "). Name: " + v.name + ". Please confirm.");
  $("#dc").innerHTML = '<div class="db done"><h3>Thank you</h3><div class="oid"></div>' +
    '<p style="margin-bottom:12px">We will confirm your order by call or WhatsApp. Keep this order number, you can track the parcel with it.</p>' +
    '<p class="note tl">Total to pay: <b></b> by <span></span>.</p>' +
    '<p class="note" style="margin-top:8px">Paying by transfer or wallet? We send the account details on WhatsApp.</p></div>' +
    '<div class="df"><a class="btn block" id="waSend" target="_blank" rel="noopener">Send details on WhatsApp</a>' +
    '<button class="btn line block" data-trackme style="margin-top:10px;color:var(--ink)">Track this order</button>' +
    '<button class="rm" data-close style="margin:10px auto 0">Close</button></div>';
  $("#dc .oid").textContent = o.orderNo;
  $("#dc .tl b").textContent = fmt(o.total);
  $("#dc .tl span").textContent = pay;
  $("#waSend").href = wa;
  $("#tid").value = o.orderNo; $("#tphone").value = v.phone;
}

/* Demo mode (no server): the order goes out as a WhatsApp message. */
function demoOrder(v, pay, note) {
  var t = totals(), id = orderId();
  var lines = state.cart.map(function (l) {
    var p = find(l.id);
    return "- " + l.qty + " x " + p.name + " (" + l.size + (l.flavor !== "Unflavoured" ? ", " + l.flavor : "") + ") = " + fmt(sizeOf(p, l.size).p * l.qty);
  });
  var msg = "New order " + id + "\n\n" + lines.join("\n") + "\n\nSubtotal: " + fmt(t.sub) + "\nDelivery: " + (t.fee ? fmt(t.fee) : "Free") + "\nTotal: " + fmt(t.total) +
    "\nPayment: " + pay + "\n\nName: " + v.name + "\nPhone: " + v.phone + "\nCity: " + v.city + "\nAddress: " + v.addr + (note ? "\nNote: " + note : "");
  var link = "https://wa.me/" + STORE.whatsapp + "?text=" + encodeURIComponent(msg);
  state.cart = []; save(); updateCount();
  $("#dTitle").textContent = "Almost done";
  $("#dc").innerHTML = '<div class="db done"><h3>One last step</h3><div class="oid"></div>' +
    '<div class="warn"><b>Your order is not placed yet.</b> Send the pre-filled message on WhatsApp so we can confirm it.</div>' +
    '<p class="note tl">Total to pay: <b></b> by <span></span>. Keep your order number to track the parcel.</p></div>' +
    '<div class="df"><a class="btn block" id="waSend" target="_blank" rel="noopener">Send order on WhatsApp</a><button class="rm" data-close style="margin:10px auto 0">Close</button></div>';
  $("#dc .oid").textContent = id;
  $("#dc .tl b").textContent = fmt(t.total);
  $("#dc .tl span").textContent = pay;
  $("#waSend").href = link;
}

/* ===== Overlays ===== */
var lastFocus = null;
function overlay(w) {
  lastFocus = document.activeElement;
  $("#toast").hidden = true;
  $("#scrim").hidden = false;
  $(w === "drawer" ? "#drawer" : "#modal").hidden = false;
  document.body.style.overflow = "hidden";
  syncBar();
  var f = $(w === "drawer" ? "#drawer" : "#modal").querySelector("button, input"); if (f) f.focus();
}
function hideAll() {
  $("#scrim").hidden = true; $("#drawer").hidden = true; $("#modal").hidden = true;
  document.body.style.overflow = "";
  syncBar();
  if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
}
function openCart() { paintCart(); overlay("drawer"); }
function setMenu(open) {
  if (open) $("#menu").style.top = Math.max(0, Math.round($("header.site").getBoundingClientRect().bottom)) + "px";
  $("#menu").hidden = !open; $("#burger").setAttribute("aria-expanded", open);
  document.body.style.overflow = open ? "hidden" : "";
}
var toastT;
function toast(m) { var t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 2200); }
function goShop() { var s = document.getElementById("shop"); s.scrollIntoView({ behavior: "smooth", block: "start" }); }

/* ===== Events ===== */
document.addEventListener("click", function (e) {
  var t = e.target.closest("button, a"); if (!t) return;
  var d = t.dataset;
  if (t.closest("#menu") && t.tagName === "A") { setMenu(false); return; }
  if (d.cat) { state.cat = d.cat; renderCats(); renderGrid(); return; }
  if (d.goal) { state.goal = d.goal; state.cat = "All"; renderCats(); renderGrid(); goShop(); return; }
  if (d.cleargoal !== undefined) { state.goal = ""; renderGrid(); return; }
  if (d.open) return openProduct(d.open);
  if (d.close !== undefined) return hideAll();
  if (d.size) { state.sel.size = d.size; return paintModal(); }
  if (d.flavor) { state.sel.flavor = d.flavor; return paintModal(); }
  if (d.m !== undefined) { state.sel.qty = Math.max(1, state.sel.qty - 1); return paintModal(); }
  if (d.p !== undefined) { state.sel.qty = Math.min(20, state.sel.qty + 1); return paintModal(); }
  if (d.add !== undefined) { var s = state.sel; addToCart({ id: s.id, size: s.size, flavor: s.flavor, qty: s.qty }); hideAll(); toast("Added to cart"); return; }
  if (d.lm !== undefined) { var i = +d.lm; state.cart[i].qty--; if (state.cart[i].qty < 1) state.cart.splice(i, 1); save(); updateCount(); return paintCart(); }
  if (d.lp !== undefined) { var j = +d.lp; state.cart[j].qty = Math.min(20, state.cart[j].qty + 1); save(); updateCount(); return paintCart(); }
  if (d.rm !== undefined) { state.cart.splice(+d.rm, 1); save(); updateCount(); return paintCart(); }
  if (d.checkout !== undefined) { paintCheckout(); $("#f-name").focus(); return; }
  if (d.back !== undefined) return paintCart();
  if (d.trackme !== undefined) { hideAll(); document.getElementById("track").scrollIntoView({ behavior: "smooth", block: "start" }); return; }
});
$("#openCart").addEventListener("click", openCart);
$("#cbBtn").addEventListener("click", openCart);
$("#burger").addEventListener("click", function () { setMenu($("#menu").hidden); });
$("#searchBtn").addEventListener("click", function () { setMenu(false); goShop(); setTimeout(function () { $("#q").focus({ preventScroll: true }); }, 450); });
$("#scrim").addEventListener("click", hideAll);
document.addEventListener("keydown", function (e) { if (e.key === "Escape") { if (!$("#scrim").hidden) hideAll(); else if (!$("#menu").hidden) setMenu(false); } });
document.addEventListener("submit", function (e) { if (e.target.id === "form") submitOrder(e); });
$("#q").addEventListener("input", function (e) { state.q = e.target.value; renderGrid(); });
$("#sort").addEventListener("change", function (e) { state.sort = e.target.value; renderGrid(); });
window.addEventListener("resize", function () { if (window.innerWidth > 900 && !$("#menu").hidden) setMenu(false); syncBar(); });
function waLink(txt) { return "https://wa.me/" + STORE.whatsapp + "?text=" + encodeURIComponent(txt); }
$("#tform").addEventListener("submit", function (e) {
  e.preventDefault();
  var no = $("#tid").value.trim(), ph = $("#tphone").value.trim(), out = $("#tres");
  if (!API.live) {
    out.innerHTML = '<a class="btn block" target="_blank" rel="noopener" href="' + esc(waLink("Hello, please share the status of my order " + (no || "(order number)") + ".")) + '">Ask on WhatsApp</a>';
    return;
  }
  if (!no || !ph) { out.innerHTML = '<p class="terr">Enter your order number and mobile number.</p>'; return; }
  var go = $("#tgo"); go.disabled = true; go.textContent = "Checking…";
  fetch("/api/orders/track?orderNo=" + encodeURIComponent(no) + "&phone=" + encodeURIComponent(ph))
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, json: j }; }); })
    .then(function (res) { go.disabled = false; go.textContent = "Check status"; renderTrack(res); })
    .catch(function () { go.disabled = false; go.textContent = "Check status"; out.innerHTML = '<p class="terr">We could not reach the shop. Please try again.</p>'; });
});
var STEP_LABEL = { "new": "Order received", confirmed: "Confirmed", packed: "Packed", shipped: "Shipped", delivered: "Delivered" };
function renderTrack(res) {
  var out = $("#tres"), j = res.json || {};
  if (res.status !== 200) { out.innerHTML = '<p class="terr">' + esc(j.message || "Something went wrong. Please try again.") + '</p>'; return; }
  var html = '<p class="tno">' + esc(j.orderNo) + '</p>';
  if (j.status === "cancelled" || j.status === "returned") {
    html += '<p class="terr">This order was ' + (j.status === "cancelled" ? "cancelled" : "returned") + '. Message us on WhatsApp if you have questions.</p>';
  } else {
    var at = j.flow.indexOf(j.status);
    html += '<ol class="tsteps">' + j.flow.map(function (s, i) { return '<li class="' + (i < at ? "done" : i === at ? "now" : "") + '">' + STEP_LABEL[s] + '</li>'; }).join("") + '</ol>';
  }
  html += '<dl class="tmeta"><div><dt>Total</dt><dd>' + fmt(j.total) + (j.paid ? " (paid)" : "") + '</dd></div><div><dt>Payment</dt><dd>' + esc(j.payment) + '</dd></div>';
  if (j.courier || j.trackingNo) html += '<div><dt>Courier</dt><dd>' + esc(j.courier || "") + (j.trackingNo ? ' &middot; ' + esc(j.trackingNo) : '') + '</dd></div>';
  html += '</dl>';
  out.innerHTML = html;
}

/* ===== Start ===== */
function applyStore(d) {
  PRODUCTS = d.products;
  STORE.whatsapp = d.settings.whatsapp; STORE.freeOver = d.settings.freeOver; STORE.deliveryFee = d.settings.deliveryFee;
  API.live = true;
}
function fetchStore() {
  var ctl = typeof AbortController === "function" ? new AbortController() : null;
  var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 7000);
  return fetch("/api/store", { headers: { accept: "application/json" }, signal: ctl ? ctl.signal : undefined })
    .then(function (r) { if (!r.ok) throw new Error("store " + r.status); return r.json(); })
    .then(function (d) { clearTimeout(timer); if (!d || !Array.isArray(d.products) || !d.settings) throw new Error("bad store"); applyStore(d); })
    .catch(function () { clearTimeout(timer); /* no server reachable: keep the built-in demo catalogue and WhatsApp ordering */ });
}
function start() {
  load(); renderStatic(); renderCats(); renderGrid(); updateCount();
  $("#verifyBtn").href = waLink("Hello, please verify this batch code: ");
}
renderHero();
$("#grid").innerHTML = '<div class="empty">Loading products…</div>';
fetchStore().then(start);
