"use client";

import { useEffect, useRef, useState } from "react";
import type { MailDetails, MailFolder, MailPage, MailStatus } from "@/lib/admin-mail-types";

type View = MailFolder | "compose";
type MessageRef = { uid: number; validity: string };
const base = "/api/admin/mail";
const button = "rounded-lg border border-border px-3 py-2 text-sm font-medium disabled:opacity-40";
const field = "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm";
const dateFormat = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" });

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
}

async function request<T>(token: string, query = "", options?: RequestInit): Promise<T> {
  const response = await fetch(base + query, {
    ...options, headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || "Не удалось выполнить запрос к почте.");
  return data;
}

function useMail<T>(token: string, query: string, revision = 0) {
  const [result, setResult] = useState<{ data?: T; error?: string }>({});
  useEffect(() => {
    const controller = new AbortController();
    request<T>(token, query, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setResult({ data });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ error: error.message });
    });
    return () => controller.abort();
  }, [token, query, revision]);
  return result;
}

function MailList({ token, folder, page, revision, select, paginate }: {
  token: string; folder: MailFolder; page: number; revision: number;
  select: (message: MessageRef) => void; paginate: (page: number) => void;
}) {
  const { data: list, error } = useMail<MailPage>(token, `?folder=${folder}&offset=${page * 25}`, revision);
  if (error) return <p role="alert" className="text-sm text-danger">{error}</p>;
  if (!list) return <p role="status" className="text-sm text-text-gray">Загружаем письма…</p>;
  return (
    <>
      {list.rows.length === 0 && <p className="text-sm text-text-gray">В этой папке нет писем.</p>}
      <ul className="divide-y divide-border">
        {list.rows.map(item => (
          <li key={item.uid}>
            <button type="button" className={`w-full rounded-lg px-3 py-3 text-left hover:bg-bg-light ${item.seen ? "" : "bg-blue-50"}`}
              onClick={() => select({ uid: item.uid, validity: list.validity })}>
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className={`min-w-0 break-words ${item.seen ? "font-medium" : "font-bold"}`}>{item.subject || "Без темы"}</span>
                <span className="text-xs text-text-gray">{formatDate(item.date)}</span>
              </span>
              <span className="mt-1 block break-words text-sm text-text-gray">{folder === "inbox" ? item.from : item.to}</span>
              {!item.seen && folder === "inbox" && <span className="sr-only">Непрочитанное</span>}
            </button>
          </li>
        ))}
      </ul>
      {(page > 0 || list.more) && <nav aria-label="Страницы писем" className="flex items-center justify-between gap-2">
        <button type="button" className={button} disabled={page === 0} onClick={() => paginate(page - 1)}>Назад</button>
        <span className="text-sm text-text-gray">Страница {page + 1}</span>
        <button type="button" className={button} disabled={!list.more} onClick={() => paginate(page + 1)}>Далее</button>
      </nav>}
    </>
  );
}

