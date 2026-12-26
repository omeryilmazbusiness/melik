'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  type CartAddInput,
  type CartItem,
  getCartCount,
  getCartTotal,
  makeCartItemId,
  readCartFromStorage,
  writeCartToStorage,
} from '@/lib/cart';
import {
  type CartSettings,
  type OrderValidation,
  DEFAULT_CART_SETTINGS,
  clampQuantity,
  getLineMin,
  normalizeSettings,
  validateOrder,
} from '@/lib/cart-rules';
import { getCartSettings, getProductFresh } from '@/lib/api';

interface CartContextValue {
  items: CartItem[];
  count: number;
  total: number;
  ready: boolean;
  /** Admin'in belirlediği sepet minimumları (adet / TL). 0 = kısıt yok */
  settings: CartSettings;
  settingsReady: boolean;
  /** Mevcut sepetin paket ve sepet minimum kurallarına uygunluğu */
  validation: OrderValidation;
  addItem: (input: CartAddInput) => void;
  updateQuantity: (id: string, quantity: number) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<CartSettings>(DEFAULT_CART_SETTINGS);
  const [settingsReady, setSettingsReady] = useState(false);

  useEffect(() => {
    const stored = readCartFromStorage();
    setItems(stored);
    setReady(true);

    let cancelled = false;

    // Admin'in güncel sepet minimumları
    getCartSettings()
      .then((res) => {
        if (!cancelled) setSettings(normalizeSettings(res.data));
      })
      .catch(() => {
        if (!cancelled) setSettings(DEFAULT_CART_SETTINGS);
      })
      .finally(() => {
        if (!cancelled) setSettingsReady(true);
      });

    // Eski sepet satırlarının (paket bilgisi olmayan) paket içi adedini güncelle
    const slugs = Array.from(new Set(stored.map((item) => item.slug).filter(Boolean)));
    if (slugs.length) {
      Promise.allSettled(slugs.map((slug) => getProductFresh(slug))).then((results) => {
        if (cancelled) return;
        const packBySlug = new Map<string, number>();
        results.forEach((result, i) => {
          if (result.status !== 'fulfilled') return;
          const pack = Number(result.value.data?.pack_size);
          packBySlug.set(slugs[i], Number.isFinite(pack) && pack >= 1 ? Math.floor(pack) : 1);
        });
        if (!packBySlug.size) return;
        setItems((prev) =>
          prev.map((item) => {
            const pack = packBySlug.get(item.slug);
            return pack !== undefined && pack !== getLineMin(item) ? { ...item, minQuantity: pack } : item;
          })
        );
      });
    }

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    writeCartToStorage(items);
  }, [items, ready]);

  const addItem = useCallback((input: CartAddInput) => {
    const id = makeCartItemId(input.productId, input.size, input.color);
    const minQuantity = getLineMin({ minQuantity: input.minQuantity });
    const qty = clampQuantity(input.quantity ?? minQuantity, minQuantity);

    setItems((prev) => {
      const existing = prev.find((item) => item.id === id);
      if (existing) {
        return prev.map((item) =>
          item.id === id
            ? {
                ...item,
                minQuantity,
                quantity: clampQuantity(item.quantity + qty, minQuantity),
              }
            : item
        );
      }
      return [
        ...prev,
        {
          id,
          productId: input.productId,
          slug: input.slug,
          name: input.name,
          imageUrl: input.imageUrl,
          unitPrice: input.unitPrice,
          originalPrice: input.originalPrice ?? null,
          color: input.color,
          size: input.size,
          quantity: qty,
          minQuantity,
        },
      ];
    });
  }, []);

  const updateQuantity = useCallback((id: string, quantity: number) => {
    setItems((prev) => {
      // 0 veya altı = satırı kaldır; aksi halde adet paketin tam katı olur (en az 1 paket)
      if (quantity <= 0) return prev.filter((item) => item.id !== id);
      return prev.map((item) =>
        item.id === id
          ? { ...item, quantity: clampQuantity(quantity, item.minQuantity) }
          : item
      );
    });
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const validation = useMemo(
    () =>
      validateOrder(
        items.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          minQuantity: item.minQuantity,
        })),
        settings
      ),
    [items, settings]
  );

  const value = useMemo(
    () => ({
      items,
      count: getCartCount(items),
      total: getCartTotal(items),
      ready,
      settings,
      settingsReady,
      validation,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
    }),
    [items, ready, settings, settingsReady, validation, addItem, updateQuantity, removeItem, clearCart]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
