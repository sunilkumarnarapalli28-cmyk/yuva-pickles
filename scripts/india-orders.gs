/**
 * YUVA Homemade Pickles: order Sheet web app.
 *
 * The Cloudflare Worker (worker/sheets.ts) is the only caller. It POSTs JSON
 * { secret, action, ...payload } and gets back { ok: true, data } or { ok: false, error }.
 * The Sheet itself stays private. This script runs as Sunil.
 *
 * SETUP (once)
 *  1. Open the order Sheet > Extensions > Apps Script. Paste this whole file over Code.gs.
 *  2. Run `generateSecret` once (Run button). Approve the permissions. Open View > Logs (or Execution log)
 *     and copy the secret. This is the Worker's SHEETS_WEBHOOK_SECRET. It is also stored as the
 *     script property SHEETS_WEBHOOK_SECRET (Project Settings > Script properties).
 *  3. Run `setupSheet` once. It creates the "Notification Log" tab and adds any missing
 *     Sunil-only columns (Delivery charge, Status, Expected arrival, Tracking link, ...).
 *  4. Deploy > New deployment > type Web app. Execute as: Me. Who has access: Anyone.
 *     Copy the Web app URL. That is the Worker's SHEETS_WEBHOOK_URL.
 *  5. After editing this file later, use Deploy > Manage deployments > Edit > New version,
 *     so the URL stays the same.
 *
 * HOW COLUMNS ARE FOUND
 *  Columns are located by their header text in row 1, not by position, so Sunil can reorder or
 *  insert columns. Names follow config/sheets.ts. A few alternative spellings are accepted so a
 *  Google Form's response columns (for International Orders) also work.
 *
 * WHAT THIS SCRIPT NEVER DOES
 *  - It never writes the Total column. Keep Total as a formula in the Sheet.
 *  - It never writes customer details for an existing row. updateOrder only touches Sunil-only columns.
 *  - It never trusts cell text as a formula: everything it writes is stored as plain text or a number.
 */

var TAB_INDIA = 'India Orders';
var TAB_INTERNATIONAL = 'International Orders';
var TAB_LOG = 'Notification Log';

var REFERENCE_PATTERN = /^YUVA-(IN|INTL)-\d{6}-[A-Z0-9]{4,8}$/;
var INDIA_REFERENCE_PATTERN = /^YUVA-IN-\d{6}-[A-Z0-9]{4,8}$/;
var CLAIM_WINDOW_MS = 2 * 60 * 1000;
var LOCK_WAIT_MS = 20000;

// Keep in sync with orderStatuses in config/sheets.ts.
var STATUSES = {
  india: ['Order requested', 'Delivery charge pending', 'Awaiting payment', 'Payment reported', 'Paid', 'Shipped', 'Delivered', 'Cancelled'],
  international: ['Request received', 'Quote sent', 'Payment reported', 'Paid', 'Shipped', 'Delivered', 'Cancelled']
};

// Header text accepted for each field (lowercase letters and digits only).
// Exact match first. Then "header starts with alias", for aliases of 8+ characters only.
var ALIASES = {
  reference: ['reference', 'orderreference'],
  createdAt: ['createdat', 'timestamp'],
  name: ['name', 'fullname', 'yourname'],
  phone: ['mobile', 'mobilenumber', 'phone', 'phonenumber', 'whatsappnumber', 'whatsapp'],
  email: ['email', 'emailaddress'],
  address: ['address', 'fulldeliveryaddress', 'deliveryaddress'],
  city: ['city'],
  state: ['state', 'stateprovince'],
  postal: ['pincode', 'postalcode', 'zipcode', 'postcode'],
  country: ['country'],
  items: ['itemswithspecialinstructions', 'items', 'cartsummary'],
  subtotal: ['itemsubtotalinr', 'productsubtotal', 'itemsubtotal', 'subtotal'],
  deliveryCharge: ['deliverychargeinr', 'deliverycharge'],
  cargoCharge: ['cargodeliverychargeinr', 'cargochargeinr', 'cargodeliverycharge', 'cargocharge'],
  paymentLink: ['paymentlink'],
  total: ['totalinr', 'total'],
  status: ['status', 'orderstatus'],
  expectedArrival: ['expectedarrival'],
  trackingUrl: ['trackinglink', 'trackingurl'],
  notes: ['internalnotes']
};

