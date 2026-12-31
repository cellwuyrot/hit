type Inventory = { inStock: number; price: number; expirationDate: string };
type Pictures = { image: string; image2?: string; image3?: string; image4?: string };
const DAY_MS = 86_400_000;

// Срок действует до конца указанного дня по московскому времени.
// null — срок не указан, NaN — заполнен, но требует сверки.
export function daysToExpiry(value: string, now = Date.now()): number | null {
  const text = value.trim().replace(/^до\s+/i, "");
  if (!text) return null;
  const local = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!local && !iso) return NaN;
  const [year, month, day] = local
    ? [Number(local[3]), Number(local[2]), Number(local[1])]
    : [Number(iso![1]), Number(iso![2]), Number(iso![3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return NaN;
  return date.getTime() / DAY_MS - Math.floor((now + 3 * 3600_000) / DAY_MS);
}

export function saleStock(product: Inventory, now = Date.now()) {
  const days = daysToExpiry(product.expirationDate, now);
  if (days !== null && !(days >= 0)) return 0;
  return Number.isFinite(product.price) && product.price > 0 && Number.isSafeInteger(product.inStock) && product.inStock > 0 ? product.inStock : 0;
}

export function withSaleStock<T extends Inventory>(product: T, now = Date.now()): T {
  return { ...product, inStock: saleStock(product, now) };
}

export function saleBlockReason(product: Inventory, now = Date.now()) {
  const days = daysToExpiry(product.expirationDate, now);
  if (Number.isNaN(days)) return "Срок годности требует проверки. Товар временно недоступен";
  if (days !== null && days < 0) return "Срок годности по данным каталога истёк. Товар временно недоступен";
  if (!Number.isFinite(product.price) || product.price <= 0) return "Цена требует уточнения. Товар временно недоступен";
  if (!saleStock(product, now)) return "Товар закончился";
  return "";
}

// Округляем цену одной упаковки, затем умножаем на число упаковок.
export function packTotal(price: number, units: number, packSize = units) {
  return Math.round(price * packSize * 0.9) * (units / packSize);
}

export function hasSalePack(product: Inventory & { packSize?: number | null }, now = Date.now()) {
  const size = product.packSize;
  const total = typeof size === "number" ? packTotal(product.price, size) : 0;
  return typeof size === "number" && Number.isSafeInteger(size) && size > 1 &&
    saleStock(product, now) >= size && Number.isFinite(total) && total > 0;
}

export function validGtin(value: string) {
  if (!/^(?:\d{8}|\d{12,14})$/.test(value) || /^0+$/.test(value)) return false;
  const sum = Array.from(value).reverse().reduce((total, digit, index) =>
    total + Number(digit) * (index % 2 ? 3 : 1), 0);
  return sum % 10 === 0;
}

export function productBrand(value: string) {
  const name = value.trim();
  return /^без бренда$/i.test(name) ? "" : name;
}

export function productPictures(product: Pictures) {
  const urls = new Set<string>();
  for (const raw of [product.image, product.image2, product.image3, product.image4]) {
    const path = raw?.trim();
    if (!path || !/^(?:https?:\/\/|\/(?!\/))/i.test(path)) continue;
    try {
      const url = new URL(path, "https://tophitt.ru");
      if (url.pathname === "/" || /placeholder|no-image|\.html?$/i.test(url.pathname)) continue;
      urls.add(url.href);
    } catch { continue; }
  }
  return [...urls];
}
