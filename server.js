import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { DatabaseSync } from 'node:sqlite';

const app = express();
const port = Number(process.env.PORT || 3001);
const secret = process.env.SESSION_SECRET || 'development-only-change-this-secret';
const dataDir = path.resolve('data');
fs.mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(path.join(dataDir, 'ez-storage.sqlite'));

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0,
    verification_token TEXT,
    verification_expires TEXT,
    reset_token TEXT,
    reset_expires TEXT
  );
  CREATE TABLE IF NOT EXISTS listings (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    university TEXT NOT NULL,
    image TEXT NOT NULL,
    favorite INTEGER NOT NULL DEFAULT 0,
    type TEXT NOT NULL,
    climate TEXT NOT NULL,
    price INTEGER NOT NULL,
    host_id TEXT
  );
  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    listing_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    move_in TEXT NOT NULL,
    months INTEGER NOT NULL,
    total INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'requested'
  );
`);

for (const statement of [
  'ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE users ADD COLUMN verification_token TEXT',
  'ALTER TABLE users ADD COLUMN verification_expires TEXT',
  'ALTER TABLE users ADD COLUMN reset_token TEXT',
  'ALTER TABLE users ADD COLUMN reset_expires TEXT',
]) {
  try { db.exec(statement); } catch (error) {
    if (!String(error.message).includes('duplicate column name')) throw error;
  }
}

for (const statement of [
  'ALTER TABLE bookings ADD COLUMN payment_status TEXT NOT NULL DEFAULT \'not_started\'',
  'ALTER TABLE bookings ADD COLUMN payment_provider TEXT',
  'ALTER TABLE bookings ADD COLUMN payment_reference TEXT',
  'ALTER TABLE bookings ADD COLUMN confirmed_at TEXT',
  'ALTER TABLE bookings ADD COLUMN cancelled_at TEXT',
]) {
  try { db.exec(statement); } catch (error) {
    if (!String(error.message).includes('duplicate column name')) throw error;
  }
}

function createPaymentIntent({ bookingId, amount }) {
  if (process.env.PAYMENT_PROVIDER && process.env.PAYMENT_PROVIDER !== 'demo') {
    throw new Error('Payment provider adapter is not configured.');
  }
  return {
    provider: 'demo',
    reference: `demo_${crypto.randomUUID()}`,
    amount,
    bookingId,
  };
}

const seedCount = db.prepare('SELECT COUNT(*) AS count FROM listings').get().count;
if (seedCount === 0) {
  const seeds = [
    ['1', '$50 Shed in Kingston, RI', 'University of Rhode Island', '/img/pictures/shed2.png', 1, 'Shed', 'Covered', 50],
    ['2', '$50 Garage in Providence, RI', 'Brown University', '/img/pictures/garage2.jpg', 0, 'Garage', 'Climate controlled', 50],
    ['3', '$50 Garage in Newport, RI', 'Salve Regina University', '/img/pictures/garage3.jpg', 0, 'Garage', 'Indoor', 50],
    ['4', '$50 Shed in Newport, RI', 'Salve Regina University', '/img/pictures/shed3.jpg', 0, 'Shed', 'Outdoor', 50],
    ['5', '$50 Basement in Kingston, RI', 'University of Rhode Island', '/img/pictures/basement1.jpg', 1, 'Basement', 'Climate controlled', 50],
    ['6', '$50 Shed in Kingston, RI', 'University of Rhode Island', '/img/pictures/Shed1.jpg', 1, 'Shed', 'Covered', 50],
    ['7', '$50 Basement in Providence, RI', 'Brown University', '/img/pictures/basement2.jpg', 0, 'Basement', 'Indoor', 50],
    ['8', '$50 Garage in Providence, RI', 'Brown University', '/img/pictures/garage1.jpg', 1, 'Garage', 'Climate controlled', 50],
    ['9', '$50 Basement in Kingston, RI', 'University of Rhode Island', '/img/pictures/basement3.jpg', 0, 'Basement', 'Indoor', 50],
  ];
  const insert = db.prepare('INSERT INTO listings (id,name,university,image,favorite,type,climate,price) VALUES (?,?,?,?,?,?,?,?)');
  for (const seed of seeds) insert.run(...seed);
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '6mb' }));

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function createEmailToken() {
  return crypto.randomBytes(32).toString('hex');
}

function deliverEmailLink({ email, purpose, token }) {
  if (process.env.SMTP_URL) {
    // SMTP transport can be added here without changing token or endpoint behavior.
  }
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[email:${purpose}] ${email} token=${token}`);
  }
  return token;
}

function signSession(userId) {
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function verifySession(token) {
  if (!token) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
  return data.exp > Date.now() ? data.sub : null;
}

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const userId = verifySession(token);
  if (!userId) return res.status(401).json({ error: 'Please sign in.' });
  req.userId = userId;
  next();
}

