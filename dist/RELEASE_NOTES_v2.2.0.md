# site-blueprint v2.2.0 🚀

Большой релиз качества клонирования реальных многостраничных сайтов: **умный обход вкладок/разделов сайта и SPA-маршрутов**, **глубокая передача CSS/WAAPI/scroll-анимаций и hover/focus/group-hover состояний**, **полноценное переключение вкладок на странице**, **режим экспорта дизайна (`design`)** и **серия системных исправлений, обкатанных на реальных сайтах** (Linear, Stripe, Vercel, Supabase, Framer, Webflow, Tailwind, Astro, Radix, Shadcn, Playwright, Resend, Cal, Neon) при **100.0%** на эталонном 8-фикстурном бенчмарке.

---

## 📦 Файлы для скачивания в этом релизе:

1. **`site-blueprint.exe`** — обновлённый GUI-лаунчер для Windows (v2.2.0).
2. **`sb.exe` / `site-blueprint-cli.exe`** — консольный лаунчер для Windows.
3. **`site-blueprint-extension-v2.2.0.zip`** — расширение для Chrome / Edge / Brave (Manifest V3), синхронизированное с движком v2.2.0.

---

## ⚡ Что нового и что исправлено в v2.2.0:

### 🧭 1. Многостраничность, вкладки сайта и SPA-роутинг
- **Умный обход и ранжирование маршрутов** (`src/crawl/policy.mjs`, `src/crawl/robots.mjs`): многошаговый разбор `sitemap.xml` / `sitemap-0.xml` / `sitemap_index.xml` (до 25 вложенных индексов, `<priority>`, `CDATA`), перехват `history.pushState`/`replaceState`/`popstate`/`hashchange`, сбор ссылок из раскрытых dropdown-меню и мобильного бургер-меню.
- **Новые флаги управления обходом:** `--pages`, `--priority-only`, `--allow-url`, `--block-url`, `--dry-run` (предпросмотр маршрутов без клонирования) и отчёт CSP в `data/crawl.json`.
- **MCP `clone_site`:** по умолчанию `maxPages: 5` плюс параметры `pages` и `priorityOnly`.
- **Изоляция корневого `app/layout.tsx`:** общие `Header`/`Footer` поднимаются в `RootLayout`, только если присутствуют на всех страницах — больше никаких «фантомных футеров» на standalone-страницах вроде `/signup` или `/dashboard/sign-up` (на `supabase.com` сходство выросло с `92.4% → 97.3%`, минимум `67.1% → 96.2%`).
- **Разные темы на подстраницах:** тёмные/цветные подстраницы сохраняют свой `pageBg` (например, светлая главная + тёмная документация).
- **Активный пункт навигации:** автоматическая привязка `usePathname()` и `aria-current="page"` в общей шапке.

### 🎞️ 2. Анимации, `@keyframes`, `@property`, WAAPI и интерактивные состояния
- **Сбалансированный парсер `@keyframes` (до 16 КБ без обрезки)** и перенос правил **`@property`** из локальных и CORS-стилей в `app/globals.css`, плюс экспорт отчёта `data/animations.json`.
- **Синтез Web Animations API (`Element.prototype.animate`)** в рабочие `@keyframes sb-wa-*` и полная 8-полевая трансляция CSS `animation` + `transform-origin` + `scroll-behavior: smooth`.
- **Расширенный `AnimateOnScroll`:** пресеты `blur-in`, `zoom-out`, `flip-up`, реальные `durationMs`/`delayMs`/`easing`/`distance`, `prefers-reduced-motion` и детерминированный `data-sb-reveal` при снятии контрольных скриншотов. Исправлена обрезка `cubic-bezier(0, 0, 0.2, 1)` по запятой.
- **Полные состояния элементов:** `:hover`, `group` + `group-hover:*` (включая `probeHover kids`), `:focus-visible`, `:active`.

### 🗂️ 3. Вкладки внутри страниц (`tabs`)
- Поддержка **нескольких независимых tablist в одном компоненте** (`tab`, `tab2`, `tab3`…) с переключением их `role="tabpanel"` (включая `<code>`/`<pre>` в документации).
- Поддержка inline `<li role="tab">` (Docusaurus / Playwright), 2-кнопочных переключателей (`Monthly / Yearly`), смешанных таблистов (1 активная inline-кнопка + остальные в `.map()`, до 24 вкладок — Resend SDK switcher) и ссылочных вкладок с полем `cta` (Neon).
- Фильтрация TOC-якорей заголовков (`<h1>`–`<h6>`) и перелив строк (`overflow lines`), когда у неактивных вкладок больше блоков текста.

### 🛠️ 4. Надёжность сборки, точность вёрстки и скорость на тяжёлых сайтах
- **Раскрытие `display: contents` в `detectSections`** — больше не теряются `0×0`-обёртки вокруг `<main>` (на `framer.com` сходство выросло с `12.9% → 89.7%`).
- **Валидный Tailwind Grid:** отрицательные линии сетки генерируют `-col-end-1` вместо сломанного `col-end--1`, а `row-span-full` без авторской высоты не замораживает высоту главной на подстраницах (`tailwindcss.com`: `71.7% → 87.8%`).
- **Сохранение `flex`/`grid` `layoutWrap`** через `<main className="contents">`.
- **Чистые SVG и авто-лечение `TS2322`:** автоматическая очистка нестандартных атрибутов на `<svg>` (`size="22"` и др.) + детерминированный фиксер `invalid-jsx-prop` в `heal` (`linear.app`: сборка `FAIL → OK`, сходство **95.7%**).
- **Ускорение обхода и стабильность:** кроп секций из единого PNG с `filterType: 0`, бюджеты времени для `autoScrollInPage` / `snapshotPage` / `sectionShots` / `saveRawAssets`, мемоизация `hoverVal`, быстрый `isVisible()` и DOM `.click()` fallback в пробах.
- **Новый режим `design`** (`site-blueprint design <url>`) — быстрый экспорт дизайн-системы одной страницы.

---

## ✅ Верификация релиза
- **Unit-тесты (`npm run test:unit`):** **115 / 115 pass**.
- **Эталонный визуальный бенчмарк (`npm run bench`, 8 фикстур, 28 снимков desktop + mobile):** среднее по секциям **~100.0%** (мин. **99.8%**), строгое **100.0%**, раскладка **99.7%**.
