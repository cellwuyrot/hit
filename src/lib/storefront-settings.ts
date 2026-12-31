export const storefrontSettingsSlug = "storefront-home-layout";

export const storefrontSections = {
  categories: "Категории товаров",
  collections: "Товарные подборки",
  stories: "Новости магазина",
  recommendations: "Мы рекомендуем",
  information: "Доставка и опт",
};

export type Section = keyof typeof storefrontSections;
export type CollectionSettings = { categoryId: string; title: string };
export type StorefrontSettings = {
  title: string;
  intro: string;
  delivery: string;
  wholesale: string;
  wholesaleTitle: string;
  wholesaleIntro: string;
  sections: { id: Section; visible: boolean }[];
  fallbackCategories: string[];
  recommendationIds: string[];
  storyIds: string[];
  collections: CollectionSettings[];
};

export const storefrontDefaults: StorefrontSettings = {
  title: "Товары для дома и бизнеса",
  intro: "Продукты, бытовая химия и товары для дома. Покупайте поштучно или заказывайте упаковками с доставкой по России.",
  delivery: "Отправляем заказы по России. Доставка от 300 ₽.",
  wholesale: "Заключаем договоры, работаем с «Честным знаком» и «Меркурием».",
  wholesaleTitle: "Оптовые поставки ТОПХИТ",
  wholesaleIntro: "Заказывайте товары упаковками или запросите условия поставки для вашего бизнеса.",
  sections: (Object.keys(storefrontSections) as Section[]).map(id => ({ id, visible: true })),
  fallbackCategories: [],
  recommendationIds: [],
  storyIds: [],
  collections: [],
};

function strings(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === "string" && item.length <= 120 && !!item))].slice(0, limit);
}

export function normalizeStorefrontSettings(value: unknown): StorefrontSettings {
  const input = value && typeof value === "object" ? value as Partial<StorefrontSettings> : {};
  const copy = (key: "title" | "intro" | "delivery" | "wholesale" | "wholesaleTitle" | "wholesaleIntro", limit: number) =>
    typeof input[key] === "string" ? input[key].trim().slice(0, limit) || storefrontDefaults[key] : storefrontDefaults[key];

  const sections = new Map<Section, boolean>();
  if (Array.isArray(input.sections)) {
    for (const section of input.sections) {
      if (section && Object.hasOwn(storefrontSections, section.id) && typeof section.visible === "boolean" && !sections.has(section.id)) {
        sections.set(section.id, section.visible);
      }
    }
  }
  for (const section of storefrontDefaults.sections) {
    if (!sections.has(section.id)) sections.set(section.id, true);
  }

  const collections = new Map<string, CollectionSettings>();
  if (Array.isArray(input.collections)) {
    for (const item of input.collections) {
      if (item && typeof item.categoryId === "string" && item.categoryId.length <= 120 && item.categoryId && !collections.has(item.categoryId)) {
        collections.set(item.categoryId, { categoryId: item.categoryId, title: typeof item.title === "string" ? item.title.trim().slice(0, 100) : "" });
      }
    }
  }
  return {
    title: copy("title", 100), intro: copy("intro", 400), delivery: copy("delivery", 500), wholesale: copy("wholesale", 500),
    wholesaleTitle: copy("wholesaleTitle", 100), wholesaleIntro: copy("wholesaleIntro", 400),
    sections: [...sections].map(([id, visible]) => ({ id, visible })),
    fallbackCategories: strings(input.fallbackCategories, 3),
    recommendationIds: strings(input.recommendationIds, 5),
    storyIds: strings(input.storyIds, 10),
    collections: [...collections.values()].slice(0, 6),
  };
}
