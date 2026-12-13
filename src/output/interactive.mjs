import { PANELS } from './panels.mjs';
// Stage 3: interactive client state for the generated Next.js 16 project (tabs, catalog filter/search/sort,
// cart drawer/buttons, modal dialogs, mobile menu, disclosure/accordions, and scroll/hover animations).
import { jsEsc, jsxText } from '../analyze/skeleton.mjs';

export const ADD_TO_CART_RE = /^(в\s*корзину|купить|добавить(\s+в\s+корзину)?|заказать|add\s+to\s+(cart|bag|basket)|buy(\s+now)?)$/i;

const CART_TRIGGER_RE = /(корзин|cart|basket|bag|checkout|заказ)/i;

const CATALOG_TS = `export type SortMode = 'default' | 'price-asc' | 'price-desc' | 'title-asc';

export interface FilterCatalogOptions<T> {
  category?: string | null;
  categoryOf?: (item: T, index: number) => string | null | undefined;
  query?: string;
  sort?: SortMode;
  price?: (item: T) => unknown;
  text?: (item: T) => string;
}

export function parsePrice(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  const s = String(raw ?? '').replace(/[\\u00a0\\u2007\\u2009\\u202f\\s]+/g, ' ').trim();
  if (!s) return NaN;
  const m = /(\\d[\\d .,]*)/.exec(s);
  if (!m) return NaN;
  let num = m[1].trim().replace(/\\s+/g, '');
  if (/^\\d{1,3}(\\.\\d{3})+$/.test(num)) {
    num = num.replace(/\\./g, '');
  } else if (/^\\d{1,3}(,\\d{3})+(\\.\\d+)?$/.test(num)) {
    num = num.replace(/,/g, '');
  } else if (num.includes(',') && !num.includes('.')) {
    num = num.replace(',', '.');
  }
  const v = parseFloat(num);
  return Number.isFinite(v) ? v : NaN;
}

export function formatPrice(amount: number, currency = '₽'): string {
  const rounded = Math.round((Number.isFinite(amount) ? amount : 0) * 100) / 100;
  const parts = String(rounded).split('.');
  parts[0] = parts[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g, '\\u00a0');
  const num = parts.join('.');
  return currency ? \`\${num}\\u00a0\${currency}\` : num;
}

export function filterCatalog<T>(items: T[], opts: FilterCatalogOptions<T> = {}): T[] {
  const { category = null, categoryOf, query = '', sort = 'default', price, text } = opts;
  const q = String(query || '').trim().toLowerCase();
  const indexed = items.map((item, index) => ({ item, index }));
  const filtered = indexed.filter(({ item, index }) => {
    if (category && categoryOf) {
      const cat = categoryOf(item, index);
      if (cat && cat !== category) return false;
    }
    if (q) {
      const hay = (text ? text(item) : JSON.stringify(item)).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (sort === 'price-asc' || sort === 'price-desc') {
    const dir = sort === 'price-asc' ? 1 : -1;
    filtered.sort((a, b) => {
      const pa = price ? parsePrice(price(a.item)) : NaN;
      const pb = price ? parsePrice(price(b.item)) : NaN;
      const na = Number.isNaN(pa);
      const nb = Number.isNaN(pb);
      if (na && nb) return a.index - b.index;
      if (na) return 1;
      if (nb) return -1;
      return (pa - pb) * dir || a.index - b.index;
    });
  } else if (sort === 'title-asc' && text) {
    filtered.sort((a, b) => text(a.item).localeCompare(text(b.item)));
  }

  return filtered.map((x) => x.item);
}
`;

const CART_TSX = `'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { parsePrice, formatPrice } from '@/lib/catalog';

export interface CartItemInput {
  id?: string;
  title?: string;
  price?: string | number;
  image?: string;
}

export interface CartEntry extends CartItemInput {
  key: string;
  qty: number;
  unitPrice: number;
}

export interface CartLook {
  side?: 'left' | 'right' | 'center' | 'bottom';
  width?: number;
  bg?: string;
  fg?: string;
  radius?: string;
  backdrop?: string;
}

export interface CartConfig {
  title?: string;
  emptyText?: string;
  totalLabel?: string;
  currency?: string;
  look?: CartLook;
}

interface CartCtx {
  items: CartEntry[];
  isOpen: boolean;
  open: () => void;
  close: () => void;
  add: (item: CartItemInput) => void;
  remove: (key: string) => void;
  clear: () => void;
  count: number;
  total: number;
  config: CartConfig;
}

const Context = createContext<CartCtx | null>(null);
const STORAGE_KEY = 'sb-clone-cart-v1';

export function CartProvider({ children, config = {} }: { children: React.ReactNode; config?: CartConfig }) {
  const [items, setItems] = useState<CartEntry[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setItems(JSON.parse(saved));
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {}
  }, [items]);

  const add = (input: CartItemInput) => {
    const title = String(input.title || 'Товар').trim();
    const key = String(input.id || title);
    const unit = parsePrice(input.price);
    setItems((prev) => {
      const idx = prev.findIndex((x) => x.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { ...input, title, key, qty: 1, unitPrice: Number.isNaN(unit) ? 0 : unit }];
    });
    setIsOpen(true);
  };

  const remove = (key: string) => setItems((prev) => prev.filter((x) => x.key !== key));
  const clear = () => setItems([]);
  const count = items.reduce((a, x) => a + x.qty, 0);
  const total = items.reduce((a, x) => a + x.unitPrice * x.qty, 0);

  const look = config.look || {};
  const side = look.side || 'right';
  const currency = config.currency || '₽';

  return (
    <Context.Provider value={{ items, isOpen, open: () => setIsOpen(true), close: () => setIsOpen(false), add, remove, clear, count, total, config }}>
      {children}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex"
          style={{ backgroundColor: look.backdrop || 'rgba(0,0,0,0.6)', justifyContent: side === 'left' ? 'flex-start' : side === 'center' ? 'center' : 'flex-end', alignItems: side === 'center' ? 'center' : 'stretch' }}
          onClick={() => setIsOpen(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={config.title || 'Корзина'}
            className="relative flex flex-col justify-between p-6 shadow-2xl overflow-y-auto"
            style={{ width: look.width ? \`\${look.width}px\` : '380px', maxWidth: '100vw', backgroundColor: look.bg || '#12121a', color: look.fg || '#f5f5f7', borderRadius: look.radius || '0px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between border-b border-current/10 pb-4 mb-4">
                <h2 className="text-lg font-bold">{config.title || 'Корзина'}</h2>
                <button type="button" onClick={() => setIsOpen(false)} aria-label="Закрыть" className="text-xl leading-none opacity-70 hover:opacity-100 cursor-pointer">×</button>
              </div>
              {items.length === 0 ? (
                <p className="py-8 text-sm opacity-75">{config.emptyText || 'В корзине пока пусто.'}</p>
              ) : (
                <ul className="space-y-3">
                  {items.map((it) => (
                    <li key={it.key} className="flex items-center justify-between gap-3 border-b border-current/10 pb-3 text-sm">
                      <div>
                        <div className="font-medium">{it.title}</div>
                        <div className="opacity-70">{it.qty} × {formatPrice(it.unitPrice, currency)}</div>
                      </div>
                      <button type="button" onClick={() => remove(it.key)} className="text-xs opacity-60 hover:opacity-100 cursor-pointer">Удалить</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="border-t border-current/10 pt-4 mt-4 flex items-center justify-between font-semibold">
              <span>{config.totalLabel || 'Итого'}:</span>
              <span>{formatPrice(total, currency)}</span>
            </div>
          </aside>
        </div>
      )}
    </Context.Provider>
  );
}

export function CartButton({ children }: { children: React.ReactNode }) {
  const ctx = useContext(Context);
  if (!ctx) return <>{children}</>;
  return (
    <span onClick={() => ctx.open()} className="contents cursor-pointer">
      {children}
    </span>
  );
}

export function AddToCart({ item = {}, children }: { item?: CartItemInput; children: React.ReactNode }) {
  const ctx = useContext(Context);
  if (!ctx) return <>{children}</>;
  return (
    <span onClick={() => ctx.add(item)} className="contents cursor-pointer">
      {children}
    </span>
  );
}
`;

