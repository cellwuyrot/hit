import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import path from "node:path";
import { yandexCategoryIds } from "./yandex-category-ids";
import { daysToExpiry, productBrand, productPictures, saleStock, validGtin } from "./product-rules";
import { inspectFeedImage, mapFeedRows } from "./feed-images";
import { feedImageMinimum, feedIssue, feedIssueLabels, type FeedChannel, type FeedImageCheck, type FeedProductReport, type FeedReport } from "./feed-report";
import { validateFeedXml } from "./feed-xml";

const SITE_URL = "https://tophitt.ru";
const STORE_NAME = "ТОПХИТ";
const COMPANY_NAME = "ИП Атаманова Н.О.";

function xmlText(str: string) {
  return Array.from(str).filter(char => {
    const code = char.codePointAt(0)!;
    return code === 9 || code === 10 || code === 13 || (code >= 32 && code <= 0xD7FF) ||
      (code >= 0xE000 && code <= 0xFFFD) || (code >= 0x10000 && code <= 0x10FFFF);
  }).join("");
}
function escapeXml(str: string): string {
  return xmlText(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

interface CategoryRow {
  id: string;
  name: string;
  parentId: string | null;
}

interface ProductRow {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  oldPrice: number | null;
  image: string;
  image2: string;
  image3: string;
  image4: string;
  expirationDate: string;
  inStock: number;
  brand: string;
  color: string;
  productType: string;
  country: string;
  barcode: string;
  code: string;
  weight: number | null;
  volume: number | null;
  packSize: number | null;
  tags: string;
  categoryId: string;
  categoryName: string;
}

export function existsOnSite(address: string) {
  const url = new URL(address);
  if (url.origin !== SITE_URL || !/^\/(api\/)?uploads\//.test(url.pathname)) return true;
  try {
    const file = decodeURIComponent(url.pathname.split("/").pop()!);
    if (!file || /[/\\]/.test(file)) return false;
    const info = statSync(path.join(process.cwd(), "public", "uploads", file));
    return info.isFile() && info.size > 0;
  } catch { return false; }
}

export async function generateFeed(channel: FeedChannel, options: {
  databasePath?: string; now?: number; inspectImage?: (url: string) => Promise<FeedImageCheck>;
} = {}) {
  const timestamp = options.now ?? Date.now();
  const dbPath = options.databasePath || (process.env.DATABASE_URL || "file:./dev.db").replace(/^file:/, "");
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  const readCatalog = db.transaction(() => {
    const categories = db.prepare("SELECT id, name, parentId FROM Category ORDER BY \"order\"").all() as CategoryRow[];
    const products = db.prepare(`
    SELECT p.*, c.name as categoryName
    FROM Product p
    LEFT JOIN Category c ON p.categoryId = c.id
    ORDER BY p.id
  `).all() as ProductRow[];
    return { categories, products };
  });
  const { categories, products: rows } = (() => {
    try { return readCatalog(); }
    finally { db.close(); }
  })();

  const inspectImage = options.inspectImage || inspectFeedImage;
  const minimum = feedImageMinimum[channel];
  const evaluated = await mapFeedRows(rows, async p => {
    const reasons: FeedProductReport["reasons"] = [];
    const warnings: FeedProductReport["warnings"] = [];
    const days = daysToExpiry(p.expirationDate, timestamp);
    if (Number.isNaN(days)) reasons.push(feedIssue("invalid_expiry"));
    else if (days !== null && days < 0) reasons.push(feedIssue("expired"));
    if (!Number.isSafeInteger(p.inStock) || p.inStock <= 0) reasons.push(feedIssue("no_stock"));
    if (!Number.isFinite(p.price) || p.price < 0.01) reasons.push(feedIssue("invalid_price"));
    if (!p.categoryName?.trim()) reasons.push(feedIssue("missing_category"));
    if (!p.name.trim()) reasons.push(feedIssue("missing_name"));
    if (!p.id.trim() || xmlText(p.id) !== p.id ||
        !p.slug.trim() || /[\s/?#\\]/.test(p.slug)) reasons.push(feedIssue("invalid_identifier"));
    const brand = productBrand(p.brand);
    const barcode = p.barcode.trim();
    if (!brand) warnings.push(feedIssue("missing_brand"));
    if (!barcode) warnings.push(feedIssue("missing_gtin"));
    else if (!validGtin(barcode)) warnings.push(feedIssue("invalid_gtin"));
    const candidates = productPictures(p);
    let images: FeedImageCheck[] = [];
    if (!candidates.length) reasons.push(feedIssue("missing_image"));
    else if (!reasons.length && saleStock(p, timestamp)) {
      images = [];
      for (const candidate of candidates) {
        const image = await inspectImage(candidate);
        images.push(image.ok && ((image.width || 0) < minimum || (image.height || 0) < minimum)
          ? { ...image, ok: false, code: "image_too_small", message: "Нужно не менее " + minimum + " × " + minimum + " px" }
          : image);
      }
      const invalid = images.filter(image => !image.ok).map(image => feedIssue(image.code || "image_decode", image.message));
      if (images.some(image => image.ok)) warnings.push(...invalid);
      else reasons.push(...invalid);
    }
    const pictures = images.filter(image => image.ok).map(image => image.url);
    const included = reasons.length === 0 && pictures.length > 0;
    const report: FeedProductReport = { id: p.id, name: p.name, slug: p.slug, category: p.categoryName || "", included,
      reasons: reasons.filter((reason, index) => reasons.findIndex(other => other.code === reason.code) === index), warnings, images };
    const offer: Offer = { ...p, price: Math.round(p.price * 100) / 100, pictures, brand,
      oldPrice: p.oldPrice && Number.isFinite(p.oldPrice) ? Math.round(p.oldPrice * 100) / 100 : null,
      barcode: validGtin(barcode) ? barcode : "" };
    return { report, offer };
  });
  const products = evaluated.filter(row => row.report.included).map(row => row.offer);
  const now = new Date(timestamp);
  const xml = channel === "yandex"
    ? yandexXml(categories, products, now.toISOString())
    : merchantXml(products, now.toUTCString());
  validateFeedXml(xml, channel, products.map(product => product.id), timestamp);
  const reports = evaluated.map(row => row.report);
  const counts = new Map<keyof typeof feedIssueLabels, number>();
  for (const product of reports) for (const reason of product.reasons) counts.set(reason.code, (counts.get(reason.code) || 0) + 1);
  const report: FeedReport = { channel, generatedAt: now.toISOString(), total: rows.length, included: products.length,
    excluded: rows.length - products.length, minimumImageSide: minimum,
    xmlSha256: createHash("sha256").update(xml).digest("hex"),
    reasons: [...counts].map(([code, count]) => ({ code, label: feedIssueLabels[code], count })), products: reports };
  return { xml, count: products.length, report };
}

type Offer = ProductRow & { pictures: string[] };

export async function feedResponse(channel: FeedChannel) {
  try {
    const { xml } = await generateFeed(channel);
    return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Feed generation failed: " + channel, error);
    return new Response("Feed temporarily unavailable", { status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "300" } });
  }
}

function yandexXml(categories: CategoryRow[], products: Offer[], now: string) {
  const categoryId = yandexCategoryIds(categories);
  const categoryXml = categories.map((c) => {
    const parentAttr = c.parentId ? ` parentId="${categoryId(c.parentId)}"` : "";
    return `      <category id="${categoryId(c.id)}"${parentAttr}>${escapeXml(c.name)}</category>`;
  }).join("\n");

  const offerXml = products.map((p) => {
    const productUrl = `${SITE_URL}/product/${p.slug}`;

    let offer = `      <offer id="${escapeXml(p.id)}" available="true">
        <url>${escapeXml(productUrl)}</url>
        <price>${p.price}</price>`;

    if (p.oldPrice && p.oldPrice > p.price) {
      offer += `\n        <oldprice>${p.oldPrice}</oldprice>`;
    }

    offer += `
        <currencyId>RUR</currencyId>
        <categoryId>${categoryId(p.categoryId)}</categoryId>`;

    for (const picture of p.pictures) {
      offer += `\n        <picture>${escapeXml(picture)}</picture>`;
    }
    offer += `\n        <name>${escapeXml(p.name)}</name>`;

    if (p.brand) {
      offer += `\n        <vendor>${escapeXml(p.brand)}</vendor>`;
    }

    if (p.code) {
      offer += `\n        <vendorCode>${escapeXml(p.code)}</vendorCode>`;
    }

    if (p.description) {
      offer += `\n        <description>${escapeXml(p.description)}</description>`;
    }

    if (p.barcode) {
      offer += `\n        <barcode>${escapeXml(p.barcode)}</barcode>`;
    }

    if (p.weight) {
      offer += `\n        <weight>${p.weight}</weight>`;
    }

    if (p.country) {
      offer += `\n        <country_of_origin>${escapeXml(p.country)}</country_of_origin>`;
    }

    if (p.packSize) {
      offer += `\n        <param name="Кол-во в упаковке">${p.packSize}</param>`;
    }

    if (p.color) {
      offer += `\n        <param name="Цвет">${escapeXml(p.color)}</param>`;
    }

    if (p.volume) {
      offer += `\n        <param name="Объём">${p.volume} л</param>`;
    }

    offer += `\n        <store>true</store>`;
    offer += `\n        <pickup>true</pickup>`;
    offer += `\n        <delivery>true</delivery>`;

    offer += `\n      </offer>`;
    return offer;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE yml_catalog SYSTEM "shops.dtd">
<yml_catalog date="${now}">
  <shop>
    <name>${escapeXml(STORE_NAME)}</name>
    <company>${escapeXml(COMPANY_NAME)}</company>
    <url>${SITE_URL}</url>
    <currencies>
      <currency id="RUR" rate="1"/>
    </currencies>
    <categories>
${categoryXml}
    </categories>
    <offers>
${offerXml}
    </offers>
  </shop>
</yml_catalog>`;
}
function merchantXml(products: Offer[], now: string) {
  const items = products.map((p) => {
    const price = `${p.price.toFixed(2)} RUB`;
    const salePrice = p.oldPrice && p.oldPrice > p.price ? `${p.price.toFixed(2)} RUB` : "";
    const regularPrice = p.oldPrice && p.oldPrice > p.price ? `${p.oldPrice.toFixed(2)} RUB` : "";
    const [imageUrl, ...additionalImages] = p.pictures;
    const productUrl = `${SITE_URL}/product/${p.slug}`;
    const description = p.description || p.name;

    let itemXml = `    <item>
      <g:id>${escapeXml(p.id)}</g:id>
      <title>${escapeXml(p.name)}</title>
      <description>${escapeXml(description)}</description>
      <link>${escapeXml(productUrl)}</link>
      <g:image_link>${escapeXml(imageUrl)}</g:image_link>`;

    for (const imgUrl of additionalImages) {
      itemXml += `\n      <g:additional_image_link>${escapeXml(imgUrl)}</g:additional_image_link>`;
    }

    itemXml += `
      <g:availability>in_stock</g:availability>
      <g:price>${regularPrice || price}</g:price>`;

    if (salePrice) {
      itemXml += `\n      <g:sale_price>${salePrice}</g:sale_price>`;
    }

    if (p.brand) itemXml += `\n      <g:brand>${escapeXml(p.brand)}</g:brand>`;
    itemXml += `
      <g:condition>new</g:condition>
      <g:product_type>${escapeXml(p.categoryName || "")}</g:product_type>`;

    if (p.barcode) {
      itemXml += `\n      <g:gtin>${escapeXml(p.barcode)}</g:gtin>`;
    }

    if (p.weight) {
      itemXml += `\n      <g:shipping_weight>${p.weight} kg</g:shipping_weight>`;
    }

    if (p.color) {
      itemXml += `\n      <g:color>${escapeXml(p.color)}</g:color>`;
    }


    itemXml += `\n    </item>`;
    return itemXml;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <lastBuildDate>${now}</lastBuildDate>
    <title>${escapeXml(STORE_NAME)}</title>
    <link>${SITE_URL}</link>
    <description>Товары интернет-магазина ${escapeXml(STORE_NAME)}</description>
${items.join("\n")}
  </channel>
</rss>`;
}
