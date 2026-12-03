import type { Metadata } from "next";
import Link from "next/link";
import { Mail, Send, PlusCircle } from "lucide-react";
import Breadcrumbs, { breadcrumbJsonLd } from "@/components/Breadcrumbs";
import JsonLd from "@/components/JsonLd";

export const metadata: Metadata = {
  title: "Контакты",
  description:
    "Как связаться с PadelRussia: добавление клуба в каталог, исправление адреса, телефона или цены, сотрудничество и реклама.",
  alternates: { canonical: "/contacts" },
};

const breadcrumbs = [{ label: "Главная", href: "/" }, { label: "Контакты" }];

export default function ContactsPage() {
  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={breadcrumbJsonLd(breadcrumbs)} />
      <div className="pt-16">
        <div className="container mx-auto px-4 py-12 max-w-3xl">
          <Breadcrumbs items={breadcrumbs} />
          <h1 className="font-display font-bold text-3xl md:text-4xl mb-6">Контакты</h1>

          <div className="space-y-5 text-muted-foreground leading-relaxed">
            <p>
              Пишите по любому вопросу о каталоге: добавление клуба, исправление адреса или
              телефона, обновление цен, сотрудничество и реклама.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-8">
            <a
              href="mailto:hello@padel-russia.online"
              className="p-5 bg-card rounded-xl border border-border hover:border-primary transition-colors"
            >
              <Mail size={20} className="text-primary mb-3" />
              <div className="font-semibold mb-1">Почта</div>
              <div className="text-sm text-muted-foreground">hello@padel-russia.online</div>
            </a>

            <a
              href="https://t.me/padelrussia"
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="p-5 bg-card rounded-xl border border-border hover:border-primary transition-colors"
            >
              <Send size={20} className="text-primary mb-3" />
              <div className="font-semibold mb-1">Telegram</div>
              <div className="text-sm text-muted-foreground">@padelrussia</div>
            </a>
          </div>

          <div className="mt-10 p-6 bg-muted/40 rounded-xl border border-border">
            <div className="flex items-center gap-2 font-semibold mb-2">
              <PlusCircle size={18} className="text-primary" /> Добавить клуб в каталог
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Пришлите название клуба, город, адрес, телефон и ссылку на сайт или соцсеть — мы
              проверим информацию и добавим клуб в каталог. Для владельцев клубов: укажите, какие
              данные можно публиковать.
            </p>
            <Link href="/about" className="inline-block mt-3 text-sm text-primary hover:underline">
              Как мы собираем данные
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
