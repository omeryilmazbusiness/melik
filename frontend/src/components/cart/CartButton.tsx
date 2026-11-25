'use client';

import Link from 'next/link';
import { ShoppingBag } from 'lucide-react';
import { useCart } from './CartProvider';

export default function CartButton() {
  const { count, ready } = useCart();

  return (
    <Link
      href="/sepet"
      className="relative inline-flex items-center justify-center w-10 h-10 sm:w-auto sm:h-auto sm:px-3 sm:py-2.5 text-gray-600 hover:text-orange-500 hover:bg-orange-50 rounded-xl transition-colors shrink-0"
      aria-label={`Sepet${ready && count > 0 ? `, ${count} ürün` : ''}`}
    >
      <ShoppingBag size={20} />
      <span className="hidden sm:inline ml-1.5 text-sm font-medium">Sepet</span>
      {ready && count > 0 && (
        <span className="absolute -top-0.5 -right-0.5 sm:top-1 sm:right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-500 text-white text-[10px] font-bold flex items-center justify-center">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}
