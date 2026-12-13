import { sha } from '../util.mjs';
import { walkTree } from '../analyze/tree.mjs';

// Never interpolate arbitrary source CSS into a style tag or overwrite Tailwind internals.
export function variableDiff(vars = {}, base = {}) {
  const declarations = [];
  for (const k of new Set([...Object.keys(vars), ...Object.keys(base)])) {
    if (!/^--[a-zA-Z0-9_-]+$/.test(k) || /^--(?:sb-|tw-|font-|spacing(?:-|$)|breakpoint-|radius-|shadow-|text-|animate-)/.test(k)) continue;
    const value = vars[k]?.v ?? 'initial';
    if (value === base[k]?.v || !value || value.length > 512 || /[;{}<>\\]|\/\*|url\s*\(|image-set\s*\(/i.test(value)) continue;
    if (!/^[\w\s%.,#()"'/*+:-]+$/.test(value) || (value.match(/\(/g) || []).length !== (value.match(/\)/g) || []).length) continue;
    declarations.push(k + ':' + value + ';');
  }
  return declarations.join('');
}

export function prepareEffects(p) {
  const theme = p.rec.probes?.theme;
  const rules = new Set();
  const palette = new Map();
  for (const [k,v] of Object.entries(theme?.vars || {})) {
    if (/^#[0-9a-f]{6,8}$/i.test(v.v) && variableDiff({[k]:v})) palette.set(v.v.toLowerCase(), k);
  }
  walkTree(p.raw.tree, n => {
    const classes = [];
    if (n.i === theme?.trigger) classes.push('sb-theme-trigger');
    const changes = theme?.changes?.[n.i];
    if (changes) {
      const css = Object.entries(changes).filter(([k,v]) => /^(color|background-color|border-color|fill|stroke)$/.test(k) && /^#[0-9a-f]{6,8}$/i.test(v))
        .map(([k,v]) => {
          const key = palette.get(v.toLowerCase());
          return k + ':' + (key ? `var(${key},${v})` : v) + '!important;';
        }).join('');
      if (css) {
        const name = 'sb-tone-' + sha(css, 10);
        classes.push(name);
        rules.add(':root[data-sb-alt] ' + (n === p.raw.tree ? 'body' : '.' + name) + '{' + css + '}');
      }
    }
    const frames = n.motion?.points?.filter(t => Number.isFinite(t.at) && t.at >= 0 && t.at <= 100 &&
      /^(none|matrix(?:3d)?\([0-9e., +\-]+\))$/.test(t.transform) && /^[0-9.]+$/.test(t.opacity));
    if (frames?.length >= 2) {
      const body = frames.map(t => t.at + '%{transform:' + t.transform + ';opacity:' + t.opacity + '}').join('');
      const name = 'sb-motion-' + sha(body + n.motion.root, 10);
      classes.push(name);
      const timeline = n.motion.root ? 'scroll(root)' : 'view()';
      rules.add(`@keyframes ${name}{${body}}@media(prefers-reduced-motion:no-preference){@supports(animation-timeline:${timeline}){.${name}{animation:${name} linear both;animation-duration:auto;animation-timeline:${timeline}}}}`);
    }
    if (classes.length) n.effectClass = classes.join(' ');
  });
  p.effectCss = [...rules].join('\n');
}

export function pageCss(site, p) {
  const vars = p.raw?.cssVars || {};
  const diff = p === site.home ? '' : variableDiff(vars, site.home?.raw?.cssVars);
  const theme = p.rec?.probes?.theme;
  const alt = theme && variableDiff(theme.vars, vars);
  return [diff && `:root:root{${diff}}`, alt && `:root:root[data-sb-alt]{${alt}}`, p.effectCss].filter(Boolean).join('\n');
}

export const THEME_TOGGLE = `'use client';
import { useEffect } from 'react';

export function ThemeToggle() {
  useEffect(() => {
    const root = document.documentElement;
    const toggle = (event: MouseEvent) => {
      const trigger = event.target instanceof Element && event.target.closest('.sb-theme-trigger');
      if (!trigger) return;
      event.preventDefault();
      const alt = root.toggleAttribute('data-sb-alt');
      trigger.setAttribute('aria-pressed', String(alt));
    };
    document.addEventListener('click', toggle);
    return () => {
      document.removeEventListener('click', toggle);
      root.removeAttribute('data-sb-alt');
    };
  }, []);
  return null;
}
`;
