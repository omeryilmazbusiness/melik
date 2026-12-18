-- Yaş aralığı serbest metin; birden fazla aralık birleşince sınır olmasın
ALTER TABLE products ALTER COLUMN age_range TYPE TEXT;

ALTER TABLE products ADD COLUMN IF NOT EXISTS subtitle VARCHAR(255);
ALTER TABLE products ADD COLUMN IF NOT EXISTS brand VARCHAR(100) DEFAULT 'Şirin Kids';
ALTER TABLE products ADD COLUMN IF NOT EXISTS model VARCHAR(100);
ALTER TABLE products ADD COLUMN IF NOT EXISTS sizes JSONB DEFAULT '[]';
ALTER TABLE products ADD COLUMN IF NOT EXISTS color_variants JSONB DEFAULT '[]';
ALTER TABLE products ADD COLUMN IF NOT EXISTS features JSONB DEFAULT '[]';
ALTER TABLE products ADD COLUMN IF NOT EXISTS detail TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_products_is_active ON products(is_active);

-- Kampanya/koleksiyon opsiyonel: seçilmezse NULL
ALTER TABLE products ALTER COLUMN section DROP NOT NULL;

-- Ürün isteğe bağlı olarak bir banner'a atanabilir
ALTER TABLE products ADD COLUMN IF NOT EXISTS banner_id INT REFERENCES banners(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_products_banner ON products(banner_id);
CREATE INDEX IF NOT EXISTS idx_products_created_at ON products(created_at DESC);

-- Persist uploads in Postgres so redeploys / missing volumes do not lose banner & product images
CREATE TABLE IF NOT EXISTS uploaded_files (
  filename VARCHAR(255) PRIMARY KEY,
  mime_type VARCHAR(100) NOT NULL,
  data BYTEA NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Toptan satış: paket içi adet. Sepette bu üründen en az bu kadar adet sipariş edilebilir.
ALTER TABLE products ADD COLUMN IF NOT EXISTS pack_size INT NOT NULL DEFAULT 1;
DO $$ BEGIN
  ALTER TABLE products ADD CONSTRAINT products_pack_size_check CHECK (pack_size >= 1 AND pack_size <= 999);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Site geneli ayarlar (sepet minimum adedi / tutarı). 0 = kısıt yok.
CREATE TABLE IF NOT EXISTS site_settings (
  key VARCHAR(100) PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
INSERT INTO site_settings (key, value) VALUES
  ('min_cart_quantity', '0'),
  ('min_cart_total', '0')
ON CONFLICT (key) DO NOTHING;
