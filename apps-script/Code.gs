/************************************************************
 * ORDER SABUN PRO — Database Google Sheets (Apps Script)
 *
 * Cara pasang:
 * 1. Buka Google Sheets, buat spreadsheet baru (misal "Database OrderSabun Pro").
 * 2. Menu Extensions / Ekstensi > Apps Script.
 * 3. Hapus kode contoh, tempel seluruh kode ini, lalu Save.
 * 4. Pilih fungsi setup lalu klik Run/Jalankan (izinkan akses).
 * 5. Deploy > New deployment > Web app:
 *      - Execute as: Me / Saya
 *      - Who has access: Anyone / Siapa saja
 *    lalu Deploy dan salin URL yang berakhiran /exec.
 * 6. Di aplikasi OrderSabun Pro: tekan ikon awan di kanan atas,
 *    tempel URL, kode rahasia sudah terisi otomatis, lalu
 *    tekan "Tes Koneksi & Hubungkan".
 ************************************************************/

// Kode rahasia (harus sama dengan yang di aplikasi)
const SECRET_TOKEN = 'firmanfirdaus';

// Biarkan kosong jika script ini dibuat dari menu Extensions > Apps Script
// di dalam spreadsheet yang sama.
const SPREADSHEET_ID = '';

// Daftar tabel: nama sheet + kolom + tipe data
const TABLES = {
  orders: {
    sheet: 'Pesanan',
    columns: [
      ['id', 'string'], ['marketplace', 'string'], ['size', 'string'],
      ['qty', 'number'], ['note', 'string'], ['time', 'string'],
      ['date', 'string'], ['dateISO', 'string']
    ]
  },
  notes: {
    sheet: 'Catatan',
    columns: [['id', 'string'], ['text', 'string'], ['date', 'string']]
  },
  announcements: {
    sheet: 'Pengumuman',
    columns: [
      ['id', 'string'], ['type', 'string'], ['text', 'string'],
      ['targetTab', 'string'], ['time', 'string']
    ]
  },
  assets: {
    sheet: 'Aset',
    columns: [
      ['id', 'string'], ['name', 'string'], ['category', 'string'],
      ['qty', 'number'], ['unit', 'string'], ['minStock', 'number'],
      ['targetStock', 'number'], ['price', 'number'],
      ['note', 'string'], ['updatedAt', 'number']
    ]
  },
  shopping: {
    sheet: 'DaftarBelanja',
    columns: [
      ['id', 'string'], ['name', 'string'], ['qty', 'number'],
      ['unit', 'string'], ['price', 'number'], ['note', 'string']
    ]
  },
  shoppingHistory: {
    sheet: 'RiwayatBelanja',
    columns: [
      ['id', 'string'], ['name', 'string'], ['qty', 'number'],
      ['unit', 'string'], ['unitPrice', 'number'], ['total', 'number'],
      ['source', 'string'], ['date', 'string'], ['dateISO', 'string']
    ]
  },
  suppliers: {
    sheet: 'Suplayer',
    columns: [
      ['id', 'string'], ['name', 'string'], ['phone', 'string'],
      ['category', 'string'], ['address', 'string'],
      ['note', 'string'], ['updatedAt', 'number']
    ]
  }
};

const STOK_SHEET = 'Stok';

/* ---------- Fungsi utilitas ---------- */

function getSpreadsheet_() {
  if (SPREADSHEET_ID) return SpreadsheetApp.openById(SPREADSHEET_ID);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Spreadsheet tidak ditemukan. Isi SPREADSHEET_ID.');
  return ss;
}

function ensureSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  if (sheet.getLastRow() === 0 && headers && headers.length) {
    sheet.getRange(1, 1, 1, headers.length)
      .setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function headersOf_(spec) {
  return spec.columns.map(function (c) { return c[0]; });
}

function writeTable_(sheet, spec, rows) {
  const headers = headersOf_(spec);
  sheet.getRange(1, 1, 1, headers.length)
    .setValues([headers]).setFontWeight('bold');
  sheet.setFrozenRows(1);

  const oldLast = sheet.getLastRow();
  if (oldLast > 1) {
    sheet.getRange(2, 1, oldLast - 1, Math.max(1, headers.length)).clearContent();
  }
  if (!rows.length) return;

  const values = rows.map(function (row) {
    return spec.columns.map(function (c) {
      const key = c[0], type = c[1];
      if (type === 'number') {
        const n = Number(row && row[key]);
        return Number.isFinite(n) ? n : 0;
      }
      const v = row ? row[key] : '';
      return v == null ? '' : String(v);
    });
  });

  const range = sheet.getRange(2, 1, values.length, headers.length);
  range.setNumberFormat('@');
  range.setValues(values);
}

function readTable_(sheet, spec) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, spec.columns.length).getValues();
  const out = [];
  values.forEach(function (row) {
    const blank = row.every(function (cell) { return cell === '' || cell == null; });
    if (blank) return;
    const obj = {};
    spec.columns.forEach(function (c, i) {
      const key = c[0], type = c[1];
      const raw = row[i];
      if (type === 'number') {
        const n = Number(raw);
        obj[key] = Number.isFinite(n) ? n : 0;
      } else {
        obj[key] = raw == null ? '' : String(raw);
      }
    });
    out.push(obj);
  });
  return out;
}