const MODAL_TSX = `'use client';

import React, { useState } from 'react';

export interface ModalLook {
  side?: 'center' | 'left' | 'right' | 'bottom' | 'full';
  width?: number;
  bg?: string;
  fg?: string;
  radius?: string;
  backdrop?: string;
}

export function ModalTrigger({
  title,
  lines = [],
  look = {},
  children,
}: {
  title?: string;
  lines?: string[];
  look?: ModalLook;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <span onClick={() => setOpen(true)} className="contents cursor-pointer">
        {children}
      </span>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: look.backdrop || 'rgba(0,0,0,0.6)' }}
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title || 'Диалог'}
            className="relative max-h-[90vh] overflow-y-auto p-6 shadow-2xl"
            style={{
              width: look.width ? \`\${look.width}px\` : '480px',
              maxWidth: '100%',
              backgroundColor: look.bg || '#ffffff',
              color: look.fg || '#111111',
              borderRadius: look.radius || '16px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 mb-4">
              {title && <h2 className="text-lg font-bold">{title}</h2>}
              <button type="button" onClick={() => setOpen(false)} aria-label="Закрыть" className="ml-auto text-xl leading-none opacity-70 hover:opacity-100 cursor-pointer">×</button>
            </div>
            <div className="space-y-2 text-sm">
              {lines.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
`;

const MOBILE_MENU_TSX = `'use client';

import React, { useState } from 'react';
import Link from 'next/link';

export interface MenuLink {
  href: string;
  text: string;
  external?: boolean;
}

export function MobileMenu({
  links = [],
  bg = '#ffffff',
  fg = '#111111',
  children,
}: {
  links?: MenuLink[];
  bg?: string;
  fg?: string;
  children: React.ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <span onClick={() => setIsOpen((v) => !v)} className="contents cursor-pointer">
        {children}
      </span>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex flex-col p-6 overflow-y-auto" style={{ backgroundColor: bg, color: fg }}>
          <div className="flex justify-end mb-4">
            <button type="button" onClick={() => setIsOpen(false)} aria-label="Закрыть меню" className="text-2xl leading-none p-2 cursor-pointer">×</button>
          </div>
          <nav className="flex flex-col gap-3 text-lg font-medium">
            {links.map((l, i) =>
              l.external ? (
                <a key={i} href={l.href} target="_blank" rel="noopener noreferrer" onClick={() => setIsOpen(false)} className="py-2 hover:opacity-80">
                  {l.text}
                </a>
              ) : (
                <Link key={i} href={l.href} onClick={() => setIsOpen(false)} className="py-2 hover:opacity-80">
                  {l.text}
                </Link>
              )
            )}
          </nav>
        </div>
      )}
    </>
  );
}
`;

const DISCLOSURE_TSX = `'use client';

import React, { useState } from 'react';

export function Disclosure({
  panel,
  defaultOpen = false,
  children,
}: {
  panel: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <div onClick={() => setOpen((v) => !v)} aria-expanded={open} className="cursor-pointer">
        {children}
      </div>
      {open && panel}
    </div>
  );
}
`;

const SCROLL_REVEAL_TSX = `'use client';

import React, { useEffect, useRef, useState } from 'react';

export type ScrollRevealPreset =
  | 'fade-up'
  | 'fade-down'
  | 'fade-left'
  | 'fade-right'
  | 'zoom-in'
  | 'zoom-out'
  | 'blur-in'
  | 'flip-up'
  | 'fade-in';

export interface AnimateOnScrollProps {
  children: React.ReactNode;
  preset?: ScrollRevealPreset;
  durationMs?: number;
  delayMs?: number;
  distance?: number;
  easing?: string;
  once?: boolean;
  className?: string;
}

function initialTransform(preset: ScrollRevealPreset, distance: number): string {
  switch (preset) {
    case 'fade-up': return \`translate3d(0, \${distance}px, 0)\`;
    case 'fade-down': return \`translate3d(0, -\${distance}px, 0)\`;
    case 'fade-left': return \`translate3d(\${distance}px, 0, 0)\`;
    case 'fade-right': return \`translate3d(-\${distance}px, 0, 0)\`;
    case 'zoom-in': return 'scale(0.94)';
    case 'zoom-out': return 'scale(1.06)';
    case 'flip-up': return 'perspective(800px) rotateX(12deg) translate3d(0, 16px, 0)';
    case 'blur-in': return \`translate3d(0, \${Math.round(distance * 0.5)}px, 0)\`;
    case 'fade-in':
    default: return 'none';
  }
}

export function AnimateOnScroll({
  children,
  preset = 'fade-up',
  durationMs = 600,
  delayMs = 0,
  distance = 28,
  easing = 'cubic-bezier(0.16, 1, 0.3, 1)',
  once = true,
  className = '',
}: AnimateOnScrollProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(true);
      return;
    }
    const timer = setTimeout(() => setVisible(true), 1200);
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            clearTimeout(timer);
            if (once) obs.disconnect();
          } else if (!once) {
            setVisible(false);
          }
        }
      },
      { threshold: 0.01, rootMargin: '50px 0px 50px 0px' }
    );
    obs.observe(el);
    return () => {
      clearTimeout(timer);
      obs.disconnect();
    };
  }, [once]);

  const initTf = initialTransform(preset, distance);
  const isBlur = preset === 'blur-in';

  return (
    <div
      ref={ref}
      data-sb-reveal=""
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'none' : initTf,
        filter: isBlur ? (visible ? 'blur(0px)' : 'blur(8px)') : undefined,
        transitionProperty: isBlur ? 'opacity, transform, filter' : 'opacity, transform',
        transitionDuration: \`\${durationMs}ms\`,
        transitionTimingFunction: easing,
        transitionDelay: delayMs ? \`\${delayMs}ms\` : undefined,
        willChange: isBlur ? 'opacity, transform, filter' : 'opacity, transform',
      }}
    >
      {children}
    </div>
  );
}
`;

