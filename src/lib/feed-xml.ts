import { XMLParser, XMLValidator } from "fast-xml-parser";
import type { FeedChannel } from "./feed-report";

const YANDEX_DOCTYPE = '<!DOCTYPE yml_catalog SYSTEM "shops.dtd">';
const parser = new XMLParser({
  ignoreAttributes: false, parseTagValue: false, parseAttributeValue: false, trimValues: false,
  isArray: name => ["offer", "item", "category", "picture"].includes(name),
});
type XmlNode = Record<string, unknown>;
function object(value: unknown): XmlNode {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Некорректная структура XML");
  return value as XmlNode;
}
function list(value: unknown): XmlNode[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error("Некорректный список XML");
  return value.map(object);
}
function required(value: unknown, name: string) {
  if (typeof value !== "string" || !value.trim()) throw new Error("В XML отсутствует " + name);
  return value;
}
function publicUrl(value: unknown, name: string) {
  const raw = required(value, name);
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname === "/") throw new Error("Некорректный " + name);
  return url;
}
function positivePrice(value: unknown, currency = false) {
  const text = required(value, "price");
  if (!(currency ? /^\d+(?:\.\d{1,2})? RUB$/ : /^\d+(?:\.\d{1,2})?$/).test(text) || !Number.isFinite(Number.parseFloat(text)) || Number.parseFloat(text) <= 0) {
    throw new Error("Некорректная цена в XML");
  }
}

export function validateFeedXml(xml: string, channel: FeedChannel, expectedIds?: readonly string[], now = Date.now()) {
  if (Buffer.byteLength(xml) > 64 * 1024 * 1024) throw new Error("XML превышает допустимый размер");
  const source = xml.replace(YANDEX_DOCTYPE, "");
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw new Error("Произвольные DTD и сущности в XML запрещены");
  const valid = XMLValidator.validate(source);
  if (valid !== true) throw new Error("Ошибка XML: " + valid.err.msg);
  const doc = object(parser.parse(source));
  const rootName = channel === "yandex" ? "yml_catalog" : "rss";
  if (Object.keys(doc).filter(name => !name.startsWith("?")).join() !== rootName) throw new Error("Некорректный корневой элемент XML");
  const root = object(doc[rootName]);
  const holder = object(root[channel === "yandex" ? "shop" : "channel"]);
  const generatedAt = required(channel === "yandex" ? root["@_date"] : holder.lastBuildDate, "дата выгрузки");
  if (channel === "yandex" && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(generatedAt)) {
    throw new Error("Дата Яндекса должна содержать часовой пояс");
  }
  const timestamp = Date.parse(generatedAt);
  if (!Number.isFinite(timestamp) || timestamp > now + 5 * 60_000 || now - timestamp >= 24 * 3600_000) throw new Error("Некорректная или устаревшая дата выгрузки");
  let offers: XmlNode[];
  const categories = new Map<string, XmlNode>();
  if (channel === "yandex") {
    for (const category of typeof holder.categories === "string" && !holder.categories.trim() ? [] : list(object(holder.categories).category)) {
      const id = required(category["@_id"], "ID категории");
      if (!/^\d{1,18}$/.test(id) || categories.has(id)) throw new Error("Некорректный или повторяющийся ID категории");
      categories.set(id, category);
    }
    for (const [id, category] of categories) {
      const visited = new Set([id]);
      let parent = category["@_parentId"];
      while (parent !== undefined) {
        const key = required(parent, "родительская категория");
        if (!categories.has(key) || visited.has(key)) throw new Error("Некорректная иерархия категорий");
        visited.add(key);
        parent = categories.get(key)!["@_parentId"];
      }
    }
    offers = typeof holder.offers === "string" && !holder.offers.trim() ? [] : list(object(holder.offers).offer);
  } else {
    if (root["@_xmlns:g"] !== "http://base.google.com/ns/1.0" || root["@_version"] !== "2.0") throw new Error("Некорректный формат Google RSS");
    offers = list(holder.item);
  }
  const ids: string[] = [];
  const unique = new Set<string>();
  for (const offer of offers) {
    const id = required(channel === "yandex" ? offer["@_id"] : offer["g:id"], "ID товара");
    if (unique.has(id)) throw new Error("Повторяющийся ID товара в XML");
    unique.add(id); ids.push(id);
    if (channel === "yandex") {
      required(offer.name, "название товара");
      publicUrl(offer.url, "ссылка на товар");
      positivePrice(offer.price);
      if (!categories.has(required(offer.categoryId, "категория товара"))) throw new Error("Предложение ссылается на отсутствующую категорию");
      if (!Array.isArray(offer.picture) || !offer.picture.length) throw new Error("В предложении нет фотографии");
      for (const picture of offer.picture) publicUrl(picture, "фотография");
      if (offer["@_available"] !== "true" || offer.currencyId !== "RUR") throw new Error("Некорректная доступность или валюта");
    } else {
      required(offer.title, "название товара"); required(offer.description, "описание товара");
      publicUrl(offer.link, "ссылка на товар"); publicUrl(offer["g:image_link"], "фотография");
      positivePrice(offer["g:price"], true);
      if (offer["g:sale_price"] !== undefined) {
        positivePrice(offer["g:sale_price"], true);
        if (Number.parseFloat(String(offer["g:sale_price"])) >= Number.parseFloat(String(offer["g:price"]))) throw new Error("Цена со скидкой не ниже обычной");
      }
      if (offer["g:availability"] !== "in_stock") throw new Error("Некорректное наличие товара");
    }
  }
  if (expectedIds && (unique.size !== expectedIds.length || expectedIds.some(id => !unique.has(id)))) throw new Error("Список ID в XML не совпадает с результатом генерации");
  return { count: ids.length, ids, generatedAt };
}
