export function catalogLabelKey(label: string) {
  return label.normalize("NFKC").toLocaleLowerCase("ru").replace(/[\s.\-‐‑–—]+/g, "");
}

const facetAliases = new Map([
  ["sevenup", "7up"],
  ["drpepperest1885", "drpepper"],
  ["азбукапродуктов(ап)", "ап(азбукапродуктов)"],
  ["зажигалкиё", "зажигалки"],
]);

function facetKey(label: string) {
  const key = catalogLabelKey(label);
  return facetAliases.get(key) ?? key;
}

export function catalogFacet(values: string[], selected: string[] = []) {
  const labels = new Map<string, string>();
  const keys = new Set(selected.map(facetKey));
  const matches = new Set(selected);

  for (const value of [...new Set(values)].sort((a, b) => a.localeCompare(b, "ru") || a.localeCompare(b, "en"))) {
    const label = value.trim().replace(/\s+/g, " ");
    const key = facetKey(label);
    if (!key) continue;
    if (!labels.has(key)) labels.set(key, label);
    if (keys.has(key)) matches.add(value);
  }

  return {
    labels: [...labels.values()].sort((a, b) => a.localeCompare(b, "ru")),
    matches: [...matches],
  };
}
