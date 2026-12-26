export interface CartItem {
  id: string;
  productId: number;
  slug: string;
  name: string;
  imageUrl: string;
  unitPrice: number;
  originalPrice?: number | null;
  color?: string;
  size?: string;
  quantity: number;
  /** Paket içi adet: satır adedi bunun tam katı olmalı (eski sepetlerde yok → 1) */
  minQuantity?: number;
}

export type CartAddInput = Omit<CartItem, 'id' | 'quantity'> & {
  quantity?: number;
};

export const CART_STORAGE_KEY = 'sirin-kids-cart';

export function makeCartItemId(productId: number, size?: string, color?: string): string {
  return `${productId}::${size || ''}::${color || ''}`;
}

export function getCartTotal(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
}

export function getCartCount(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function readCartFromStorage(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CartItem =>
        item &&
        typeof item.id === 'string' &&
        typeof item.productId === 'number' &&
        typeof item.name === 'string' &&
        typeof item.unitPrice === 'number' &&
        typeof item.quantity === 'number' &&
        item.quantity > 0
    );
  } catch {
    return [];
  }
}

export function writeCartToStorage(items: CartItem[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
}
