var TAB_INDIA = 'India Orders';
var TAB_INTERNATIONAL = 'International Orders';
var TAB_LOG = 'Notification Log';

var QUOTE_WEBHOOK_URL =
  'https://yuva-pickles.yuvapickles.workers.dev/api/internal/international-quote';

var REFERENCE_PATTERN = /^YUVA-(IN|INTL)-\d{6}-[A-Z0-9]{4,8}$/;
var INDIA_REFERENCE_PATTERN = /^YUVA-IN-\d{6}-[A-Z0-9]{4,8}$/;
var INTERNATIONAL_REFERENCE_PATTERN = /^YUVA-INTL-\d{6}-[A-Z0-9]{4,8}$/;
var TRACKING_HASH_PATTERN = /^[a-f0-9]{64}$/;
var CLAIM_WINDOW_MS = 2 * 60 * 1000;
var LOCK_WAIT_MS = 20000;

var STATUSES = {
  india: [
    'Order requested', 'Delivery charge pending', 'Awaiting payment',
    'Payment reported', 'Paid', 'Shipped', 'Delivered', 'Cancelled'
  ],
  international: [
    'Request received', 'Quote sent', 'Payment reported',
    'Paid', 'Shipped', 'Delivered', 'Cancelled'
  ]
};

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
  notes: ['internalnotes'],
  trackingTokenHash: ['websitetrackingtokenhash'],
  paymentStatus: ['paymentstatus'],
  indiaWhatsAppConsent: ['indiawhatsappconsent'],
  razorpayTestOrder: ['razorpaytestorder'],
  razorpayTestPaymentId: ['razorpaytestpaymentid'],
  razorpayLiveEnabled: ['razorpaylivecheckout'],
  razorpayLiveOrder: ['razorpayliveorder'],
  razorpayLivePayment: ['razorpaylivepaymentrecord'],
  razorpayLivePaymentId: ['razorpaylivepaymentid'],
  razorpayLiveEventId: ['razorpaylivewebhookeventid'],
  indiaTrackingTokenHash: ['indiatrackingtokenhash']
};

var TITLES = {
  deliveryCharge: 'Delivery charge (INR)',
  cargoCharge: 'Cargo delivery charge (INR)',
  paymentLink: 'Payment link',
  status: 'Status',
  expectedArrival: 'Expected arrival',
  trackingUrl: 'Tracking link',
  notes: 'Internal notes',
  trackingTokenHash: 'Website tracking token hash',
  paymentStatus: 'Payment status',
  indiaWhatsAppConsent: 'India WhatsApp consent',
  razorpayTestOrder: 'Razorpay test order',
  razorpayTestPaymentId: 'Razorpay test payment ID',
  razorpayLiveEnabled: 'Razorpay live checkout',
  razorpayLiveOrder: 'Razorpay live order',
  razorpayLivePayment: 'Razorpay live payment record',
  razorpayLivePaymentId: 'Razorpay live payment ID',
  razorpayLiveEventId: 'Razorpay live webhook event ID',
  indiaTrackingTokenHash: 'India tracking token hash'
};

var LOG_HEADERS = [
  'Key', 'Reference', 'Event', 'Created at', 'Claimed at', 'Recorded at',
  'WhatsApp status', 'WhatsApp detail', 'SMS status', 'SMS detail'
];

function openYuvaSheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEETS_SPREADSHEET_ID');
  if (!id) throw new Error('Set SHEETS_SPREADSHEET_ID in Apps Script project settings.');
  return SpreadsheetApp.openById(id);
}

