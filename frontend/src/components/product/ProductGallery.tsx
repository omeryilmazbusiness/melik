'use client';

import { useState } from 'react';
import AppImage from '@/components/AppImage';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ProductGalleryProps {
  images: string[];
  name: string;
  activeIndex?: number;
  onIndexChange?: (index: number) => void;
}

export default function ProductGallery({
  images,
  name,
  activeIndex: controlledIndex,
  onIndexChange,
}: ProductGalleryProps) {
  const [internalIndex, setInternalIndex] = useState(0);
  const isControlled = controlledIndex !== undefined;
  const rawIndex = isControlled ? controlledIndex : internalIndex;
  const activeIndex = images.length > 0 ? Math.min(Math.max(rawIndex, 0), images.length - 1) : 0;

  const setActiveIndex = (next: number | ((prev: number) => number)) => {
    const resolved = typeof next === 'function' ? next(activeIndex) : next;
    if (!isControlled) setInternalIndex(resolved);
    onIndexChange?.(resolved);
  };

  const prev = () => setActiveIndex((i) => (i === 0 ? images.length - 1 : i - 1));
  const next = () => setActiveIndex((i) => (i === images.length - 1 ? 0 : i + 1));

  const currentSrc = images[activeIndex];

  return (
    <div className="space-y-4">
      <div className="relative aspect-[3/4] bg-gray-50 rounded-2xl overflow-hidden group">
        {currentSrc && (
          <AppImage
            key={currentSrc}
            src={currentSrc}
            alt={name}
            fill
            className="object-cover"
            sizes="(max-width: 1024px) 100vw, 50vw"
            priority
          />
        )}

        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={prev}
              className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/90 hover:bg-white rounded-full flex items-center justify-center shadow-md opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <ChevronLeft size={20} className="text-gray-700" />
            </button>
            <button
              type="button"
              onClick={next}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/90 hover:bg-white rounded-full flex items-center justify-center shadow-md opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <ChevronRight size={20} className="text-gray-700" />
            </button>
          </>
        )}
      </div>

      {images.length > 1 && (
        <div className="flex justify-center gap-1.5">
          {images.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setActiveIndex(i)}
              className={`h-1.5 rounded-full transition-all ${
                i === activeIndex ? 'w-6 bg-orange-500' : 'w-1.5 bg-gray-300 hover:bg-gray-400'
              }`}
              aria-label={`Görsel ${i + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
