'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Minus, Plus, Trash2, MessageCircle, ShoppingBag, ArrowLeft, AlertCircle } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import AppImage from '@/components/AppImage';
import { useCart } from '@/components/cart/CartProvider';
import { formatPriceWithCurrency } from '@/lib/format';
import { getLineMin, isPackMultiple, stepQuantity } from '@/lib/cart-rules';
import { buildWhatsAppCartUrl } from '@/lib/whatsapp';
import { getCategories } from '@/lib/api';
import type { Category } from '@/lib/types';

export default function CartPage() {
  const { items, total, count, ready, settings, settingsReady, validation, updateQuantity, removeItem, clearCart } = useCart();
  const canCheckout = settingsReady && validation.ok;
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    getCategories()
      .then((res) => setCategories(res.data || []))
      .catch(() => setCategories([]));
  }, []);

  const checkoutWhatsApp = () => {
    if (!items.length || !canCheckout) return;
    const origin = window.location.origin;
    const url = buildWhatsAppCartUrl(
      items.map((item) => ({
        name: item.name,
        color: item.color,
        size: item.size,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        productUrl: `${origin}/urun/${item.slug}`,
      }))
    );
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <>
      <Header categories={categories} />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 min-h-[60vh]">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Sepetim</h1>
            {ready && count > 0 && (
              <p className="text-sm text-gray-500 mt-1">{count} ürün</p>
            )}
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-orange-500 transition-colors"
          >
            <ArrowLeft size={16} />
            Alışverişe devam
          </Link>
        </div>

        {!ready ? (
          <div className="py-16 text-center text-sm text-gray-400">Sepet yükleniyor...</div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center">
            <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-orange-50 text-orange-500 flex items-center justify-center">
              <ShoppingBag size={28} />
            </div>
            <h2 className="text-lg font-semibold text-gray-900 mb-1">Sepetiniz boş</h2>
            <p className="text-sm text-gray-500 mb-6">Beğendiğiniz ürünleri sepete ekleyerek başlayın.</p>
            <Link
              href="/"
              className="inline-flex px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold rounded-xl transition-colors"
            >
              Ürünlere göz at
            </Link>
          </div>
        ) : (
          <div className="grid lg:grid-cols-[1fr_300px] gap-6 items-start">
            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex gap-3 sm:gap-4 p-3 sm:p-4 bg-white border border-gray-100 rounded-2xl"
                >
                  <Link
                    href={`/urun/${item.slug}`}
                    className="relative w-20 h-24 sm:w-24 sm:h-28 rounded-xl overflow-hidden bg-gray-100 shrink-0"
                  >
                    <AppImage src={item.imageUrl} alt={item.name} fill className="object-cover" sizes="96px" />
                  </Link>

                  <div className="flex-1 min-w-0 flex flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/urun/${item.slug}`}
                          className="text-sm font-semibold text-gray-900 hover:text-orange-500 line-clamp-2"
                        >
                          {item.name}
                        </Link>
                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-500">
                          {item.color && <span>Renk: {item.color}</span>}
                          {item.size && <span>Yaş/Beden: {item.size}</span>}
                        </div>
                        {getLineMin(item) > 1 && (
                          <p
                            className={`mt-1 text-[11px] font-medium ${
                              !isPackMultiple(item.quantity, item.minQuantity) ? 'text-red-500' : 'text-orange-600'
                            }`}
                          >
                            1 paket = {getLineMin(item)} adet · {getLineMin(item)} ve katları
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                        aria-label="Ürünü kaldır"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <div className="mt-auto pt-3 flex items-center justify-between gap-3">
                      <div className="flex items-center border border-gray-200 rounded-xl overflow-hidden">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, stepQuantity(item.quantity, -1, item.minQuantity))}
                          disabled={item.quantity <= getLineMin(item)}
                          className="w-8 h-9 flex items-center justify-center text-gray-500 hover:bg-gray-50 disabled:text-gray-300 disabled:hover:bg-transparent disabled:cursor-not-allowed"
                          aria-label="Adet azalt"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="w-10 text-center text-sm font-medium border-x border-gray-200 py-1.5">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, stepQuantity(item.quantity, 1, item.minQuantity))}
                          className="w-8 h-9 flex items-center justify-center text-gray-500 hover:bg-gray-50"
                          aria-label="Adet artır"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-orange-500">
                          {formatPriceWithCurrency(item.unitPrice * item.quantity)}
                        </p>
                        {item.quantity > 1 && (
                          <p className="text-[11px] text-gray-400">
                            {formatPriceWithCurrency(item.unitPrice)} / adet
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={clearCart}
                className="text-xs text-gray-400 hover:text-red-500 transition-colors"
              >
                Sepeti temizle
              </button>
            </div>

            <aside className="lg:sticky lg:top-24 p-5 bg-white border border-gray-100 rounded-2xl space-y-4">
              <h2 className="font-semibold text-gray-900">Sipariş Özeti</h2>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-500">Ürünler ({count})</span>
                <span className="font-medium text-gray-800">{formatPriceWithCurrency(total)}</span>
              </div>
              <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
                <span className="font-semibold text-gray-900">Toplam</span>
                <span className="text-lg font-bold text-orange-500">
                  {formatPriceWithCurrency(total)}
                </span>
              </div>
              {(settings.min_cart_quantity > 0 || settings.min_cart_total > 0) && (
                <p className="text-[11px] text-gray-500 leading-relaxed">
                  Minimum sipariş:{' '}
                  {[
                    settings.min_cart_quantity > 0 ? `${settings.min_cart_quantity} adet` : null,
                    settings.min_cart_total > 0 ? formatPriceWithCurrency(settings.min_cart_total) : null,
                  ]
                    .filter(Boolean)
                    .join(' ve ')}
                </p>
              )}
              {!validation.ok && (
                <div role="alert" className="rounded-xl bg-red-50 border border-red-100 p-3 space-y-1.5">
                  {validation.issues.map((issue, i) => (
                    <p key={i} className="flex gap-1.5 text-xs text-red-600 leading-snug">
                      <AlertCircle size={14} className="shrink-0 mt-px" />
                      <span>{issue.message}</span>
                    </p>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={checkoutWhatsApp}
                disabled={!canCheckout}
                className="w-full inline-flex items-center justify-center gap-2 h-11 bg-[#25D366] hover:bg-[#1ebe57] text-white font-semibold rounded-xl transition-colors text-sm shadow-sm disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed disabled:shadow-none"
              >
                <MessageCircle size={18} />
                WhatsApp ile Sipariş Ver
              </button>
              <p className="text-[11px] text-gray-400 text-center leading-relaxed">
                Siparişiniz WhatsApp üzerinden onaylanır. Ödeme ve teslimat bilgileri orada alınır.
              </p>
            </aside>
          </div>
        )}
      </main>

      <Footer />
    </>
  );
}
