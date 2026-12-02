// STASIUN TERANG — entri make.fun "The agent builds a game from one prompt".
// main.ts (Node 22, standard library only): membaca POST.json dari root repo,
// memvalidasi bahwa isinya satu alamat postingan X, lalu menyalinnya byte demi
// byte ke /output/POST.json. Tanpa network, deterministik: dua run menulis
// byte yang sama. Yang dinilai adalah postingannya — program ini hanya
// menyerahkan alamatnya.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const POST_FILE = 'POST.json';

// Alamat postingan X: https://x.com/<handle>/status/<id-digits> (atau twitter.com).
const POST_URL = /^https:\/\/(www\.|mobile\.)?(x\.com|twitter\.com)\/[A-Za-z0-9_]+\/status\/\d+$/;

const raw = readFileSync(join(BOT_DIR, POST_FILE), 'utf8');
if (Buffer.byteLength(raw, 'utf8') > 16384) {
  console.error(`${POST_FILE} must be at most 16384 bytes`);
  process.exit(1);
}
let parsed: unknown;
try {
  parsed = JSON.parse(raw);
} catch {
  console.error(`${POST_FILE} is not valid JSON`);
  process.exit(1);
}
if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
  console.error(`${POST_FILE} must be a JSON object`);
  process.exit(1);
}
const url = (parsed as Record<string, unknown>).url;
if (typeof url !== 'string' || !POST_URL.test(url)) {
  console.error(`${POST_FILE}.url must be an X post address like https://x.com/<handle>/status/<id>`);
  process.exit(1);
}

mkdirSync(OUTPUT_DIR, { recursive: true });
copyFileSync(join(BOT_DIR, POST_FILE), join(OUTPUT_DIR, POST_FILE));
console.log(`POST.json copied to ${join(OUTPUT_DIR, POST_FILE)}: ${url}`);