function doGet() {
  return respond({ ok: false, error: 'POST only.' });
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var expected = PropertiesService.getScriptProperties().getProperty('SHEETS_WEBHOOK_SECRET');

    if (!expected) {
      return respond({ ok: false, error: 'The script secret is not set. Run generateSecret.' });
    }
    if (!safeEqual(String(body.secret || ''), expected)) {
      return respond({ ok: false, error: 'Unauthorized.' });
    }

    var handlers = {
      createIndiaOrder: createIndiaOrder,
      createTrackedIndiaOrder: createTrackedIndiaOrder,
      createRazorpayTestIndiaOrder: createRazorpayTestIndiaOrder,
      getRazorpayTestOrder: getRazorpayTestOrder,
      bindRazorpayTestOrder: bindRazorpayTestOrder,
      recordRazorpayTestPayment: recordRazorpayTestPayment,
      createRazorpayLiveIndiaOrder: createRazorpayLiveIndiaOrder,
      getRazorpayLiveOrder: getRazorpayLiveOrder,
      bindRazorpayLiveOrder: bindRazorpayLiveOrder,
      recordRazorpayLivePayment: recordRazorpayLivePayment,
      getIndiaOrderStatus: getIndiaOrderStatus,
      createInternationalOrder: createInternationalOrder,
      getInternationalOrderStatus: getInternationalOrderStatus,
      getOrder: getOrder,
      listOrders: listOrders,
      updateOrder: updateOrder,
      claimNotification: claimNotification,
      recordNotification: recordNotification,
      listNotifications: listNotifications
    };

    if (!Object.prototype.hasOwnProperty.call(handlers, body.action)) {
      return respond({ ok: false, error: 'Unknown action.' });
    }

    return respond({ ok: true, data: handlers[body.action](body) });
  } catch (err) {
    console.error(err && err.stack ? err.stack : String(err));
    return respond({
      ok: false,
      error: err && err.message ? String(err.message) : 'Script error.'
    });
  }
}

function generateSecret() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('SHEETS_WEBHOOK_SECRET')) {
    Logger.log('A secret already exists. View it in Project Settings > Script properties.');
    return;
  }
  var secret = Utilities.base64EncodeWebSafe(
    Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()
  ).replace(/=+$/, '');
  props.setProperty('SHEETS_WEBHOOK_SECRET', secret);
  Logger.log('Secret created. Open Project Settings > Script properties to copy it.');
}

function setupSheet() {
  logSheet_();

  var india = requireSheet_(TAB_INDIA);
  var indiaCols = headerMap_(india);
  [
    'deliveryCharge', 'status', 'expectedArrival', 'trackingUrl', 'notes',
    'paymentStatus', 'indiaTrackingTokenHash', 'indiaWhatsAppConsent'
  ].forEach(function (key) {
    ensureColumn_(india, indiaCols, key);
  });

  var intl = openYuvaSheet_().getSheetByName(TAB_INTERNATIONAL);
  if (intl) {
    var intlCols = headerMap_(intl);
    [
      'cargoCharge', 'paymentLink', 'status', 'expectedArrival',
      'trackingUrl', 'notes', 'trackingTokenHash'
    ].forEach(function (key) {
      ensureColumn_(intl, intlCols, key);
    });
  }
  Logger.log('Sheet is ready.');
}

function createIndiaOrder(p) {
  var o = p.order || {};
  var reference = String(o.reference || '').trim().toUpperCase();
  if (!INDIA_REFERENCE_PATTERN.test(reference)) throw new Error('Invalid order reference.');
  if (!isInt_(o.subtotal) || o.subtotal < 0) throw new Error('Invalid item subtotal.');
  var charge = o.deliveryCharge === null || o.deliveryCharge === undefined ? null : o.deliveryCharge;
  if (charge !== null && (!isInt_(charge) || charge < 0)) throw new Error('Invalid delivery charge.');
  var liveCheckout = p.action === 'createRazorpayLiveIndiaOrder';
  var tracked = p.action === 'createTrackedIndiaOrder' || p.action === 'createRazorpayTestIndiaOrder' || liveCheckout;
  var trackingHash = tracked ? indiaTrackingHash_(o.trackingTokenHash) : '';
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
      var savedHash = cols.indiaTrackingTokenHash
        ? String(sheet.getRange(existingRow, cols.indiaTrackingTokenHash).getValue())
        : '';
      if ((trackingHash || savedHash) && (!trackingHash || !savedHash || !safeEqual(savedHash, trackingHash))) {
        throw new Error('The order reference is already in use.');
      }
      var existing = readOrder_(sheet, cols, existingRow, 'india');
      return {
        duplicate: true,
        trackingSaved: Boolean(savedHash),
        existing: { deliveryCharge: existing.deliveryCharge, total: existing.total, status: existing.status }
      };
    }

    var row = lastReferenceRow_(sheet, cols.reference) + 1;
    if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 1);
    Object.keys(text).forEach(function (k) { putText_(sheet, row, cols[k], text[k]); });
    sheet.getRange(row, cols.subtotal).setValue(o.subtotal);
    if (charge !== null) sheet.getRange(row, cols.deliveryCharge).setValue(charge);
    else if (cols.deliveryCharge) sheet.getRange(row, cols.deliveryCharge).clearContent();
    if (trackingHash) {
      putText_(sheet, row, ensureColumn_(sheet, cols, 'indiaTrackingTokenHash'), trackingHash);
      putText_(sheet, row, ensureColumn_(sheet, cols, 'paymentStatus'), 'Awaiting payment');
    }
    if (liveCheckout) putText_(sheet, row, ensureColumn_(sheet, cols, 'razorpayLiveEnabled'), 'Enabled');
    if (o.whatsappConsent === true) putText_(sheet, row, ensureColumn_(sheet, cols, 'indiaWhatsAppConsent'), 'Yes');
    copyTotalFormula_(sheet, cols, row);
    SpreadsheetApp.flush();
    putText_(sheet, row, cols.reference, reference);
    SpreadsheetApp.flush();
    return { duplicate: false, trackingSaved: Boolean(trackingHash) };
  });
}

