'use client';

import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { adminGetSettings, adminUpdateSettings } from '@/lib/admin-api';

const INPUT =
  'w-full h-11 px-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400';

export default function SettingsAdminPage() {
  const [minQuantity, setMinQuantity] = useState('0');
  const [minTotal, setMinTotal] = useState('0');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    adminGetSettings()
      .then((res) => {
        setMinQuantity(String(res.data.min_cart_quantity ?? 0));
        setMinTotal(String(res.data.min_cart_total ?? 0));
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Ayarlar yüklenemedi'))
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaved(false);

    const qty = minQuantity.trim() === '' ? 0 : Number(minQuantity);
    const total = minTotal.trim() === '' ? 0 : Number(minTotal);
    if (!Number.isInteger(qty) || qty < 0) return setError('Minimum adet 0 veya pozitif tam sayı olmalı');
    if (!Number.isFinite(total) || total < 0) return setError('Minimum tutar 0 veya pozitif olmalı');

    setSaving(true);
    try {
      const res = await adminUpdateSettings({ min_cart_quantity: qty, min_cart_total: total });
      setMinQuantity(String(res.data.min_cart_quantity));
      setMinTotal(String(res.data.min_cart_total));
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kaydedilemedi');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Ayarlar</h1>
      <p className="text-sm text-gray-500 mb-6">Toptan sipariş kurallarını yönetin</p>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-gray-100 p-5 space-y-5 max-w-xl">
        <div>
          <h2 className="font-semibold text-gray-900">Minimum Sepet</h2>
          <p className="text-xs text-gray-400 mt-1">
            Sepet bu şartları sağlamadan müşteri WhatsApp ile sipariş veremez. 0 yazarsanız kısıt uygulanmaz.
            Ürün bazlı paket minimumu ise her ürünün kendi formundaki &quot;Paket İçi Adet&quot; alanından belirlenir.
          </p>
        </div>

        {error && (
          <div className="px-4 py-3 bg-red-50 border border-red-100 rounded-xl text-sm text-red-600">{error}</div>
        )}

        {loading ? (
          <p className="text-sm text-gray-400">Yükleniyor...</p>
        ) : (
          <>
            <div>
              <label htmlFor="min-cart-quantity" className="text-xs font-medium text-gray-500 mb-1 block">Minimum Toplam Adet</label>
              <input
                id="min-cart-quantity"
                type="number"
                min="0"
                step="1"
                value={minQuantity}
                onChange={(e) => setMinQuantity(e.target.value)}
                className={INPUT}
              />
              <p className="text-[11px] text-gray-400 mt-1">Sepetteki tüm ürünlerin toplam adedi (örn. 20)</p>
            </div>

            <div>
              <label htmlFor="min-cart-total" className="text-xs font-medium text-gray-500 mb-1 block">Minimum Sepet Tutarı (TL)</label>
              <input
                id="min-cart-total"
                type="number"
                min="0"
                step="0.01"
                value={minTotal}
                onChange={(e) => setMinTotal(e.target.value)}
                className={INPUT}
              />
              <p className="text-[11px] text-gray-400 mt-1">Sepet toplamı (örn. 5000)</p>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 h-11 px-6 bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : saved ? <Check size={16} /> : null}
              {saved ? 'Kaydedildi' : 'Kaydet'}
            </button>
          </>
        )}
      </form>
    </div>
  );
}
