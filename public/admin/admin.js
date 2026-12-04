(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var fmt = function (n) { return 'PKR ' + Number(n).toLocaleString('en-PK'); };
  var when = function (d) { return new Date(d).toLocaleString('en-PK', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); };
  var LABEL = { 'new': 'New', confirmed: 'Confirmed', packed: 'Packed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', returned: 'Returned' };
  var ACTION = { confirmed: 'Confirm order', packed: 'Mark packed', shipped: 'Mark shipped', delivered: 'Mark delivered', cancelled: 'Cancel order', returned: 'Mark returned' };
  var GOALS = { muscle: 'Build muscle', lean: 'Lean and cut', energy: 'Train harder', recover: 'Recover faster' };

  var S = { tab: 'orders', status: '', q: '', page: 1, orders: null, products: null, settings: null, meta: null, open: {}, confirm: '' };
  var app = $('#app');

  function api(method, path, body) {
    var opt = { method: method, credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-np-csrf': '1' } };
    if (body !== undefined) opt.body = JSON.stringify(body);
    return fetch(path, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401 && path !== '/api/admin/login') { showLogin(); throw { handled: true }; }
        if (!r.ok) { var e = new Error(j.message || 'Request failed'); e.details = j.details; e.status = r.status; throw e; }
        return j;
      });
    });
  }
  var toastT;
  function toast(m, bad) { var t = $('#toast'); t.textContent = m; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 2600); }
  function fail(e) { if (e && e.handled) return; toast((e && e.message) || 'Something went wrong', true); }

  /* ---------- login ---------- */
  function showLogin() {
    $('#tabs').hidden = true; $('#logout').hidden = true;
    app.innerHTML = '<form class="login" id="lf"><h2>Admin login</h2><div class="field"><label class="f" for="pw">Password</label><input id="pw" type="password" autocomplete="current-password" required><div class="err" id="lerr"></div></div><button class="btn" style="width:100%" type="submit">Log in</button></form>';
    $('#pw').focus();
  }
  function enter() {
    $('#tabs').hidden = false; $('#logout').hidden = false;
    go(S.tab);
  }
  function go(tab) {
    S.tab = tab;
    document.querySelectorAll('#tabs button').forEach(function (b) { b.setAttribute('aria-current', b.dataset.tab === tab ? 'true' : 'false'); });
    if (tab === 'orders') loadOrders(); else if (tab === 'products') loadProducts(); else loadSettings();
  }

  /* ---------- orders ---------- */
  function loadOrders(quiet) {
    var qs = '?page=' + S.page + (S.status ? '&status=' + S.status : '') + (S.q ? '&q=' + encodeURIComponent(S.q) : '');
    return api('GET', '/api/admin/orders' + qs).then(function (d) {
      var prevNew = S.orders ? S.orders.counts['new'] : null;
      S.orders = d;
      var nb = $('#newBadge'); nb.hidden = !d.counts['new']; nb.textContent = d.counts['new'];
      document.title = (d.counts['new'] ? '(' + d.counts['new'] + ') ' : '') + 'Nutrix Prime Admin';
      if (quiet && prevNew !== null && d.counts['new'] > prevNew) toast('New order received');
      if (S.tab === 'orders' && !(quiet && app.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) renderOrders();
    }).catch(fail);
  }
  function waLink(o, msg) { return 'https://wa.me/92' + o.customer.phone.slice(1) + '?text=' + encodeURIComponent(msg); }
  function renderOrders() {
    var d = S.orders;
    var chips = '<button class="chip" data-status="" aria-pressed="' + (S.status === '') + '">All</button>' + d.statuses.map(function (s) {
      return '<button class="chip" data-status="' + s + '" aria-pressed="' + (S.status === s) + '">' + LABEL[s] + '<b>' + d.counts[s] + '</b></button>';
    }).join('');
    var list = d.orders.length ? d.orders.map(orderCard).join('') : '<p class="muted" style="padding:30px 0">No orders here yet.</p>';
    var pager = d.pages > 1 ? '<div class="acts" style="justify-content:center;margin-top:14px"><button class="btn line sm" data-page="' + (d.page - 1) + '"' + (d.page <= 1 ? ' disabled' : '') + '>Newer</button><span class="muted" style="align-self:center">Page ' + d.page + ' of ' + d.pages + '</span><button class="btn line sm" data-page="' + (d.page + 1) + '"' + (d.page >= d.pages ? ' disabled' : '') + '>Older</button></div>' : '';
    app.innerHTML = '<div class="bar"><h2>Orders</h2><div class="row"><input id="oq" placeholder="Search order, name, phone" value="' + esc(S.q) + '" style="width:240px;max-width:60vw"><button class="btn ink sm" data-refresh>Refresh</button></div></div><div class="chips">' + chips + '</div>' + list + pager;
  }
  function orderCard(o) {
    var open = !!S.open[o._id];
    var items = o.items.map(function (i) { return i.qty + ' × ' + i.name + ' (' + i.size + (i.flavor && i.flavor !== 'Unflavoured' ? ', ' + i.flavor : '') + ')'; });
    var short = items.length > 1 ? items[0] + ' +' + (items.length - 1) + ' more' : items[0];
    var c = o.customer;
    var html = '<article class="o ' + (o.status === 'new' ? 'new' : '') + '" data-id="' + o._id + '">' +
      '<div class="hd"><span class="no">' + esc(o.orderNo) + '</span><span class="st ' + o.status + '">' + LABEL[o.status] + '</span><span class="when">' + when(o.createdAt) + '</span></div>' +
      '<div class="who">' + esc(c.name) + ' <span>· ' + esc(c.phone) + ' · ' + esc(c.city) + '</span></div>' +
      '<div class="sum"><span>' + esc(short) + '</span><b>' + fmt(o.total) + '</b><span class="pill ' + (o.paid ? 'paid' : '') + '">' + (o.paid ? 'Paid' : 'Unpaid') + '</span><span class="pill">' + esc(o.payment) + '</span></div>' +
      '<button class="tog" data-toggle="' + o._id + '">' + (open ? 'Hide details' : 'Show details and actions') + '</button>';
    if (open) {
      var next = (S.orders.transitions[o.status] || []);
      var acts = next.map(function (t) {
        var danger = t === 'cancelled' || t === 'returned';
        var asking = S.confirm === o._id + ':' + t;
        return '<button class="btn sm ' + (danger ? 'danger' : '') + '" data-set="' + t + '" data-oid="' + o._id + '">' + (asking ? 'Tap again to confirm' : ACTION[t]) + '</button>';
      }).join('');
      html += '<div class="more">' +
        '<dl><div><dt>Address</dt><dd>' + esc(c.address) + ', ' + esc(c.city) + '</dd></div>' +
        (c.note ? '<div><dt>Note</dt><dd>' + esc(c.note) + '</dd></div>' : '') +
        '<div><dt>Phone</dt><dd><a href="tel:' + esc(c.phone) + '">' + esc(c.phone) + '</a> · <a target="_blank" rel="noopener" href="' + esc(waLink(o, 'Hello ' + c.name + ', this is Nutrix Prime about your order ' + o.orderNo + '.')) + '">WhatsApp</a></dd></div></dl>' +
        '<div class="items">' + o.items.map(function (i) { return '<div><span>' + i.qty + ' × ' + esc(i.name) + ' · ' + esc(i.size) + (i.flavor && i.flavor !== 'Unflavoured' ? ' · ' + esc(i.flavor) : '') + '</span><span>' + fmt(i.price * i.qty) + '</span></div>'; }).join('') +
        '<div><span>Delivery ' + (o.deliveryFee ? fmt(o.deliveryFee) : 'free') + '</span><span>Total ' + fmt(o.total) + '</span></div></div>' +
        (acts ? '<div class="acts">' + acts + '</div>' : '') +
        '<label class="chk"><input type="checkbox" data-paid="' + o._id + '"' + (o.paid ? ' checked' : '') + '> Payment received</label>' +
        '<div class="grid2"><div class="field"><label class="f" for="c-' + o._id + '">Courier</label><input id="c-' + o._id + '" value="' + esc(o.courier) + '" placeholder="Leopards, TCS, PostEx"></div>' +
        '<div class="field"><label class="f" for="t-' + o._id + '">Tracking number</label><input id="t-' + o._id + '" value="' + esc(o.trackingNo) + '"></div></div>' +
        '<div class="field"><label class="f" for="n-' + o._id + '">Private note</label><input id="n-' + o._id + '" value="' + esc(o.adminNote) + '" placeholder="Only you can see this"></div>' +
        '<div><button class="btn ink sm" data-savedetails="' + o._id + '">Save courier and note</button></div>' +
        '<div class="hist">' + o.history.map(function (h) { return '<span>' + LABEL[h.status] + ' · ' + when(h.at) + '</span>'; }).join('') + '</div></div>';
    }
    return html + '</article>';
  }
  function patchOrder(id, body, msg) {
    return api('PATCH', '/api/admin/orders/' + id, body).then(function () { toast(msg || 'Saved'); S.confirm = ''; return loadOrders(); }).catch(function (e) { S.confirm = ''; fail(e); loadOrders(); });
  }

  /* ---------- products ---------- */
  function loadProducts() {
    return api('GET', '/api/admin/products').then(function (d) { S.products = d; renderProducts(); }).catch(fail);
  }
  function renderProducts() {
    var rows = S.products.products.map(function (p) {
      var prices = p.sizes.map(function (s) { return s.p; });
      var range = prices.length ? (Math.min.apply(null, prices) === Math.max.apply(null, prices) ? fmt(prices[0]) : fmt(Math.min.apply(null, prices)) + ' to ' + fmt(Math.max.apply(null, prices))) : 'No sizes';
      var stock = p.sizes.map(function (s) { return s.stock === null ? null : s.n + ': ' + s.stock; }).filter(Boolean);
      var low = p.sizes.some(function (s) { return s.stock !== null && s.stock <= 3; });
      return '<div class="p ' + (p.active ? '' : 'off') + '"><div class="nm">' + esc(p.name) + '<small>' + esc(p.cat) + (p.active ? '' : ' · hidden') + '</small></div>' +
        '<div class="meta">' + range + '<br>' + (stock.length ? '<span class="' + (low ? 'low' : '') + '">Stock: ' + esc(stock.join(', ')) + '</span>' : '<span class="muted">Stock not tracked</span>') + '</div>' +
        '<button class="btn line sm" data-edit="' + p._id + '">Edit</button></div>';
    }).join('');
    app.innerHTML = '<div class="bar"><h2>Products</h2><button class="btn sm" data-new>Add product</button></div><div class="plist">' + (rows || '<p class="muted">No products yet.</p>') + '</div>';
  }
  function blankProduct() {
    return { name: '', cat: '', tag: '', hot: false, sub: '', goals: [], flavors: [], facts: [], sizes: [{ n: '', p: '', s: '', stock: null }], accent: '#c8102e', kind: 'tub', unit: '', photo: '', sort: 0, active: true };
  }
  function sizeRow(s, i) {
    return '<div class="sz"><div class="field"><label class="f">Size</label><input data-sz="n" value="' + esc(s.n) + '" placeholder="2 lb" aria-label="Size name"></div>' +
      '<div class="field"><label class="f">Price (PKR)</label><input data-sz="p" inputmode="numeric" value="' + esc(s.p) + '" placeholder="7800" aria-label="Price"></div>' +
      '<div class="field"><label class="f">Servings</label><input data-sz="s" inputmode="numeric" value="' + esc(s.s) + '" placeholder="30" aria-label="Servings"></div>' +
      '<div class="field"><label class="f">Stock</label><input data-sz="stock" inputmode="numeric" value="' + (s.stock === null || s.stock === undefined ? '' : esc(s.stock)) + '" placeholder="not tracked" aria-label="Stock count"></div>' +
      '<button type="button" class="x" data-rmsize="' + i + '" aria-label="Remove this size">Remove</button><div class="err" data-e="sizes.' + i + '" style="grid-column:1/-1"></div><input type="hidden" data-sz="sid" value="' + esc(s.sid || '') + '"></div>';
  }
  function openEditor(p) {
    var cats = {}; (S.products ? S.products.products : []).forEach(function (x) { cats[x.cat] = 1; });
    var wrap = document.createElement('div');
    wrap.className = 'sheet-wrap'; wrap.id = 'editor'; wrap.dataset.pid = p._id || '';
    wrap.innerHTML = '<form class="sheet" id="pf" novalidate><h2>' + (p._id ? 'Edit product' : 'New product') + '</h2>' +
      '<div class="grid2"><div class="field"><label class="f" for="pf-name">Name</label><input id="pf-name" value="' + esc(p.name) + '"><div class="err" data-e="name"></div></div>' +
      '<div class="field"><label class="f" for="pf-cat">Category</label><input id="pf-cat" list="catlist" value="' + esc(p.cat) + '"><datalist id="catlist">' + Object.keys(cats).map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist><div class="err" data-e="cat"></div></div></div>' +
      '<div class="field"><label class="f" for="pf-sub">Short description</label><input id="pf-sub" value="' + esc(p.sub) + '" maxlength="160"></div>' +
      '<div class="field"><label class="f">Sizes and prices</label><div class="sizes" id="sizes">' + p.sizes.map(sizeRow).join('') + '</div><div class="err" data-e="sizes"></div><button type="button" class="btn line sm" data-addsize>Add size</button><p class="hint">Leave Stock empty if you do not want to count units. When a counted size reaches 0 it shows as sold out.</p></div>' +
      '<div class="field"><label class="f" for="pf-flavors">Flavours (one per line)</label><textarea id="pf-flavors">' + esc(p.flavors.join('\n')) + '</textarea><div class="err" data-e="flavors"></div><p class="hint">For a product with no flavours, write Unflavoured.</p></div>' +
      '<div class="field"><label class="f">Shop by goal</label><div class="checks">' + Object.keys(GOALS).map(function (g) { return '<label class="chk"><input type="checkbox" data-goal="' + g + '"' + (p.goals.indexOf(g) >= 0 ? ' checked' : '') + '> ' + GOALS[g] + '</label>'; }).join('') + '</div></div>' +
      '<div class="field"><label class="f" for="pf-facts">Key points (one per line)</label><textarea id="pf-facts">' + esc(p.facts.join('\n')) + '</textarea></div>' +
      '<div class="grid2"><div class="field"><label class="f" for="pf-tag">Tag (optional)</label><input id="pf-tag" value="' + esc(p.tag) + '" maxlength="16" placeholder="New, Bestseller"></div>' +
      '<div class="field"><label class="f" for="pf-unit">Unit for price per serving</label><input id="pf-unit" value="' + esc(p.unit) + '" placeholder="serving, bar, tablet" maxlength="12"></div></div>' +
      '<div class="grid2"><div class="field"><label class="f" for="pf-photo">Photo (path or https link)</label><input id="pf-photo" value="' + esc(p.photo) + '" placeholder="/img/whey.jpg"><div class="err" data-e="photo"></div></div>' +
      '<div class="field"><label class="f" for="pf-sort">Order in shop (small number first)</label><input id="pf-sort" inputmode="numeric" value="' + esc(p.sort) + '"></div></div>' +
      '<div class="grid2"><div class="field"><label class="f" for="pf-kind">Pack drawing (when no photo)</label><select id="pf-kind">' + ['tub', 'box', 'jar', 'shaker'].map(function (k) { return '<option' + (p.kind === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label class="f" for="pf-accent">Pack colour</label><input id="pf-accent" type="color" value="' + esc(p.accent) + '"></div></div>' +
      '<div class="checks"><label class="chk"><input type="checkbox" id="pf-hot"' + (p.hot ? ' checked' : '') + '> Highlight the tag in red</label><label class="chk"><input type="checkbox" id="pf-active"' + (p.active ? ' checked' : '') + '> Visible in the shop</label></div>' +
      '<div class="foot"><button class="btn" type="submit">Save product</button><button type="button" class="btn line" data-closeedit>Cancel</button>' + (p._id ? '<button type="button" class="btn danger" data-delete="' + p._id + '" style="margin-left:auto">Delete</button>' : '') + '</div></form>';
    document.body.appendChild(wrap);
    document.body.style.overflow = 'hidden';
    $('#pf-name').focus();
  }
  function closeEditor() { var e = $('#editor'); if (e) e.remove(); document.body.style.overflow = ''; S.confirm = ''; }
  function lines(v) { return v.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }
  function readProduct() {
    var sizes = [].map.call(document.querySelectorAll('#sizes .sz'), function (row) {
      var g = function (k) { return row.querySelector('[data-sz="' + k + '"]').value.trim(); };
      var o = { n: g('n'), p: g('p') === '' ? NaN : Number(g('p')), s: g('s') === '' ? 0 : Number(g('s')), stock: g('stock') === '' ? null : Number(g('stock')) };
      if (g('sid')) o.sid = g('sid');
      return o;
    });
    return {
      name: $('#pf-name').value, cat: $('#pf-cat').value, sub: $('#pf-sub').value, sizes: sizes,
      flavors: lines($('#pf-flavors').value), facts: lines($('#pf-facts').value),
      goals: [].filter.call(document.querySelectorAll('#pf [data-goal]'), function (c) { return c.checked; }).map(function (c) { return c.dataset.goal; }),
      tag: $('#pf-tag').value, unit: $('#pf-unit').value, photo: $('#pf-photo').value, sort: Number($('#pf-sort').value) || 0,
      kind: $('#pf-kind').value, accent: $('#pf-accent').value, hot: $('#pf-hot').checked, active: $('#pf-active').checked
    };
  }
  function saveProduct(e) {
    e.preventDefault();
    var id = $('#editor').dataset.pid, body = readProduct();
    document.querySelectorAll('#pf .err').forEach(function (x) { x.textContent = ''; });
    api(id ? 'PUT' : 'POST', '/api/admin/products' + (id ? '/' + id : ''), body).then(function () {
      closeEditor(); toast('Product saved'); loadProducts();
    }).catch(function (err) {
      if (err.details) {
        Object.keys(err.details).forEach(function (k) { var el = document.querySelector('#pf [data-e="' + k + '"]'); if (el) el.textContent = err.details[k]; });
      }
      fail(err);
    });
  }

  /* ---------- settings ---------- */
  function loadSettings() { return api('GET', '/api/admin/settings').then(function (d) { S.settings = d; renderSettings(); }).catch(fail); }
  function renderSettings() {
    var s = S.settings;
    app.innerHTML = '<div class="bar"><h2>Settings</h2></div><form id="sf" class="login" style="margin:0;max-width:560px" novalidate>' +
      '<div class="field"><label class="f" for="s-name">Shop name</label><input id="s-name" value="' + esc(s.shopName) + '"></div>' +
      '<div class="field"><label class="f" for="s-wa">WhatsApp number (923XXXXXXXXX)</label><input id="s-wa" inputmode="numeric" value="' + esc(s.whatsapp) + '"><div class="err" data-e="whatsapp"></div></div>' +
      '<div class="grid2"><div class="field"><label class="f" for="s-fee">Delivery fee (PKR)</label><input id="s-fee" inputmode="numeric" value="' + esc(s.deliveryFee) + '"><div class="err" data-e="deliveryFee"></div></div>' +
      '<div class="field"><label class="f" for="s-free">Free delivery from (PKR)</label><input id="s-free" inputmode="numeric" value="' + esc(s.freeOver) + '"><div class="err" data-e="freeOver"></div></div></div>' +
      '<button class="btn" type="submit">Save settings</button></form>';
  }

  /* ---------- events ---------- */
  document.addEventListener('submit', function (e) {
    var id = e.target.id;
    if (id === 'lf') {
      e.preventDefault();
      api('POST', '/api/admin/login', { password: $('#pw').value }).then(enter).catch(function (err) { if (!err.handled) $('#lerr').textContent = err.message; });
    } else if (id === 'pf') saveProduct(e);
    else if (id === 'sf') {
      e.preventDefault();
      document.querySelectorAll('#sf .err').forEach(function (x) { x.textContent = ''; });
      api('PUT', '/api/admin/settings', { shopName: $('#s-name').value, whatsapp: $('#s-wa').value, deliveryFee: Number($('#s-fee').value), freeOver: Number($('#s-free').value) })
        .then(function (d) { S.settings = d; toast('Settings saved'); })
        .catch(function (err) { if (err.details) Object.keys(err.details).forEach(function (k) { var el = document.querySelector('#sf [data-e="' + k + '"]'); if (el) el.textContent = err.details[k]; }); fail(err); });
    }
  });

  document.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return;
    var d = t.dataset;
    if (t.id === 'logout') { api('POST', '/api/admin/logout').then(showLogin).catch(fail); return; }
    if (d.tab) return go(d.tab);
    if (d.status !== undefined) { S.status = d.status; S.page = 1; return loadOrders(); }
    if (d.page) { S.page = Number(d.page); return loadOrders(); }
    if (d.refresh !== undefined) return loadOrders();
    if (d.toggle) { S.open[d.toggle] = !S.open[d.toggle]; return renderOrders(); }
    if (d.set) {
      var key = d.oid + ':' + d.set;
      if ((d.set === 'cancelled' || d.set === 'returned') && S.confirm !== key) { S.confirm = key; return renderOrders(); }
      return patchOrder(d.oid, { status: d.set }, LABEL[d.set]);
    }
    if (d.savedetails) {
      var id = d.savedetails;
      return patchOrder(id, { courier: $('#c-' + id).value, trackingNo: $('#t-' + id).value, adminNote: $('#n-' + id).value }, 'Saved');
    }
    if (d.edit) { var p = S.products.products.filter(function (x) { return x._id === d.edit; })[0]; return p && openEditor(JSON.parse(JSON.stringify(p))); }
    if (d.new !== undefined) return openEditor(blankProduct());
    if (d.closeedit !== undefined) return closeEditor();
    if (d.addsize !== undefined) { var c = $('#sizes'); var n = c.children.length; if (n >= 6) return toast('Up to 6 sizes', true); c.insertAdjacentHTML('beforeend', sizeRow({ n: '', p: '', s: '', stock: null }, n)); return; }
    if (d.rmsize !== undefined) { var rows = $('#sizes'); if (rows.children.length > 1) rows.removeChild(rows.children[Number(d.rmsize)]); [].forEach.call(rows.children, function (r, i) { var b = r.querySelector('[data-rmsize]'); b.dataset.rmsize = i; r.querySelector('.err').dataset.e = 'sizes.' + i; }); return; }
    if (d.delete) {
      if (S.confirm !== 'del:' + d.delete) { S.confirm = 'del:' + d.delete; t.textContent = 'Tap again to delete'; return; }
      api('DELETE', '/api/admin/products/' + d.delete).then(function () { closeEditor(); toast('Product deleted'); loadProducts(); }).catch(fail);
    }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset && t.dataset.paid) patchOrder(t.dataset.paid, { paid: t.checked }, t.checked ? 'Marked as paid' : 'Marked as unpaid');
  });
  var searchT;
  document.addEventListener('input', function (e) {
    if (e.target.id === 'oq') { var v = e.target.value; clearTimeout(searchT); searchT = setTimeout(function () { S.q = v; S.page = 1; loadOrders(); }, 350); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('#editor')) closeEditor(); });
  setInterval(function () { if (!document.hidden && S.tab === 'orders' && S.orders) loadOrders(true); }, 45000);

  // Start: do we already have a session?
  api('GET', '/api/admin/me').then(enter).catch(function (e) { if (!e.handled) showLogin(); });
})();
