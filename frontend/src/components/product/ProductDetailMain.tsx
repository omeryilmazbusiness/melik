'use client';

import { useState, useMemo, useCallback } from 'react';
import ProductGallery from '@/components/product/ProductGallery';
import ProductInfo from '@/components/product/ProductInfo';
import type { Product, ColorVariant } from '@/lib/types';

interface ProductDetailMainProps {
  product: Product;
  images: string[];
}

function parseColorVariants(product: Product): ColorVariant[] {
  if (Array.isArray(product.color_variants)) return product.color_variants;
  if (typeof product.color_variants === 'string') {
    try {
      const parsed = JSON.parse(product.color_variants);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      /* ignore */
    }
  }
  return [];
}

export default function ProductDetailMain({ product, images }: ProductDetailMainProps) {
  const galleryImages = useMemo(() => {
    const list: string[] = [];
    const add = (url?: string | null) => {
      const trimmed = url?.trim();
      if (trimmed && !list.includes(trimmed)) {
        list.push(trimmed);
      }
    };

    images.forEach(add);
    parseColorVariants(product).forEach((v) => add(v.image_url));
    if (list.length === 0) add(product.image_url);

    return list;
  }, [images, product]);

  const [activeIndex, setActiveIndex] = useState(0);

  const handleImageSelect = useCallback(
    (imageUrl: string) => {
      const trimmed = imageUrl.trim();
      const idx = galleryImages.indexOf(trimmed);
      if (idx !== -1) {
        setActiveIndex(idx);
      }
    },
    [galleryImages]
  );

  return (
    <div className="grid lg:grid-cols-2 gap-8 lg:gap-12">
      <ProductGallery
        images={galleryImages}
        name={product.name}
        activeIndex={activeIndex}
        onIndexChange={setActiveIndex}
      />
      <ProductInfo product={product} onImageSelect={handleImageSelect} />
    </div>
  );
}
