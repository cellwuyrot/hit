"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

const fieldClass = "min-h-11 w-full rounded-xl border border-border bg-bg-light px-3 text-text-dark focus:border-primary";

export default function WholesaleInquiry({ subject = "" }: { subject?: string }) {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch("/api/callback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, kind: "wholesale" }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error || "Не удалось отправить заявку. Попробуйте ещё раз.");
        return;
      }
      setSent(true);
    } catch {
      setError("Связь с магазином прервалась. Попробуйте ещё раз.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section id="wholesale-request" aria-labelledby="wholesale-request-title" className="my-6 scroll-mt-24 rounded-3xl border border-amber-200 bg-white p-5 shadow-sm sm:p-7">
      <h2 id="wholesale-request-title" className="font-heading text-xl font-extrabold">Запросить условия поставки</h2>
      {sent ? <p role="status" className="mt-3 rounded-xl bg-success/10 p-4 font-medium text-success">Заявка отправлена. Оптовый отдел свяжется с вами по указанному телефону.</p> : (
        <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-medium">Имя<input name="name" autoComplete="name" required maxLength={100} className={fieldClass} /></label>
          <label className="grid gap-1 text-sm font-medium">Телефон<input name="phone" type="tel" autoComplete="tel" required maxLength={40} className={fieldClass} /></label>
          <label className="grid gap-1 text-sm font-medium">Компания<input name="company" autoComplete="organization" maxLength={160} className={fieldClass} /></label>
          <label className="grid gap-1 text-sm font-medium">Что интересует<input name="subject" defaultValue={subject} maxLength={200} className={fieldClass} /></label>
          <label className="grid gap-1 text-sm font-medium sm:col-span-2">Комментарий<textarea name="comment" rows={3} maxLength={2000} className={`${fieldClass} py-2`} /></label>
          <label className="flex items-start gap-2 text-sm text-text-gray sm:col-span-2"><input type="checkbox" required className="mt-1 accent-primary" /><span>Согласен на обработку данных для ответа на заявку. <Link href="/privacy" className="text-primary underline">Политика конфиденциальности</Link></span></label>
          {error && <p role="alert" className="text-sm text-danger sm:col-span-2">{error}</p>}
          <button type="submit" disabled={pending} className="min-h-11 rounded-xl bg-accent px-5 font-semibold text-text-dark hover:bg-accent-dark disabled:opacity-60 sm:w-fit">{pending ? "Отправляем…" : "Отправить заявку"}</button>
        </form>
      )}
    </section>
  );
}
