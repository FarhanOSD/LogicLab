import crypto from 'node:crypto';
import path from 'node:path';

export const PORT = Number(process.env.PORT ?? 3000);
export const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral in-memory fallback signing key when JWT_SECRET is not configured
const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');

export function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SIGNING_SECRET;
}

export const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const DB_FILE_PATH = path.resolve(DATA_DIR, 'logiclab-db.json');

export const GEMINI_MODEL = 'gemini-4-hydrogen';
