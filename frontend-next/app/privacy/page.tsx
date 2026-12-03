import type { Metadata } from "next";
import Link from "next/link";
import Breadcrumbs, { breadcrumbJsonLd } from "@/components/Breadcrumbs";
import JsonLd from "@/components/JsonLd";

export const metadata: Metadata = {
  title: "Политика конфиденциальности",
  description:
    "Какие данные собирает PadelRussia, зачем нужны cookie и Яндекс.Метрика, как запросить удаление данных и куда писать по вопросам персональных данных.",
  alternates: { canonical: "/privacy" },
};

const breadcrumbs = [{ label: "Главная", href: "/" }, { label: "Политика конфиденциальности" }];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={breadcrumbJsonLd(breadcrumbs)} />
      <div className="pt-16">
        <div className="container mx-auto px-4 py-12 max-w-3xl">
          <Breadcrumbs items={breadcrumbs} />
          <h1 className="font-display font-bold text-3xl md:text-4xl mb-6">
            Политика конфиденциальности
          </h1>

          <div className="space-y-5 text-muted-foreground leading-relaxed">
            <p>
              PadelRussia (далее — Сайт) уважает вашу приватность. Ниже описано, какие данные
              обрабатываются при использовании Сайта и как ими управлять.
            </p>

            <h2 className="font-display font-bold text-xl text-foreground pt-2">Какие данные мы собираем</h2>
            <p>
              Просмотр каталога не требует регистрации: мы не запрашиваем имя, телефон и почту.
              Автоматически собираются обезличенные технические данные — IP-адрес, тип устройства
              и браузера, страницы посещения, источник перехода. Эти данные используются только в
              агрегированном виде для статистики и улучшения Сайта.
            </p>

            <h2 className="font-display font-bold text-xl text-foreground pt-2">Cookie и аналитика</h2>
            <p>
              Сайт использует cookie для сохранения пользовательских настроек (например, темы
              оформления) и сервис веб-аналитики Яндекс.Метрика, который устанавливает собственные
              cookie. Отключить cookie можно в настройках браузера — часть функций при этом может
              работать иначе.
            </p>

            <h2 className="font-display font-bold text-xl text-foreground pt-2">Передача данных третьим лицам</h2>
            <p>
              Мы не продаём и не передаём персональные данные третьим лицам, кроме случаев,
              предусмотренных законом. Переход по ссылкам на сайты клубов означает, что дальше
              действуют правила этих сайтов.
            </p>

            <h2 className="font-display font-bold text-xl text-foreground pt-2">Ваши права</h2>
            <p>
              Вы можете запросить информацию об обработке ваших данных, их уточнение или удаление,
              а также отозвать согласие на обработку. Для этого напишите на{" "}
              <a href="mailto:hello@padel-russia.online" className="text-primary hover:underline">
                hello@padel-russia.online
              </a>
              . Мы ответим в течение 30 дней.
            </p>

            <p className="text-sm">
              Актуальная версия политики всегда доступна на этой странице. По любым вопросам —
              раздел <Link href="/contacts" className="text-primary hover:underline">«Контакты»</Link>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
