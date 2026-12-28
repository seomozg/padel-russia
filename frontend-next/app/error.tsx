"use client";

import { useEffect } from "react";
import Link from "next/link";

/**
 * Граница ошибок для всех страниц (кроме root layout).
 *
 * Сюда долетают сбои SSR-запросов к API: Next отдаёт такой ответ с кодом 500
 * (а не 200 с пустым контентом и не 404), поэтому поисковик не запоминает
 * страницу как «несуществующую» и заходит повторно.
 */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Ошибка рендера страницы:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted px-4">
      <div className="max-w-md text-center">
        <h1 className="mb-4 text-3xl font-bold">Сервис временно недоступен</h1>
        <p className="mb-6 text-muted-foreground">
          Не получилось загрузить данные. Попробуйте обновить страницу через
          минуту — обычно этого достаточно.
        </p>
        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground hover:bg-primary/90"
          >
            Попробовать снова
          </button>
          <Link href="/" className="text-primary underline hover:text-primary/90">
            На главную
          </Link>
        </div>
      </div>
    </div>
  );
}