function indiaTrackingHash_(value) {
  if (typeof value !== 'string' || !TRACKING_HASH_PATTERN.test(value)) {
    throw new Error('Invalid tracking token hash.');
  }
  return value;
}

function createTrackedIndiaOrder(p) {
  return createIndiaOrder(p);
}

function assertRazorpayTestSheet_() {
  if (PropertiesService.getScriptProperties().getProperty('RAZORPAY_TEST_SHEET') !== 'true') {
    throw new Error('Razorpay test operations require a separate test Sheet.');
  }
}

// Run once in the new test project with the test spreadsheet ID in Script properties.
function setupRazorpayTestSheet() {
  assertRazorpayTestSheet_();
  var spreadsheet = openYuvaSheet_();
  var sheet = spreadsheet.getSheetByName(TAB_INDIA) || spreadsheet.insertSheet(TAB_INDIA);
  if (sheet.getLastRow() === 0) {
    var headers = [
      'Reference', 'Created at', 'Name', 'Phone', 'Email', 'Address', 'City', 'State',
      'PIN code', 'Items', 'Subtotal', 'Delivery charge (INR)', 'Status', 'Payment status',
      'Expected arrival', 'India tracking token hash', 'Razorpay test order', 'Razorpay test payment ID'
    ];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  setupSheet();
}

function createRazorpayTestIndiaOrder(p) {
  assertRazorpayTestSheet_();
  return createIndiaOrder(p);
}

function razorpayTestRow_(p) {
  assertRazorpayTestSheet_();
  var tracking = getIndiaOrderStatus(p);
  if (!tracking.found) return null;
  var loc = locate_(tracking.order.reference);
  var payable = tracking.order.paymentStatus === 'Awaiting payment' &&
    ['awaitingpayment', 'orderrequested', 'deliverychargepending', ''].indexOf(norm_(tracking.order.status)) !== -1;
  var amount = tracking.order.total === null ? null : Math.round(tracking.order.total * 100);
  var cell = loc.cols.razorpayTestOrder
    ? String(loc.sheet.getRange(loc.row, loc.cols.razorpayTestOrder).getValue())
    : '';
  return { loc: loc, payable: payable, amount: amount, binding: cell ? JSON.parse(cell) : null };
}

function razorpayTestState_(row) {
  if (!row) return { found: false };
  return {
    found: true,
    payable: row.payable && (!row.binding || row.amount === row.binding.amount),
    amount: row.binding ? row.binding.amount : row.amount,
    orderId: row.binding ? row.binding.orderId : ''
  };
}

function getRazorpayTestOrder(p) {
  return razorpayTestState_(razorpayTestRow_(p));
}

function bindRazorpayTestOrder(p) {
  if (!/^order_[a-zA-Z0-9]+$/.test(String(p.candidate)) || !isInt_(p.amount) || p.amount < 100) {
    throw new Error('Invalid Razorpay test order.');
  }
  return withLock_(function () {
    var row = razorpayTestRow_(p);
    if (row && row.payable && row.amount === p.amount && !row.binding) {
      var col = ensureColumn_(row.loc.sheet, row.loc.cols, 'razorpayTestOrder');
      row.binding = { orderId: p.candidate, amount: p.amount };
      putText_(row.loc.sheet, row.loc.row, col, JSON.stringify(row.binding));
      SpreadsheetApp.flush();
    }
    return razorpayTestState_(row);
  });
}

function recordRazorpayTestPayment(p) {
  if (!/^pay_[a-zA-Z0-9]+$/.test(String(p.paymentId))) throw new Error('Invalid Razorpay test payment.');
  return withLock_(function () {
    var row = razorpayTestRow_(p);
    if (!row || !row.binding || row.binding.orderId !== p.orderId || row.binding.amount !== p.amount || row.amount !== p.amount) {
      return { paid: false };
    }
    var loc = row.loc;
    var paymentCol = ensureColumn_(loc.sheet, loc.cols, 'razorpayTestPaymentId');
    var recordedId = String(loc.sheet.getRange(loc.row, paymentCol).getValue());
    if (recordedId && recordedId !== p.paymentId) throw new Error('A different payment is already recorded.');
    if (!recordedId && !row.payable) return { paid: false };
    if (!recordedId) {
      putText_(loc.sheet, loc.row, paymentCol, p.paymentId);
      SpreadsheetApp.flush();
    }
    var status = norm_(loc.sheet.getRange(loc.row, loc.cols.status).getValue());
    if (['awaitingpayment', 'orderrequested', 'deliverychargepending', ''].indexOf(status) !== -1) {
      putText_(loc.sheet, loc.row, loc.cols.status, 'Paid');
    }
    putText_(loc.sheet, loc.row, ensureColumn_(loc.sheet, loc.cols, 'paymentStatus'), 'Paid');
    SpreadsheetApp.flush();
    return { paid: true };
  });
}

function getIndiaOrderStatus(p) {
  var reference = parseReference_(p.reference);
  if (!INDIA_REFERENCE_PATTERN.test(reference)) return { found: false };
  var hash = indiaTrackingHash_(p.trackingTokenHash);
  var loc = locate_(reference);
  if (!loc || !loc.cols.indiaTrackingTokenHash) return { found: false };

  var savedHash = String(loc.sheet.getRange(loc.row, loc.cols.indiaTrackingTokenHash).getValue());
  if (!savedHash || !safeEqual(savedHash, hash)) return { found: false };

  var order = readOrder_(loc.sheet, loc.cols, loc.row, 'india');
  var payment = loc.cols.paymentStatus
    ? norm_(loc.sheet.getRange(loc.row, loc.cols.paymentStatus).getValue())
    : '';
  var status = norm_(order.status);
  var expectedArrival = loc.cols.expectedArrival
    ? loc.sheet.getRange(loc.row, loc.cols.expectedArrival).getDisplayValue().trim()
    : '';
  var liveOrder = loc.cols.razorpayLiveOrder && Boolean(loc.sheet.getRange(loc.row, loc.cols.razorpayLiveOrder).getValue());
  var liveEnrolled = loc.cols.razorpayLiveEnabled && norm_(loc.sheet.getRange(loc.row, loc.cols.razorpayLiveEnabled).getValue()) === 'enabled';
  var paymentStatus = payment === 'paymentneedsreview' ? 'Payment needs review'
    : payment === 'paid' || status === 'paid' ? 'Paid'
    : status === 'cancelled' ? 'Cancelled'
    : payment === 'paymentreported' || status === 'paymentreported' ? 'Payment reported'
    : order.total === null ? 'Awaiting total'
    : 'Awaiting payment';

  return { found: true, order: {
    reference: order.reference,
    items: order.items,
    subtotal: order.subtotal,
    deliveryCharge: order.deliveryCharge,
    total: order.total,
    status: order.status,
    paymentStatus: paymentStatus,
    razorpayLive: Boolean(liveOrder || liveEnrolled),
    expectedArrival: expectedArrival
  } };
}

function createInternationalOrder(p) {
  var o = p.order || {};
  var reference = parseReference_(o.reference);
  if (!INTERNATIONAL_REFERENCE_PATTERN.test(reference)) {
    throw new Error('Invalid international reference.');
  }

  var tokenHash = String(o.trackingTokenHash || '');
  if (!TRACKING_HASH_PATTERN.test(tokenHash)) throw new Error('Invalid order tracking token.');
  if (typeof o.subtotal !== 'number' || !isFinite(o.subtotal) || o.subtotal < 0) {
    throw new Error('Invalid item subtotal.');
  }

  var createdAt = new Date(o.createdAt);
  if (!o.createdAt || isNaN(createdAt.getTime())) throw new Error('Invalid order timestamp.');

  var fields = {
    name: clip_(o.name, 120),
    phone: clip_(o.phone, 30),
    email: clip_(o.email, 160),
    country: clip_(o.country, 100),
    address: clip_(o.address, 400),
    city: clip_(o.city, 100),
    state: clip_(o.state, 80),
    postal: clip_(o.postal, 30),
    items: clip_(o.items, 20000)
  };

  ['name', 'phone', 'email', 'country', 'address', 'city', 'items'].forEach(function (key) {
    if (!fields[key]) throw new Error('Missing field: ' + key + '.');
  });
  if (!/^\+[1-9][0-9]{6,14}$/.test(fields.phone)) {
    throw new Error('Enter a WhatsApp number with its country code.');
  }
  if (/^(india|in)$/i.test(fields.country)) {
    throw new Error('Use India checkout for an India address.');
  }

  return withLock_(function () {
    var sheet = requireSheet_(TAB_INTERNATIONAL);
    var cols = headerMap_(sheet);
    var required = ['reference', 'createdAt', 'subtotal', 'total'].concat(Object.keys(fields));
    var missing = required.filter(function (key) { return !cols[key]; });
    if (missing.length) {
      throw new Error(TAB_INTERNATIONAL + ' is missing these columns: ' + missing.join(', ') + '.');
    }
    ['cargoCharge', 'expectedArrival', 'status', 'trackingTokenHash'].forEach(function (key) {
      ensureColumn_(sheet, cols, key);
    });

    var existingRow = findRow_(sheet, cols.reference, reference);
    if (existingRow > 0) {
      var storedHash = String(sheet.getRange(existingRow, cols.trackingTokenHash).getValue());
      if (!safeEqual(storedHash, tokenHash)) {
        throw new Error('The order reference is already in use.');
      }
      return { duplicate: true };
    }

    var row = lastReferenceRow_(sheet, cols.reference) + 1;
    if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 1);
    Object.keys(fields).forEach(function (key) {
      putInternationalText_(sheet, row, cols[key], fields[key]);
    });
    sheet.getRange(row, cols.createdAt).setNumberFormat('yyyy-mm-dd hh:mm:ss').setValue(createdAt);
    sheet.getRange(row, cols.subtotal).setValue(o.subtotal);
    putText_(sheet, row, cols.status, 'Request received');
    putText_(sheet, row, cols.trackingTokenHash, tokenHash);
    ensureInternationalTotal_(sheet, cols, row);

    // Write the reference last so a partial write can be retried.
    SpreadsheetApp.flush();
    putText_(sheet, row, cols.reference, reference);
    SpreadsheetApp.flush();
    return { duplicate: false };
  });
}