// Header written when a Sunil-only column is missing.
var TITLES = {
  deliveryCharge: 'Delivery charge (INR)',
  cargoCharge: 'Cargo delivery charge (INR)',
  paymentLink: 'Payment link',
  status: 'Status',
  expectedArrival: 'Expected arrival',
  trackingUrl: 'Tracking link',
  notes: 'Internal notes'
};

var LOG_HEADERS = [
  'Key', 'Reference', 'Event', 'Created at', 'Claimed at', 'Recorded at',
  'WhatsApp status', 'WhatsApp detail', 'SMS status', 'SMS detail'
];

/* ------------------------------------------------------------------ */
/* Entry points                                                        */
/* ------------------------------------------------------------------ */

function doGet() {
  return respond({ ok: false, error: 'POST only.' });
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var expected = PropertiesService.getScriptProperties().getProperty('SHEETS_WEBHOOK_SECRET');
    if (!expected) return respond({ ok: false, error: 'The script secret is not set. Run generateSecret.' });
    if (!safeEqual(String(body.secret || ''), expected)) return respond({ ok: false, error: 'Unauthorized.' });

    var handlers = {
      createIndiaOrder: createIndiaOrder,
      getOrder: getOrder,
      listOrders: listOrders,
      updateOrder: updateOrder,
      claimNotification: claimNotification,
      recordNotification: recordNotification,
      listNotifications: listNotifications
    };
    var handler = handlers[body.action];
    if (!handler) return respond({ ok: false, error: 'Unknown action.' });
    return respond({ ok: true, data: handler(body) });
  } catch (err) {
    console.error(err && err.stack ? err.stack : String(err));
    return respond({ ok: false, error: err && err.message ? String(err.message) : 'Script error.' });
  }
}

/** Run once. Creates the shared secret if there is none and prints it. */
function generateSecret() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('SHEETS_WEBHOOK_SECRET')) {
    Logger.log('A secret already exists. View it in Project Settings > Script properties. Delete the property to create a new one.');
    return;
  }
  var secret = Utilities.base64EncodeWebSafe(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()).replace(/=+$/, '');
  props.setProperty('SHEETS_WEBHOOK_SECRET', secret);
  Logger.log('SHEETS_WEBHOOK_SECRET = ' + secret);
}

/** Run once. Creates the Notification Log tab and adds any missing Sunil-only columns. */
function setupSheet() {
  logSheet_();
  var india = requireSheet_(TAB_INDIA);
  var indiaCols = headerMap_(india);
  ['deliveryCharge', 'status', 'expectedArrival', 'trackingUrl', 'notes'].forEach(function (key) {
    ensureColumn_(india, indiaCols, key);
  });
  var intl = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TAB_INTERNATIONAL);
  if (intl) {
    var intlCols = headerMap_(intl);
    ['cargoCharge', 'paymentLink', 'status', 'expectedArrival', 'trackingUrl', 'notes'].forEach(function (key) {
      ensureColumn_(intl, intlCols, key);
    });
  }
  Logger.log('Sheet is ready.');
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