export const INTERACTIVE_FILES = {
  'components/interactive/Panels.tsx': PANELS,
  'lib/catalog.ts': CATALOG_TS,
  'components/interactive/Cart.tsx': CART_TSX,
  'components/interactive/Modal.tsx': MODAL_TSX,
  'components/interactive/MobileMenu.tsx': MOBILE_MENU_TSX,
  'components/interactive/Disclosure.tsx': DISCLOSURE_TSX,
  'components/interactive/AnimateOnScroll.tsx': SCROLL_REVEAL_TSX,
};

function isLightHex(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(String(hex || ''));
  if (!m) return true;
  const [r, g, b] = [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
  return (r * 299 + g * 587 + b * 114) / 1000 >= 140;
}

export function isCartDialog(dlg) {
  if (!dlg) return false;
  const trig = String(dlg.trigger || '');
  const txt = ((dlg.overlays || []).map((o) => `${o.label || ''}\n${o.text || ''}`).join('\n'));
  return CART_TRIGGER_RE.test(trig) || /(корзин|в корзине|итого|subtotal|checkout|your cart)/i.test(txt);
}

export function dialogProps(dlg, vp = { w: 1440, h: 900 }) {
  const W = vp.w || 1440, H = vp.h || 900;
  const o = (dlg && dlg.overlays && dlg.overlays[0]) || {};
  const panel = o.panel || null;
  const rect = (panel && panel.rect) || o.rect || [0, 0, 480, 320];
  const [x, y, w, h] = rect;
  const side = h >= H * 0.85 && x + w >= W - 4 && w < W * 0.75 ? 'right'
    : h >= H * 0.85 && x <= 4 && w < W * 0.75 ? 'left'
    : w >= W * 0.85 && y + h >= H - 4 && h < H * 0.8 ? 'bottom'
    : 'center';
  const bg = (panel && panel.bg) || o.bg || '#ffffff';
  const radius = (panel && panel.radius) || o.radius || (side === 'center' ? '16px' : '0px');
  const backdrop = (dlg && dlg.backdrop && dlg.backdrop.bg) || (panel && o.bg && o.bg !== bg ? o.bg : '#00000099');
  const fg = isLightHex(bg) ? '#111111' : '#f5f5f7';
  const rawLines = String(o.text || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^[×✕✖xX]$/.test(l));
  let title = String(o.label || '').trim();
  if (!title && rawLines.length) title = rawLines[0];
  const lines = rawLines.filter((l, i) => !(i === 0 && l === title));
  return {
    title,
    lines,
    look: { side, width: w || 480, bg, radius, backdrop, fg },
  };
}

export function cartProps(dlg, vp = { w: 1440, h: 900 }) {
  const base = dialogProps(dlg, vp);
  const all = [base.title, ...base.lines].join('\n');
  const emptyLine = base.lines.find((l) => /пуст|empty/i.test(l)) || 'В корзине пока пусто.';
  const totalLine = base.lines.find((l) => /^(итого|всего|total|subtotal)/i.test(l)) || 'Итого';
  const totalLabel = totalLine.split(':')[0].trim() || 'Итого';
  const curMatch = /([₽$€£₸₴])/.exec(all + ' ' + (dlg.trigger || ''));
  const currency = curMatch ? curMatch[1] : '₽';
  const look = { ...base.look };
  if (look.side === 'center' && look.width <= 520) look.side = 'right';
  return {
    title: base.title || 'Корзина',
    emptyText: emptyLine,
    totalLabel,
    currency,
    look,
  };
}

export function menuLinks(burger, pageLinks = [], linkFor = (h) => ({ href: h, internal: false })) {
  const out = [];
  const seen = new Set();
  const add = (href, text) => {
    const t = String(text || '').trim().replace(/\s+/g, ' ');
    if (!t || !href) return;
    const L = linkFor(href);
    const key = `${L.href}|${t.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(L.internal ? { href: L.href, text: t } : { href: L.href, text: t, external: true });
  };
  if (burger && Array.isArray(burger.links) && burger.links.length) {
    for (const l of burger.links) add(l.href, l.text);
    return out;
  }
  const byText = new Map();
  for (const l of pageLinks || []) {
    const t = String(l.text || '').trim().toLowerCase();
    if (t && !byText.has(t)) byText.set(t, l.href);
  }
  for (const line of String((burger && burger.text) || '').split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const href = byText.get(t.toLowerCase());
    if (href) add(href, t);
  }
  return out;
}

const IMPORT_GROUP = {
  TabPanel: '@/components/interactive/Panels',
  PortalMenu: '@/components/interactive/Panels',
  AddToCart: '@/components/interactive/Cart',
  CartButton: '@/components/interactive/Cart',
  CartProvider: '@/components/interactive/Cart',
  ModalTrigger: '@/components/interactive/Modal',
  MobileMenu: '@/components/interactive/MobileMenu',
  Disclosure: '@/components/interactive/Disclosure',
  AnimateOnScroll: '@/components/interactive/AnimateOnScroll',
};

export function clientImports(names = []) {
  const byMod = new Map();
  for (const n of names) {
    const mod = IMPORT_GROUP[n];
    if (!mod) continue;
    if (!byMod.has(mod)) byMod.set(mod, new Set());
    byMod.get(mod).add(n);
  }
  return [...byMod.entries()].map(([mod, set]) => `import { ${[...set].sort().join(', ')} } from '${mod}';`);
}

function mergeModuleImport(code, mod, symbols) {
  const syms = [...new Set(symbols)].sort();
  const re = new RegExp(`^import\\s+\\{([^}]+)\\}\\s+from\\s+['"]${mod.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"];?\\s*$`, 'm');
  const m = re.exec(code);
  if (m) {
    const existing = m[1].split(',').map((s) => s.trim()).filter(Boolean);
    const merged = [...new Set([...existing, ...syms])].sort();
    return code.replace(re, `import { ${merged.join(', ')} } from '${mod}';`);
  }
  const line = `import { ${syms.join(', ')} } from '${mod}';`;
  const lines = code.split('\n');
  let insertAt = 0;
  while (insertAt < lines.length && (/^\/\/|^'use client'|^"use client"|^import\s/.test(lines[insertAt].trim()) || !lines[insertAt].trim())) {
    if (/^const\s|^export\s/.test(lines[insertAt].trim())) break;
    insertAt++;
  }
  lines.splice(insertAt, 0, line);
  return lines.join('\n');
}

const escRe = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// function replacer on purpose: the injected lines hold site texts ("$129", "$&") that String.replace would
// otherwise expand as $1 / $& patterns and corrupt the component
const injectState = (code, stateLines) => code.replace(/(export function \w+\(\)\s*\{\n)/, (m) => m + stateLines.join('\n') + '\n');

const normLbl = (s) => String(s || '').replace(/[\u00a0\s]+/g, ' ').trim().toLowerCase();

export function enhanceSection(code, render, opts = {}) {
  const { tabGroups = [], lang = 'ru', catalogTools = true, cart = false, isHeader = false, knownRoutes = [] } = opts;
  const data = (render && render.data) || [];
  let next = code;
  let client = false;
  let needsPathname = false;
  const uses = new Set();
  const features = [];

  // 1. Match ALL tab data arrays in this component against probed tabGroups (supports multiple tablists per section, e.g. docs/playground!)
  const labelOfRow = (r) => {
    for (const k of ['label', 'title', 'text', 'description', 'name', 'heading', 'cta']) {
      if (r && r[k] && String(r[k]).trim()) return String(r[k]).trim();
    }
    return '';
  };
  const usedGroups = new Set();
  const matchedPairs = [];
  const mixedPairs = [];
  for (const d of data) {
    if (!Array.isArray(d.rows) || d.rows.length < 2) continue;
    const labels = d.rows.map(labelOfRow);
    if (labels.some((l) => !l)) continue;
    const grp = tabGroups.find((g) => !usedGroups.has(g) && Array.isArray(g.labels) && g.labels.length === labels.length && g.labels.every((l, i) => normLbl(l) === normLbl(labels[i])));
    if (grp) {
      usedGroups.add(grp);
      matchedPairs.push({ grp, arr: d });
      continue;
    }
    // Mixed tablist: active tab emitted inline (different DOM structure, e.g. extra indicator) + remaining N-1 tabs in `.map()`
    const mGrp = tabGroups.find((g) => {
      if (usedGroups.has(g) || !Array.isArray(g.labels) || g.labels.length !== labels.length + 1) return false;
      const items = g.items || [];
      const aIdx = Math.max(0, items.findIndex((x) => x.active));
      const rest = g.labels.filter((_, i) => i !== aIdx);
      return rest.length === labels.length && rest.every((l, i) => normLbl(l) === normLbl(labels[i]));
    });
    if (mGrp) {
      usedGroups.add(mGrp);
      const aIdx = Math.max(0, (mGrp.items || []).findIndex((x) => x.active));
      mixedPairs.push({ grp: mGrp, arr: d, activeIdx: aIdx });
    }
  }
  let matchedGroup = matchedPairs[0]?.grp || null;
  const tabArr = matchedPairs[0]?.arr || null;
  // Helper to wire the N-th unwired role="tabpanel" in `src` for a given tabVar + panelVar
  const wireTabPanel = (src, tabVar, panelVar, items) => {
    if (!items.some((it) => it.panel)) return { src, used: 0 };
    const panelParagraphs = items.map((it) => String(it.panel || '').split(/\n{2,}|\r?\n/).map((s) => s.trim()).filter(Boolean));
    const maxSlots = Math.max(0, ...panelParagraphs.map((p) => p.length));
    if (maxSlots <= 0) return { src, used: 0 };
    let usedSlots = 0;
    let done = false;
    const out = src.replace(/role="tabpanel"[^>]*>([\s\S]*?)<\/div>/g, (full, inner) => {
      if (done || /Panels\[tab/.test(inner)) return full;
      let slotIdx = 0;
      const replaced = inner.replace(/<(h[1-6]|p|div|span|li|code|pre)([^>]*)>([^<]+)<\/\1>/g, (m, tag, attrs) => {
        if (slotIdx >= maxSlots) return m;
        return `<${tag}${attrs}>{${panelVar}[${tabVar}][${slotIdx++}]}</${tag}>`;
      });
      if (slotIdx === 0) return full;
      usedSlots = slotIdx;
      done = true;
      const overflow = maxSlots > slotIdx
        ? `\n        {${panelVar}[${tabVar}].slice(${slotIdx}).map((line, k) => <p key={k} className="mt-2">{line}</p>)}`
        : '';
      return full.replace(inner, replaced + overflow);
    });
    return { src: out, used: usedSlots, panelParagraphs };
  };

  // Wire any additional tab arrays (2nd, 3rd, ... tablists in the same component) with their own tab2/tab3 state
  let extraTabIdx = 1;
  for (const { grp: eGrp, arr: eArr } of matchedPairs.slice(1)) {
    const varIdx = ++extraTabIdx;
    const tVar = `tab${varIdx}`;
    const setTVar = `setTab${varIdx}`;
    const eItems = eGrp.items || [];
    const eActiveIdx = Math.max(0, eItems.findIndex((x) => x.active));
    const eClassFields = (eArr.fields || []).filter((f) => /Class\d*$/.test(f)).map((f) => {
      const vals = eArr.rows.map((r) => r[f]);
      const activeCls = vals[eActiveIdx] || vals[0] || '';
      const inactiveCls = vals.find((v, i) => i !== eActiveIdx && v !== activeCls) || activeCls;
      return { f, activeCls, inactiveCls };
    }).filter((x) => x.activeCls && x.inactiveCls && x.activeCls !== x.inactiveCls);
    const openRe = new RegExp(`(\\{${eArr.name}\\.map\\(\\(item,\\s*i\\)\\s*=>\\s*\\(\\s*<(?:button|a|li)\\b[^>]*?)>`);
    if (!openRe.test(next)) continue;
    next = next.replace(openRe, (full) => {
      let s = full;
      s = s.replace(/aria-(?:selected|pressed)=\{item\.\w+\}/, `aria-selected={i === ${tVar}}`);
      if (!/onClick=/.test(s)) s = s.replace(/key=\{i\}/, `key={i} onClick={() => ${setTVar}(i)}`);
      return s;
    });
    const mapBlockRe = new RegExp(`(\\{${eArr.name}\\.map\\(\\(item,\\s*i\\)\\s*=>\\s*\\([\\s\\S]*?\\n\\s*\\)\\)\\})`);
    if (eClassFields.length && mapBlockRe.test(next)) {
      next = next.replace(mapBlockRe, (block) => {
        let b = block;
        for (const { f, activeCls, inactiveCls } of eClassFields) {
          b = b.replaceAll(`\${item.${f}}`, () => `\${i === ${tVar} ? ${jsEsc(activeCls)} : ${jsEsc(inactiveCls)}}`);
          b = b.replaceAll(`className={item.${f}}`, () => `className={i === ${tVar} ? ${jsEsc(activeCls)} : ${jsEsc(inactiveCls)}}`);
        }
        return b;
      });
    }
    const stLines = [`  const [${tVar}, ${setTVar}] = useState(${eActiveIdx});`];
    const wp = wireTabPanel(next, tVar, `${eArr.name}Panels`, eItems);
    if (wp.used > 0) {
      next = wp.src;
      stLines.push(`  const ${eArr.name}Panels: string[][] = ${JSON.stringify(wp.panelParagraphs)};`);
    }
    next = injectState(next, stLines);
    client = true;
    features.push(`tabs: переключение «${eGrp.labels.join(' / ')}»`);
  }

  let tabCategoryExpr = null;
  let catByTitle = null;

  // 1b. Inline (non-.map) tab buttons fallback (supports button, a, and Docusaurus <li role="tab">, plain or with nested icons/spans)
  const findInlineTabEl = (src, label, fromIdx = 0) => {
    const sub = src.slice(fromIdx);
    const escaped = escRe(jsxText(label));
    // Skip elements already wired with onClick=
    const plainRe = new RegExp(`<(button|a|li)\\b((?:(?!onClick=)[^<>])*)>(\\s*${escaped}\\s*)</\\1>`);
    const pm = plainRe.exec(sub);
    if (pm) return { raw: pm[0], tag: pm[1], attrs: pm[2], inner: pm[3], index: fromIdx + pm.index };
    const nestedRe = new RegExp(`<(button|a|li)\\b((?:(?!onClick=)[^<>])*)>((?:(?!<\\/?(?:button|a|li)\\b)[\\s\\S]){0,1200}?${escaped}(?:(?!<\\/?(?:button|a|li)\\b)[\\s\\S]){0,400}?)</\\1>`);
    const nm = nestedRe.exec(sub);
    if (nm) return { raw: nm[0], tag: nm[1], attrs: nm[2], inner: nm[3], index: fromIdx + nm.index };
    return null;
  };
  const wireInlineGroup = (src, grp, tVar, setTVar) => {
    const items = grp.items || [];
    const activeIdx = Math.max(0, items.findIndex((x) => x.active));
    const lbls = (grp.labels || []).map((l) => String(l || '').trim()).filter(Boolean);
    if (lbls.length < 2 || lbls.length > 24) return null;
    // Match labels in sequence so multiple identical tablists (e.g. 6x npm/yarn/pnpm) wire their own distinct elements!
    const matchedEls = [];
    let cursor = 0;
    for (const l of lbls) {
      const m = findInlineTabEl(src, l, cursor);
      if (!m) return null;
      const clsM = /\bclassName="([^"]*)"/.exec(m.attrs);
      matchedEls.push({ raw: m.raw, tag: m.tag, attrs: m.attrs, inner: m.inner, cls: clsM ? clsM[1] : '', index: m.index });
      cursor = m.index + m.raw.length;
    }
    // Sanity: tabs in one tablist should be reasonably close together (< 12KB apart)
    if (matchedEls[matchedEls.length - 1].index - matchedEls[0].index > 12000) return null;
    const activeCls = matchedEls[activeIdx]?.cls || '';
    const inactiveCls = matchedEls.find((x, i) => i !== activeIdx && x.cls && x.cls !== activeCls)?.cls || activeCls;
    // Replace from last to first by exact index so identical raw strings in later tablists aren't touched
    let out = src;
    for (let idx = matchedEls.length - 1; idx >= 0; idx--) {
      const el = matchedEls[idx];
      let attrs = el.attrs;
      attrs = attrs.replace(/\s*aria-(?:selected|pressed)="[^"]*"/g, '');
      if (activeCls && inactiveCls && activeCls !== inactiveCls && /\bclassName="[^"]*"/.test(attrs)) {
        attrs = attrs.replace(/\bclassName="[^"]*"/, () => `className={${tVar} === ${idx} ? ${jsEsc(activeCls)} : ${jsEsc(inactiveCls)}}`);
      }
      attrs += el.tag === 'a'
        ? ` onClick={(e) => { e.preventDefault(); ${setTVar}(${idx}); }}`
        : ` onClick={() => ${setTVar}(${idx})}`;
      attrs += ` aria-selected={${tVar} === ${idx}}`;
      const replacement = `<${el.tag}${attrs}>${el.inner}</${el.tag}>`;
      out = out.slice(0, el.index) + replacement + out.slice(el.index + el.raw.length);
    }
    return { src: out, activeIdx };
  };

  let inlineTabGroup = null;
  const remainingInlineGroups = [];
  if (!matchedGroup && tabGroups.length) {
    for (const grp of tabGroups) {
      if (usedGroups.has(grp)) continue;
      if (!inlineTabGroup) {
        const res = wireInlineGroup(next, grp, 'tab', 'setTab');
        if (res) {
          next = res.src;
          client = true;
          inlineTabGroup = grp;
          matchedGroup = grp;
          usedGroups.add(grp);
        }
      } else {
        remainingInlineGroups.push(grp);
      }
    }
  } else if (tabGroups.length) {
    for (const grp of tabGroups) if (!usedGroups.has(grp)) remainingInlineGroups.push(grp);
  }

  if (matchedGroup && (tabArr || inlineTabGroup)) {
    client = true;
    const items = matchedGroup.items || [];
    const activeIdx = Math.max(0, items.findIndex((x) => x.active));
    const panelPrefix = tabArr ? tabArr.name : 'tab';

    if (tabArr) {
      // Collect ALL *Class fields that differ between active and inactive tab rows (including nested icon/ring/text classes!)
      const classFields = (tabArr.fields || []).filter((f) => /Class\d*$/.test(f)).map((f) => {
        const vals = tabArr.rows.map((r) => r[f]);
        const activeCls = vals[activeIdx] || vals[0] || '';
        const inactiveCls = vals.find((v, i) => i !== activeIdx && v !== activeCls) || activeCls;
        return { f, activeCls, inactiveCls };
      }).filter((x) => x.activeCls && x.inactiveCls && x.activeCls !== x.inactiveCls);

      // Replace tab button rendering with interactive onClick & aria-selected={i === tab} (supports button, a, and Docusaurus <li role="tab">)
      next = next.replace(
        new RegExp(`(\\{${tabArr.name}\\.map\\(\\(item,\\s*i\\)\\s*=>\\s*\\(\\s*<(?:button|a|li)\\b[^>]*?)>`),
        (full) => {
          let s = full;
          s = s.replace(/aria-(?:selected|pressed)=\{item\.\w+\}/, 'aria-selected={i === tab}');
          if (!/onClick=/.test(s)) s = s.replace(/key=\{i\}/, 'key={i} onClick={() => setTab(i)}');
          return s;
        }
      );
      // Toggle every active/inactive *Class field inside the tabArr.map(...) block
      const mapBlockRe = new RegExp(`(\\{${tabArr.name}\\.map\\(\\(item,\\s*i\\)\\s*=>\\s*\\([\\s\\S]*?\\n\\s*\\)\\)\\})`);
      if (classFields.length && mapBlockRe.test(next)) {
        next = next.replace(mapBlockRe, (block) => {
          let b = block;
          for (const { f, activeCls, inactiveCls } of classFields) {
            b = b.replaceAll(`\${item.${f}}`, () => `\${i === tab ? ${jsEsc(activeCls)} : ${jsEsc(inactiveCls)}}`);
            b = b.replaceAll(`className={item.${f}}`, () => `className={i === tab ? ${jsEsc(activeCls)} : ${jsEsc(inactiveCls)}}`);
          }
          return b;
        });
      }
    }

    // Check if there is a catalog grid array whose titles match the tabGroup's heads
    const allHeads = new Set(items.flatMap((it) => it.heads || []));
    const gridArr = allHeads.size > 0 ? data.find((d) => d !== tabArr && Array.isArray(d.rows) && d.rows.length >= 2 && d.rows.some((r) => allHeads.has(String(r.title || r.label || '').trim()))) : null;

    if (gridArr) {
      // Category filter mode
      const nonAll = items.filter((it) => !it.active && (it.heads || []).length > 0);
      catByTitle = new Map();
      for (const it of nonAll) {
        for (const h of it.heads || []) if (!catByTitle.has(h)) catByTitle.set(h, it.label);
      }
      const itemCats = gridArr.rows.map((r) => catByTitle.get(String(r.title || r.label || '').trim()) || null);
      const tabCats = items.map((it) => (it.active ? null : it.label));
      tabCategoryExpr = 'tabCategory[tab]';

      const textFields = (gridArr.fields || []).filter((f) => /^(title|description|subtitle|text|label)$/.test(f));
      const textFn = `(item) => [${(textFields.length ? textFields : ['title']).map((f) => `item.${f}`).join(', ')}].join(' ')`;
      const hasPrice = (gridArr.fields || []).includes('price');

      const stateLines = [
        `  const [tab, setTab] = useState(${activeIdx});`,
        ...(catalogTools ? [`  const [query, setQuery] = useState('');`, `  const [sort, setSort] = useState<SortMode>('default');`] : []),
        `  const ${gridArr.name}Category: (string | null)[] = ${JSON.stringify(itemCats)};`,
        `  const tabCategory: (string | null)[] = ${JSON.stringify(tabCats)};`,
        `  const ${gridArr.name}View = filterCatalog(${gridArr.name}, { category: tabCategory[tab], categoryOf: (_, k) => ${gridArr.name}Category[k]${catalogTools ? `, query, sort` : ''}${hasPrice ? `, price: (item) => item.price` : ''}, text: ${textFn} });`,
      ];

      // Check for single ungrouped articles outside .map() in the same grid
      const singleRe = /(\{\/\*\s*элемент №\d+[^*]*\*\/\}\s*\n)(\s*)(<AnimateOnScroll\b[\s\S]*?<\/AnimateOnScroll>|<(?:article|div|li)\b[\s\S]*?<\/(?:article|div|li)>)/g;
      let hasSingle = false;
      next = next.replace(singleRe, (m, cmt, ind, block) => {
        const hMatch = /<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/.exec(block);
        const rawTitle = hMatch ? hMatch[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, '\u00a0').trim() : '';
        const plainText = block.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, '\u00a0').replace(/[ \t\r\n]+/g, ' ').trim();
        const cat = catByTitle.get(rawTitle) || null;
        hasSingle = true;
        return `${cmt}${ind}{showItem(${JSON.stringify(cat)}, ${jsEsc(plainText)}) && (\n${block}\n${ind})}`;
      });
      if (hasSingle) {
        stateLines.push(`  const showItem = (cat: string | null, text: string) => (!tabCategory[tab] || tabCategory[tab] === cat)${catalogTools ? ` && (!query.trim() || text.toLowerCase().includes(query.trim().toLowerCase()))` : ''};`);
      }

      // Inject search & sort toolbar right after role="tablist" block if catalogTools is enabled
      if (catalogTools) {
        const isEn = lang === 'en';
        const toolbar = [
          `      <div className="flex flex-wrap items-center gap-3 mb-4">`,
          `        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="${isEn ? 'Search…' : 'Поиск…'}" className="px-3 py-1.5 rounded border border-current/15 bg-transparent text-sm" />`,
          ...(hasPrice ? [
            `        <select value={sort} onChange={(e) => setSort(e.target.value as SortMode)} className="px-3 py-1.5 rounded border border-current/15 bg-transparent text-sm">`,
            `          <option value="default">${isEn ? 'Default order' : 'По умолчанию'}</option>`,
            `          <option value="price-asc">${isEn ? 'Price: low to high' : 'Сначала дешевле'}</option>`,
            `          <option value="price-desc">${isEn ? 'Price: high to low' : 'Сначала дороже'}</option>`,
            `        </select>`,
          ] : []),
          `      </div>`,
        ].join('\n');
        next = next.replace(/(<div[^>]*role="tablist"[\s\S]*?<\/div>)/, `$1\n${toolbar}`);
      }

      // Replace gridArr.map with gridArrView.map + empty state
      next = next.replace(new RegExp(`\\{${gridArr.name}\\.map\\(\\(item,\\s*i\\)\\s*=>\\s*\\(`), `{${gridArr.name}View.map((item, i) => (`);
      // Templates split into index ranges (`.map((item, i) => i < 6 && (` … a differently styled card … `i >= 6 && (`)
      // keep the source order, so the filter is applied per item instead of swapping the array (before this the
      // category tabs of such catalogs highlighted but filtered nothing).
      const rangedRe = new RegExp(`\\{${gridArr.name}\\.map\\(\\(item,\\s*i\\)\\s*=>\\s*((?:i\\s*(?:[<>]=?|===)\\s*\\d+\\s*&&\\s*)+)\\(`, 'g');
      if (rangedRe.test(next)) {
        rangedRe.lastIndex = 0;
        next = next.replace(rangedRe, (m, cond) => `{${gridArr.name}.map((item, i) => ${cond}${gridArr.name}Shown.has(item) && (`);
        stateLines.push(`  const ${gridArr.name}Shown = new Set(${gridArr.name}View);`);
      }
      const emptyMsg = lang === 'en' ? 'Nothing found.' : 'Ничего не найдено.';
      next = next.replace(
        new RegExp(`(\\{${gridArr.name}View\\.map\\(\\(item,\\s*i\\)\\s*=>\\s*\\([\\s\\S]*?\\n\\s*\\)\\)\\})`),
        `$1\n        {${gridArr.name}View.length === 0 ? <p className="col-span-full py-8 text-center opacity-70">${emptyMsg}</p> : null}`
      );

      next = injectState(next, stateLines);
      features.push(`catalog: фильтр «${matchedGroup.labels.join(' / ')}»${catalogTools ? ', поиск, сортировка' : ''}`);
    } else if (items.some((it) => it.panel)) {
      // Tab panel text switching mode (supports overflow lines and <code>/<pre> slots)
      const panelVar = `${panelPrefix}Panels`;
      const wp = wireTabPanel(next, 'tab', panelVar, items);
      if (wp.used > 0) {
        next = wp.src;
        const stateLines = [
          `  const [tab, setTab] = useState(${activeIdx});`,
          `  const ${panelVar}: string[][] = ${JSON.stringify(wp.panelParagraphs)};`,
        ];
        next = injectState(next, stateLines);
        features.push(`tabs: переключение панелей «${matchedGroup.labels.join(' / ')}»`);
      }
    } else {
      // Tabs without role="tabpanel" (a row of buttons that swaps some text): the probe recorded which lines
      // disappear (removedText) and which appear (added) per tab → the swapped elements become slots.
      const lines = (t) => String(t || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
      const firstOther = items.find((it) => !it.active && lines(it.removedText).length);
      const baseLines = firstOther ? lines(firstOther.removedText) : [];
      const perTab = items.map((it) => (it.active ? baseLines : lines(it.added)));
      const slotRe = (txt) => new RegExp(`(<(h[1-6]|p|div|span|li|td|dd|dt|blockquote|figcaption)\\b[^<>]*>)${escRe(jsxText(txt))}(</\\2>)`, 'g');
      const usable = baseLines.length > 0 && baseLines.length <= 40
        && perTab.every((p) => p.length > 0)
        && baseLines.every((l) => (next.match(slotRe(l)) || []).length === 1);
      if (usable) {
        const panelVar = `${panelPrefix}Panels`;
        const short = perTab.some((p) => p.length < baseLines.length);
        const hasExtra = perTab.some((p) => p.length > baseLines.length);
        baseLines.forEach((l, k) => {
          const isLast = k === baseLines.length - 1;
          next = next.replace(slotRe(l), (m, open, tag, close) => {
            const baseExpr = short && k > 0
              ? `{${panelVar}[tab][${k}] ? ${open}{${panelVar}[tab][${k}]}${close} : null}`
              : `${open}{${panelVar}[tab][${k}]}${close}`;
            if (isLast && hasExtra) {
              return `${baseExpr}\n        {${panelVar}[tab].slice(${baseLines.length}).map((line, idx) => <p key={idx} className="mt-2">{line}</p>)}`;
            }
            return baseExpr;
          });
        });
        const stateLines = [
          `  const [tab, setTab] = useState(${activeIdx});`,
          `  const ${panelVar}: string[][] = ${JSON.stringify(perTab)};`,
        ];
        next = injectState(next, stateLines);
        features.push(`tabs: переключение текста «${matchedGroup.labels.join(' / ')}»`);
      }
    }
    // the tab buttons already call setTab(i): the state must exist even when no content mode matched
    // (the active tab still highlights; before this guard such sections failed `next build` with TS2304)
    if (/\bsetTab\(|\btab\b\s*[?=\]]/.test(next) && !/const \[tab, setTab\]/.test(next)) {
      next = injectState(next, [`  const [tab, setTab] = useState(${activeIdx});`]);
      features.push(`tabs: подсветка активной вкладки «${matchedGroup.labels.join(' / ')}» (содержимое вкладок — в блюпринте, §7)`);
    }
  }

  // Wire any remaining inline tablists in this component (e.g., 2nd..6th npm/yarn/pnpm code tabs in docs)
  for (const eGrp of remainingInlineGroups) {
    const varIdx = ++extraTabIdx;
    const tVar = `tab${varIdx}`;
    const setTVar = `setTab${varIdx}`;
    const res = wireInlineGroup(next, eGrp, tVar, setTVar);
    if (!res) continue;
    next = res.src;
    const eItems = eGrp.items || [];
    const stLines = [`  const [${tVar}, ${setTVar}] = useState(${res.activeIdx});`];
    const wp = wireTabPanel(next, tVar, `${tVar}Panels`, eItems);
    if (wp.used > 0) {
      next = wp.src;
      stLines.push(`  const ${tVar}Panels: string[][] = ${JSON.stringify(wp.panelParagraphs)};`);
    }
    next = injectState(next, stLines);
    client = true;
    features.push(`tabs: переключение «${eGrp.labels.join(' / ')}»`);
  }

  // Wire mixed tablists (1 inline active tab + N-1 inactive tabs inside .map(), e.g. Resend's 13-SDK switcher)
  for (const { grp: mGrp, arr: mArr, activeIdx: mActiveIdx } of mixedPairs) {
    const activeLbl = String((mGrp.labels || [])[mActiveIdx] || '').trim();
    if (!activeLbl) continue;
    const inlineEl = findInlineTabEl(next, activeLbl);
    const openRe = new RegExp(`(\\{${mArr.name}\\.map\\(\\(item,\\s*i\\)\\s*=>\\s*\\(\\s*<(?:button|a|li)\\b[^>]*?)>`);
    if (!inlineEl || !openRe.test(next)) continue;
    const usePrimary = !matchedGroup && !/const \[tab, setTab\]/.test(next);
    const varIdx = usePrimary ? 1 : ++extraTabIdx;
    const tVar = usePrimary ? 'tab' : `tab${varIdx}`;
    const setTVar = usePrimary ? 'setTab' : `setTab${varIdx}`;
    const idxExpr = mActiveIdx === 0 ? 'i + 1' : `(i >= ${mActiveIdx} ? i + 1 : i)`;
    const activeClsM = /\bclassName="([^"]*)"/.exec(inlineEl.attrs);
    const mapOpenM = openRe.exec(next);
    const mapClsM = mapOpenM ? /\bclassName="([^"]*)"/.exec(mapOpenM[1]) : null;
    const activeCls = activeClsM ? activeClsM[1] : '';
    const inactiveCls = mapClsM ? mapClsM[1] : '';
    // Wire inline active tab button
    let inAttrs = inlineEl.attrs.replace(/\s*aria-(?:selected|pressed)="[^"]*"/g, '');
    if (activeCls && inactiveCls && activeCls !== inactiveCls && /\bclassName="[^"]*"/.test(inAttrs)) {
      inAttrs = inAttrs.replace(/\bclassName="[^"]*"/, () => `className={${tVar} === ${mActiveIdx} ? ${jsEsc(activeCls)} : ${jsEsc(inactiveCls)}}`);
    }
    inAttrs += inlineEl.tag === 'a'
      ? ` onClick={(e) => { e.preventDefault(); ${setTVar}(${mActiveIdx}); }}`
      : ` onClick={() => ${setTVar}(${mActiveIdx})}`;
    inAttrs += ` aria-selected={${tVar} === ${mActiveIdx}}`;
    const inRep = `<${inlineEl.tag}${inAttrs}>${inlineEl.inner}</${inlineEl.tag}>`;
    next = next.slice(0, inlineEl.index) + inRep + next.slice(inlineEl.index + inlineEl.raw.length);
    // Wire the remaining N-1 .map() tabs
    next = next.replace(openRe, (full) => {
      let s = full;
      s = s.replace(/aria-(?:selected|pressed)=(?:"[^"]*"|\{item\.\w+\})/, `aria-selected={${tVar} === ${idxExpr}}`);
      if (activeCls && inactiveCls && activeCls !== inactiveCls && /\bclassName="[^"]*"/.test(s)) {
        s = s.replace(/\bclassName="[^"]*"/, () => `className={${tVar} === ${idxExpr} ? ${jsEsc(activeCls)} : ${jsEsc(inactiveCls)}}`);
      }
      if (!/onClick=/.test(s)) s = s.replace(/key=\{i\}/, `key={i} onClick={() => ${setTVar}(${idxExpr})}`);
      return s;
    });
    const stLines = [`  const [${tVar}, ${setTVar}] = useState(${mActiveIdx});`];
    const wp = wireTabPanel(next, tVar, `${mArr.name}Panels`, mGrp.items || []);
    if (wp.used > 0) {
      next = wp.src;
      stLines.push(`  const ${mArr.name}Panels: string[][] = ${JSON.stringify(wp.panelParagraphs)};`);
    }
    next = injectState(next, stLines);
    client = true;
    if (usePrimary) matchedGroup = mGrp;
    features.push(`tabs: переключение «${mGrp.labels.join(' / ')}»`);
  }

  // 1c. Active route highlighting in global Header navigation when site has multiple cloned pages
  if (isHeader && Array.isArray(knownRoutes) && knownRoutes.length >= 2) {
    const routeSet = new Set(knownRoutes.map((r) => String(r || '').replace(/\/+$/, '') || '/'));
    let activeNavDone = false;
    const navArr = data.find((d) => Array.isArray(d.rows) && d.rows.length >= 2 && (d.fields || []).includes('href') && (d.fields || []).some((f) => /Class$/.test(f)));
    if (navArr) {
      const classField = navArr.fields.find((f) => /Class$/.test(f));
      const vals = navArr.rows.map((r) => r[classField]);
      const uniq = [...new Set(vals.filter(Boolean))];
      const linkMapRe = new RegExp(`(\\{${navArr.name}\\.map\\(\\(item,\\s*i\\)\\s*=>\\s*\\(\\s*<Link\\b[^>]*?)>`);
      if (uniq.length === 2) {
        const cnt = new Map(); vals.forEach((v) => cnt.set(v, (cnt.get(v) || 0) + 1));
        const activeCls = uniq.find((v) => cnt.get(v) === 1);
        const inactiveCls = uniq.find((v) => v !== activeCls);
        if (activeCls && inactiveCls && linkMapRe.test(next) && next.includes(`\${item.${classField}}`)) {
          next = next.replace(linkMapRe, (full) => {
            let s = full.replace(`\${item.${classField}}`, () => `\${pathname === item.href ? ${jsEsc(activeCls)} : ${jsEsc(inactiveCls)}}`);
            if (!/aria-current=/.test(s)) s = s.replace(/key=\{i\}/, 'key={i} aria-current={pathname === item.href ? "page" : undefined}');
            return s;
          });
          activeNavDone = true;
        }
      }
      if (!activeNavDone && linkMapRe.test(next) && navArr.rows.some((r) => routeSet.has(String(r.href || '').replace(/\/+$/, '') || '/'))) {
        next = next.replace(linkMapRe, (full) => (/aria-current=/.test(full) ? full : full.replace(/key=\{i\}/, 'key={i} aria-current={pathname === item.href ? "page" : undefined}')));
        activeNavDone = true;
      }
    }
    if (!activeNavDone) {
      // Inline <Link href="/route" ...> inside shared Header pointing to cloned subpages (pixel-safe aria-current)
      let wiredLinks = 0;
      next = next.replace(/<Link\b([^<>]*?\bhref="(\/[^"#?]*)"[^<>]*)>/g, (full, attrs, href) => {
        const norm = href.replace(/\/+$/, '') || '/';
        if (norm === '/' || !routeSet.has(norm) || /aria-current=/.test(attrs)) return full;
        wiredLinks++;
        return `<Link${attrs} aria-current={pathname === ${jsEsc(href)} ? "page" : undefined}>`;
      });
      if (wiredLinks > 0) activeNavDone = true;
    }
    if (activeNavDone) {
      next = injectState(next, [`  const pathname = usePathname();`]);
      client = true;
      needsPathname = true;
      features.push('nav: динамическая подсветка активной страницы (usePathname)');
    }
  }

  // 2. Wrap "Add to cart" buttons inside template maps (or standalone) if cart is enabled
  if (cart) {
    const btnRe = /([ \t]*)<button\b([^>]*)>([^<]+)<\/button>/g;
    let wrappedCount = 0;
    next = next.replace(btnRe, (full, ind, attrs, label) => {
      if (/\bdisabled\b/.test(attrs)) return full;
      const clean = label.replace(/&nbsp;/g, ' ').trim();
      if (!ADD_TO_CART_RE.test(clean)) return full;
      wrappedCount++;
      const inMap = /\{item\.\w+\}/.test(next);
      const itemProp = inMap ? ` item={{ title: item.title, price: item.price }}` : '';
      return `${ind}<AddToCart${itemProp}>\n${ind}  <button${attrs}>${label}</button>\n${ind}</AddToCart>`;
    });
    if (wrappedCount > 0) {
      uses.add('AddToCart');
      features.push(`cart: добавление в корзину (×${wrappedCount})`);
    }
  }

  // 3. Clean up comments & add imports / 'use client'
  if (client) {
    next = next.replace(/^\/\/ Интерактив \([^\n]*\n\n?/m, '');
    if (tabCategoryExpr) next = mergeModuleImport(next, '@/lib/catalog', ['filterCatalog', 'type SortMode']);
    if (/useState\(/.test(next)) next = mergeModuleImport(next, 'react', ['useState']);
    if (needsPathname) next = mergeModuleImport(next, 'next/navigation', ['usePathname']);
  }
  if (uses.has('AddToCart')) {
    next = mergeModuleImport(next, '@/components/interactive/Cart', ['AddToCart']);
  }
  if (client && !/^['"]use client['"];/.test(next.trim())) {
    next = `'use client';\n` + next;
  }

  return { code: next, client, uses: [...uses], features };
}
