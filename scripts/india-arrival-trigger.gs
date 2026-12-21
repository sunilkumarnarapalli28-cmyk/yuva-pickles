/** Add this as a separate file in the YUVA order Apps Script project. */
function installIndiaArrivalTrigger() {
  var properties = PropertiesService.getScriptProperties();
  var spreadsheetId = properties.getProperty('YUVA_ORDERS_SPREADSHEET_ID');
  var spreadsheet = spreadsheetId
    ? SpreadsheetApp.openById(spreadsheetId)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet || !spreadsheet.getSheetByName('India Orders')) {
    throw new Error('Open the YUVA order spreadsheet or set YUVA_ORDERS_SPREADSHEET_ID.');
  }
  if (!properties.getProperty('SHEETS_WEBHOOK_SECRET')) {
    throw new Error('Set the existing SHEETS_WEBHOOK_SECRET script property first.');
  }

  var alreadyInstalled = ScriptApp.getProjectTriggers().some(function (trigger) {
    return trigger.getHandlerFunction() === 'onYuvaIndiaArrivalEdit' &&
      trigger.getTriggerSourceId() === spreadsheet.getId();
  });
  if (!alreadyInstalled) {
    ScriptApp.newTrigger('onYuvaIndiaArrivalEdit').forSpreadsheet(spreadsheet).onEdit().create();
  }
}

/** Installable edit handler for one arrival date entered by the owner. */
function onYuvaIndiaArrivalEdit(event) {
  if (!event || !event.range) return;

  var cell = event.range;
  var sheet = cell.getSheet();
  if (sheet.getName() !== 'India Orders' || cell.getRow() < 2 ||
      cell.getNumRows() !== 1 || cell.getNumColumns() !== 1) return;

  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0]
    .map(function (header) { return header.toLowerCase().replace(/[^a-z0-9]/g, ''); });
  if (headers[cell.getColumn() - 1] !== 'expectedarrival') return;

  var arrival = cell.getValue();
  if (arrival === '') return;
  if (!(arrival instanceof Date) || isNaN(arrival.getTime())) {
    throw new Error('Expected arrival must be a date in Google Sheets.');
  }

  var referenceColumn = headers.findIndex(function (header) {
    return header === 'reference' || header === 'orderreference';
  }) + 1;
  if (!referenceColumn) throw new Error('The India Orders tab needs an Order reference column.');

  var reference = sheet.getRange(cell.getRow(), referenceColumn).getDisplayValue().trim();
  if (!/^YUVA-IN-\d{6}-[A-Z0-9]{4,8}$/.test(reference)) return;

  var properties = PropertiesService.getScriptProperties();
  var secret = properties.getProperty('SHEETS_WEBHOOK_SECRET');
  if (!secret) throw new Error('The existing SHEETS_WEBHOOK_SECRET script property is required.');
  var siteUrl = properties.getProperty('YUVA_SITE_URL') || 'https://yuva-pickles.yuvapickles.workers.dev';
  if (!/^https:\/\/[^/?#]+\/?$/.test(siteUrl)) throw new Error('YUVA_SITE_URL must be an HTTPS origin.');

  SpreadsheetApp.flush();
  var response = UrlFetchApp.fetch(siteUrl.replace(/\/$/, '') + '/api/internal/india-arrival', {
    method: 'post',
    contentType: 'application/json',
    followRedirects: false,
    muteHttpExceptions: true,
    payload: JSON.stringify({ reference: reference, secret: secret })
  });
  var status = response.getResponseCode();
  if (status < 200 || status >= 300) {
    throw new Error('India arrival update failed for ' + reference + ' (HTTP ' + status + ').');
  }
  var result = JSON.parse(response.getContentText());
  if (result.skipped) return;

  var notification = result.notification;
  if (!(notification && (notification.state === 'in-progress' ||
      (notification.whatsapp && notification.whatsapp.status === 'sent')))) {
    throw new Error('India arrival notification is incomplete for ' + reference + '. Check Notification Log.');
  }
}