function rowListing(row) {
  return { ...row, favorite: Boolean(row.favorite), price: Number(row.price) };
}

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.post('/api/auth/register', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
    return res.status(400).json({ error: 'Use a valid email and at least 8 password characters.' });
  }
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'An account already exists for this email.' });
  }
  const id = crypto.randomUUID();
  const { salt, hash } = hashPassword(password);
  const verificationToken = createEmailToken();
  const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO users (id,email,password_salt,password_hash) VALUES (?,?,?,?)').run(id, email, salt, hash);
  db.prepare('UPDATE users SET verification_token = ?, verification_expires = ? WHERE id = ?')
    .run(verificationToken, verificationExpires, id);
  deliverEmailLink({ email, purpose: 'verify-email', token: verificationToken });
  res.status(201).json({ user: { id, email, emailVerified: false }, verificationRequired: true });
});

app.post('/api/auth/verify-email', (req, res) => {
  const token = String(req.body.token || '');
  if (!token) return res.status(400).json({ error: 'Verification token is required.' });
  const user = db.prepare('SELECT * FROM users WHERE verification_token = ?').get(token);
  if (!user) return res.status(400).json({ error: 'Verification link is invalid.' });
  if (!user.verification_expires || new Date(user.verification_expires).getTime() < Date.now()) {
    return res.status(400).json({ error: 'Verification link has expired.' });
  }
  db.prepare('UPDATE users SET email_verified = 1, verification_token = NULL, verification_expires = NULL WHERE id = ?')
    .run(user.id);
  res.json({ ok: true, token: signSession(user.id), user: { id: user.id, email: user.email, emailVerified: true } });
});

app.post('/api/auth/forgot-password', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const user = email ? db.prepare('SELECT * FROM users WHERE email = ?').get(email) : null;
  if (user) {
    const resetToken = createEmailToken();
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    db.prepare('UPDATE users SET reset_token = ?, reset_expires = ? WHERE id = ?')
      .run(resetToken, resetExpires, user.id);
    deliverEmailLink({ email, purpose: 'reset-password', token: resetToken });
  }
  res.json({ ok: true, message: 'If the account exists, password reset instructions were sent.' });
});

app.post('/api/auth/reset-password', (req, res) => {
  const token = String(req.body.token || '');
  const password = String(req.body.password || '');
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  const user = token ? db.prepare('SELECT * FROM users WHERE reset_token = ?').get(token) : null;
  if (!user) return res.status(400).json({ error: 'Reset link is invalid.' });
  if (!user.reset_expires || new Date(user.reset_expires).getTime() < Date.now()) {
    return res.status(400).json({ error: 'Reset link has expired.' });
  }
  const { salt, hash } = hashPassword(password);
  db.prepare('UPDATE users SET password_salt = ?, password_hash = ?, reset_token = NULL, reset_expires = NULL WHERE id = ?')
    .run(salt, hash, user.id);
  res.json({ ok: true, message: 'Password updated.' });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) return res.status(401).json({ error: 'Invalid email or password.' });
  const hash = hashPassword(password, user.password_salt).hash;
  if (!crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.password_hash, 'hex'))) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  if (!user.email_verified) {
    return res.status(403).json({ error: 'Verify your email before signing in.', emailVerified: false });
  }
  res.json({ token: signSession(user.id), user: { id: user.id, email: user.email } });
});

app.get('/api/listings', (req, res) => {
  const query = String(req.query.q || '').toLowerCase();
  const school = String(req.query.school || '');
  let rows = db.prepare('SELECT * FROM listings').all();
  if (query) rows = rows.filter((row) => `${row.name} ${row.university}`.toLowerCase().includes(query));
  if (school && school !== 'All schools') rows = rows.filter((row) => row.university === school);
  res.json(rows.map(rowListing));
});

