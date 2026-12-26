/**
 * Prod-ready self-test: soft-delete visibility + upload persistence across "redeploy"
 * Usage: node scripts/self-test-prod.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const backendDir = path.join(rootDir, 'backend');

process.chdir(backendDir);

const { default: pool } = await import(pathToFileURL(path.join(backendDir, 'src/db/pool.js')).href);
const { createApp } = await import(pathToFileURL(path.join(backendDir, 'src/app.js')).href);
const { getUploadDir, saveUploadedFile, getUploadedFile } = await import(
  pathToFileURL(path.join(backendDir, 'src/utils/uploads.js')).href
);

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, '127.0.0.1', () => resolve(s));
});
const { port } = server.address();
const base = `http://127.0.0.1:${port}`;

async function json(url) {
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

try {
  // Ensure schema columns/tables exist
  await pool.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE`);
  await pool.query(`ALTER TABLE products ALTER COLUMN section DROP NOT NULL`);
  await pool.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS banner_id INT REFERENCES banners(id) ON DELETE SET NULL`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS uploaded_files (
      filename VARCHAR(255) PRIMARY KEY,
      mime_type VARCHAR(100) NOT NULL,
      data BYTEA NOT NULL,
      size_bytes INTEGER NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  const { rows: products } = await pool.query(
    `SELECT id, slug, name FROM products WHERE is_active = TRUE ORDER BY id LIMIT 1`
  );
  assert(products.length > 0, 'Test için en az 1 aktif ürün gerekli (npm run db:seed)');

  const target = products[0];
  console.log(`→ Soft-delete test product: #${target.id} ${target.slug}`);

  // Soft delete
  await pool.query(`UPDATE products SET is_active = FALSE, updated_at = NOW() WHERE id = $1`, [target.id]);

  const list = await json(`${base}/api/products?limit=100`);
  assert(list.status === 200, `products list status ${list.status}`);
  assert(
    !list.body.data.some((p) => p.id === target.id),
    'Silinen ürün /api/products listesinde görünmemeli'
  );

  const sections = await json(`${base}/api/products/sections`);
  assert(sections.status === 200, `sections status ${sections.status}`);
  const sectionProducts = sections.body.data.flatMap((s) => s.products);
  assert(
    !sectionProducts.some((p) => p.id === target.id),
    'Silinen ürün ana sayfa sections içinde görünmemeli'
  );

  const detail = await json(`${base}/api/products/${target.slug}`);
  assert(detail.status === 404, `Silinen ürün detay 404 olmalı, got ${detail.status}`);

  const search = await json(`${base}/api/search?q=${encodeURIComponent(target.name.split(' ')[0])}`);
  assert(search.status === 200, `search status ${search.status}`);
  assert(
    !search.body.data.some((p) => p.id === target.id),
    'Silinen ürün aramada görünmemeli'
  );

  // Restore product for later use
  await pool.query(`UPDATE products SET is_active = TRUE, updated_at = NOW() WHERE id = $1`, [target.id]);
  console.log('✓ Soft-delete: storefront hides deleted product');

  // Upload persistence (simulate redeploy: delete disk file, serve from DB)
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
  const filename = `selftest-${Date.now()}.png`;
  const saved = await saveUploadedFile({
    filename,
    mimeType: 'image/png',
    buffer: png,
  });
  assert(saved.url === `/uploads/${filename}`, `relative url expected, got ${saved.url}`);

  const diskPath = path.join(getUploadDir(), filename);
  assert(fs.existsSync(diskPath), 'Dosya diske yazılmalı');

  // "Redeploy": wipe disk file
  fs.unlinkSync(diskPath);
  assert(!fs.existsSync(diskPath), 'Disk dosyası silinmiş olmalı');

  const fromDb = await getUploadedFile(filename);
  assert(fromDb, 'Postgres fallback dosyayı döndürmeli');
  assert(fromDb.data.equals(png), 'DB içeriği orijinal PNG ile eşleşmeli');

  const imgRes = await fetch(`${base}/uploads/${filename}`);
  assert(imgRes.status === 200, `/uploads serve status ${imgRes.status}`);
  const served = Buffer.from(await imgRes.arrayBuffer());
  assert(served.equals(png), 'HTTP response disk yokken DB’den servis etmeli');
  assert(fs.existsSync(diskPath), 'Serve sonrası disk cache restore edilmeli');

  // Cleanup test upload
  fs.unlinkSync(diskPath);
  await pool.query('DELETE FROM uploaded_files WHERE filename = $1', [filename]);
  console.log('✓ Upload persistence: survives disk wipe (redeploy simulation)');

  // Absolute legacy URL → normalized path; DB is source of truth
  const { normalizeUploadUrl } = await import(
    pathToFileURL(path.join(backendDir, 'src/utils/uploads.js')).href
  );
  assert(
    normalizeUploadUrl('https://x.up.railway.app/uploads/a.jpg') === '/uploads/a.jpg',
    'absolute upload URL normalize edilmeli'
  );
  assert(normalizeUploadUrl('/uploads/b.png') === '/uploads/b.png', 'relative path korunmalı');

  const fn2 = `selftest-dbfirst-${Date.now()}.png`;
  await saveUploadedFile({ filename: fn2, mimeType: 'image/png', buffer: png });
  fs.unlinkSync(path.join(getUploadDir(), fn2));
  const again = await getUploadedFile(fn2);
  assert(again && again.data.equals(png), 'DB-first: disk yokken Postgres’ten okumalı');
  const absFetch = await fetch(`${base}/uploads/${fn2}`);
  assert(absFetch.status === 200, 'normalized path Express üzerinden 200 dönmeli');
  fs.unlinkSync(path.join(getUploadDir(), fn2));
  await pool.query('DELETE FROM uploaded_files WHERE filename = $1', [fn2]);
  console.log('✓ Upload URL normalize + DB-first serve');

  // Optional campaign/section: empty → no campaign; selected → appears in that section
  const { parseOptionalSection } = await import(
    pathToFileURL(path.join(backendDir, 'src/utils/helpers.js')).href
  );
  assert(parseOptionalSection(null).value === null, 'null section → kampanya yok');
  assert(parseOptionalSection('').value === null, 'empty section → kampanya yok');
  assert(parseOptionalSection('yeni_sezon').value === 'yeni_sezon', 'yeni_sezon geçerli');
  assert(!parseOptionalSection('invalid').ok, 'geçersiz section reddedilmeli');

  const slug = `selftest-kampanya-${Date.now()}`;
  const { rows: catRows } = await pool.query(`SELECT id FROM categories ORDER BY id LIMIT 1`);
  assert(catRows.length > 0, 'Kategori gerekli');

  const { rows: inserted } = await pool.query(
    `INSERT INTO products (name, slug, price, section, category_id, image_url, is_active, in_stock)
     VALUES ($1, $2, 199, NULL, $3, 'https://picsum.photos/seed/selftest/100/100', TRUE, TRUE)
     RETURNING id`,
    [`Selftest Kampanyasız ${Date.now()}`, slug, catRows[0].id]
  );
  const noCampaignId = inserted[0].id;

  let sec = await json(`${base}/api/products/sections`);
  assert(
    !sec.body.data.flatMap((s) => s.products).some((p) => p.id === noCampaignId),
    'Kampanyasız ürün sections içinde olmamalı'
  );

  const detailOk = await json(`${base}/api/products/${slug}`);
  assert(detailOk.status === 200, 'Kampanyasız ürün detayda görünmeli');
  assert(detailOk.body.data.section === null, 'Detay section null olmalı');

  await pool.query(`UPDATE products SET section = 'firsat_urunler' WHERE id = $1`, [noCampaignId]);
  sec = await json(`${base}/api/products/sections`);
  const firsat = sec.body.data.find((s) => s.key === 'firsat_urunler');
  assert(
    firsat?.products.some((p) => p.id === noCampaignId),
    'Kampanya seçilince ilgili section’da görünmeli'
  );

  await pool.query(`UPDATE products SET section = NULL WHERE id = $1`, [noCampaignId]);
  sec = await json(`${base}/api/products/sections`);
  assert(
    !sec.body.data.flatMap((s) => s.products).some((p) => p.id === noCampaignId),
    'Kampanya temizlenince sections’tan çıkmalı'
  );

  // Admin API: create without section, then assign, then clear
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD || 'SirinKids2026!';
  const loginRes = await fetch(`${base}/api/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const loginBody = await loginRes.json();
  assert(loginRes.status === 200 && loginBody.data?.token, 'Admin login başarısız');
  const token = loginBody.data.token;

  const createRes = await fetch(`${base}/api/admin/products`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      name: `Admin Kampanyasız ${Date.now()}`,
      price: 150,
      section: null,
      category_id: catRows[0].id,
      image_url: 'https://picsum.photos/seed/admin-selftest/100/100',
    }),
  });
  const created = await createRes.json();
  assert(createRes.status === 201, `Admin create status ${createRes.status}: ${JSON.stringify(created)}`);
  assert(created.data.section === null, 'Admin create section null olmalı');
  const adminProductId = created.data.id;

  const assignRes = await fetch(`${base}/api/admin/products/${adminProductId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ section: 'tek_fiyat' }),
  });
  const assigned = await assignRes.json();
  assert(assignRes.status === 200, `Admin assign status ${assignRes.status}`);
  assert(assigned.data.section === 'tek_fiyat', 'Kampanya atanmalı');

  const clearRes = await fetch(`${base}/api/admin/products/${adminProductId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ section: null }),
  });
  const cleared = await clearRes.json();
  assert(clearRes.status === 200, `Admin clear status ${clearRes.status}`);
  assert(cleared.data.section === null, 'Kampanya kaldırılabilmeli');

  await pool.query(`UPDATE products SET is_active = FALSE WHERE id IN ($1, $2)`, [
    noCampaignId,
    adminProductId,
  ]);
  console.log('✓ Optional campaign: boş = yok, seçilirse sections’ta');

  // Banner → ürün atama
  const { rows: banners } = await pool.query(
    `SELECT id FROM banners WHERE is_active = TRUE ORDER BY id LIMIT 1`
  );
  let bannerId = banners[0]?.id;
  if (!bannerId) {
    const { rows: createdBanner } = await pool.query(
      `INSERT INTO banners (title, subtitle, cta_text, cta_link, image_url, is_active)
       VALUES ('Selftest Banner', 'Test', 'Ürünleri Gör', NULL, 'https://picsum.photos/seed/banner-self/800/400', TRUE)
       RETURNING id`
    );
    bannerId = createdBanner[0].id;
    await pool.query(`UPDATE banners SET cta_link = $1 WHERE id = $2`, [`/banner/${bannerId}`, bannerId]);
  }

  const latest = await json(`${base}/api/products/latest?limit=5`);
  assert(latest.status === 200, `latest status ${latest.status}`);
  assert(Array.isArray(latest.body.data), 'latest data array olmalı');
  if (latest.body.data.length > 1) {
    const times = latest.body.data.map((p) => new Date(p.created_at).getTime());
    assert(times[0] >= times[1], 'En Yeni: created_at DESC olmalı');
  }
  console.log('✓ En Yeni (latest) endpoint');

  const { rows: catRows2 } = await pool.query(`SELECT id FROM categories ORDER BY id LIMIT 1`);
  const bannerSlug = `selftest-banner-urun-${Date.now()}`;
  const { rows: bannerProd } = await pool.query(
    `INSERT INTO products (name, slug, price, section, banner_id, category_id, image_url, is_active, in_stock)
     VALUES ($1, $2, 250, NULL, $3, $4, 'https://picsum.photos/seed/bp/100/100', TRUE, TRUE)
     RETURNING id`,
    [`Banner Ürün ${Date.now()}`, bannerSlug, bannerId, catRows2[0].id]
  );

  const bp = await json(`${base}/api/banners/${bannerId}/products`);
  assert(bp.status === 200, `banner products status ${bp.status}`);
  assert(
    bp.body.data.products.some((p) => p.id === bannerProd[0].id),
    'Banner’a atanan ürün listede olmalı'
  );

  const homeSections = await json(`${base}/api/products/sections`);
  assert(
    !JSON.stringify(homeSections.body).includes('1 Alana 1 Bedava'),
    'API’de 1 Alana 1 Bedava olmamalı'
  );

  await pool.query(`UPDATE products SET is_active = FALSE WHERE id = $1`, [bannerProd[0].id]);
  console.log('✓ Banner ürün atama + listeleme');

  // ─── Toptan sipariş: paket içi adet + sepet minimumları ───
  const { validateOrder, clampQuantity, stepQuantity, normalizeSettings, getLineMin } = await import(
    pathToFileURL(path.join(rootDir, 'frontend/src/lib/cart-rules.ts')).href
  );

  // Ürün bazlı paket minimumu
  let v = validateOrder([{ name: 'Kot', quantity: 9, unitPrice: 225, minQuantity: 10 }], null);
  assert(!v.ok && v.issues[0].type === 'line_min', 'Paket altı adet reddedilmeli (9 < 10)');
  v = validateOrder([{ name: 'Kot', quantity: 10, unitPrice: 225, minQuantity: 10 }], null);
  assert(v.ok, 'Tam paket adedi kabul edilmeli (10 >= 10)');
  v = validateOrder([{ name: 'Tek', quantity: 1, unitPrice: 100 }], null);
  assert(v.ok, 'minQuantity yoksa (eski sepet) 1 adet kabul edilmeli');
  assert(getLineMin({ minQuantity: 0 }) === 1 && getLineMin({ minQuantity: NaN }) === 1, 'Bozuk min → 1');

  // Sepet bazlı minimumlar (adet + tutar)
  const lines = [
    { name: 'A', quantity: 10, unitPrice: 225, minQuantity: 10 },
    { name: 'B', quantity: 10, unitPrice: 100, minQuantity: 10 },
  ]; // 20 adet, 3250 TL
  v = validateOrder(lines, { min_cart_quantity: 30, min_cart_total: 0 });
  assert(!v.ok && v.issues.length === 1 && v.issues[0].type === 'cart_quantity' && v.issues[0].missing === 10, 'Min toplam adet (30) reddetmeli, eksik 10');
  v = validateOrder(lines, { min_cart_quantity: 20, min_cart_total: 0 });
  assert(v.ok, 'Toplam adet = min → kabul');
  v = validateOrder(lines, { min_cart_quantity: 0, min_cart_total: 5000 });
  assert(!v.ok && v.issues[0].type === 'cart_total' && v.issues[0].missing === 1750, 'Min tutar (5000) reddetmeli, eksik 1750');
  v = validateOrder(lines, { min_cart_quantity: 0, min_cart_total: 3250 });
  assert(v.ok, 'Tutar = min → kabul');
  v = validateOrder(lines, { min_cart_quantity: 50, min_cart_total: 9000 });
  assert(v.issues.length === 2, 'Adet ve tutar birlikte raporlanmalı');
  v = validateOrder([{ name: 'A', quantity: 5, unitPrice: 10, minQuantity: 10 }], { min_cart_quantity: 50, min_cart_total: 9000 });
  assert(v.issues.length === 3, 'Satır + adet + tutar ihlali birlikte raporlanmalı');
  v = validateOrder(lines, { min_cart_quantity: 0, min_cart_total: 0 });
  assert(v.ok, '0 = kısıt yok');
  const bad = normalizeSettings({ min_cart_quantity: -5, min_cart_total: NaN });
  assert(bad.min_cart_quantity === 0 && bad.min_cart_total === 0, 'Bozuk ayarlar 0 (kısıt yok) olmalı');

  // Adet sıkıştırma
  assert(clampQuantity(3, 10) === 10, 'Paket altına inilememeli');
  assert(clampQuantity(5000, 10) === 990, 'Üst sınır 99 paket');
  assert(clampQuantity(500) === 99, 'Paketsiz üründe üst sınır 99 adet');
  assert(clampQuantity(200, 150) === 300, 'Büyük pakette de 2. pakete çıkılabilmeli');
  assert(clampQuantity(1, 150) === 150, 'Paket 150 → min 150');
  assert(clampQuantity(NaN, 10) === 10, 'NaN → min');

  // Paket katları: 4 → 8 → 12
  const up = [4];
  while (up.length < 4) up.push(stepQuantity(up[up.length - 1], 1, 4));
  assert(up.join() === '4,8,12,16', `Artış 4,8,12,16 olmalı, got ${up}`);
  assert(stepQuantity(12, -1, 4) === 8 && stepQuantity(4, -1, 4) === 4, 'Azaltma katlarla, 1 paketin altına inmez');
  assert(stepQuantity(5, 1, 4) === 8 && stepQuantity(5, -1, 4) === 4, 'Eski ara değer en yakın kata oturmalı');
  assert(stepQuantity(1, 1) === 2 && stepQuantity(2, -1) === 1, 'Paketsiz ürün 1er 1er değişmeli');
  assert(stepQuantity(396, 1, 4) === 396, 'Üst sınır aşılmamalı');
  v = validateOrder([{ name: 'Kot', quantity: 6, unitPrice: 225, minQuantity: 4 }], null);
  assert(!v.ok && v.issues[0].type === 'line_multiple', 'Kat olmayan adet (6, paket 4) reddedilmeli');
  v = validateOrder([{ name: 'Kot', quantity: 8, unitPrice: 225, minQuantity: 4 }], null);
  assert(v.ok, 'Paket katı (8, paket 4) kabul edilmeli');
  console.log('✓ Cart rules: paket minimumu + sepet adet/tutar minimumu');

  // Settings API
  const authHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  const origSettings = (await json(`${base}/api/settings`)).body.data;
  const pubSettings = await json(`${base}/api/settings`);
  assert(pubSettings.status === 200, `settings status ${pubSettings.status}`);
  assert(
    typeof pubSettings.body.data.min_cart_quantity === 'number' && typeof pubSettings.body.data.min_cart_total === 'number',
    'settings sayısal alanlar dönmeli'
  );

  const unauth = await fetch(`${base}/api/admin/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ min_cart_quantity: 5 }),
  });
  assert(unauth.status === 401, `Yetkisiz settings PUT 401 olmalı, got ${unauth.status}`);

  const putSettings = (body) =>
    fetch(`${base}/api/admin/settings`, { method: 'PUT', headers: authHeaders, body: JSON.stringify(body) });

  for (const invalid of [
    { min_cart_quantity: -1 },
    { min_cart_quantity: 1.5 },
    { min_cart_quantity: 'abc' },
    { min_cart_total: -5 },
    { min_cart_total: 'abc' },
    {},
  ]) {
    const r = await putSettings(invalid);
    assert(r.status === 400, `Geçersiz ayar ${JSON.stringify(invalid)} 400 olmalı, got ${r.status}`);
  }
  const afterInvalid = (await json(`${base}/api/settings`)).body.data;
  assert(
    afterInvalid.min_cart_quantity === origSettings.min_cart_quantity && afterInvalid.min_cart_total === origSettings.min_cart_total,
    'Geçersiz istekler ayarı değiştirmemeli'
  );

  let r = await putSettings({ min_cart_quantity: 20, min_cart_total: 5000.5 });
  let body = await r.json();
  assert(r.status === 200 && body.data.min_cart_quantity === 20 && body.data.min_cart_total === 5000.5, 'Ayar kaydedilmeli');
  let pub = (await json(`${base}/api/settings`)).body.data;
  assert(pub.min_cart_quantity === 20 && pub.min_cart_total === 5000.5, 'Public settings güncel değeri dönmeli');

  r = await putSettings({ min_cart_quantity: 40 }); // kısmi güncelleme
  body = await r.json();
  assert(body.data.min_cart_quantity === 40 && body.data.min_cart_total === 5000.5, 'Kısmi güncelleme diğer alanı korumalı');

  r = await putSettings({ min_cart_quantity: '', min_cart_total: '' }); // boş = kısıt yok
  body = await r.json();
  assert(body.data.min_cart_quantity === 0 && body.data.min_cart_total === 0, 'Boş değer = 0 (kısıt yok)');

  await putSettings({ min_cart_quantity: origSettings.min_cart_quantity, min_cart_total: origSettings.min_cart_total });
  console.log('✓ Settings API: public okuma, admin yazma, doğrulama, kısmi güncelleme');

  // Ürün paket içi adet
  const packSlug = `selftest-paket-${Date.now()}`;
  const createPack = (extra) =>
    fetch(`${base}/api/admin/products`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: `Paket Test ${Date.now()}`,
        price: 225,
        category_id: catRows[0].id,
        image_url: 'https://picsum.photos/seed/pack-selftest/100/100',
        ...extra,
      }),
    });

  r = await createPack({ slug: packSlug, pack_size: 10 });
  body = await r.json();
  assert(r.status === 201 && body.data.pack_size === 10, `pack_size=10 ile oluşturulmalı: ${JSON.stringify(body)}`);
  const packId = body.data.id;

  const packDetail = await json(`${base}/api/products/${packSlug}`);
  assert(packDetail.body.data.pack_size === 10, 'Public ürün detayı pack_size dönmeli');

  r = await createPack({});
  body = await r.json();
  assert(r.status === 201 && body.data.pack_size === 1, 'pack_size verilmezse varsayılan 1 olmalı');
  const defaultPackId = body.data.id;

  for (const invalid of [0, -3, 1.5, 1000, 'abc']) {
    const rr = await createPack({ pack_size: invalid });
    assert(rr.status === 400, `Geçersiz pack_size ${invalid} 400 olmalı, got ${rr.status}`);
  }

  const putPack = (payload) =>
    fetch(`${base}/api/admin/products/${packId}`, { method: 'PUT', headers: authHeaders, body: JSON.stringify(payload) });

  r = await putPack({ pack_size: 12 });
  body = await r.json();
  assert(r.status === 200 && body.data.pack_size === 12, 'pack_size güncellenebilmeli');

  r = await putPack({ price: 230 }); // pack_size gönderilmezse korunmalı
  body = await r.json();
  assert(r.status === 200 && body.data.pack_size === 12, 'pack_size gönderilmezse değişmemeli');

  r = await putPack({ pack_size: 0 });
  assert(r.status === 400, 'PUT geçersiz pack_size 400 olmalı');
  body = await (await fetch(`${base}/api/admin/products/${packId}`, { headers: authHeaders })).json();
  assert(body.data.pack_size === 12, 'Geçersiz PUT pack_size’ı değiştirmemeli');

  r = await putPack({ pack_size: null }); // null = paket yok
  body = await r.json();
  assert(r.status === 200 && body.data.pack_size === 1, 'pack_size null → 1');

  await pool.query(`UPDATE products SET is_active = FALSE WHERE id IN ($1, $2)`, [packId, defaultPackId]);
  console.log('✓ Ürün pack_size: oluştur/güncelle/varsayılan/doğrulama');

  console.log('\nAll self-tests passed.');
} catch (err) {
  console.error('\nSelf-test FAILED:', err.message);
  process.exitCode = 1;
} finally {
  server.close();
  await pool.end();
}