function getInternationalOrderStatus(p) {
  var reference = parseReference_(p.reference);
  var tokenHash = String(p.trackingTokenHash || '');
  if (!INTERNATIONAL_REFERENCE_PATTERN.test(reference) || !TRACKING_HASH_PATTERN.test(tokenHash)) {
    return { found: false };
  }

  var loc = locate_(reference);
  if (!loc || !loc.cols.trackingTokenHash) return { found: false };
  var storedHash = String(loc.sheet.getRange(loc.row, loc.cols.trackingTokenHash).getValue());
  if (!safeEqual(storedHash, tokenHash)) return { found: false };

  var order = readOrder_(loc.sheet, loc.cols, loc.row, loc.region);
  return {
    found: true,
    order: {
      reference: order.reference,
      items: order.items,
      subtotal: order.subtotal,
      cargoCharge: order.cargoCharge,
      total: order.total,
      expectedArrival: order.expectedArrival,
      status: order.status
    }
  };
}

function installInternationalQuoteTrigger() {
  var ss = openYuvaSheet_();
  var exists = ScriptApp.getProjectTriggers().some(function (trigger) {
    return trigger.getHandlerFunction() === 'onInternationalQuoteEdit' &&
      trigger.getTriggerSourceId() === ss.getId();
  });
  if (!exists) {
    ScriptApp.newTrigger('onInternationalQuoteEdit').forSpreadsheet(ss).onEdit().create();
  }
  Logger.log('The international quote edit trigger is installed.');
}