function createIndiaOrder(p) {
  var o = p.order || {};
  var reference = String(o.reference || '').trim().toUpperCase();
  if (!INDIA_REFERENCE_PATTERN.test(reference)) throw new Error('Invalid order reference.');
  if (!isInt_(o.subtotal) || o.subtotal < 0) throw new Error('Invalid item subtotal.');
  var charge = o.deliveryCharge === null || o.deliveryCharge === undefined ? null : o.deliveryCharge;
  if (charge !== null && (!isInt_(charge) || charge < 0)) throw new Error('Invalid delivery charge.');
  var text = {
    createdAt: clip_(o.createdAt, 40),
    name: clip_(o.name, 120),
    phone: clip_(o.phone, 30),
    email: clip_(o.email, 160),
    address: clip_(o.address, 400),
    city: clip_(o.city, 100),
    state: clip_(o.state, 80),
    postal: clip_(o.postal, 10),
    items: clip_(o.items, 5000),
    status: clip_(o.status, 60)
  };
  Object.keys(text).forEach(function (k) {
    if (!text[k]) throw new Error('Missing field: ' + k + '.');
  });

  return withLock_(function () {
    var sheet = requireSheet_(TAB_INDIA);
    var cols = headerMap_(sheet);
    var needed = ['reference', 'createdAt', 'name', 'phone', 'email', 'address', 'city', 'state', 'postal', 'items', 'subtotal', 'status'];
    var missing = needed.filter(function (k) { return !cols[k]; });
    if (missing.length) throw new Error(TAB_INDIA + ' is missing these columns: ' + missing.join(', ') + '.');
    if (charge !== null) ensureColumn_(sheet, cols, 'deliveryCharge');

    var existingRow = findRow_(sheet, cols.reference, reference);
    if (existingRow > 0) {
      var existing = readOrder_(sheet, cols, existingRow, 'india');
      return {
        duplicate: true,
        existing: { deliveryCharge: existing.deliveryCharge, total: existing.total, status: existing.status }
      };
    }

    var row = lastReferenceRow_(sheet, cols.reference) + 1;
    putText_(sheet, row, cols.reference, reference);
    Object.keys(text).forEach(function (k) { putText_(sheet, row, cols[k], text[k]); });
    sheet.getRange(row, cols.subtotal).setValue(o.subtotal);
    if (charge !== null) sheet.getRange(row, cols.deliveryCharge).setValue(charge);
    copyTotalFormula_(sheet, cols, row);
    SpreadsheetApp.flush();
    return { duplicate: false };
  });
}

function getOrder(p) {
  var reference = parseReference_(p.reference);
  var loc = locate_(reference);
  if (!loc) return { found: false };
  return { found: true, order: readOrder_(loc.sheet, loc.cols, loc.row, loc.region) };
}

function listOrders(p) {
  var limit = Math.max(1, Math.min(200, Number(p.limit) || 40));
  var tz = Session.getScriptTimeZone();
  var items = [];
  [[TAB_INDIA, 'india'], [TAB_INTERNATIONAL, 'international']].forEach(function (pair) {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(pair[0]);
    if (!sheet || sheet.getLastRow() < 2) return;
    var cols = headerMap_(sheet);
    if (!cols.reference) return;
    var last = sheet.getLastRow();
    var start = Math.max(2, last - limit + 1);
    var width = Math.max(sheet.getLastColumn(), 1);
    var rows = sheet.getRange(start, 1, last - start + 1, width).getValues();
    rows.forEach(function (vals, i) {
      var order = orderFromValues_(vals, cols, pair[0], pair[1], tz);
      if (!order.reference) return;
      items.push({
        time: timeOf_(vals[(cols.createdAt || 1) - 1]),
        seq: start + i,
        row: {
          reference: order.reference,
          region: order.region,
          name: order.name,
          status: order.status,
          subtotal: order.subtotal,
          shipping: pair[1] === 'india' ? order.deliveryCharge : order.cargoCharge,
          createdAt: order.createdAt
        }
      });
    });
  });
  items.sort(function (a, b) {
    var ta = isFinite(a.time) ? a.time : 0;
    var tb = isFinite(b.time) ? b.time : 0;
    return tb - ta || b.seq - a.seq;
  });
  return { orders: items.slice(0, limit).map(function (x) { return x.row; }) };
}

