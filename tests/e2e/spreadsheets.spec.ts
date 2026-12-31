import { test, expect } from "@playwright/test";
import { XLSX } from "../../src/lib/spreadsheet";

test("Сборка Next.js сохраняет кириллицу Windows-1251 CSV и старого XLS", async ({ request }) => {
  const login = await request.post("/api/admin/auth", { data: { username: "e2e-admin", password: "e2e-password" } });
  expect(login.ok()).toBe(true);
  const token = (await login.json()).token;
  const csv = "Название,Цена\nШоколад,125.5\n";
  const csv1251 = Buffer.from(Array.from(csv, char => { const code = char.charCodeAt(0); return code >= 0x410 && code <= 0x44f ? code - 0x410 + 0xc0 : code; }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Название", "Цена"], ["Шоколад", 125.5]]), "Товары");
  const xls = XLSX.write(book, { bookType: "biff8", type: "buffer" }) as Buffer;
  for (const [name, buffer] of [["legacy.csv", csv1251], ["legacy.xls", xls]] as const) {
    const response = await request.put("/api/admin/import", {
      headers: { Authorization: `Bearer ${token}` },
      multipart: { file: { name, mimeType: "application/octet-stream", buffer } },
    });
    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.autoMap["Название"]).toBe("name");
    expect(data.rows[0]["Название"]).toBe("Шоколад");
    expect(data.rows[0]["Цена"]).toBe("125.5");
  }
});
