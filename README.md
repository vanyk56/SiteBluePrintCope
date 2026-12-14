# site-blueprint 2.4.0

[![Version](https://img.shields.io/badge/version-v2.4.0-10b981)](dist/RELEASE_NOTES_v2.4.0.md)
[![CI](https://github.com/vanyk56/SiteBluePrintCope/actions/workflows/ci.yml/badge.svg)](https://github.com/vanyk56/SiteBluePrintCope/actions)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20.12-brightgreen)](https://nodejs.org)
[![Next.js 16](https://img.shields.io/badge/Next.js-16%20%2B%20React%2019-black)](https://nextjs.org)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-38bdf8)](https://tailwindcss.com)
[![MCP Ready](https://img.shields.io/badge/MCP-Cursor%20%7C%20Claude%20Code-8b5cf6)](#mcp-сервер-для-cursor--claude-code--windsurf)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Скачать 2.4.0** · [Windows с EXE](https://raw.githubusercontent.com/vanyk56/SiteBluePrintCope/main/dist/site-blueprint-windows-v2.4.0.zip) · [Расширение Chrome](https://raw.githubusercontent.com/vanyk56/SiteBluePrintCope/main/dist/site-blueprint-extension-v2.4.0.zip) · [MCP](https://raw.githubusercontent.com/vanyk56/SiteBluePrintCope/main/dist/site-blueprint-mcp-v2.4.0.zip) · [SHA-256](dist/SHA256SUMS-v2.4.0.txt)

Распакуйте архив Windows или MCP целиком. Установите Node.js 22.13+ и выполните `npm ci`, затем `npm run setup` в папке с package.json. Для запуска GUI откройте `site-blueprint.exe`. [Подключение MCP](docs/MCP.md) · [Установка расширения и лаунчеров](dist/RELEASE_NOTES_v2.4.0.md)

[Изменения ядра и запуск](docs/CORE.md) · [Результаты измерений](docs/BENCHMARKS.md)

**Ссылка на сайт или захват из браузера → `SITE_CLONE_BLUEPRINT.md` + рабочий проект Next.js 16 + React 19 + Tailwind v4.** В проекте есть мок-API и интерактивные компоненты. После генерации он сам собирается, сам исправляет ошибки сборки и сравнивает себя с оригиналом (`VERIFICATION_REPORT.md`). Блюпринт и проект — материал для ИИ-кодера (Cursor, Claude Code, Codex, Windsurf), который доводит копию до 1:1.

```text
 источник                       захват                                генерация                          самопроверка
 URL ──► CLI-краулер ──────┐    computed DOM + CSS, скриншоты,        токены → Tailwind v4 (@theme),     next build → разбор ошибок →
         (Playwright)      ├──► SVG, шрифты, медиа, тексты,      ──►  секции → TSX, "use client"-   ──►  правила + LLM-патчи (до 4 раз)
 Расширение Chrome ────────┘    SingleFile-снимки, XHR/fetch,         стейт, мок-API route.ts,           next start → pixelmatch →
 (ваш браузер): ZIP или         вкладки / модалки / меню              LLM-разбор → блюпринт              VERIFICATION_REPORT.md
 POST в `listen` :3005
```

## Что нового в 2.4

**9. Скачать изображения с сайта**. Запустите `sb.exe`, введите `9`, укажите ссылку и лимит страниц. Для текущей страницы введите `1`. В `site-blueprint.exe` есть одноимённая кнопка. Готовые файлы лежат в `output/<домен>-images-…/images/`, а список ссылок и ошибок — рядом в `manifest.json`.

```powershell
.\sb.exe images https://example.com --max-pages 30 --max-assets 1000
```

[Источники изображений и ограничения](docs/CORE.md#скачать-изображения-с-сайта)

## Что нового в 2.3

- Для страниц с разными темами генератор сохраняет локальные переменные. Улучшена передача вариативных шрифтов, CSS-эффектов, видео и iframe.
- Playwright проверяет портальные меню и вкладки с изображениями и таблицами, отслеживает движение при прокрутке и смену темы.
- Обход учитывает канонический домен после редиректа и ждёт стабилизации страницы. Для сборки снижены приоритет и число потоков Rayon и Tokio.
- В GUI появились поиск и выбор страниц, фильтр приоритетных маршрутов и быстрый экспорт дизайна. Два новых инструмента MCP доступны через отдельный Windows-лаунчер и через Node.js.

## Что нового в 2.2

Фокус релиза — качество на реальных многостраничных сайтах: разделы/вкладки сайта, сложные анимации, внутренние табы и устойчивость сборки на продакшн-вёрстке (проверено на Linear, Stripe, Vercel, Supabase, Framer, Webflow, Tailwind CSS, Astro, Radix, Shadcn, Playwright, Resend, Cal, Neon) без просадок на эталонном бенчмарке (**~100.0%**).

- **Многостраничность, вкладки сайта и SPA-роутинг (`src/crawl/policy.mjs`, `src/crawl/robots.mjs`):**
  - многошаговый разбор `sitemap.xml` / `sitemap-0.xml` / `sitemap_index.xml` (до 25 вложенных индексов, `<priority>`, `CDATA`), перехват SPA-навигации (`history.pushState`/`replaceState`/`popstate`/`hashchange`), подхват ссылок из раскрытых dropdown- и бургер-меню;
  - новые флаги управления маршрутами: `--pages`, `--priority-only`, `--allow-url`, `--block-url`, `--dry-run` (предпросмотр найденных вкладок/маршрутов без клонирования) и отчёт CSP в `data/crawl.json`;
  - MCP `clone_site` по умолчанию берёт `maxPages: 5` и поддерживает `pages` / `priorityOnly`;
  - в корневой `app/layout.tsx` попадают только те верхнеуровневые `Header`/`Footer`, которые есть на **всех** страницах (больше нет фантомных футеров на standalone-страницах вроде `/signup` или `/dashboard/sign-up`);
  - подстраницы с другой темой (`data-theme="dark"`) сохраняют свой `pageBg`, а общая шапка получает `usePathname()` + `aria-current="page"`.
- **Анимации, WAAPI и состояния элементов:**
  - сбалансированный парсер `@keyframes` (до 16 КБ без обрезки) + перенос `@property` (включая CORS-таблицы) в `app/globals.css`, синтез Web Animations API (`Element.prototype.animate`) в `@keyframes sb-wa-*`, 8-полевая трансляция CSS `animation`, `transform-origin`, `scroll-behavior: smooth` и отдельный экспорт `data/animations.json`;
  - расширенный `<AnimateOnScroll>` (`blur-in`, `zoom-out`, `flip-up`, реальные `durationMs`/`delayMs`/`easing`/`distance`, `prefers-reduced-motion`, детерминированное раскрытие `data-sb-reveal` при снятии контрольных скриншотов);
  - полные состояния `:hover`, `group` + `group-hover:*` (включая дочерние диффы `probeHover`), `:focus-visible` и `:active`.
- **Вкладки внутри страниц (`src/output/interactive.mjs`):**
  - поддержка нескольких независимых `role="tablist"` в одном компоненте (`tab`, `tab2`, `tab3`…) с переключением панелей (`role="tabpanel"`, включая `<code>`/`<pre>`), inline `<li role="tab">`, 2-кнопочных переключателей (`Monthly / Yearly`), смешанных таблистов (1 активная inline-кнопка + остальные в `.map()`, до 24 вкладок) и ссылочных вкладок с полем `cta`;
  - фильтрация TOC-якорей заголовков (`<h1>`–`<h6>`) и перелив строк (`overflow lines`).
- **Надёжность сборки, точность вёрстки и скорость:**
  - раскрытие `display: contents` в `detectSections` (Framer/React-оболочки вокруг `<main>` больше не отбрасываются как `0×0`);
  - валидные отрицательные линии сетки Tailwind (`-col-end-1` вместо `col-end--1`), незаморозка высоты `row-span-full` реек, сохранение `flex`/`grid` `layoutWrap` через `<main className="contents">`;
  - очистка нестандартных атрибутов на `<svg>` (`size="22"` и др.) + детерминированный heal-фиксер `invalid-jsx-prop`;
  - ускоренная нарезка `sectionShots` из единого full-page PNG (`filterType: 0`), жёсткие бюджеты времени в `autoScroll`/`snapshot`/`sectionShots`/`saveRawAssets`, мемоизация `hoverVal`, быстрый `isVisible()` и DOM `.click()` fallback в пробах;
  - новый режим `design` (`site-blueprint design <url>`) для быстрого экспорта дизайн-системы одной страницы и обновлённые Windows-лаунчеры `site-blueprint.exe` / `sb.exe` v2.2.0 (`dist/RELEASE_NOTES_v2.2.0.md`).

## Что нового в 2.0

Механики известных open-source проектов. Код написан заново на Node.js, зависимостей от этих проектов нет.

| Откуда | Что взяли | Где у нас |
| --- | --- | --- |
| **SingleFile** | сериализация *живого* DOM и CSSOM после выполнения JS: `::before/::after`, Shadow DOM (включая закрытый), canvas и WebGL, шрифты из `new FontFace()`, CSS-in-JS (`insertRule`, `adoptedStyleSheets`), удаление скриптов. Результат — автономные снимки `snapshots/*.html` | `src/inpage/snapshot.mjs`, `src/inpage/hooks.mjs`, `src/capture/snapshot.mjs` |
| **website-scraper** | плагины на хуках (`beforeRequest`, `afterResponse`, `generateFilename`, `onAssetSaved`…), «умный» скролл до конца страницы, обход ссылок с глубиной | `src/core/hooks.mjs`, `src/crawl/pageops.mjs`, `src/crawler.mjs` |
| **HTTrack** | повторы с backoff и `Retry-After`, докачка через `Range`/`If-Range` (между запусками тоже, через `*.part`), дедупликация по хэшу содержимого, чистые имена (`style.css?v=1.2 → style.css`, разворачивание `/_next/image?url=…`), замедление при 429/503 | `src/net/fetch.mjs`, `src/net/filenames.mjs`, `src/crawl/assets.mjs` |
| **PyWebCopy** | строгая раскладка `public/images`, `public/svg`, `public/fonts`, `public/icons`, `public/media`; все пути в CSS, `srcset` и снимках переписываются на локальные | `src/crawl/assets.mjs`, `src/crawl/saveassets.mjs` |
| **AI Website Cloner Template** | глубокая санитизация: трекеры, пиксели, колл-трекинг, чат-виджеты, гидратация и роутеры чужих фреймворков не попадают в клон; на выходе чистый React 19 + Tailwind v4 | `src/sanitize/*`, `src/analyze/skeleton.mjs`, `src/output/*` |

Что ещё появилось:

- **Расширение Chrome (MV3).** Захват из вашего собственного браузера: страницы, где вы вошли в аккаунт; страницы, которые открылись после того, как вы сами прошли капчу или проверку Cloudflare; SPA в нужном состоянии. Кнопки «Клонировать страницу» и «Клонировать сайт (с краулингом ссылок)». Результат — ZIP или отправка в `site-blueprint listen`.
- **API-сниффер и мок-API.** Ответы XHR/fetch сайта (REST, GraphQL, HTML-фрагменты) записываются, маскируются и превращаются в `app/api/[...route]/route.ts`. Клону не нужен настоящий бэкенд.
- **Интерактивный стейт.** Бургер-меню, модалки, корзина, аккордеоны, вкладки, фильтр/поиск/сортировка каталога — настоящие `"use client"`-компоненты с `useState`, а не статичная вёрстка.
- **Санитайзер CSS для Tailwind v4 / Lightning CSS.** Длинные `data:`-URI, маски и многослойные градиенты выносятся в переменные `globals.css`. Раньше такие arbitrary-классы ломали сборку.
- **Самовосстанавливающаяся сборка.** `next build` → разбор ошибок (webpack и Turbopack) → детерминированные исправления и минимальные SEARCH/REPLACE-патчи от LLM → повтор.
- **Визуальная регрессия.** `next start` на свободном порту, скриншоты клона, `pixelmatch` против скриншотов оригинала по страницам и секциям. Три честные метрики: «по секциям» (с выравниванием сдвигов), «строгое» (пиксель в пиксель, без выравнивания) и «раскладка» (совпадение положения текстовых блоков). Итог — `VERIFICATION_REPORT.md` с картинками «оригинал | клон | отличия».
- **Точность вёрстки.** Бенчмарк из 8 разных сайтов (`npm run bench`, 28 снимков desktop + mobile): среднее сходство по секциям **99.97 %**, минимум **99.7 %** (до доработки — 90.2 % и 30.3 %), строгое 99.97 %, раскладка 99.9 %. Две фикстуры (журнал и дашборд) добавлены уже после основных исправлений, чтобы проверить, что они общие. Переносятся авторские шаблоны сеток (`264px minmax(0,1fr) 224px`, `repeat(auto-fill, …)`, `grid-template-areas`), float и clearfix, CSS-колонки (`columns`, `column-rule`), счётчики (`counter()`), буквицы (`::first-letter`), `::marker`, `::placeholder`, фон/маски/`background-clip` у псевдоэлементов, `vertical-align`, `text-overflow`, `word-break`, `text-wrap: balance`, `appearance`/`accent-color`, значения `range`/`progress`, модель границ таблиц (`border-collapse: separate`, `border-spacing`, `table-layout: fixed`), нативный вид `progress`/`meter` с `accent-color` (preflight Tailwind иначе включает запасной зелёно-серый). Равные боковые отступы проверяются поведением: `mx-auto` ставится, только если `margin: auto` действительно даёт то же положение, а авторская ширина в px не превращается в `w-full`. Обёртки оригинала (`.container`, колонка приложения рядом с сайдбаром) воссоздаются вокруг секций, разделители `<hr>` между секциями не теряются, повторяющиеся элементы сохраняют порядок относительно соседей.

### Исправления после сквозной проверки со сборкой

Инструмент прогнали целиком с настоящей `next build` и сверкой в браузере. Найденные дефекты исправлены, на каждый есть регрессионный тест (`test/unit/regressions.test.mjs`):

- **Сборка падала на вкладках без `role="tabpanel"`** (ряд кнопок, меняющих текст): кнопки получали `setTab`, а состояние не объявлялось (`TS2304`). Теперь состояние объявляется всегда, а текст вкладок переключается по данным пробы (`removedText` / `added`).
- **Тексты с `$1`, `$&`, `$'` (цены вроде `$129`) портили компонент** при вставке состояния — получалась незакрытая строка и ошибка Turbopack.
- **`body` в `globals.css`** брал «самый частый цвет текста» и не получал `font-size` / `line-height` оригинала, хотя секции строятся относительно настоящего стиля `body`. На странице каталога это давало серый текст и накопленный сдвиг по высоте (сходство 98.4 %, строгое 81.3 % → 100 % / 100 %). Страница с другим стилем `body` получает отличия на своей обёртке.
- **Сетка «сайдбар | статья | оглавление» схлопывалась в одну колонку**: страница оборачивала блоки во вложенный `<main>` внутри `<main class="grid …">` из layout (фикстура `docs`, десктоп: 42.4 % → 100 %).
- **Фильтр категорий каталога не фильтровал**, если шаблон карточек разбит на диапазоны (`i < 6 && …`): вкладка подсвечивалась, все карточки оставались. Теперь фильтр применяется к каждой карточке, включая единичные.
- **Ссылки на не скачанные страницы** больше не предзагружаются (`prefetch={false}`) — клон не шлёт серию запросов с ответом 404.
- **CLI:** `heal` на папке без захвата печатает понятную ошибку вместо трассировки; нечисловое значение числовой опции (`--depth abc`) — ошибка с кодом 2; `pick` с несуществующим запросом показывает список компонентов, а не молча отдаёт первый; новая опция `--proxy` / `SB_PROXY` для браузера.
- **CI** получил задачу `e2e`: полный конвейер и бенчмарк с настоящей сборкой. Раньше CI запускал только юнит-тесты, а `npm test` без `SB_TEST_NEXT_MODULES` сборку пропускал, поэтому несобирающийся код проходил незамеченным.

## Что делает

1. **Краулер (Playwright, Chromium)** обходит сайт по внутренним ссылкам и sitemap до глубины `--depth` и соблюдает `robots.txt`. Если сайт запрещает ИИ-ботов, краулер предупреждает. Он закрывает cookie-баннеры, прокручивает страницу до конца, догружает lazy-картинки (`data-src`, `loading="lazy"`, IntersectionObserver), ждёт шрифты и доигрывает анимации появления. Страницы одного шаблона (`/blog/*`) берутся выборочно (`--per-template`). Трекеры блокируются на уровне сети.
2. **На каждой странице (десктоп 1440px + мобильный 390px) собирается:**
   - полноразмерные скриншоты, кадры каждой секции, скриншоты выпадающих и мобильного меню;
   - **computed CSS** каждого элемента: цвета, шрифты, размеры, отступы, скругления, тени, градиенты, transitions, анимации, авторские media queries;
   - все **SVG** (очищенные, `currentColor`, `<use>` развёрнуты), картинки, фоны, видео, шрифты со всеми подмножествами `unicode-range`. Всё скачивается в `project/public/`, повторы склеиваются по хэшу;
   - все **тексты**, включая скрытые: аккордеоны, каждая вкладка и каждый фильтр, пункты dropdown и бургер-меню, hover-состояния (мышь реально наводится);
   - **модалки и выдвижные панели** (корзина, «подробнее», `role="dialog"`): размер, фон, затемнение, тексты, скриншот;
   - **XHR/fetch-ответы** собственного бэкенда сайта (для мок-API) и список найденных трекеров (для отчёта, в клон не попадают);
   - **SingleFile-снимок** живого DOM (`snapshots/*.html`) и чистый DOM без скриптов (`dom/*.html`).
3. **Анализатор** находит секции (Header, Hero, логотипы, Features, Stats, Pricing, Testimonials, Tabs, FAQ, формы, CTA, блог, команда, каталог, Footer…) и общие блоки между страницами. **Одинаковые карточки сворачиваются в один шаблон + массив данных** (`items.map(...)`). Дизайн-токены (палитра с ролями, типографика, отступы, контейнеры, радиусы, тени) переводятся в **Tailwind v4**: `@theme` и классы с `md:` / `lg:`.
4. **Генератор** пишет `project/`: Next.js 16 + React 19 + Tailwind v4, layout, страницы, секции, иконки (`components/icons.tsx`), интерактивные компоненты, мок-API, `next.config.mjs` с rewrites на моки.
5. **LLM** (по умолчанию **GLM-5.3-Flash** через Z.ai; подойдёт любая модель с OpenAI-совместимым API) смотрит на скриншоты и данные. Она дописывает дизайн-язык, визуальные правки компонентов, порядок сборки и риски, а при сборке чинит ошибки. Без ключа инструмент тоже работает: блюпринт детерминированный, сборка исправляется только правилами.
6. **Самопроверка** (включена по умолчанию): сборка с самоисправлением, затем визуальная регрессия → `VERIFICATION_REPORT.md`.
7. **`SITE_CLONE_BLUEPRINT.md`** — главный документ:
   - **§0 мастер-промпт** для ИИ-кодера · §1 обзор страниц (robots, ИИ-боты, удалённые трекеры) · **§2 дизайн-токены** и готовый `app/globals.css`;
   - **§3 ассеты** (SVG как TSX, картинки, шрифты, favicon/OG) · **§4 контент 1:1** · **§5 архитектура** · **§6 компоненты** (факты DOM/CSS, скриншот, разбор LLM, готовый TSX);
   - **§7 скрытый контент и интерактив** (что уже работает в `project/`, таблица мок-API, hover-состояния) · §8 адаптив и анимации · §9 QA-чеклист.
8. **Архив `<папка>.zip`** — всё для ИИ-кодера одним файлом, без сырых данных.

## Установка

Нужен **Node.js 20.12+**. Рекомендуется 22.13+: на нём проходят все юнит-тесты.

```bash
npm install
npx playwright install chromium      # или: npm run setup
cp .env.example .env                  # и впиши LLM_API_KEY (можно без ключа: --no-llm)
```

Ключ Z.ai: z.ai → API Keys. Для GLM Coding Plan поставь `LLM_PROVIDER=zai-coding`. Вместо скачанного Chromium можно взять свой браузер: `--browser-path` / `BROWSER_PATH` или `--channel chrome|msedge`.

## Запуск

```bash
node bin/site-blueprint.mjs https://example.com --depth 2      # обойти сайт и собрать всё
node bin/site-blueprint.mjs https://example.com --dry-run      # показать найденные разделы/вкладки без клонирования
node bin/site-blueprint.mjs https://example.com --pages /,/pricing,/docs --no-llm   # снять выбранные страницы
node bin/site-blueprint.mjs https://example.com -d 1 -p 5 --priority-only --no-llm  # только главные разделы и навигация
npm start                                                       # спросит ссылку
node bin/site-blueprint.mjs --from output/example.com-20250101-1200 --provider gemini --model gemini-2.5-flash   # пересобрать без обхода

node bin/site-blueprint.mjs listen --port 3005                  # приёмник для расширения
node bin/site-blueprint.mjs import ~/Downloads/site-blueprint/example.com-20250101-1200-page.zip

node bin/site-blueprint.mjs heal output/example.com-20250101-1200            # пересобрать project/ и исправить ошибки
node bin/site-blueprint.mjs verify output/example.com-20250101-1200 --url http://localhost:3000
node bin/site-blueprint.mjs pick output/example.com-20250101-1200 pricing    # вывести TSX отдельной секции (hero, pricing, header…)
node bin/site-blueprint.mjs pick output/example.com-20250101-1200            # без запроса — список компонентов, которые можно извлечь
node bin/site-blueprint.mjs mcp                                              # запустить MCP-сервер (stdio) для Cursor / Claude Code

# На Windows также доступны нативные лаунчеры:
.\site-blueprint.exe                                            # графический лаунчер (GUI)
.\sb.exe                                                        # интерактивный консольный мастер (TUI)
.\sb.exe https://cursor.com 1 2                                 # быстрый запуск: глубина 1, макс. 2 страницы
```

### Извлечение дизайн-системы по ссылке

```bash
node bin/site-blueprint.mjs design https://example.com
node bin/site-blueprint.mjs design https://example.com --out output/references --no-mobile
```

Команда анализирует одну страницу в Chromium. В `design.json` будут палитра, шрифтовые стеки и шкала типографики, отступы, скругления, тени, брейкпоинты и порядок секций с их размерами в каждом вьюпорте. Режим подходит для сбора референсов и работает без ключа LLM. Для закрытых страниц нужен публично доступный предпросмотр.

### MCP-сервер для Cursor / Claude Code / Windsurf

Добавь `site-blueprint` в `.cursor/mcp.json` или `claude_desktop_config.json`, чтобы ИИ-агент мог сам клонировать сайты, вытаскивать дизайн-токены и отдельные секции прямо из чата:

```json
{
  "mcpServers": {
    "site-blueprint": {
      "command": "node",
      "args": ["C:/path/to/site-blueprint/bin/site-blueprint.mjs", "mcp"]
    }
  }
}
```

Доступны семь MCP-инструментов — `discover_pages`, `export_design`, `clone_site`, `extract_design_tokens`, `pick_component`, `heal_project`, `verify_clone`. `clone_site` возвращает абсолютные пути результата (`outDir`, `blueprint`, `project`, `designTokens`, `screenshots`), их можно сразу передавать в `pick_component` и `extract_design_tokens`. Запросы выполняются строго по очереди, сервер завершается, когда клиент закрывает соединение. Блюпринты и отчёты доступны как MCP-ресурсы `blueprint://<папка>/…` — из `./output` рабочей папки клиента и из папок, куда клонировали в этой сессии.

Результат появится в `output/<домен>-<дата-время>/`. Ответы LLM кэшируются в `data/llm/`: повторный запуск с теми же данными и моделью не тратит токены.

**Как использовать результат.** Открой папку в Cursor / Claude Code / Codex или отправь агенту `<папка>.zip`. Дай мастер-промпт из §0 и `SITE_CLONE_BLUEPRINT.md`, приложи `VERIFICATION_REPORT.md`. Агент начинает с `project/` (`npm install && npm run dev`) и доводит секции с наименьшим сходством. Затем запусти `heal` и `verify` снова.

## Браузерное расширение

Папка [`extension/`](extension/) — расширение Chrome (Manifest V3, без удалённого кода). Подробная инструкция — в [extension/README.md](extension/README.md).

1. `chrome://extensions` → «Режим разработчика» → «Загрузить распакованное расширение» → папка `extension/`.
2. Открой нужную страницу в своём браузере. Если нужно, войди в аккаунт или пройди проверку.
3. В тёмном попапе выбери «Клонировать страницу» или «Клонировать сайт (с краулингом ссылок)» и отметь опции: «Захватить API-запросы», «Захватить интерактивный стейт».
4. Выбери доставку:
   - «Скачать ZIP» — файл `Downloads/site-blueprint/<host>-<дата>-<время>-<page|site>.zip`, потом `site-blueprint import <zip>`;
   - «Отправить в локальный CLI (localhost:3005)» — при запущенном `site-blueprint listen` захват сразу уходит в обычный конвейер. Если CLI недоступен, расширение предлагает ZIP.

Что делает расширение: `content.js` сериализует живой DOM со спрайтами, шрифтами и медиа, прокручивает страницу для lazy-load и прогоняет пробы вкладок, аккордеонов, меню и модалок. `inject/api-hook.js` записывает fetch/XHR вкладки. `background.js` склеивает скриншоты, собирает API-ответы в JSON и упаковывает всё в ZIP (формат v1) или отправляет POST в CLI. Токены и персональные данные маскируются уже в расширении, а затем ещё раз в CLI.

**Безопасность `listen`.** Сервер слушает только `127.0.0.1`, проверяет `Host` (защита от DNS rebinding) и отклоняет запросы с Origin обычных сайтов. Нужен служебный заголовок `X-SB-Client`, из-за которого браузер шлёт CORS-preflight, а веб-страницы его не проходят. Можно задать общий токен (`--token` / `SB_LISTEN_TOKEN`). Размер загрузки ограничен (`--max-upload-mb`, по умолчанию 300). Задачи выполняются по одной.

## Результат

| Путь | Что внутри |
| --- | --- |
| `SITE_CLONE_BLUEPRINT.md` | главный документ для ИИ-кодера |
| `VERIFICATION_REPORT.md` | итог самопроверки: сборка (итерации и исправления), сходство по страницам и секциям, ссылки клона, что делать дальше |
| `project/` | Next.js 16 + React 19 + Tailwind v4: `app/` (страницы, `layout.tsx`, `globals.css`), `components/layout`, `components/sections`, `components/interactive` (`MobileMenu`, `Modal`, `Cart`, `Disclosure`, `AnimateOnScroll`), `components/icons.tsx`, `lib/catalog.ts`, ассеты в `public/{images,svg,fonts,icons,media}` |
| `project/app/api/[...route]/route.ts` | мок-API: отвечает записанными ответами по методу, пути, query и `operationName` (GraphQL) |
| `project/mocks/` | `registry.ts` (типизированный список моков) и `data/*.json` (тела ответов); помощники — в `project/lib/mock-api.ts` |
| `snapshots/*.html` | автономные SingleFile-снимки страниц: без скриптов, с локальными ассетами и ссылками между снятыми страницами. Открываются офлайн |
| `screenshots/` | `desktop/`, `mobile/`, `sections/`, `interactions/` (меню, модалки), `llm/` (кадры для модели) |
| `content/*.md`, `pages/*.md` | тексты страниц в Markdown и подробные спецификации страниц |
| `dom/*.html` | чистый DOM без скриптов и трекеров |
| `data/` | `crawl.json` (страницы, пропуски, ассеты, трекеры, CSP), `design-tokens.json`, `animations.json` (keyframes, `@property`, WAAPI, scroll-reveal), `pages/*.json`, `css/`, `api-mocks/` (`index.json` + ответы, уже замаскированные), `snapshots/` (сырьё снимков), `llm/` (ответы и кэш) |
| `verify/` | `selfcheck.json`, `heal.json` (история сборки), `heal-backup/<итерация>/` (файлы до исправлений), `visual/` (`*-clone.png`, `*-diff.png`, `*-compare.png`); после команды `verify` — `report.md`, `report.json`, `*-compare.png` |
| `../<папка>.zip` | архив для ИИ-кодера (без `data/pages`, `data/llm`, `data/snapshots`, `verify/heal-backup`, `node_modules`, `.next`) |

## Мок-API

- **Что пишется.** Ответы fetch/XHR собственного бэкенда сайта: JSON, GraphQL (запросы различаются по `operationName`), HTML-фрагменты, XML. Шум отбрасывается: трекеры и аналитика, статика, эндпоинты Cloudflare/капчи, HMR, RSC-пейлоады. Cache-busters (`?_=1730…`, `?t=`, `?cb=`) не попадают в ключ.
- **Маскирование (по умолчанию).** Заголовки `Authorization`/`Cookie` не сохраняются. JWT, Bearer-токены, ключи и секретные поля становятся `[REDACTED…]`. Email, телефоны и имена заменяются стабильными фейками (`user1@example.com`, `+1 555 010-01-00`, `User 1`), номера карт (с проверкой Луна) — `[REDACTED_CARD]`. Отчёт о заменах есть в `data/api-mocks/index.json` и в §7 блюпринта. `--no-redact` используй только для своих тестовых данных.
- **Как работает в клоне.** `app/api/[...route]/route.ts` ищет мок в `mocks/registry.ts`. Эндпоинты оригинала вне `/api` (например, `/graphql`) перенаправляются через `rewrites` в `next.config.mjs`, внешние хосты — через `/api/__mock/ext/<host>/…`. Если мок не найден, ответ — `404` с подсказкой. Моки подключены статическими импортами, поэтому работают на любом хостинге, включая Vercel.
- Флаги: `--no-api` — без сниффера и мок-API, `--max-mocks <n>` — лимит (250).

## Интерактивность

Пробы во время обхода находят вкладки, фильтры, аккордеоны, бургер-меню, модалки и корзину. Генератор превращает их в рабочие клиентские компоненты:

- бургер → `<MobileMenu>` (состояние `isOpen`, блокировка прокрутки, Esc);
- триггеры диалогов → `<ModalTrigger>` / `<Modal>`; корзина → `<CartProvider>`, `<CartButton>`, `<AddToCart>` (дровер, состояние в `localStorage`, без оплаты);
- `aria-expanded` и аккордеоны → `<Disclosure>`;
- scroll-reveal блоки → `<AnimateOnScroll>` (с пресетами `fade-up`/`fade-in`/`zoom-in`/`zoom-out`/`blur-in`/`flip-up` и `prefers-reduced-motion`);
- общая шапка сайта → активная подсветка текущего маршрута через `usePathname()` и `aria-current="page"`;
- секции с вкладками (включая несколько tablist на секцию, inline `<li role="tab">`, 2-кнопочные и смешанные inline + `.map()` переключатели) становятся `'use client'` с `useState`, а панели переключают тексты и код, снятые пробами;
- сетки товаров получают фильтр по категориям на `useState` (`lib/catalog.ts` → `filterCatalog`). Панель поиска и сортировки по цене — опция `--catalog-tools`: по умолчанию её нет, потому что на оригинале её тоже нет и она сдвигала вёрстку.

## Самопроверка: сборка, исправления, визуальная регрессия

Запускается сразу после генерации (отключить: `--no-verify`).

1. **Зависимости.** По умолчанию (`--deps shared`) ставится один общий `node_modules` рядом с результатами (`output/`) и переиспользуется всеми запусками. `--deps local` ставит в `project/`, `--deps skip` не ставит ничего.
2. **`next build` с самоисправлением** (до `--heal-iterations`, по умолчанию 4). Ошибки webpack и Turbopack разбираются по файлам и строкам. Сначала применяются детерминированные исправления: нет `'use client'`, кастомные элементы в JSX, отсутствующие экспорты и импорты иконок, недопустимая вложенность DOM, CSS, который отвергает Lightning CSS. Остальное уходит в LLM вместе с точной ошибкой и файлом, а ответ применяется как минимальные SEARCH/REPLACE-патчи. Перед изменением файл копируется в `verify/heal-backup/<итерация>/`. Если итерация ничего не изменила, цикл останавливается.
3. **Визуальная регрессия** (отключить: `--no-visual`). Собранный клон запускается через `next start` на свободном порту, снимается в тех же вьюпортах и сравнивается `pixelmatch` (`--threshold`, по умолчанию 0.1) по страницам и полосам секций. Сходство ниже `--min-similarity` (0.85) отмечается в отчёте. Процессы останавливаются вместе со всем деревом на любой ОС.
   - Перед снимками оригинала и клона страница «раскрывается» одинаково: прокрутка до конца, анимации появления (reveal-on-scroll, `opacity: 0` + `transform`) доводятся до конечного состояния, CSS-анимации и переходы замораживаются, видео и карусели останавливаются. Так сравниваются одинаковые состояния, а не случайные кадры анимации.
   - **По секциям** — главная метрика: каждая полоса секции сравнивается с наилучшим вертикальным сдвигом (поиск в пределах разницы высот страниц + 48 px, но не больше 1000 px; внутри секции сдвиг может меняться лишь плавно — на ≈8 % высоты 600-пиксельной полосы), поэтому одна лишняя строка сверху не обнуляет всё, что ниже. Разница высот при этом всё равно штрафуется. Участки с живым содержимым (видео, canvas, iframe) маскируются и в счёт не идут.
   - **Строгое** — пиксель в пиксель без выравнивания: показывает реальные сдвиги.
   - **Раскладка** — пересечение (IoU) прямоугольников текстовых блоков оригинала и клона с учётом сдвига полосы: ловит «текст не на своём месте», даже если цвета совпали.
4. **`VERIFICATION_REPORT.md`** — сборка, сходство страниц и худших секций со ссылками на compare/diff, проверка внутренних ссылок клона, следующие шаги.

`--strict` возвращает код выхода 3, если сборка не прошла или сходство ниже порога (удобно для CI). После ручных правок: `site-blueprint heal <папка>`.

## Сверка запущенного клона (verify)

Когда ИИ-кодер доработал клон и запустил его (`npm run dev`):

```bash
node bin/site-blueprint.mjs verify output/example.com-20250101-1200 --url http://localhost:3000
node bin/site-blueprint.mjs verify output/example.com-20250101-1200 --routes /,/pricing --no-mobile
```

Каждая страница клона открывается в тех же размерах окна. Отчёт пишется в `verify/report.md` (+ `report.json`):

- по секциям: смещение и высота (секции сопоставляются по текстовым якорям), процент отличающихся пикселей, картинка `оригинал | клон | отличия`;
- пропавшие тексты, битые картинки, ответы 4xx/5xx, ошибки консоли;
- горизонтальная прокрутка на мобильном и элементы, вылезающие за экран;
- не подключённые шрифты.

## Плагины

Плагины подключаются по образцу website-scraper: `--plugin ./my-plugin.mjs` (через запятую) или `SB_PLUGINS` в `.env`. Пример — [`examples/plugin-example.mjs`](examples/plugin-example.mjs). Ошибка в плагине пишется в лог и не останавливает обход.

| Хук | Когда | Что можно вернуть |
| --- | --- | --- |
| `beforeStart` | старт обхода `{ startUrl, opts, outDir }` | — |
| `beforeRequest` | каждый запрос `{ url, method, resourceType }` | `{ abort: true }` или `{ headers }` |
| `afterResponse` | ответ сети `{ response, url, status, resourceType, page, slug }` | — |
| `beforeExtract` / `afterExtract` | до/после извлечения DOM `{ page, url, slug, view, raw }` | — |
| `generateFilename` | имя ассета `(name, { url, kind, category, ext, hint })` | имя без расширения |
| `onAssetSaved` / `onAssetError` | ассет сохранён / не скачан | — |
| `beforeWrite` | каждый файл проекта `(text, { file })` | новый текст |
| `afterProject` | проект записан `{ root, files, site }` | — |
| `afterFinish` | конвейер завершён `{ outDir, site, check }` | — |
| `error` | ошибка этапа `{ stage, error }` | — |

## Опции

Полный список: `node bin/site-blueprint.mjs --help`.

### Обход

| Флаг | По умолчанию | Описание |
| --- | --- | --- |
| `-d, --depth <n>` | 2 | глубина обхода ссылок |
| `-p, --max-pages <n>` | 15 | максимум страниц |
| `--pages <пути,…>` | | явный список разделов/вкладок для обхода (`/pricing,/docs,/about`) |
| `--priority-only` | | обходить только приоритетные разделы (навигация, верхний уровень, sitemap) |
| `--allow-url <glob,…>`, `--block-url <glob,…>` | | фильтры URL по glob-маскам (`--allow-url "/docs/*"`, `--block-url "*/blog/*"`) |
| `--dry-run` | | только найти и вывести маршруты/вкладки сайта без клонирования |
| `--per-template <n>` | 2 | сколько страниц одного шаблона брать (`/blog/*`) |
| `--concurrency <n>` | 2 | параллельных страниц |
| `--viewport`, `--mobile-viewport` | 1440x900, 390x844 | размеры окна |
| `--no-mobile` | | без мобильного прохода |
| `--no-hover`, `--no-interactions` | | без проб hover / вкладок / аккордеонов / модалок |
| `--no-assets` | | не скачивать картинки и шрифты |
| `--ignore-robots` | | игнорировать robots.txt (только для своих сайтов) |
| `--subdomains` | | разрешить поддомены |
| `--locale ru-RU` | | язык браузера |
| `--headful` | | показать окно браузера |
| `--browser-path <exe>`, `--channel chrome\|msedge` | | свой Chrome/Chromium/Edge (или `BROWSER_PATH`) |
| `--proxy <url>` | | прокси для браузера: `http://user:pass@host:3128`, `socks5://host:1080` (или `SB_PROXY`); исключения берутся из `NO_PROXY` |
| `--delay <ms>`, `--timeout <ms>` | 300, 45000 | пауза между страницами, таймаут загрузки |
| `--max-nodes <n>` | 4000 | лимит DOM-узлов на страницу |
| `--max-assets <n>`, `--max-asset-mb <n>`, `--asset-retries <n>` | 400, 15, 3 | лимиты и повторы загрузок |
| `--no-sitemap`, `--no-cookies`, `--no-html` | | без sitemap.xml / без закрытия cookie-баннеров / без `dom/*.html` |
| `--no-block-trackers` | | не блокировать трекеры при обходе (в клон они не попадают в любом случае) |
| `--plugin <file.mjs,…>` | | плагины-хуки (см. выше) |

### Захват данных

| Флаг | По умолчанию | Описание |
| --- | --- | --- |
| `--no-api` | | без записи XHR/fetch и без мок-API |
| `--max-mocks <n>` | 250 | лимит мок-ответов |
| `--no-redact` | | не маскировать токены и персональные данные (только свои тестовые данные!) |
| `--no-snapshot` | | без `snapshots/*.html` |
| `--catalog-tools` | | добавить в каталог панель поиска и сортировки по цене (на оригинале её нет) |

### LLM

| Флаг | По умолчанию | Описание |
| --- | --- | --- |
| `--provider <id>` | zai | `zai`, `zai-coding`, `zhipu`, `gemini`, `deepseek`, `openrouter`, `openai`, `ollama`, `custom` |
| `-m, --model <id>` | glm-5.3-flash | модель |
| `--base-url <url>`, `--api-key <key>` | из `.env` | обычно задаются в `.env` (`LLM_BASE_URL`, `LLM_API_KEY`) |
| `--vision on/off/auto` | auto | отправлять ли скриншоты |
| `--max-images <n>` | 6 | скриншотов на страницу |
| `--no-llm` | | без нейросети |
| `--lang ru/en` | ru | язык ответов LLM |

### Самопроверка

| Флаг | По умолчанию | Описание |
| --- | --- | --- |
| `--no-verify` | | не собирать `project/` |
| `--deps shared\|local\|skip` | shared | где брать `node_modules` |
| `--heal-iterations <n>` | 4 | итераций «сборка → исправления» |
| `--no-visual` | | без `next start` и pixelmatch |
| `--threshold <0..1>` | 0.1 | чувствительность сравнения пикселей |
| `--min-similarity <0..1>` | 0.85 | порог сходства для отчёта |
| `--strict` | | код выхода 3 при провале сборки или низком сходстве |

### Расширение (`listen` / `import`)

| Флаг | По умолчанию | Описание |
| --- | --- | --- |
| `--port <n>` | 3005 | порт `listen` |
| `--token <строка>` | | общий секрет: расширение присылает его в `X-SB-Token` (или `SB_LISTEN_TOKEN`) |
| `--max-upload-mb <n>` | 300 | лимит размера захвата |
| `--allow-origin <origin>` | | дополнительно разрешённый Origin (по умолчанию только `chrome-extension://` и `moz-extension://`) |
| `--keep-incoming` | | не удалять принятые ZIP из `<out>/_incoming` |
| `--offline` | | не докачивать ассеты, которых нет в захвате |

### Вывод и прочее

| Флаг | По умолчанию | Описание |
| --- | --- | --- |
| `-o, --out <dir>` | output | папка результатов |
| `--from <dir>` | | пересобрать из прошлого запуска |
| `--no-zip` | | не собирать архив `<папка>.zip` |
| `verify <dir> --url <адрес>` | `http://localhost:3000` | сверить запущенный клон; `--routes /,/pricing`, `--no-mobile` |
| `-v, --verbose`, `--version` | | подробный лог, версия |

## LLM-провайдеры

Все провайдеры работают через OpenAI-совместимый `/chat/completions`. Настройки — в `.env` (см. `.env.example`).

| Провайдер | `LLM_PROVIDER` | Скриншоты | Примечание |
| --- | --- | --- | --- |
| Z.ai GLM-5.3-Flash | `zai` (по умолчанию) | да | temperature 1.0, top_p 0.95 |
| Z.ai Coding Plan | `zai-coding` | да | endpoint `/api/coding/paas/v4` |
| Zhipu (open.bigmodel.cn) | `zhipu` | да | |
| Google Gemini | `gemini` | да | OpenAI-совместимый endpoint Gemini API |
| DeepSeek | `deepseek` | нет | только текст и данные |
| OpenRouter | `openrouter` | зависит от модели | |
| OpenAI | `openai` | да | |
| Ollama | `ollama` | зависит от модели | локально, без ключа |
| **River AI** и любой другой | `custom` + `LLM_BASE_URL` | настраивается | vLLM, LM Studio, прокси; базовый URL и модель — из документации сервиса |

Пример для сервиса без отдельного пресета (River AI и т.п.):

```bash
LLM_PROVIDER=custom
LLM_BASE_URL=https://<адрес API сервиса>/v1     # endpoint, совместимый с OpenAI /chat/completions
LLM_API_KEY=...
LLM_MODEL=<имя модели>
LLM_VISION=auto                                 # off, если модель не принимает картинки
```

Модель по умолчанию есть только у `zai` и `zai-coding` (`glm-5.3-flash`). Для остальных провайдеров задай `LLM_MODEL` или `--model`, иначе LLM-шаг пропускается с подсказкой. Если модель не принимает картинки, инструмент сам переключится на текстовый режим. Ошибки 429/5xx повторяются с паузой. При неверном ключе (401/403) LLM-шаг пропускается, а блюпринт всё равно собирается.

## Тесты

```bash
npm run test:unit         # модульные и интеграционные тесты
SB_NEXT_MODULES=/путь/к/node_modules npm run bench   # бенчмарк визуального сходства на 8 фикстурах (next build)
npm test                  # E2E: локальный тестовый сайт + mock-LLM, весь конвейер
npm run test:extension    # E2E расширения в Chromium: страница → CLI; --zip; --site (краулинг)
npm run build:extension   # пересобрать extension/lib/inpage.js и версию в manifest.json
npm run build:launcher    # пересобрать GUI, CLI и MCP для Windows
npm run build:dist        # собрать EXE, три архива и список SHA-256
node test/mcp-e2e.mjs     # проверить MCP по stdio на локальном сайте
node scripts/build-extension.mjs --check   # только проверить, что расширение собрано из текущего src/
```

- **Юнит-тесты** (`test/unit/*.test.mjs`, `node:test`): ZIP-формат захвата (round-trip, UTF-8, совместимость с unzip, zip-slip, лимиты, zip-бомбы, CRC), безопасность `listen` (Host 421, Origin 403, PNA-preflight, токен 401, 413/415, очередь, занятый порт), мок-API и маскирование, разбор ошибок сборки и патчи (в том числе через mock-OpenAI), санитайзер CSS/JSX, pixelmatch и снимки, интерактивные компоненты, сеть (повторы, докачка, имена), трекеры и хуки, проверки расширения (разрешения, подписи попапа, отсутствие удалённого кода, синтаксис всех JS). Интеграционный тест импорта запускает Chromium и пропускается, если его нет или задано `SB_SKIP_BROWSER=1`.
- **`npm test`** поднимает локальный сайт-фикстуру (лендинг, тарифы, «о нас», блог, каталог на 48 товаров, REST + GraphQL, GA/GTM, веб-шрифты, закрытый в robots.txt раздел) и mock-LLM, затем проверяет моки, маскирование, отсутствие трекеров, снимки, интерактивные компоненты и отчёт. По умолчанию сборка пропускается (`--deps skip`). С `SB_TEST_NEXT_MODULES=/путь/к/node_modules` (там должны быть next, react, tailwind) выполняется настоящая `next build` и визуальная регрессия.
- **`npm run bench`** клонирует фикстуры из `test/bench/` (SaaS-лендинг, документация с сайдбаром и TOC, магазин, legacy на Bootstrap 3 с float и иконочным шрифтом, bento-сетка, журнал с колонками и счётчиками, дашборд приложения) и многостраничный сайт из `npm test` (nimbus, 7 страниц). Без LLM, с настоящей `next build`. Пишет `BENCHMARK.md` и `bench-results.json`; код выхода 1, если не достигнута цель (`--min 0.85 --avg 0.99`). Флаги: `--only saas,docs`, `--keep` (оставить клоны).
- **Прогон v2.2.0.** Юнит — **115/115** (включая `test/unit/upgrades.test.mjs` на мультистраничность, анимации, вкладки, `display: contents`, изоляцию `app/layout.tsx`, SVG-очистку и `invalid-jsx-prop`). Эталонный 8-фикстурный бенчмарк (Windows, Next.js 16.4, 28 снимков desktop + mobile): среднее по секциям **~100.0%**, минимум **99.8%**, строгое **100.0%**, раскладка **99.7%**. На реальных продакшн-сайтах (`--max-pages 3 --priority-only --no-llm`, реальный `next build` + `pixelmatch`): `supabase.com` **97.3%** (мин 96.2%), `vercel.com` **96.1%**, `linear.app` **95.7%**, `framer.com` **89.7%**, `astro.build` **89.4%**, `stripe.com` **89.2%**, `tailwindcss.com` **87.8%**, `cal.com` **85.5%**, `webflow.com` **85.3%**, `playwright.dev` **81.2%** (7/7 вкладок). E2E расширения — страница → CLI, ZIP и обход сайта с robots.txt — пройдены.

Контрольный прогон после исправлений выше (Linux, системный Chrome, Next.js 16.4): 28 снимков, по секциям в среднем **99.9 %**, минимум **99.1 %** (legacy, mobile), строгое 99.9 %, раскладка 99.9 %. Тот же прогон на коде до исправлений: `shop` не собирался, `docs` desktop — 42.4 %, `dash` — 92 %, `legacy` — 88–92 %. Цифры в таблице ниже — с более раннего прогона на другой машине.

Бенчмарк, метрика «по секциям» (среднее / минимум по desktop и mobile):

| Фикстура | До доработки | Сейчас | Строгое | Раскладка |
| --- | --- | --- | --- | --- |
| saas — лендинг | 98.9 % / 98.5 % | 99.99 % / 99.99 % | 99.99 % | 99.99 % |
| docs — сайдбар + TOC | 75.8 % / 59.3 % | 100.00 % / 100.00 % | 100.00 % | 100.00 % |
| shop — каталог | 88.4 % / 87.5 % | 99.95 % / 99.93 % | 99.95 % | 100.00 % |
| legacy — Bootstrap 3, float | 60.5 % / 30.3 % | 99.82 % / 99.73 % | 99.82 % | 99.69 % |
| bento — сетка | 59.1 % / 57.5 % | 99.92 % / 99.85 % | 99.92 % | 99.72 % |
| blog — колонки, счётчики (новая) | 85.4 % / 80.9 % | 99.99 % / 99.98 % | 99.99 % | 100.00 % |
| dash — дашборд, таблица (новая) | 94.7 % / 94.0 % | 99.99 % / 99.99 % | 99.99 % | 100.00 % |
| nimbus — 7 страниц | 95.7 % / 76.0 % | 99.99 % / 99.87 % | 99.98 % | 99.91 % |
| **Итого, 28 снимков** | **90.2 % / 30.3 %** | **99.97 % / 99.73 %** | **99.97 %** | **99.91 %** |

Для «новых» фикстур «до» — первый прогон после основных исправлений; для nimbus — исходный E2E до всей работы над точностью.

## Кроссплатформенность

Windows, macOS, Linux. Пути собираются только через `node:path` и `fileURLToPath`. Имена файлов безопасны для Windows (без `CON`/`PRN`, точек в конце, длина ≤ 60). Внешние команды запускаются без shell; исключение — `npm.cmd` на Windows. Дерево процессов `next start` останавливается через группу процессов (POSIX) или `taskkill /T` (Windows). ZIP-архивы пишутся с UTF-8 именами и `/`-разделителями.

## Ограничения

- Canvas/WebGL, сложные JS-анимации и видео-фоны переносятся снимками, скриншотами и ассетами, а не кодом.
- Сайты с жёсткой анти-бот защитой, капчей или логином CLI-краулер не обходит, и это намеренно. Такие страницы снимает расширение в вашем браузере после того, как вы сами вошли или прошли проверку.
- Мок-API воспроизводит только запросы, которые реально прошли при обходе. Запись (POST/PUT) отвечает записанным ответом и ничего не сохраняет.
- Расширение: нет мобильного прохода, чисто CSS-шный `:hover` не воспроизводится, для скриншотов вкладка должна быть активной, высота скриншота ограничена 16000px. Подробнее — в [extension/README.md](extension/README.md).
- Вёрстка снимается в двух вьюпортах (десктоп 1440 и мобильный 390). Между ними (планшет) брейкпоинты восстанавливаются по медиа-запросам сайта, но промежуточные раскладки, которых не было ни в одном снимке (например, 2 колонки только на 761–1100 px), могут отличаться.
- Позиции, вычисленные из JS (`transform: translate(-50%)` в пикселях, высоты от скриптов), переносятся как значения для снятого вьюпорта.
- Высокое сходство на бенчмарке не гарантирует того же на любом сайте: canvas-графика, сторонние виджеты, A/B-варианты и контент за логином сравнивать не с чем. Смотри `VERIFICATION_REPORT.md` — там худшие секции с картинками «оригинал | клон | отличия».
- Очень большие страницы усекаются (`--max-nodes`). Если блюпринт превышает ~450 тыс. символов, он сокращается, а код уходит в `pages/*.md`.

## Законность, этика и приватность

- Клонируй **только свои сайты** или сайты, на копирование которых у тебя **есть разрешение** (редизайн, миграция, аудит дизайн-системы, внутренний прототип). Тексты, изображения, логотипы и шрифты защищены авторским правом и товарными знаками — не публикуй чужой контент и бренд.
- **Никакого обхода защит.** Инструмент не подделывает и не ротирует User-Agent, не скрывает автоматизацию, не решает капчи и не обходит Cloudflare. По умолчанию соблюдаются `robots.txt` и `crawl-delay`, между страницами есть пауза. Загрузка ассетов при 429/503 замедляется и учитывает `Retry-After`, а страницы с ошибкой (в том числе 429) пропускаются без повторных попыток. Если сайт запрещает ИИ-ботов (GPTBot, ClaudeBot, Google-Extended…), это видно в логе и в §1 блюпринта — такой сайт копируй только с согласия владельца.
- **Защищённые страницы и страницы за логином** снимай только расширением в своём браузере и только там, где у тебя есть доступ и право копирования. Расширение сохраняет то, что ты видишь. Захваченные данные попадают только на твой диск или в `127.0.0.1`; к самому сайту расширение обращается лишь за его ресурсами (картинки, шрифты, CSS, robots.txt).
- **Приватность.** Cookies и заголовки авторизации не сохраняются. Токены, ключи и персональные данные в API-моках маскируются по умолчанию — дважды для захватов расширением. Трекеры и аналитика блокируются при обходе и вырезаются из `snapshots/`, `dom/` и `project/`. В блюпринт попадает только отчёт о том, что было удалено.

## Лицензия

MIT