function onInternationalQuoteEdit(e) {
  if (!e || !e.range) return;
  var sheet = e.range.getSheet();
  if (sheet.getName() !== TAB_INTERNATIONAL) return;

  var cols = headerMap_(sheet);
  if (!cols.reference || !cols.cargoCharge || !cols.expectedArrival || !cols.trackingTokenHash) {
    return;
  }

  var firstColumn = e.range.getColumn();
  var lastColumn = e.range.getLastColumn();
  var quoteColumnEdited = [cols.cargoCharge, cols.expectedArrival].some(function (column) {
    return column >= firstColumn && column <= lastColumn;
  });
  if (!quoteColumnEdited) return;

  var firstRow = Math.max(2, e.range.getRow());
  var lastRow = e.range.getLastRow();
  if (lastRow < firstRow) return;

  var rows = sheet.getRange(firstRow, 1, lastRow - firstRow + 1, sheet.getLastColumn()).getValues();
  var secret = PropertiesService.getScriptProperties().getProperty('SHEETS_WEBHOOK_SECRET');
  if (!secret) throw new Error('The Sheets webhook secret is missing.');

  var failures = [];
  rows.forEach(function (values) {
    if (!values[cols.trackingTokenHash - 1]) return;
    var cargo = values[cols.cargoCharge - 1];
    var arrival = values[cols.expectedArrival - 1];
    var reference = String(values[cols.reference - 1]).trim().toUpperCase();
    var status = cols.status ? values[cols.status - 1] : '';

    if (!INTERNATIONAL_REFERENCE_PATTERN.test(reference)) return;
    if (['Paid', 'Shipped', 'Delivered', 'Cancelled'].indexOf(status) >= 0) return;
    if (typeof cargo !== 'number' || !isFinite(cargo) || cargo < 0 || !String(arrival).trim()) return;

    try {
      var response = UrlFetchApp.fetch(QUOTE_WEBHOOK_URL, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ secret: secret, reference: reference }),
        muteHttpExceptions: true,
        followRedirects: false
      });
      var code = response.getResponseCode();
      if (code < 200 || code >= 300 || JSON.parse(response.getContentText()).ok !== true) {
        failures.push(reference);
      }
    } catch (error) {
      failures.push(reference);
    }
  });

  if (failures.length) {
    throw new Error('Quote notification could not be queued for: ' + failures.join(', '));
  }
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
    var sheet = openYuvaSheet_().getSheetByName(pair[0]);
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

  return { orders: items.slice(0, limit).map(function (item) { return item.row; }) };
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
    var value = fields[key];

    if (key === 'deliveryCharge' || key === 'cargoCharge') {
      if (!isInt_(value) || value < 0 || value > 100000) {
        throw new Error('Enter the charge in whole rupees.');
      }
      clean[key] = { value: value, text: false };
    } else if (key === 'status') {
      if (STATUSES[region].indexOf(value) < 0) {
        throw new Error('Unknown status: ' + clip_(value, 40) + '.');
      }
      clean[key] = { value: value, text: true };
    } else if (key === 'paymentLink' || key === 'trackingUrl') {
      var link = clip_(value, key === 'paymentLink' ? 500 : 300);
      if (link && !/^https:\/\//i.test(link)) throw new Error('Links must start with https://');
      clean[key] = { value: link, text: true };
    } else {
      clean[key] = { value: clip_(value, 60), text: true };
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
    if (row.whatsapp.status === 'sent' && row.sms.status === 'sent') {
      return { state: 'done', row: row };
    }

    var claimed = timeOf_(vals[4]);
    var recorded = timeOf_(vals[5]);
    var inFlight = isFinite(claimed) && (!isFinite(recorded) || recorded < claimed) &&
      Date.now() - claimed < CLAIM_WINDOW_MS;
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

function norm_(value) {
  return String(value === null || value === undefined ? '' : value)
    .toLowerCase().replace(/[^a-z0-9]/g, '');
}

function requireSheet_(name) {
  var sheet = openYuvaSheet_().getSheetByName(name);
  if (!sheet) throw new Error('The "' + name + '" tab was not found in the Sheet.');
  return sheet;
}

function headerMap_(sheet) {
  var width = sheet.getLastColumn();
  var cols = {};
  if (width < 1) return cols;

  var headers = sheet.getRange(1, 1, 1, width).getValues()[0].map(norm_);
  Object.keys(ALIASES).forEach(function (key) {
    var aliases = ALIASES[key];
    var found = -1;
    for (var a = 0; a < aliases.length && found < 0; a++) {
      found = headers.indexOf(aliases[a]);
    }
    for (var b = 0; b < aliases.length && found < 0; b++) {
      if (aliases[b].length < 8) continue;
      for (var h = 0; h < headers.length; h++) {
        if (headers[h].indexOf(aliases[b]) === 0) {
          found = h;
          break;
        }
      }
    }
    if (found >= 0) cols[key] = found + 1;
  });
  return cols;
}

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
  var ss = openYuvaSheet_();
  var sheet = ss.getSheetByName(TAB_LOG);
  if (!sheet) {
    sheet = ss.insertSheet(TAB_LOG);
    sheet.getRange(1, 1, 1, LOG_HEADERS.length).setValues([LOG_HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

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

function putInternationalText_(sheet, row, col, value) {
  var cell = sheet.getRange(row, col);
  cell.setNumberFormat('@');
  if (value) {
    cell.setRichTextValue(SpreadsheetApp.newRichTextValue().setText(value).build());
  } else {
    cell.clearContent();
  }
}

function copyTotalFormula_(sheet, cols, row) {
  if (!cols.total || row < 3) return;
  var here = sheet.getRange(row, cols.total);
  if (here.getFormula()) return;
  var above = sheet.getRange(row - 1, cols.total);
  if (above.getFormula()) above.copyTo(here);
}

function ensureInternationalTotal_(sheet, cols, row) {
  var total = sheet.getRange(row, cols.total);
  if (total.getFormula()) return;

  var firstFormula = sheet.getRange(2, cols.total).getFormula();
  if (/^=\s*ARRAYFORMULA\s*\(/i.test(firstFormula)) return;

  var cargo = 'RC[' + (cols.cargoCharge - cols.total) + ']';
  var subtotal = 'RC[' + (cols.subtotal - cols.total) + ']';
  total.setFormulaR1C1('=IF(ISNUMBER(' + cargo + '),ROUND(' + subtotal + '+' + cargo + ',2),"")');
}

function locate_(reference) {
  var region = regionOf_(reference);
  var name = region === 'india' ? TAB_INDIA : TAB_INTERNATIONAL;
  var sheet = openYuvaSheet_().getSheetByName(name);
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
  var capturedPaise = null;
  var liveRecord = region === 'india' ? cell('razorpayLivePayment') : '';
  if (liveRecord) {
    try {
      var recorded = JSON.parse(String(liveRecord));
      capturedPaise = isInt_(recorded.amount) && recorded.amount > 0 ? recorded.amount : 0;
    } catch (err) {
      capturedPaise = 0;
    }
  }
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
    paymentStatus: text_(cell('paymentStatus'), tz),
    indiaWhatsAppConsent: region === 'india' && norm_(cell('indiaWhatsAppConsent')) === 'yes',
    capturedPaise: capturedPaise,
    expectedArrival: arrivalText_(cell('expectedArrival'), tz),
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

function respond(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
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
  for (var i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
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

function isInt_(value) {
  return typeof value === 'number' && isFinite(value) && Math.floor(value) === value;
}

function clip_(value, max) {
  return String(value === null || value === undefined ? '' : value).trim().slice(0, max);
}

function toNumber_(value) {
  if (value === '' || value === null || value === undefined) return null;
  if (typeof value === 'number') return isFinite(value) ? value : null;
  var cleaned = String(value).replace(/[^0-9.\-]/g, '');
  var number = Number(cleaned);
  return cleaned === '' || !isFinite(number) ? null : number;
}

function text_(value, tz) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return isNaN(value.getTime()) ? '' : value.toISOString();
  return String(value).trim();
}

function arrivalText_(value, timezone) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, timezone || Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return text_(value, timezone);
}

function timeOf_(value) {
  if (value instanceof Date) return value.getTime();
  return Date.parse(String(value || ''));
}

function channel_(value) {
  var channel = value && typeof value === 'object' ? value : {};
  return { status: clip_(channel.status || 'failed', 40), detail: clip_(channel.detail, 500) };
}
