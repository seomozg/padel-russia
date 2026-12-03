import type { Metadata } from "next";
import Link from "next/link";
import { MapPin, ArrowRight } from "lucide-react";
import Breadcrumbs, { breadcrumbJsonLd } from "@/components/Breadcrumbs";
import JsonLd from "@/components/JsonLd";

export const metadata: Metadata = {
  title: "О проекте PadelRussia",
  description:
    "PadelRussia — каталог падел-кортов России: как мы собираем данные о клубах, откуда берём цены и как поддерживаем актуальность информации.",
  alternates: { canonical: "/about" },
};

const breadcrumbs = [{ label: "Главная", href: "/" }, { label: "О проекте" }];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={breadcrumbJsonLd(breadcrumbs)} />
      <div className="pt-16">
        <div className="container mx-auto px-4 py-12 max-w-3xl">
          <Breadcrumbs items={breadcrumbs} />
          <h1 className="font-display font-bold text-3xl md:text-4xl mb-6">О проекте PadelRussia</h1>

          <div className="space-y-5 text-muted-foreground leading-relaxed">
            <p>
              PadelRussia — независимый каталог падел-кортов России. Мы собираем в одном месте
              информацию о клубах: адреса, телефоны, часы работы, типы кортов и цены на аренду,
              чтобы игрок мог найти площадку рядом и забронировать её без лишних звонков.
            </p>

            <h2 className="font-display font-bold text-xl text-foreground pt-2">Откуда данные</h2>
            <p>
              Информация о клубах собирается из открытых источников: сайтов клубов, каталогов
              падел-кортов и официальных сообществ. Цены на аренду проверяются автоматически по
              публичным страницам клубов; у каждой записи хранится ссылка на источник и дата
              проверки. Если цена изменилась — напишите нам, мы обновим данные.
            </p>

            <h2 className="font-display font-bold text-xl text-foreground pt-2">Что мы не делаем</h2>
            <p>
              Мы не продаём билеты и не принимаем оплату за аренду кортов: бронирование
              происходит напрямую в клубе. Мы не публикуем отзывы, которых не было, и не
              показываем рейтинги клубов, у которых ещё нет отзывов.
            </p>

            <h2 className="font-display font-bold text-xl text-foreground pt-2">Обратная связь</h2>
            <p>
              Нашли ошибку в адресе, телефоне или цене? Знаете клуб, которого нет в каталоге?
              Напишите нам — это помогает держать данные в порядке.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 mt-10">
            <Link
              href="/contacts"
              className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-6 py-3 rounded-xl font-semibold hover:bg-primary/90 transition-colors"
            >
              Связаться с нами <ArrowRight size={16} />
            </Link>
            <Link
              href="/padel-korty"
              className="inline-flex items-center gap-2 bg-muted text-foreground px-6 py-3 rounded-xl font-semibold hover:bg-accent transition-colors"
            >
              <MapPin size={16} /> Корты по городам
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
