// Add this file to the production Apps Script project alongside Code.gs.
function assertRazorpayLiveSheet_() {
  if (PropertiesService.getScriptProperties().getProperty('RAZORPAY_TEST_SHEET') === 'true') {
    throw new Error('Live Razorpay orders require the production order Sheet.');
  }
}

function setupRazorpayLiveSheet() {
  assertRazorpayLiveSheet_();
  withLock_(function () {
    var sheet = requireSheet_(TAB_INDIA);
    var cols = headerMap_(sheet);
    [
      'paymentStatus', 'indiaTrackingTokenHash', 'razorpayLiveEnabled', 'razorpayLiveOrder',
      'razorpayLivePayment', 'razorpayLivePaymentId', 'razorpayLiveEventId'
    ].forEach(function (key) { ensureColumn_(sheet, cols, key); });
    SpreadsheetApp.flush();
  });
  Logger.log('Live payment columns are ready.');
}

function createRazorpayLiveIndiaOrder(p) {
  assertRazorpayLiveSheet_();
  return createIndiaOrder(p);
}

function razorpayLiveCell_(loc, key) {
  return loc.cols[key] ? loc.sheet.getRange(loc.row, loc.cols[key]).getValue() : '';
}

function putRazorpayLiveCell_(loc, key, value) {
  putText_(loc.sheet, loc.row, ensureColumn_(loc.sheet, loc.cols, key), value);
}

function razorpayLiveRow_(p, requireTracking) {
  assertRazorpayLiveSheet_();
  var reference = parseReference_(p.reference);
  if (!INDIA_REFERENCE_PATTERN.test(reference)) return null;
  var loc = locate_(reference);
  if (!loc) return null;
  if (requireTracking) {
    var savedHash = String(razorpayLiveCell_(loc, 'indiaTrackingTokenHash'));
    if (!savedHash || !safeEqual(savedHash, indiaTrackingHash_(p.trackingTokenHash))) return null;
  }

  var order = readOrder_(loc.sheet, loc.cols, loc.row, 'india');
  var binding = razorpayLiveCell_(loc, 'razorpayLiveOrder');
  var record = razorpayLiveCell_(loc, 'razorpayLivePayment');
  var paymentStatus = norm_(razorpayLiveCell_(loc, 'paymentStatus'));
  var status = norm_(order.status);
  return {
    loc: loc,
    enrolled: Boolean(binding) || norm_(razorpayLiveCell_(loc, 'razorpayLiveEnabled')) === 'enabled',
    amount: order.total === null ? null : Math.round(order.total * 100),
    binding: binding ? JSON.parse(String(binding)) : null,
    record: record ? JSON.parse(String(record)) : null,
    payable: !record && ['awaitingpayment', ''].indexOf(paymentStatus) !== -1 &&
      ['awaitingpayment', 'deliverychargepending', 'orderrequested', ''].indexOf(status) !== -1
  };
}

function razorpayLiveState_(row) {
  if (!row) return { found: false };
  return {
    found: true,
    enrolled: row.enrolled,
    payable: row.payable && row.amount >= 100 && (!row.binding || row.binding.amount === row.amount),
    amount: row.binding ? row.binding.amount : row.amount,
    orderId: row.binding ? row.binding.orderId : ''
  };
}

function getRazorpayLiveOrder(p) {
  return razorpayLiveState_(razorpayLiveRow_(p, true));
}

function bindRazorpayLiveOrder(p) {
  if (!/^order_[a-zA-Z0-9]{1,64}$/.test(String(p.orderId)) || !isInt_(p.amount) || p.amount < 100) {
    throw new Error('Invalid live payment order.');
  }
  return withLock_(function () {
    var row = razorpayLiveRow_(p, true);
    if (row && row.payable && row.amount === p.amount && !row.binding) {
      row.binding = { orderId: p.orderId, amount: p.amount };
      row.enrolled = true;
      putRazorpayLiveCell_(row.loc, 'razorpayLiveOrder', JSON.stringify(row.binding));
      SpreadsheetApp.flush();
    }
    return razorpayLiveState_(row);
  });
}

function recordRazorpayLivePayment(p) {
  if (!/^pay_[a-zA-Z0-9]{1,64}$/.test(String(p.paymentId)) || !isInt_(p.amount) || p.amount < 100 ||
      (p.eventId && !/^[a-zA-Z0-9_-]{1,120}$/.test(String(p.eventId)))) {
    throw new Error('Invalid captured payment.');
  }
  return withLock_(function () {
    var row = razorpayLiveRow_(p, false);
    if (!row || !row.binding || row.binding.orderId !== p.orderId || row.binding.amount !== p.amount ||
        (row.record && row.record.paymentId !== p.paymentId)) return { outcome: 'unmatched' };

    // Commit the outcome first so a retry can finish any interrupted Sheet writes.
    var recorded = row.record;
    if (!recorded) {
      recorded = { paymentId: p.paymentId, amount: p.amount, outcome: row.payable && row.amount === p.amount ? 'paid' : 'review' };
      putRazorpayLiveCell_(row.loc, 'razorpayLivePayment', JSON.stringify(recorded));
      SpreadsheetApp.flush();
    }
    var status = norm_(razorpayLiveCell_(row.loc, 'status'));
    if (recorded.outcome === 'paid' && ['awaitingpayment', 'deliverychargepending', 'orderrequested', ''].indexOf(status) !== -1) {
      putRazorpayLiveCell_(row.loc, 'status', 'Paid');
    }
    // Avoid overwriting later manual resolution of a payment already recorded for review.
    var previousId = String(razorpayLiveCell_(row.loc, 'razorpayLivePaymentId'));
    if (!previousId) {
      putRazorpayLiveCell_(row.loc, 'paymentStatus', recorded.outcome === 'paid' ? 'Paid' : 'Payment needs review');
      putRazorpayLiveCell_(row.loc, 'razorpayLivePaymentId', p.paymentId);
    }
    if (p.eventId && !razorpayLiveCell_(row.loc, 'razorpayLiveEventId')) {
      putRazorpayLiveCell_(row.loc, 'razorpayLiveEventId', p.eventId);
    }
    SpreadsheetApp.flush();
    return { outcome: recorded.outcome };
  });
}
