// Alternate panels are generated from a bounded tree of allowed elements. Never inject captured HTML.
const SAFE_TAG = /^(div|section|article|figure|figcaption|span|p|a|strong|em|b|i|small|h[1-6]|pre|code|ul|ol|li|table|thead|tbody|tfoot|tr|th|td|img|br)$/;
const SAFE_STYLE = /^(display|gap|gridTemplateColumns|flexDirection|backgroundColor|padding|borderRadius|color)$/;
export function panelJsx(item, linkFor) {
  function render(node, depth = 0) {
    if (typeof node === 'string') return '{' + JSON.stringify(node) + '}';
    if (!node || depth > 12) return '';
    const tag = SAFE_TAG.test(node.tag) ? node.tag : 'div';
    const style = Object.fromEntries(Object.entries(node.style || {}).filter(([k,v]) =>
      SAFE_STYLE.test(k) && typeof v === 'string' && !/[;{}<>]|url\s*\(/i.test(v)));
    let attrs = Object.keys(style).length ? ' style={' + JSON.stringify(style) + '}' : '';
    if (tag === 'br') return '<br />';
    if (tag === 'img') {
      if (Number.isInteger(node.width) && node.width > 0) attrs += ' width={' + node.width + '}';
      const im = item.panelImages?.[node.image];
      const src = im?.local || im?.src;
      if (!/^(https?:\/\/|\/[^/]|data:image\/)/i.test(src || '')) return '';
      return '<img src={' + JSON.stringify(src) + '} alt={' + JSON.stringify(im.alt || '') + '}' + attrs + ' />';
    }
    if (tag === 'a' && /^https?:/.test(node.href)) attrs += ' href={' + JSON.stringify(linkFor(node.href).href) + '}';
    return '<' + tag + attrs + '>' + (node.children || []).map(x => render(x, depth+1)).join('') + '</' + tag + '>';
  }
  return render(item.panelDom);
}

export const PANELS = `'use client';
import { useState, useEffect, useRef, type ReactNode, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

export function Dismissible({children}: {children:ReactNode}) {
  const [open,setOpen] = useState(false);
  useEffect(() => {
    setOpen(true);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown',key);
    return () => document.removeEventListener('keydown',key);
  },[]);
  return open ? createPortal(<div style={{position:'fixed',inset:0,zIndex:9999}} onClick={e => {
    const target = e.target as HTMLElement;
    if (!target.closest('[role=dialog]') || target.closest('button')) setOpen(false);
  }}>{children}</div>,document.body) : null;
}

export function TabPanel({ group, initial, panels, children }: {
  group: string; initial: number; panels: ReactNode[]; children: ReactNode;
}) {
  const [active, setActive] = useState(initial);
  useEffect(() => {
    const tabs = Array.from(document.querySelectorAll<HTMLElement>('[data-sb-tabs="' + group + '"]'));
    const styles = tabs.map(t => t.className);
    const select = (i: number) => {
      tabs.forEach((tab, k) => {
        tab.setAttribute('aria-selected', String(k === i));
        tab.tabIndex = k === i ? 0 : -1;
        tab.className = styles[k === i ? initial : k === initial ? i : k];
      });
      setActive(i);
    };
    const click = (e: MouseEvent) => { e.preventDefault(); select(tabs.indexOf(e.currentTarget as HTMLElement)); };
    const key = (e: KeyboardEvent) => {
      if (!['ArrowLeft','ArrowRight','Enter',' '].includes(e.key)) return;
      e.preventDefault();
      const delta = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      const i = (tabs.indexOf(e.currentTarget as HTMLElement) + delta + tabs.length) % tabs.length;
      tabs[i].focus(); select(i);
    };
    tabs.forEach(t => { t.addEventListener('click',click); t.addEventListener('keydown',key); });
    return () => tabs.forEach(t => { t.removeEventListener('click',click); t.removeEventListener('keydown',key); });
  }, [group, initial]);
  return active === initial ? children : <div role="tabpanel">{panels[active]}</div>;
}

export function PortalMenu({ links, look, children }: {
  links: {href:string; text:string}[]; look: CSSProperties; children: ReactNode;
}) {
  const host = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [position,setPosition] = useState<CSSProperties | null>(null);
  const cancel = () => { if (timer.current) clearTimeout(timer.current); };
  const close = () => { cancel(); setPosition(null); };
  const leave = () => { cancel(); timer.current = setTimeout(close,180); };
  const open = () => {
    cancel();
    const r = host.current?.firstElementChild?.getBoundingClientRect();
    if (r) setPosition({top:r.bottom, left:Math.max(8,Math.min(r.left,innerWidth - Number(look.width) - 8))});
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    const outside = (e: Event) => {
      if (!host.current?.contains(e.target as Node) && !panel.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('keydown',key);
    document.addEventListener('pointerdown',outside);
    window.addEventListener('resize',close);
    window.addEventListener('scroll',close);
    return () => {
      cancel();
      document.removeEventListener('keydown',key);
      document.removeEventListener('pointerdown',outside);
      window.removeEventListener('resize',close);
      window.removeEventListener('scroll',close);
    };
  }, []);
  useEffect(() => { host.current?.firstElementChild?.setAttribute('aria-expanded',String(!!position)); },[position]);
  return <>
    <span ref={host} style={{display:'contents'}} onMouseEnter={open} onMouseLeave={leave} onClick={open}
      onKeyDown={e => { if (e.key === 'ArrowDown') { open(); requestAnimationFrame(() => panel.current?.querySelector('a')?.focus()); } }}>
      {children}
    </span>
    {position && createPortal(<div ref={panel} onMouseEnter={cancel} onMouseLeave={leave} onClick={close}
      style={{position:'fixed', zIndex:10000, maxWidth:'calc(100vw - 16px)', maxHeight:'75vh', overflow:'auto',
        display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(180px,100%),1fr))',padding:16,...look,...position}}>
      {links.map((link,i) => <a key={i} href={link.href} style={{padding:10}}>{link.text}</a>)}
    </div>, document.body)}
  </>;
}
`;
