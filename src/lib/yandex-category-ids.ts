import { createHash } from "node:crypto";

export function yandexCategoryIds(categories: readonly { id: string }[]) {
  const mapped = new Map<string, string>();
  const used = new Set<string>();

  for (const { id } of categories) {
    // Keep mappings independent of category order and within the safe integer range.
    const bytes = createHash("sha256").update(id).digest();
    const feedId = String(bytes.readUIntBE(0, 6) + 1);
    if (used.has(feedId)) throw new Error(`Duplicate Yandex category identifier for ${id}`);
    mapped.set(id, feedId);
    used.add(feedId);
  }

  return (id: string) => {
    const feedId = mapped.get(id);
    if (!feedId) throw new Error(`Yandex feed references missing category ${id}`);
    return feedId;
  };
}
