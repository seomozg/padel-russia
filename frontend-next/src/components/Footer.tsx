import Link from "next/link";
import Script from "next/script";
import { MapPin, Instagram, Send } from "lucide-react";

// Top-города для футера. Слаги совпадают с citySlug() на бэкенде —
// это проверяет тест src/lib/city-links.test.ts.
const FOOTER_CITIES = [
  { name: "Москва", slug: "moskva" },
  { name: "Санкт-Петербург", slug: "sankt-peterburg" },
  { name: "Казань", slug: "kazan" },
  { name: "Сочи", slug: "sochi" },
  { name: "Екатеринбург", slug: "ekaterinburg" },
];

// Конфиг виджета обязан попасть в HTML ДО загрузки widget.js
// (виджет читает window.AIWidgetConfig при выполнении скрипта)
const AI_WIDGET_CONFIG = `window.AIWidgetConfig = {
  apiBase: 'https://site-agent.online',
  collection: 'padel_russia_online',
  title: 'ИИ помощник',
  welcomeMessage: 'Привет. Чем могу помочь?',
  color: '#778192',
  sendText: 'Отправить',
  placeholder: 'Введите сообщение'
};`;

export default function Footer() {
  return (
    <footer className="bg-card border-t border-border mt-20">
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand */}
          <div className="md:col-span-1">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
                <span className="text-primary-foreground font-display text-sm font-bold">P</span>
              </div>
              <span className="font-display font-bold text-lg">
                Padel<span className="text-primary">Russia</span>
              </span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Крупнейший каталог падел-кортов России. Найди корт рядом и начни играть сегодня.
            </p>
            <div className="flex items-center gap-3 mt-4">
              <Link href="/contacts" aria-label="Написать в Instagram" className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary-muted transition-all">
                <Instagram size={16} />
              </Link>
              <Link href="/contacts" aria-label="Написать в Telegram" className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary-muted transition-all">
                <Send size={16} />
              </Link>
            </div>
          </div>

          {/* Links */}
          <div>
            <h4 className="font-semibold text-sm mb-4">Каталог</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {FOOTER_CITIES.map((city) => (
                <li key={city.slug}>
                  <Link href={`/padel-korty/${city.slug}`} className="hover:text-primary transition-colors flex items-center gap-1">
                    <MapPin size={12} />
                    {city.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/padel-korty" className="hover:text-primary transition-colors font-medium">
                  Все города →
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-sm mb-4">Разделы</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/news" className="hover:text-primary transition-colors">Новости и статьи</Link>
              </li>
              <li>
                <Link href="/map" className="hover:text-primary transition-colors">Корты на карте</Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-primary transition-colors">О проекте</Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-sm mb-4">Сервис</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/contacts" className="hover:text-primary transition-colors">Добавить корт</Link>
              </li>
              <li>
                <Link href="/contacts" className="hover:text-primary transition-colors">Реклама</Link>
              </li>
              <li>
                <Link href="/contacts" className="hover:text-primary transition-colors">Контакты</Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-primary transition-colors">Политика конфиденциальности</Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-border mt-8 pt-8 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-xs text-muted-foreground">© 2026 PadelRussia. Все права защищены.</p>
          <p className="text-xs text-muted-foreground">Сделано с ❤️ для любителей падела</p>
        </div>

        {/* AI-виджет */}
        <script dangerouslySetInnerHTML={{ __html: AI_WIDGET_CONFIG }} />
        <Script src="https://site-agent.online/widget/widget.js" strategy="afterInteractive" />
      </div>
    </footer>
  );
}