function updateOrder(p) {
  var reference = parseReference_(p.reference);
  var fields = p.fields && typeof p.fields === 'object' ? p.fields : {};
  var region = regionOf_(reference);
  var allowed = region === 'india'
    ? ['deliveryCharge', 'status', 'expectedArrival', 'trackingUrl']
    : ['cargoCharge', 'paymentLink', 'status', 'expectedArrival', 'trackingUrl'];

  var clean = {};
  Object.keys(fields).forEach(function (key) {
    if (allowed.indexOf(key) < 0) throw new Error('This field cannot be changed: ' + key + '.');
    var v = fields[key];
    if (key === 'deliveryCharge' || key === 'cargoCharge') {
      if (!isInt_(v) || v < 0 || v > 100000) throw new Error('Enter the charge in whole rupees.');
      clean[key] = { value: v, text: false };
    } else if (key === 'status') {
      if (STATUSES[region].indexOf(v) < 0) throw new Error('Unknown status: ' + clip_(v, 40) + '.');
      clean[key] = { value: v, text: true };
    } else if (key === 'paymentLink' || key === 'trackingUrl') {
      var link = clip_(v, key === 'paymentLink' ? 500 : 300);
      if (link && !/^https:\/\//i.test(link)) throw new Error('Links must start with https://');
      clean[key] = { value: link, text: true };
    } else {
      clean[key] = { value: clip_(v, 60), text: true };
    }
  });

  return withLock_(function () {
    var loc = locate_(reference);
    if (!loc) return { found: false };
    Object.keys(clean).forEach(function (key) {
      ensureColumn_(loc.sheet, loc.cols, key);
      var item = clean[key];
      if (item.text) putText_(loc.sheet, loc.row, loc.cols[key], item.value);
      else loc.sheet.getRange(loc.row, loc.cols[key]).setValue(item.value);
    });
    SpreadsheetApp.flush();
    return { found: true, order: readOrder_(loc.sheet, loc.cols, loc.row, loc.region) };
  });
}

/**
 * Claims a notification key under a lock so the same message is never sent twice.
 * new: first claim. done: every channel already sent. in-progress: another request holds it.
 * retry: an earlier attempt failed or went stale, so only the unsent channels should be tried.
 */
function claimNotification(p) {
  var key = clip_(p.key, 200);
  var reference = parseReference_(p.reference);
  var event = clip_(p.event, 60);
  if (!key || !event) throw new Error('Missing key or event.');

  return withLock_(function () {
    var sheet = logSheet_();
    var rowIndex = findRow_(sheet, 1, key);
    var nowIso = new Date().toISOString();

    if (rowIndex < 0) {
      var target = Math.max(sheet.getLastRow(), 1) + 1;
      var values = [key, reference, event, nowIso, nowIso, '', 'pending', '', 'pending', ''];
      var range = sheet.getRange(target, 1, 1, LOG_HEADERS.length);
      range.setNumberFormat('@');
      range.setValues([values]);
      SpreadsheetApp.flush();
      return { state: 'new' };
    }

    var vals = sheet.getRange(rowIndex, 1, 1, LOG_HEADERS.length).getValues()[0];
    var row = logRow_(vals);
    if (row.whatsapp.status === 'sent' && row.sms.status === 'sent') return { state: 'done', row: row };

    var claimed = timeOf_(vals[4]);
    var recorded = timeOf_(vals[5]);
    var inFlight = isFinite(claimed) && (!isFinite(recorded) || recorded < claimed) && Date.now() - claimed < CLAIM_WINDOW_MS;
    if (inFlight) return { state: 'in-progress', row: row };

    putText_(sheet, rowIndex, 5, nowIso);
    SpreadsheetApp.flush();
    return { state: 'retry', row: row };
  });
}

function recordNotification(p) {
  var key = clip_(p.key, 200);
  if (!key) throw new Error('Missing key.');
  var wa = channel_(p.whatsapp);
  var sms = channel_(p.sms);
  return withLock_(function () {
    var sheet = logSheet_();
    var rowIndex = findRow_(sheet, 1, key);
    if (rowIndex < 0) throw new Error('Unknown notification key.');
    var range = sheet.getRange(rowIndex, 6, 1, 5);
    range.setNumberFormat('@');
    range.setValues([[new Date().toISOString(), wa.status, wa.detail, sms.status, sms.detail]]);
    SpreadsheetApp.flush();
    return { recorded: true };
  });
}

function listNotifications(p) {
  var reference = parseReference_(p.reference);
  var sheet = logSheet_();
  var last = sheet.getLastRow();
  if (last < 2) return { rows: [] };
  var all = sheet.getRange(2, 1, last - 1, LOG_HEADERS.length).getValues();
  var rows = [];
  for (var i = all.length - 1; i >= 0 && rows.length < 50; i--) {
    if (String(all[i][1]).trim().toUpperCase() === reference) rows.push(logRow_(all[i]));
  }
  return { rows: rows };
}

/* ------------------------------------------------------------------ */
/* Sheet helpers                                                       */
/* ------------------------------------------------------------------ */

function norm_(s) {
  return String(s === null || s === undefined ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function requireSheet_(name) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) throw new Error('The "' + name + '" tab was not found in the Sheet.');
  return sheet;
}

/** Map of field key to 1-based column number, from row 1 headers. */
function headerMap_(sheet) {
  var width = sheet.getLastColumn();
  var cols = {};
  if (width < 1) return cols;
  var headers = sheet.getRange(1, 1, 1, width).getValues()[0].map(norm_);
  Object.keys(ALIASES).forEach(function (key) {
    var aliases = ALIASES[key];
    var found = -1;
    for (var a = 0; a < aliases.length && found < 0; a++) found = headers.indexOf(aliases[a]);
    for (var b = 0; b < aliases.length && found < 0; b++) {
      if (aliases[b].length < 8) continue;
      for (var h = 0; h < headers.length; h++) {
        if (headers[h].indexOf(aliases[b]) === 0) { found = h; break; }
      }
    }
    if (found >= 0) cols[key] = found + 1;
  });
  return cols;
}

/** Adds a Sunil-only column at the end of the header row when it is missing. */
function ensureColumn_(sheet, cols, key) {
  if (cols[key]) return cols[key];
  var title = TITLES[key];
  if (!title) throw new Error('Cannot create column: ' + key + '.');
  var col = Math.max(sheet.getLastColumn(), 0) + 1;
  sheet.getRange(1, col).setValue(title);
  cols[key] = col;
  return col;
}

function logSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(TAB_LOG);
  if (!sheet) {
    sheet = ss.insertSheet(TAB_LOG);
    sheet.getRange(1, 1, 1, LOG_HEADERS.length).setValues([LOG_HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** 1-based row of the first data row whose cell in `col` equals `value` (case-insensitive), or -1. */
function findRow_(sheet, col, value) {
  var last = sheet.getLastRow();
  if (last < 2) return -1;
  var wanted = String(value).trim().toUpperCase();
  var values = sheet.getRange(2, col, last - 1, 1).getValues();
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0]).trim().toUpperCase() === wanted) return i + 2;
  }
  return -1;
}

