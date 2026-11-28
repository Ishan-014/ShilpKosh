/**
 * Tiny JSON-file database. Good enough for a hackathon prototype (Phase 1);
 * Phase 2 swaps this module for Postgres/Supabase behind the same functions.
 */
import fs from 'node:fs';
import path from 'node:path';
import { customAlphabet } from 'nanoid';
import { config } from './config.js';
import type { DbShape } from './types.js';

const DB_FILE = path.join(config.paths.data, 'db.json');
const empty = (): DbShape => ({ users: [], products: [], orders: [], likes: [], certificates: [], requests: [] });

fs.mkdirSync(config.paths.data, { recursive: true });

function load(): DbShape {
  if (!fs.existsSync(DB_FILE)) return empty();
  try {
    return { ...empty(), ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) };
  } catch (err) {
    console.error('[db] could not parse db.json, starting empty', err);
    return empty();
  }
}

export const db: DbShape = load();

let saveTimer: NodeJS.Timeout | null = null;
/** Debounced atomic write. */
export function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, DB_FILE);
  }, 50);
}

export function saveNow() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

export function resetDb() {
  const fresh = empty();
  db.users = fresh.users;
  db.products = fresh.products;
  db.orders = fresh.orders;
  db.likes = fresh.likes;
  db.certificates = fresh.certificates;
  db.requests = fresh.requests;
}

const nano = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 10);
export const newId = (prefix: string) => `${prefix}_${nano()}`;
export const now = () => new Date().toISOString();
