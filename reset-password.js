// Reset password lewat server (untuk admin yang lupa password):  node reset-password.js <username> [password-baru]
// Tanpa password-baru, dibuatkan acak. Pengguna wajib menggantinya saat login berikutnya.
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./db');
const [, , username, pw] = process.argv;
if (!username) { console.error('Pemakaian: node reset-password.js <username> [password-baru]'); process.exit(1); }
const file = process.env.DB_FILE || path.join(__dirname, 'data', 'sekolah.db');
const db = new DatabaseSync(file);
const u = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
if (!u) { console.error(`Pengguna "${username}" tidak ditemukan di ${file}`); process.exit(1); }
const baru = pw || crypto.randomBytes(9).toString('base64url');
if (baru.length < 8) { console.error('Password minimal 8 karakter'); process.exit(1); }
db.prepare('UPDATE users SET password = ?, must_change = 1 WHERE id = ?').run(hashPassword(baru), u.id);
try { db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id); } catch {}
try { db.prepare("INSERT INTO audit (aktor, aksi, detail) VALUES ('cli', 'reset_password_cli', ?)").run(username); } catch {}
console.log(`Password "${username}" direset. Password sementara: ${baru}`);
