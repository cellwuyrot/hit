import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return Response.json({ error: "Проверьте данные заявки" }, { status: 400 });
    const read = (key: string) => typeof body[key] === "string" ? body[key].trim() : "";
    const name = read("name");
    const phone = read("phone");
    const kind = body.kind === "wholesale" ? "wholesale" : "callback";
    const company = kind === "wholesale" ? read("company") : "";
    const subject = kind === "wholesale" ? read("subject") : "";
    const comment = kind === "wholesale" ? read("comment") : "";

    if (!name || name.length > 100) {
      return Response.json({ error: "Укажите ваше имя" }, { status: 400 });
    }

    const digits = phone?.replace(/\D/g, "") || "";
    if (digits.length < 10 || digits.length > 15 || phone.length > 40 || !/^[+\d\s().-]+$/.test(phone)) {
      return Response.json({ error: "Укажите корректный номер телефона" }, { status: 400 });
    }

    if (company.length > 160 || subject.length > 200 || comment.length > 2000) {
      return Response.json({ error: "Сократите сведения о компании, тему или комментарий" }, { status: 400 });
    }
    await prisma.callbackRequest.create({ data: { name, phone, kind, company, subject, comment } });

    return Response.json({ success: true });
  } catch {
    return Response.json({ error: "Ошибка сервера" }, { status: 500 });
  }
}