/** Last row that has a reference, so new orders go under pre-filled formula rows. */
function lastReferenceRow_(sheet, col) {
  var last = sheet.getLastRow();
  if (last < 2) return 1;
  var values = sheet.getRange(2, col, last - 1, 1).getValues();
  for (var i = values.length - 1; i >= 0; i--) {
    if (String(values[i][0]).trim() !== '') return i + 2;
  }
  return 1;
}

function putText_(sheet, row, col, value) {
  var cell = sheet.getRange(row, col);
  cell.setNumberFormat('@');
  cell.setValue(value);
}

/** Total stays a formula. If the row above has one and this row does not, carry it down. */
function copyTotalFormula_(sheet, cols, row) {
  if (!cols.total || row < 3) return;
  var here = sheet.getRange(row, cols.total);
  if (here.getFormula()) return;
  var above = sheet.getRange(row - 1, cols.total);
  if (above.getFormula()) above.copyTo(here);
}

function locate_(reference) {
  var region = regionOf_(reference);
  var name = region === 'india' ? TAB_INDIA : TAB_INTERNATIONAL;
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) return null;
  var cols = headerMap_(sheet);
  if (!cols.reference) return null;
  var row = findRow_(sheet, cols.reference, reference);
  return row > 0 ? { sheet: sheet, cols: cols, row: row, region: region } : null;
}