app.post('/api/listings', auth, (req, res) => {
  const { name, university, type, climate, price, imageBase64 } = req.body;
  if (!name || !university || !type || !climate || !Number.isInteger(price) || price < 1) {
    return res.status(400).json({ error: 'Name, university, type, climate, and valid price are required.' });
  }
  const id = crypto.randomUUID();
  let image = '/img/pictures/garage1.jpg';
  if (imageBase64) {
    const match = String(imageBase64).match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
    if (!match) return res.status(400).json({ error: 'Image must be JPEG, PNG, or WebP.' });
    let bytes;
    try { bytes = Buffer.from(match[2], 'base64'); } catch {
      return res.status(400).json({ error: 'Invalid image data.' });
    }
    if (bytes.length > 5 * 1024 * 1024) return res.status(400).json({ error: 'Image exceeds 5 MB.' });
    const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const png = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const webp = bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
    if (!jpg && !png && !webp) return res.status(400).json({ error: 'Image contents are not valid.' });
    const extension = jpg ? 'jpg' : png ? 'png' : 'webp';
    const uploadsDir = path.join(dataDir, 'uploads');
    fs.mkdirSync(uploadsDir, { recursive: true });
    fs.writeFileSync(path.join(uploadsDir, `${id}.${extension}`), bytes);
    image = `/api/uploads/${id}.${extension}`;
  }
  db.prepare('INSERT INTO listings (id,name,university,image,favorite,type,climate,price,host_id) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id, String(name).trim(), String(university), image, 0, String(type), String(climate), price, req.userId);
  res.status(201).json(rowListing(db.prepare('SELECT * FROM listings WHERE id = ?').get(id)));
});

app.patch('/api/listings/:id/favorite', auth, (req, res) => {
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(req.params.id);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  const favorite = listing.favorite ? 0 : 1;
  db.prepare('UPDATE listings SET favorite = ? WHERE id = ?').run(favorite, listing.id);
  res.json(rowListing(db.prepare('SELECT * FROM listings WHERE id = ?').get(listing.id)));
});

app.post('/api/bookings', auth, (req, res) => {
  const { listingId, moveIn, months } = req.body;
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(String(listingId || ''));
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(moveIn || '')) || ![1, 3, 6, 12].includes(Number(months))) {
    return res.status(400).json({ error: 'Valid move-in date and length are required.' });
  }
  const start = new Date(`${moveIn}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) return res.status(400).json({ error: 'Valid move-in date is required.' });
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + Number(months));
  const existing = db.prepare(`
    SELECT move_in, months FROM bookings
    WHERE listing_id = ? AND status != 'cancelled'
  `).all(listing.id);
  const conflicts = existing.some((booking) => {
    const existingStart = new Date(`${booking.move_in}T00:00:00Z`);
    const existingEnd = new Date(existingStart);
    existingEnd.setUTCMonth(existingEnd.getUTCMonth() + Number(booking.months));
    return start < existingEnd && end > existingStart;
  });
  if (conflicts) return res.status(409).json({ error: 'This storage space is unavailable for the selected dates.' });
  const id = crypto.randomUUID();
  const total = listing.price * Number(months);
  db.prepare('INSERT INTO bookings (id,listing_id,user_id,move_in,months,total) VALUES (?,?,?,?,?,?)')
    .run(id, listing.id, req.userId, String(moveIn), Number(months), total);
  res.status(201).json({ id, listingId: listing.id, moveIn: String(moveIn), months: Number(months), total, status: 'requested', paymentStatus: 'not_started' });
});

app.get('/api/bookings', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM bookings WHERE user_id = ? ORDER BY rowid DESC').all(req.userId).map((row) => ({
    ...row,
    paymentStatus: row.payment_status,
  })));
});

app.post('/api/bookings/:id/payment-intent', auth, (req, res) => {
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });
  if (booking.status === 'cancelled') return res.status(409).json({ error: 'A cancelled booking cannot be paid.' });
  try {
    const intent = createPaymentIntent({ bookingId: booking.id, amount: booking.total });
    db.prepare('UPDATE bookings SET payment_status = ?, payment_provider = ?, payment_reference = ? WHERE id = ?')
      .run('pending', intent.provider, intent.reference, booking.id);
    res.json(intent);
  } catch (error) {
    res.status(503).json({ error: error.message });
  }
});

app.post('/api/bookings/:id/confirm-payment', auth, (req, res) => {
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });
  if (booking.payment_status !== 'pending' || !booking.payment_reference) {
    return res.status(409).json({ error: 'Create a payment intent before confirming payment.' });
  }
  db.prepare('UPDATE bookings SET payment_status = ? WHERE id = ?').run('paid', booking.id);
  res.json({ id: booking.id, status: booking.status, paymentStatus: 'paid' });
});

app.post('/api/bookings/:id/confirm', auth, (req, res) => {
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(req.params.id);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(booking.listing_id);
  if (!listing || listing.host_id !== req.userId) return res.status(403).json({ error: 'Only the listing host can confirm this booking.' });
  if (booking.payment_status !== 'paid') return res.status(409).json({ error: 'Payment must be completed before confirmation.' });
  db.prepare('UPDATE bookings SET status = ?, confirmed_at = ? WHERE id = ?').run('confirmed', new Date().toISOString(), booking.id);
  res.json({ id: booking.id, status: 'confirmed', paymentStatus: 'paid' });
});

app.post('/api/bookings/:id/cancel', auth, (req, res) => {
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(req.params.id);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(booking.listing_id);
  if (booking.user_id !== req.userId && (!listing || listing.host_id !== req.userId)) {
    return res.status(403).json({ error: 'You cannot cancel this booking.' });
  }
  if (booking.status === 'confirmed') return res.status(409).json({ error: 'Confirmed bookings require the refund workflow.' });
  db.prepare('UPDATE bookings SET status = ?, cancelled_at = ? WHERE id = ?').run('cancelled', new Date().toISOString(), booking.id);
  res.json({ id: booking.id, status: 'cancelled', paymentStatus: booking.payment_status });
});

app.use('/api/uploads', express.static(path.join(dataDir, 'uploads'), {
  fallthrough: false,
  dotfiles: 'deny',
}));

const distDir = path.resolve('dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
}

export { app, db };

if (process.argv[1] === new URL(import.meta.url).pathname) {
  app.listen(port, () => console.log(`EZ-Storage API listening on http://127.0.0.1:${port}`));
}