function Message({ token, folder, selected, reply }: {
  token: string; folder: MailFolder; selected: MessageRef; reply?: (message: MailDetails) => void;
}) {
  const query = `?folder=${folder}&uid=${selected.uid}&validity=${encodeURIComponent(selected.validity)}`;
  const { data: message, error } = useMail<MailDetails>(token, query);
  const [downloadError, setDownloadError] = useState("");

  async function download(index: number, name: string) {
    setDownloadError("");
    try {
      const response = await fetch(`${base}${query}&attachment=${index}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      if (!response.ok) throw new Error("Не удалось скачать вложение.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDownloadError("Не удалось скачать вложение.");
    }
  }

  if (error) return <p role="alert" className="text-sm text-danger">{error}</p>;
  if (!message) return <p role="status" className="text-sm text-text-gray">Открываем письмо…</p>;
  return (
    <article className="space-y-3 break-words">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold">{message.subject || "Без темы"}</h3>
        {reply && message.replyTo && <button type="button" className={button} onClick={() => reply(message)}>Ответить</button>}
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm text-text-gray">
        <dt>От</dt><dd>{message.from}</dd><dt>Кому</dt><dd>{message.to}</dd><dt>Дата</dt><dd>{formatDate(message.date)}</dd>
      </dl>
      <p className="whitespace-pre-wrap rounded-xl bg-bg-light p-4 text-sm leading-relaxed">{message.text || "В письме нет текста."}</p>
      {message.attachments.length > 0 && <ul className="flex flex-wrap gap-2">
        {message.attachments.map(({ name, size }, index) => <li key={index}>
          <button type="button" className={button} onClick={() => void download(index, name)}>{name} · {Math.ceil(size / 1024)} КБ ↓</button>
        </li>)}
      </ul>}
      {downloadError && <p role="alert" className="text-sm text-danger">{downloadError}</p>}
    </article>
  );
}

export default function AdminMailPanel({ token }: { token: string }) {
  const { data: status, error: statusError } = useMail<MailStatus>(token, "");
  const [view, setView] = useState<View>("inbox");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<MessageRef | null>(null);
  const [draft, setDraft] = useState({ to: "", subject: "", text: "", reply: "" });
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const pending = useRef(false);

  function show(next: View) {
    setView(next);
    setPage(0);
    setSelected(null);
    setError("");
    setNotice("");
  }

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = new FormData(event.currentTarget);
    form.set("reply", draft.reply);
    const files = form.getAll("files").filter((entry): entry is File => entry instanceof File && entry.size > 0);
    if (files.length > 5 || files.reduce((total, file) => total + file.size, 0) > 6 * 1024 * 1024) {
      setError("Допустимо до пяти вложений общим размером до 6 МБ.");
      return;
    }
    pending.current = true;
    setSending(true);
    setError("");
    try {
      const result = await request<{ sent: boolean; archived: boolean }>(token, "", { method: "POST", body: form });
      setDraft({ to: "", subject: "", text: "", reply: "" });
      show("sent");
      setRevision(value => value + 1);
      setNotice(result.archived ? "Письмо отправлено и сохранено в отправленных." : "Письмо отправлено. Сервер не подтвердил сохранение копии в отправленных.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось отправить письмо.");
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-border bg-white p-4 sm:p-6">
      <div>
        <h2 className="font-heading text-2xl font-extrabold">Почта</h2>
        {status?.address && <p className="mt-1 break-all text-sm text-text-gray">{status.address}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={sending} aria-pressed={view === "inbox"} onClick={() => show("inbox")}>Входящие</button>
        <button type="button" className={button} disabled={sending} aria-pressed={view === "sent"} onClick={() => show("sent")}>Отправленные</button>
        <button type="button" disabled={!status?.outgoing || sending} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" onClick={() => show("compose")}>Написать письмо</button>
        {view !== "compose" && status?.incoming && !selected && <button type="button" className={button} onClick={() => {
          setPage(0); setRevision(value => value + 1);
        }}>Обновить</button>}
        {selected && <button type="button" className={button} onClick={() => { setSelected(null); setRevision(value => value + 1); }}>К списку писем</button>}
      </div>
      {notice && <p role="status" className="text-sm text-success">{notice}</p>}
      {(error || statusError) && <p role="alert" className="text-sm text-danger">{error || statusError}</p>}
      {!status && !statusError && <p role="status" className="text-sm text-text-gray">Проверяем настройки почты…</p>}
      {status && view !== "compose" && !status.incoming && <p className="text-sm text-text-gray">Папки станут доступны после подключения IMAP на сервере.</p>}
      {status && !status.outgoing && <p className="text-sm text-text-gray">Отправка станет доступна после настройки SMTP на сервере.</p>}
      {status?.incoming && view !== "compose" && (selected
        ? <Message key={`${view}:${selected.uid}:${selected.validity}`} token={token} folder={view} selected={selected}
          reply={view === "inbox" && status.outgoing ? message => {
            setDraft({ to: message.replyTo, subject: /^re:/i.test(message.subject) ? message.subject : `Re: ${message.subject || "Без темы"}`, text: "", reply: message.messageId });
            show("compose");
          } : undefined} />
        : <MailList key={`${view}:${page}:${revision}`} token={token} folder={view} page={page} revision={revision} select={setSelected} paginate={setPage} />)}
      {view === "compose" && <form onSubmit={send} className="rounded-xl border border-border p-4">
        <fieldset disabled={sending} className="space-y-3">
          <label className="block text-sm font-semibold">Кому<input className={field} type="email" name="to" maxLength={254} required value={draft.to} onChange={event => setDraft({ ...draft, to: event.target.value })} /></label>
          <label className="block text-sm font-semibold">Тема<input className={field} name="subject" maxLength={250} required value={draft.subject} onChange={event => setDraft({ ...draft, subject: event.target.value })} /></label>
          <label className="block text-sm font-semibold">Текст письма<textarea className={field} name="text" rows={10} maxLength={50_000} required value={draft.text} onChange={event => setDraft({ ...draft, text: event.target.value })} /></label>
          <label className="block text-sm font-semibold">Вложения<input className={field} name="files" type="file" multiple /></label>
          <p className="text-xs text-text-gray">До пяти файлов, до 6 МБ суммарно.</p>
          <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white">{sending ? "Отправляем…" : "Отправить"}</button>
        </fieldset>
      </form>}
    </section>
  );
}
