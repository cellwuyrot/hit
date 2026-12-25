import { readFile } from "fs/promises";
import path from "path";

const MIME_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

function unavailable(status: 403 | 404) {
  return new Response(status === 403 ? "Forbidden" : "Not found", {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await params;
  const fileName = segments.join("/");

  const ext = path.extname(fileName).toLowerCase();
  if (!MIME_TYPES[ext]) {
    return unavailable(404);
  }

  // Защита от выхода за пределы каталога загрузок (../../).
  const baseDir = path.join(process.cwd(), "public", "uploads");
  const filePath = path.resolve(baseDir, fileName);
  if (filePath !== baseDir && !filePath.startsWith(baseDir + path.sep)) {
    return unavailable(403);
  }

  try {
    const buffer = await readFile(filePath);
    return new Response(buffer, {
      headers: {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        ...(ext === ".svg" ? { "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'" } : {}),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return unavailable(404);
  }
}
