import { formatPriceWithCurrency } from './format';

const WHATSAPP_NUMBER = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '905551234567').replace(/\D/g, '');

export interface WhatsAppOrderParams {
  productName: string;
  subtitle?: string | null;
  brand?: string | null;
  model?: string | null;
  category?: string | null;
  color?: string | null;
  size?: string | null;
  ageRange?: string | null;
  quantity: number;
  unitPrice: number;
  originalPrice?: number | null;
  discountPercent?: number | null;
  productUrl?: string;
}

export function buildWhatsAppOrderMessage(params: WhatsAppOrderParams): string {
  const {
    productName,
    subtitle,
    brand,
    model,
    category,
    color,
    size,
    ageRange,
    quantity,
    unitPrice,
    originalPrice,
    discountPercent,
    productUrl,
  } = params;

  const total = unitPrice * quantity;
  const lines: string[] = [
    'Merhaba Şirin Kids,',
    '',
    'Bu ürünü satın almak istiyorum.',
    '',
    '─── Sipariş Detayı ───',
    `Ürün: ${productName}`,
  ];

  if (subtitle) lines.push(`Açıklama: ${subtitle}`);
  if (brand) lines.push(`Marka: ${brand}`);
  if (model) lines.push(`Model: ${model}`);
  if (category) lines.push(`Kategori: ${category}`);
  if (color) lines.push(`Renk: ${color}`);
  if (size) lines.push(`Beden: ${size}`);
  if (ageRange) lines.push(`Yaş Aralığı: ${ageRange}`);

  lines.push(`Adet: ${quantity}`);
  lines.push(`Birim Fiyat: ${formatPriceWithCurrency(unitPrice)}`);

  if (originalPrice && originalPrice > unitPrice) {
    lines.push(`Liste Fiyatı: ${formatPriceWithCurrency(originalPrice)}`);
  }
  if (discountPercent) {
    lines.push(`İndirim: %${discountPercent}`);
  }

  lines.push(`Toplam: ${formatPriceWithCurrency(total)}`);

  if (productUrl) {
    lines.push('');
    lines.push(`Ürün Linki: ${productUrl}`);
  }

  lines.push('');
  lines.push('Siparişimi onaylamanızı rica ederim. Teşekkürler.');

  return lines.join('\n');
}

export function buildWhatsAppUrl(params: WhatsAppOrderParams): string {
  if (!WHATSAPP_NUMBER) {
    throw new Error('WhatsApp numarası tanımlı değil (NEXT_PUBLIC_WHATSAPP_NUMBER)');
  }

  const message = buildWhatsAppOrderMessage(params);
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export interface WhatsAppCartLine {
  name: string;
  color?: string | null;
  size?: string | null;
  quantity: number;
  unitPrice: number;
  productUrl?: string;
}

export function buildWhatsAppCartMessage(items: WhatsAppCartLine[]): string {
  const lines: string[] = [
    'Merhaba Şirin Kids,',
    '',
    'Sepetimdeki ürünleri sipariş etmek istiyorum.',
    '',
    '─── Sipariş Detayı ───',
  ];

  let grandTotal = 0;

  items.forEach((item, index) => {
    const lineTotal = item.unitPrice * item.quantity;
    grandTotal += lineTotal;
    lines.push('');
    lines.push(`${index + 1}) ${item.name}`);
    if (item.color) lines.push(`   Renk: ${item.color}`);
    if (item.size) lines.push(`   Beden/Yaş: ${item.size}`);
    lines.push(`   Adet: ${item.quantity}`);
    lines.push(`   Birim: ${formatPriceWithCurrency(item.unitPrice)}`);
    lines.push(`   Ara toplam: ${formatPriceWithCurrency(lineTotal)}`);
    if (item.productUrl) lines.push(`   Link: ${item.productUrl}`);
  });

  lines.push('');
  lines.push(`Genel Toplam: ${formatPriceWithCurrency(grandTotal)}`);
  lines.push('');
  lines.push('Siparişimi onaylamanızı rica ederim. Teşekkürler.');

  return lines.join('\n');
}

export function buildWhatsAppCartUrl(items: WhatsAppCartLine[]): string {
  if (!WHATSAPP_NUMBER) {
    throw new Error('WhatsApp numarası tanımlı değil (NEXT_PUBLIC_WHATSAPP_NUMBER)');
  }
  if (!items.length) {
    throw new Error('Sepet boş');
  }
  const message = buildWhatsAppCartMessage(items);
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
