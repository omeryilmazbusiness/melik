import pool from '../db/pool.js';

export const MAX_MIN_CART_QUANTITY = 100000;
export const MAX_MIN_CART_TOTAL = 10000000;
export const MAX_PACK_SIZE = 999;

export const DEFAULT_CART_SETTINGS = { min_cart_quantity: 0, min_cart_total: 0 };

function toSafeNumber(raw, fallback = 0) {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** Sepet kısıtlarını DB'den okur; satır yok/bozuksa 0 (kısıt yok) döner. */
export async function getCartSettings() {
  const { rows } = await pool.query(
    `SELECT key, value FROM site_settings WHERE key = ANY($1::text[])`,
    [Object.keys(DEFAULT_CART_SETTINGS)]
  );
  const result = { ...DEFAULT_CART_SETTINGS };
  for (const row of rows) {
    result[row.key] =
      row.key === 'min_cart_quantity'
        ? Math.floor(toSafeNumber(row.value))
        : Math.round(toSafeNumber(row.value) * 100) / 100;
  }
  return result;
}

/**
 * Admin girdisini doğrular. Sadece gönderilen alanlar güncellenir.
 * Boş string / null → 0 (kısıt yok).
 */
export function parseCartSettingsInput(body) {
  const input = body && typeof body === 'object' ? body : {};
  const values = {};

  if (Object.prototype.hasOwnProperty.call(input, 'min_cart_quantity')) {
    const raw = input.min_cart_quantity;
    const n = raw === '' || raw === null ? 0 : Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > MAX_MIN_CART_QUANTITY) {
      return { ok: false, error: `Minimum sepet adedi 0 ile ${MAX_MIN_CART_QUANTITY} arasında tam sayı olmalı` };
    }
    values.min_cart_quantity = n;
  }

  if (Object.prototype.hasOwnProperty.call(input, 'min_cart_total')) {
    const raw = input.min_cart_total;
    const n = raw === '' || raw === null ? 0 : Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > MAX_MIN_CART_TOTAL) {
      return { ok: false, error: `Minimum sepet tutarı 0 ile ${MAX_MIN_CART_TOTAL} arasında olmalı` };
    }
    values.min_cart_total = Math.round(n * 100) / 100;
  }

  if (!Object.keys(values).length) {
    return { ok: false, error: 'Güncellenecek ayar bulunamadı' };
  }
  return { ok: true, values };
}

export async function saveCartSettings(values) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const [key, value] of Object.entries(values)) {
      await client.query(
        `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2, NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [key, String(value)]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return getCartSettings();
}

/**
 * Paket içi adet: undefined → değişmedi, boş/null → 1 (paket yok), geçersiz → hata.
 */
export function parsePackSize(value) {
  if (value === undefined) return { ok: true, unset: true, value: undefined };
  if (value === null || value === '') return { ok: true, unset: false, value: 1 };
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > MAX_PACK_SIZE) {
    return { ok: false };
  }
  return { ok: true, unset: false, value: n };
}
