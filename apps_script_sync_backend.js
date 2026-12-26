/**
 * Google Apps Script backend for BarStock Forecast live sync.
 * Attach this script to your Google Sheet (Extensions -> Apps Script)
 * and deploy as a Web App (Execute as: Me, Who has access: Anyone with link or Anyone).
 */
const SHEET_TAB_NAME = 'BarStock_Sync';
const HISTORY_TAB_NAME = 'BarStock_History';

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || 'pull';
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const syncSheet = ensureSheet_(ss, SHEET_TAB_NAME, [
      'id', 'name', 'category', 'unit', 'currentStock',
      'avgDailyUsage', 'bufferPct', 'unitPrice', 'updatedAt'
    ]);
    const historySheet = ensureSheet_(ss, HISTORY_TAB_NAME, [
      'snapshotId', 'savedAt', 'currency', 'itemCount', 'totalOrderCost', 'payloadJson'
    ]);

    if (action === 'ping') {
      return jsonResponse_({ ok: true, sheetName: ss.getName(), updatedAt: new Date().toISOString() });
    }

    const items = readItemsFromSheet_(syncSheet);
    const history = readHistoryFromSheet_(historySheet);

    return jsonResponse_({
      ok: true,
      sheetName: ss.getName(),
      syncedAt: new Date().toISOString(),
      items: items,
      history: history
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || '{}';
    const payload = JSON.parse(raw);
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    const syncSheet = ensureSheet_(ss, SHEET_TAB_NAME, [
      'id', 'name', 'category', 'unit', 'currentStock',
      'avgDailyUsage', 'bufferPct', 'unitPrice', 'updatedAt'
    ]);
    const historySheet = ensureSheet_(ss, HISTORY_TAB_NAME, [
      'snapshotId', 'savedAt', 'currency', 'itemCount', 'totalOrderCost', 'payloadJson'
    ]);

    if (Array.isArray(payload.items)) {
      writeItemsToSheet_(syncSheet, payload.items);
    }

    if (payload.snapshot && payload.snapshot.id) {
      appendHistorySnapshot_(historySheet, payload.snapshot);
    }

    return jsonResponse_({
      ok: true,
      syncedAt: new Date().toISOString(),
      itemCount: Array.isArray(payload.items) ? payload.items.length : 0
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  }
}

function ensureSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
  }
  return sheet;
}

function readItemsFromSheet_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const rows = sheet.getRange(2, 1, lastRow - 1, 9).getValues();
  return rows
    .filter(r => r[1]) // require item name
    .map(r => ({
      id: String(r[0] || Utilities.getUuid()),
      name: String(r[1] || ''),
      category: String(r[2] || 'Other'),
      unit: String(r[3] || 'unit'),
      currentStock: Number(r[4]) || 0,
      avgDailyUsage: Number(r[5]) || 0,
      bufferPct: Number(r[6]) || 15,
      unitPrice: Number(r[7]) || 0
    }));
}

function writeItemsToSheet_(sheet, items) {
  const now = new Date().toISOString();
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, 9).clearContent();
  }
  if (!items.length) return;
  const rows = items.map(item => [
    String(item.id || ''),
    String(item.name || ''),
    String(item.category || 'Other'),
    String(item.unit || 'unit'),
    Number(item.currentStock) || 0,
    Number(item.avgDailyUsage) || 0,
    Number(item.bufferPct) || 15,
    Number(item.unitPrice) || 0,
    now
  ]);
  sheet.getRange(2, 1, rows.length, 9).setValues(rows);
}

function readHistoryFromSheet_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const rows = sheet.getRange(2, 1, lastRow - 1, 6).getValues();
  return rows
    .filter(r => r[0])
    .map(r => {
      let parsed = {};
      try { parsed = JSON.parse(String(r[5] || '{}')); } catch (e) {}
      return {
        id: String(r[0]),
        savedAt: String(r[1] || ''),
        currency: String(r[2] || 'AED'),
        itemCount: Number(r[3]) || 0,
        totalOrderCost: Number(r[4]) || 0,
        lines: Array.isArray(parsed.lines) ? parsed.lines : [],
        note: String(parsed.note || '')
      };
    })
    .slice(-50)
    .reverse();
}

function appendHistorySnapshot_(sheet, snap) {
  const existing = sheet.getLastRow() > 1
    ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues().flat()
    : [];
  if (existing.indexOf(String(snap.id)) !== -1) return;
  sheet.appendRow([
    String(snap.id),
    String(snap.savedAt || new Date().toISOString()),
    String(snap.currency || 'AED'),
    Number(snap.itemCount) || 0,
    Number(snap.totalOrderCost) || 0,
    JSON.stringify({ lines: snap.lines || [], note: snap.note || '' })
  ]);
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}