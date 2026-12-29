import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import nodemailer from "nodemailer";
import { getTokenFromRequest, verifyToken } from "@/lib/auth";
import type { MailDetails, MailFolder, MailPage, MailStatus } from "@/lib/admin-mail-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const PAGE_SIZE = 25;
const MAX_SOURCE = 15 * 1024 * 1024;
const MAX_UPLOAD = 6 * 1024 * 1024;
const EMAIL = /^[^\s<>,@:;"]+@[^\s<>,@:;"]+\.[^\s<>,@:;"]+$/;

class MailError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

function configuration() {
  const address = (process.env.MAILBOX_ADDRESS || process.env.SMTP_USER || "").trim();
  const imapHost = process.env.IMAP_HOST?.trim();
  const imapUser = process.env.IMAP_USER?.trim() || address;
  const imapPass = process.env.IMAP_PASS || (imapUser === process.env.SMTP_USER ? process.env.SMTP_PASS : undefined);
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS;
  const validAddress = EMAIL.test(address);
  return {
    address: validAddress ? address : "",
    incoming: validAddress && Boolean(imapHost && imapUser && imapPass),
    outgoing: validAddress && Boolean(smtpHost && smtpUser && smtpPass),
    imapHost, imapUser, imapPass, smtpHost, smtpUser, smtpPass,
  };
}

function denied(request: Request) {
  const token = getTokenFromRequest(request);
  return !token || verifyToken(token)?.role !== "admin";
}

async function withImap<T>(operation: (client: ImapFlow) => Promise<T>) {
  const config = configuration();
  if (!config.incoming || !config.imapHost || !config.imapPass) {
    throw new MailError("Входящие письма ещё не подключены. Проверьте настройки IMAP на сервере.", 503);
  }
  const client = new ImapFlow({
    host: config.imapHost, port: Number(process.env.IMAP_PORT || 993), secure: true,
    auth: { user: config.imapUser, pass: config.imapPass },
    logger: false, disableAutoIdle: true, connectionTimeout: 8_000, greetingTimeout: 8_000, socketTimeout: 15_000,
  });
  client.on("error", () => {});
  try {
    await client.connect();
    return await operation(client);
  } finally {
    client.close();
  }
}

async function mailboxPath(client: ImapFlow, folder: MailFolder) {
  if (folder === "inbox") return "INBOX";
  const configured = process.env.MAILBOX_SENT_FOLDER?.trim();
  if (configured) return configured;
  const sent = (await client.list()).find(item => (item.specialUse === "\\Sent" || item.flags.has("\\Sent")) && !item.flags.has("\\Noselect"));
  if (!sent) throw new MailError("Сервер не сообщил папку отправленных писем. Укажите MAILBOX_SENT_FOLDER.", 503);
  return sent.path;
}

const addressList = (values?: { name?: string; address?: string }[]) =>
  values?.map(item => item.address ? (item.name ? `${item.name} <${item.address}>` : item.address) : item.name).filter(Boolean).join(", ") || "";

function mailFailure(error: unknown, fallback: string) {
  return error instanceof MailError
    ? Response.json({ error: error.message }, { status: error.status })
    : Response.json({ error: fallback }, { status: 502 });
}

export async function GET(request: Request) {
  if (denied(request)) return Response.json({ error: "Нет доступа" }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const folder = params.get("folder");
  if (!folder) {
    const config = configuration();
    const status: MailStatus = { address: config.address, incoming: config.incoming, outgoing: config.outgoing };
    return Response.json(status);
  }
  if (folder !== "inbox" && folder !== "sent") return Response.json({ error: "Папка не найдена" }, { status: 400 });

  try {
    return await withImap(async client => {
      const lock = await client.getMailboxLock(await mailboxPath(client, folder));
      try {
        const mailbox = client.mailbox;
        if (!mailbox) throw new MailError("Папка недоступна", 502);
        const validity = String(mailbox.uidValidity);
        if (!params.has("uid")) {
          const offset = Number(params.get("offset") ?? 0);
          if (!Number.isSafeInteger(offset) || offset < 0) throw new MailError("Некорректная страница", 400);
          const end = mailbox.exists - offset;
          const start = Math.max(1, end - PAGE_SIZE + 1);
          const messages = end > 0 ? await client.fetchAll(`${start}:${end}`, { envelope: true, flags: true, internalDate: true }) : [];
          const result: MailPage = {
            rows: messages.reverse().map(item => ({
              uid: item.uid,
              from: addressList(item.envelope?.from), to: addressList(item.envelope?.to),
              subject: item.envelope?.subject || "",
              date: String(item.envelope?.date || item.internalDate || ""),
              seen: item.flags?.has("\\Seen") ?? false,
            })),
            validity, more: start > 1,
          };
          return Response.json(result);
        }

        const uid = Number(params.get("uid"));
        if (!Number.isSafeInteger(uid) || uid < 1 || uid > 0xffffffff) throw new MailError("Некорректный номер письма", 400);
        if (params.get("validity") !== validity) throw new MailError("Папка изменилась. Обновите список писем.", 409);
        const entry = await client.fetchOne(uid, { size: true }, { uid: true });
        if (!entry || !entry.size) throw new MailError("Письмо не найдено", 404);
        if (entry.size > MAX_SOURCE) throw new MailError("Письмо слишком большое для просмотра в админке.", 413);
        const raw = await client.fetchOne(uid, { source: true, internalDate: true }, { uid: true });
        if (!raw || !raw.source) throw new MailError("Письмо не найдено", 404);
        if (raw.source.length > MAX_SOURCE) throw new MailError("Письмо слишком большое для просмотра в админке.", 413);
        const mail = await simpleParser(raw.source, { skipImageLinks: true, skipTextToHtml: true, maxHtmlLengthToParse: 500_000 });

        if (params.has("attachment")) {
          const index = Number(params.get("attachment"));
          const attachment = Number.isSafeInteger(index) && index >= 0 ? mail.attachments[index] : undefined;
          if (!attachment) throw new MailError("Вложение не найдено", 404);
          const name = (attachment.filename || "attachment").replace(/[\x00-\x1f\x7f/\\]/g, "_").slice(0, 180).toWellFormed();
          return new Response(new Uint8Array(attachment.content), { headers: {
            "Content-Type": "application/octet-stream",
            "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name).replace(/[!'()*]/g, char => "%" + char.charCodeAt(0).toString(16))}`,
            "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store",
          } });
        }

        if (folder === "inbox") await client.messageFlagsAdd(uid, ["\\Seen"], { uid: true }).catch(() => false);
        const result: MailDetails = {
          from: mail.from?.text || "",
          to: Array.isArray(mail.to) ? mail.to.map(item => item.text).join(", ") : (mail.to?.text || ""),
          replyTo: (mail.replyTo || mail.from)?.value.find(item => item.address)?.address || "",
          subject: mail.subject || "", date: String(mail.date || raw.internalDate || ""),
          text: mail.text?.slice(0, 150_000) || "",
          messageId: mail.messageId || "",
          attachments: mail.attachments.map(item => ({ name: item.filename || "Вложение", size: item.size })),
        };
        return Response.json(result);
      } finally {
        lock.release();
      }
    });
  } catch (error) {
    return mailFailure(error, "Не удалось подключиться к почте. Проверьте настройки IMAP и повторите попытку.");
  }
}

export async function POST(request: Request) {
  if (denied(request)) return Response.json({ error: "Нет доступа" }, { status: 401 });
  const config = configuration();
  if (!config.outgoing) return Response.json({ error: "Отправка ещё не подключена. Проверьте настройки SMTP на сервере." }, { status: 503 });
  try {
    const length = Number(request.headers.get("content-length"));
    if (length > MAX_UPLOAD + 300_000) throw new MailError("Вложения должны занимать до 6 МБ суммарно.", 413);
    const form = await request.formData().catch(() => null);
    function field(name: string) {
      const value = form?.get(name);
      return typeof value === "string" ? value.trim() : "";
    }
    const to = field("to");
    const subject = field("subject");
    const text = field("text");
    const reply = field("reply");
    if (!EMAIL.test(to) || to.length > 254 || !subject || subject.length > 250 || /[\r\n]/.test(subject) || !text || text.length > 50_000) {
      throw new MailError("Проверьте адрес получателя, тему и текст письма.", 400);
    }
    const files = form?.getAll("files").filter((value): value is File => value instanceof File && value.size > 0) ?? [];
    if (files.length > 5 || files.reduce((total, file) => total + file.size, 0) > MAX_UPLOAD) {
      throw new MailError("Допустимо до пяти вложений общим размером до 6 МБ.", 413);
    }
    const attachments = await Promise.all(files.map(async file => ({
      filename: file.name.replace(/[\x00-\x1f\x7f/\\]/g, "_").slice(0, 180),
      content: Buffer.from(await file.arrayBuffer()),
    })));
    const mime = await nodemailer.createTransport({ streamTransport: true, buffer: true }).sendMail({
      from: { name: "ТОПХИТ", address: config.address }, to, subject, text, attachments,
      ...(/^<[^<>\s]{1,250}>$/.test(reply) ? { inReplyTo: reply, references: reply } : {}),
    });
    const raw = mime.message;
    if (!Buffer.isBuffer(raw)) throw new MailError("Не удалось подготовить письмо.", 500);
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = process.env.SMTP_SECURE === "true" || port === 465;
    const smtp = nodemailer.createTransport({
      host: config.smtpHost, port, secure, requireTLS: !secure,
      auth: { user: config.smtpUser!, pass: config.smtpPass! },
      connectionTimeout: 8_000, greetingTimeout: 8_000, socketTimeout: 15_000,
    });
    const delivery = await smtp.sendMail({ envelope: { from: config.address, to: [to] }, raw });
    if (!delivery.accepted.length) throw new MailError("Почтовый сервер не принял получателя.", 502);

    let archived = process.env.MAILBOX_SMTP_SAVES_SENT === "true";
    if (!archived && config.incoming) {
      archived = await withImap(async client => Boolean(await client.append(await mailboxPath(client, "sent"), raw, ["\\Seen"])))
        .catch(() => false);
    }
    return Response.json({ sent: true, archived });
  } catch (error) {
    return mailFailure(error, "Сервер не подтвердил отправку. Перед повтором проверьте папку «Отправленные».");
  }
}