function readOrder_(sheet, cols, row, region) {
  var width = Math.max(sheet.getLastColumn(), 1);
  var vals = sheet.getRange(row, 1, 1, width).getValues()[0];
  return orderFromValues_(vals, cols, sheet.getName(), region, Session.getScriptTimeZone());
}

function orderFromValues_(vals, cols, tab, region, tz) {
  function cell(key) { return cols[key] ? vals[cols[key] - 1] : ''; }
  var subtotal = toNumber_(cell('subtotal'));
  var delivery = region === 'india' ? toNumber_(cell('deliveryCharge')) : null;
  var cargo = region === 'international' ? toNumber_(cell('cargoCharge')) : null;
  var shipping = region === 'india' ? delivery : cargo;
  return {
    reference: text_(cell('reference'), tz).toUpperCase(),
    region: region,
    tab: tab,
    createdAt: text_(cell('createdAt'), tz),
    name: text_(cell('name'), tz),
    phone: text_(cell('phone'), tz),
    email: text_(cell('email'), tz),
    country: region === 'india' ? 'India' : text_(cell('country'), tz),
    items: text_(cell('items'), tz),
    subtotal: subtotal === null ? 0 : subtotal,
    deliveryCharge: delivery,
    cargoCharge: cargo,
    paymentLink: region === 'international' ? text_(cell('paymentLink'), tz) : '',
    total: shipping === null ? null : (subtotal === null ? 0 : subtotal) + shipping,
    status: text_(cell('status'), tz),
    expectedArrival: text_(cell('expectedArrival'), tz),
    trackingUrl: text_(cell('trackingUrl'), tz)
  };
}

function logRow_(vals) {
  return {
    key: String(vals[0]),
    reference: String(vals[1]),
    event: String(vals[2]),
    createdAt: text_(vals[3]),
    whatsapp: { status: String(vals[6] || 'pending'), detail: String(vals[7] || '') },
    sms: { status: String(vals[8] || 'pending'), detail: String(vals[9] || '') }
  };
}

/* ------------------------------------------------------------------ */
/* Small utilities                                                     */
/* ------------------------------------------------------------------ */

function respond(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_WAIT_MS)) throw new Error('The Sheet is busy. Please try again.');
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function safeEqual(a, b) {
  var diff = a.length ^ b.length;
  var len = Math.max(a.length, b.length);
  for (var i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

function parseReference_(value) {
  var ref = String(value || '').trim().toUpperCase();
  if (!REFERENCE_PATTERN.test(ref)) throw new Error('Invalid order reference.');
  return ref;
}

function regionOf_(reference) {
  return reference.indexOf('YUVA-INTL-') === 0 ? 'international' : 'india';
}

function isInt_(v) {
  return typeof v === 'number' && isFinite(v) && Math.floor(v) === v;
}

function clip_(v, max) {
  return String(v === null || v === undefined ? '' : v).trim().slice(0, max);
}

function toNumber_(v) {
  if (v === '' || v === null || v === undefined) return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  var n = Number(String(v).replace(/[^0-9.\-]/g, ''));
  return String(v).replace(/[^0-9.\-]/g, '') === '' || !isFinite(n) ? null : n;
}

/** Cell value as display text. Dates become ISO, except arrival-style dates which stay readable. */
function text_(v, tz) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return isNaN(v.getTime()) ? '' : v.toISOString();
  return String(v).trim();
}

function timeOf_(v) {
  if (v instanceof Date) return v.getTime();
  return Date.parse(String(v || ''));
}

function channel_(c) {
  c = c && typeof c === 'object' ? c : {};
  return { status: clip_(c.status || 'failed', 40), detail: clip_(c.detail, 500) };
}