function writeSettings_(ss, data) {
  const sheet = ensureSheet_(ss, STOK_SHEET, ['key', 'value']);
  const rows = [
    ['stock', JSON.stringify((data && data.stock) || {})],
    ['shoppingBudget', String(Number(data && data.shoppingBudget) || 0)],
    ['priceHistory', JSON.stringify((data && data.priceHistory) || {})],
    ['lastSavedAt', new Date().toISOString()]
  ];
  const oldLast = sheet.getLastRow();
  if (oldLast > 1) sheet.getRange(2, 1, oldLast - 1, 2).clearContent();
  const range = sheet.getRange(2, 1, rows.length, 2);
  range.setNumberFormat('@');
  range.setValues(rows);
}

function readSettings_(ss) {
  ensureSheet_(ss, STOK_SHEET, ['key', 'value']);
  const sheet = ss.getSheetByName(STOK_SHEET);
  const out = {
    stock: { '100ml': 50, '1L': 20 },
    shoppingBudget: 0,
    priceHistory: {}
  };
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return out;
  const values = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  values.forEach(function (row) {
    const key = String(row[0] || '').trim();
    const val = String(row[1] == null ? '' : row[1]);
    if (key === 'stock') {
      try {
        const o = JSON.parse(val);
        if (o && typeof o === 'object') out.stock = o;
      } catch (err) {}
    } else if (key === 'shoppingBudget') {
      out.shoppingBudget = Number(val) || 0;
    } else if (key === 'priceHistory') {
      try {
        const o = JSON.parse(val);
        if (o && typeof o === 'object') out.priceHistory = o;
      } catch (err) {}
    }
  });
  return out;
}

function readLastSavedAt_(ss) {
  const sheet = ensureSheet_(ss, STOK_SHEET, ['key', 'value']);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return '';
  const values = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][0] || '').trim() === 'lastSavedAt') {
      return String(values[i][1] || '');
    }
  }
  return '';
}

/* ---------- Baca / tulis semua data ---------- */

function loadAll_(ss) {
  const data = {};
  Object.keys(TABLES).forEach(function (key) {
    const spec = TABLES[key];
    const sheet = ensureSheet_(ss, spec.sheet, headersOf_(spec));
    data[key] = readTable_(sheet, spec);
  });
  const settings = readSettings_(ss);
  data.stock = settings.stock;
  data.shoppingBudget = settings.shoppingBudget;
  data.priceHistory = settings.priceHistory;
  return data;
}

function saveAll_(ss, data) {
  Object.keys(TABLES).forEach(function (key) {
    const spec = TABLES[key];
    const sheet = ensureSheet_(ss, spec.sheet, headersOf_(spec));
    const rows = Array.isArray(data && data[key]) ? data[key] : [];
    writeTable_(sheet, spec, rows);
  });
  writeSettings_(ss, data || {});
}

/* ---------- Respons ---------- */

function jsonp_(result, callback) {
  const json = JSON.stringify(result);
  if (callback && /^[A-Za-z_$][\w$]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------- Endpoint GET (dipanggil lewat JSONP) ---------- */

function doGet(e) {
  const params = (e && e.parameter) || {};
  const callback = params.callback || '';
  let result;
  try {
    if (String(params.token || '') !== SECRET_TOKEN) {
      throw new Error('Kode rahasia salah');
    }
    const action = params.action || 'ping';
    if (action === 'ping') {
      result = {
        ok: true,
        message: 'Server OrderSabun Pro aktif',
        time: new Date().toISOString()
      };
    } else if (action === 'info') {
      result = { ok: true, lastSavedAt: readLastSavedAt_(getSpreadsheet_()) };
    } else if (action === 'load') {
      result = { ok: true, data: loadAll_(getSpreadsheet_()) };
    } else {
      throw new Error('Aksi tidak dikenal: ' + action);
    }
  } catch (err) {
    result = { ok: false, error: String(err && err.message ? err.message : err) };
  }
  return jsonp_(result, callback);
}

/* ---------- Endpoint POST (simpan data) ---------- */

function doPost(e) {
  let result;
  try {
    const raw = (e && e.postData && e.postData.contents) || '{}';
    const body = JSON.parse(raw);
    if (String(body.token || '') !== SECRET_TOKEN) {
      throw new Error('Kode rahasia salah');
    }
    const action = body.action || '';
    if (action === 'save') {
      const lock = LockService.getScriptLock();
      lock.waitLock(20000);
      try {
        saveAll_(getSpreadsheet_(), body.data || {});
      } finally {
        lock.releaseLock();
      }
      result = { ok: true, savedAt: new Date().toISOString() };
    } else if (action === 'load') {
      result = { ok: true, data: loadAll_(getSpreadsheet_()) };
    } else {
      throw new Error('Aksi tidak dikenal: ' + action);
    }
  } catch (err) {
    result = { ok: false, error: String(err && err.message ? err.message : err) };
  }
  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------- Jalankan SEKALI dari editor ---------- */

function setup() {
  const ss = getSpreadsheet_();
  Object.keys(TABLES).forEach(function (key) {
    const spec = TABLES[key];
    ensureSheet_(ss, spec.sheet, headersOf_(spec));
  });
  ensureSheet_(ss, STOK_SHEET, ['key', 'value']);
  const stok = ss.getSheetByName(STOK_SHEET);
  if (stok.getLastRow() < 2) {
    writeSettings_(ss, {
      stock: { '100ml': 50, '1L': 20 },
      shoppingBudget: 0,
      priceHistory: {}
    });
  }
  const def = ss.getSheetByName('Sheet1');
  if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);
  SpreadsheetApp.flush();
  Logger.log('Setup selesai. URL spreadsheet: ' + ss.getUrl());
}
