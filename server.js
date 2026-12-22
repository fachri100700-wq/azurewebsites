const express = require('express');
const { engine } = require('express-handlebars');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// ---- Konfigurasi brand (ganti lewat environment variable) ----
const config = {
  port: process.env.PORT || 3000,
  brandName: process.env.BRAND_NAME || 'Edox',
  logoUrl: process.env.LOGO_URL || '/img/logo.png',
};

const DATA_FILE = path.join(__dirname, 'data', 'reports.json');
const UPLOAD_DIR = path.join(__dirname, 'uploads');
fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---- Penyimpanan sederhana berbasis file JSON ----
function loadReports() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { return []; }
}
function saveReports(list) {
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}
// Nomor dokumen: huruf, angka, titik, strip, underscore (maks 50 karakter)
function cleanNumber(v) {
  return (v || '').toString().trim().replace(/[^A-Za-z0-9._-]/g, '').slice(0, 50);
}

// dd/mm/yyyy -> yyyy-mm-dd (atau null kalau tidak valid)
function parseDisplayDate(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((s || '').trim());
  if (!m) return null;
  const [, d, mo, y] = m.map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function toDisplayDate(iso) {
  const [y, m, d] = String(iso).split('-');
  return `${d}/${m}/${y}`;
}

// ---- Upload: hanya PDF, maks 20 MB ----
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + '.pdf'),
  }),
  fileFilter: (req, file, cb) => {
    const ok = file.mimetype === 'application/pdf' && path.extname(file.originalname).toLowerCase() === '.pdf';
    cb(ok ? null : new Error('Hanya file PDF yang diperbolehkan.'), ok);
  },
});

const app = express();
app.engine('hbs', engine({
  extname: '.hbs',
  defaultLayout: 'main',
  helpers: { displayDate: toDisplayDate },
}));
app.set('view engine', 'hbs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));
app.use((req, res, next) => { res.locals.config = config; next(); });

// ---- Halaman utama (download) ----
function renderHome(res, { number = '', date = '', locked = false, error = '' } = {}, status = 200) {
  res.status(status).render('home', { title: `${config.brandName}`, number, date, locked, error });
}

app.get('/', (req, res) => {
  res.redirect('/validator/qrvalidator');
});
app.get('/validator/qrvalidator', (req, res) => {
  const number = cleanNumber(req.query.no);
  renderHome(res, { number, locked: Boolean(number) });
});
app.get('/validator/qrvalidator/:no', (req, res) => {
  renderHome(res, { number: cleanNumber(req.params.no), locked: true });
});

app.post('/download', (req, res) => {
  res.redirect(307, '/validator/qrvalidator');
});

app.post('/validator/qrvalidator', (req, res) => {
  const number = cleanNumber(req.body.reportNumber);
  const dateText = (req.body.reportDate || '').toString();
  const locked = req.body.locked === '1';
  const iso = parseDisplayDate(dateText);
  if (!number || !iso) {
    return renderHome(res, { number, date: dateText, locked, error: 'Please enter a valid report number and date (dd/mm/yyyy).' }, 400);
  }
  const report = loadReports().find(r => r.number === number && r.date === iso);
  const file = report && path.join(UPLOAD_DIR, path.basename(report.storedName));
  if (!report || !fs.existsSync(file)) {
    return renderHome(res, { number, date: dateText, locked, error: 'Report not found. Please check the report number and date.' }, 404);
  }
  res.download(file, report.originalName);
});

// ---- Dashboard (upload & kelola) ----
app.get('/dashboard', (req, res) => {
  const reports = loadReports().sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  res.render('dashboard', {
    title: 'Dashboard',
    reports,
    baseUrl: `${req.protocol}://${req.get('host')}`,
    success: req.query.ok || '',
    error: req.query.err || '',
  });
});

app.post('/dashboard/upload', (req, res) => {
  upload.single('file')(req, res, err => {
    const fail = msg => {
      if (req.file) fs.unlink(req.file.path, () => {});
      res.redirect('/dashboard?err=' + encodeURIComponent(msg));
    };
    if (!req.file) return fail('Pilih file PDF terlebih dahulu.');
    const iso = (req.body.reportDate || '').toString();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return fail('Tanggal dokumen wajib diisi.');

    const raw = (req.body.reportNumber || '').toString().trim();
    const number = cleanNumber(raw);
    if (!number) return fail('Nomor dokumen wajib diisi.');
    if (number !== raw) return fail('Nomor dokumen hanya boleh berisi huruf, angka, titik, strip, atau underscore (maks 50 karakter).');

    const list = loadReports();
    if (list.some(r => r.number === number)) return fail(`Nomor dokumen ${number} sudah ada.`);
    list.push({
      number,
      date: iso,
      originalName: req.file.originalname,
      storedName: req.file.filename,
      size: req.file.size,
      uploadedAt: new Date().toISOString(),
    });
    saveReports(list);
    res.redirect('/dashboard?ok=' + encodeURIComponent(number));
  });
});

app.post('/dashboard/:no/edit', (req, res) => {
  upload.single('file')(req, res, err => {
    const fail = msg => {
      if (req.file) fs.unlink(req.file.path, () => {});
      res.redirect('/dashboard?err=' + encodeURIComponent(msg));
    };
    if (err) return fail(err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran file maksimal 20 MB.' : err.message);

    const oldNumber = cleanNumber(req.params.no);
    const list = loadReports();
    const idx = list.findIndex(r => r.number === oldNumber);
    if (idx === -1) return fail('Report tidak ditemukan.');

    const iso = (req.body.reportDate || '').toString();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return fail('Tanggal dokumen wajib diisi.');

    const raw = (req.body.reportNumber || '').toString().trim();
    const number = cleanNumber(raw);
    if (!number) return fail('Nomor dokumen wajib diisi.');
    if (number !== raw) return fail('Nomor dokumen hanya boleh berisi huruf, angka, titik, strip, atau underscore (maks 50 karakter).');
    if (list.some(r => r.number === number && r.number !== oldNumber)) {
      return fail(`Nomor dokumen ${number} sudah ada.`);
    }

    const oldStoredName = list[idx].storedName;
    list[idx] = {
      ...list[idx],
      number,
      date: iso,
      ...(req.file ? {
        originalName: req.file.originalname,
        storedName: req.file.filename,
        size: req.file.size,
      } : {}),
      uploadedAt: new Date().toISOString(),
    };
    saveReports(list);

    if (req.file && oldStoredName !== req.file.filename) {
      fs.unlink(path.join(UPLOAD_DIR, path.basename(oldStoredName)), () => {});
    }
    res.redirect('/dashboard?ok=' + encodeURIComponent(number));
  });
});

app.post('/dashboard/:no/delete', (req, res) => {
  const list = loadReports();
  const idx = list.findIndex(r => r.number === cleanNumber(req.params.no));
  if (idx !== -1) {
    fs.unlink(path.join(UPLOAD_DIR, path.basename(list[idx].storedName)), () => {});
    list.splice(idx, 1);
    saveReports(list);
  }
  res.redirect('/dashboard');
});

app.listen(config.port, () => console.log(`Running on http://localhost:${config.port}`));
