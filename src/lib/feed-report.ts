export type FeedChannel = "yandex" | "merchant";

export const feedIssueLabels = {
  expired: "Срок годности истёк",
  invalid_expiry: "Проверьте срок годности",
  no_stock: "Нет остатка",
  invalid_price: "Некорректная цена",
  missing_category: "Нет категории",
  missing_name: "Нет названия",
  invalid_identifier: "Некорректный ID или адрес товара",
  missing_image: "Нет фотографии",
  image_url: "Некорректный адрес фотографии",
  image_missing: "Файл фотографии не найден",
  image_http: "Фотография недоступна по HTTP",
  image_type: "Неподдерживаемый тип изображения",
  image_too_large: "Изображение превышает допустимый размер",
  image_decode: "Изображение повреждено",
  image_too_small: "Недостаточное разрешение фотографии",
  image_network: "Не удалось загрузить фотографию",
  image_timeout: "Истекло время проверки фотографии",
  image_private: "Внутренний адрес фотографии запрещён",
  missing_brand: "Не указан производитель",
  missing_gtin: "GTIN не указан — требуется сверка",
  invalid_gtin: "GTIN не прошёл проверку и пропущен",
} as const;

export type FeedIssueCode = keyof typeof feedIssueLabels;
export type FeedIssue = { code: FeedIssueCode; message: string };
export type FeedImageCheck = {
  url: string; ok: boolean; code?: FeedIssueCode; message: string;
  width?: number; height?: number; bytes?: number; format?: string;
};
export type FeedProductReport = {
  id: string; name: string; slug: string; category: string;
  included: boolean; reasons: FeedIssue[]; warnings: FeedIssue[]; images: FeedImageCheck[];
};
export type FeedReport = {
  channel: FeedChannel; generatedAt: string; total: number; included: number; excluded: number;
  xmlSha256: string; minimumImageSide: number;
  reasons: { code: FeedIssueCode; label: string; count: number }[];
  products: FeedProductReport[];
};

export const feedImageMinimum = { merchant: 500, yandex: 1 } as const;

export function feedIssue(code: FeedIssueCode, message?: string): FeedIssue {
  return { code, message: message || feedIssueLabels[code] };
}
