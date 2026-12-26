/**
 * Toptan sipariş kuralları (saf fonksiyonlar — React/DOM bağımsız, test edilebilir).
 *
 * 1) Ürün bazlı: her sepet satırı paket içi adedin tam katı olmalı (paket 4 → 4, 8, 12...).
 * 2) Sepet bazlı: toplam adet >= min_cart_quantity, toplam tutar >= min_cart_total.
 *    0 = kısıt yok.
 */

export interface CartSettings {
  min_cart_quantity: number;
  min_cart_total: number;
}

export const DEFAULT_CART_SETTINGS: CartSettings = {
  min_cart_quantity: 0,
  min_cart_total: 0,
};

export interface RuleLine {
  name: string;
  quantity: number;
  unitPrice: number;
  /** Paket içi adet (adet bunun tam katı olmalı). Yoksa 1. */
  minQuantity?: number;
}

export type OrderIssue =
  | { type: 'line_min'; name: string; required: number; current: number; message: string }
  | { type: 'line_multiple'; name: string; required: number; current: number; message: string }
  | { type: 'cart_quantity'; required: number; current: number; missing: number; message: string }
  | { type: 'cart_total'; required: number; current: number; missing: number; message: string };

export interface OrderValidation {
  ok: boolean;
  issues: OrderIssue[];
}

/** Bozuk/eksik değerleri (eski localStorage, API hatası) güvenli şekilde normalize eder. */
export function normalizeSettings(raw: Partial<CartSettings> | null | undefined): CartSettings {
  const qty = Number(raw?.min_cart_quantity);
  const total = Number(raw?.min_cart_total);
  return {
    min_cart_quantity: Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 0,
    min_cart_total: Number.isFinite(total) && total > 0 ? Math.round(total * 100) / 100 : 0,
  };
}

export function getLineMin(line: { minQuantity?: number }): number {
  const n = Number(line.minQuantity);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

function formatTl(value: number): string {
  return `${value.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} TL`;
}

export function validateOrder(lines: RuleLine[], settingsInput?: Partial<CartSettings> | null): OrderValidation {
  const settings = normalizeSettings(settingsInput);
  const issues: OrderIssue[] = [];

  let totalQty = 0;
  let totalAmount = 0;

  for (const line of lines) {
    totalQty += line.quantity;
    totalAmount += line.unitPrice * line.quantity;

    const min = getLineMin(line);
    if (line.quantity < min) {
      issues.push({
        type: 'line_min',
        name: line.name,
        required: min,
        current: line.quantity,
        message: `${line.name} için en az ${min} adet (1 paket) sipariş vermelisiniz.`,
      });
    } else if (!isPackMultiple(line.quantity, min)) {
      issues.push({
        type: 'line_multiple',
        name: line.name,
        required: min,
        current: line.quantity,
        message: `${line.name} ${min} adetlik paketlerle satılır. Adet ${min} ve katları olmalı (${min}, ${min * 2}, ${min * 3}...).`,
      });
    }
  }

  totalAmount = Math.round(totalAmount * 100) / 100;

  if (settings.min_cart_quantity > 0 && totalQty < settings.min_cart_quantity) {
    const missing = settings.min_cart_quantity - totalQty;
    issues.push({
      type: 'cart_quantity',
      required: settings.min_cart_quantity,
      current: totalQty,
      missing,
      message: `Minimum sepet adedi ${settings.min_cart_quantity}. ${missing} adet daha eklemelisiniz.`,
    });
  }

  if (settings.min_cart_total > 0 && totalAmount < settings.min_cart_total) {
    const missing = Math.round((settings.min_cart_total - totalAmount) * 100) / 100;
    issues.push({
      type: 'cart_total',
      required: settings.min_cart_total,
      current: totalAmount,
      missing,
      message: `Minimum sepet tutarı ${formatTl(settings.min_cart_total)}. ${formatTl(missing)} daha eklemelisiniz.`,
    });
  }

  return { ok: issues.length === 0, issues };
}

/** Bir satırda en fazla kaç paket olabilir (paketsiz üründe = 99 adet). */
export const MAX_PACKS_PER_LINE = 99;

/** Adet, paket içi adedin tam katı mı? */
export function isPackMultiple(quantity: number, minQuantity?: number): boolean {
  return quantity > 0 && quantity % getLineMin({ minQuantity }) === 0;
}

/**
 * Ürün ekleme/adet değiştirme için güvenli adet: her zaman paketin tam katı.
 * Kat olmayan değer yukarı yuvarlanır (paket 4: 5 → 8), en az 1 paket.
 */
export function clampQuantity(quantity: number, minQuantity?: number, maxPacks = MAX_PACKS_PER_LINE): number {
  const pack = getLineMin({ minQuantity });
  const packs = Number.isFinite(quantity) ? Math.ceil(quantity / pack) : 1;
  return Math.max(1, Math.min(maxPacks, packs)) * pack;
}

/**
 * +/- butonları: bir sonraki / önceki paket katı (paket 4: 4 → 8 → 12).
 * Eski sepetten kalan ara değerler en yakın kata oturur (5: + → 8, - → 4).
 */
export function stepQuantity(quantity: number, direction: 1 | -1, minQuantity?: number): number {
  const pack = getLineMin({ minQuantity });
  const packs = direction === 1 ? Math.floor(quantity / pack) + 1 : Math.ceil(quantity / pack) - 1;
  return clampQuantity(packs * pack, pack);
}
