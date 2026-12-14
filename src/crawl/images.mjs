// Runs in the page, including open shadow roots. Read attributes as well as currentSrc:
// picture/source and lazy loaders can advertise sizes the browser did not request.
export function collectImagesInPage() {
  const sources = new Map(), links = [];
  function add(value, hint = '') {
    if (!value?.trim()) return;
    try {
      const url = new URL(value.trim(), document.baseURI);
      if (url.username || url.password || !/^(https?:|data:image\/)/i.test(url.href)) return;
      url.hash = '';
      if (!sources.has(url.href)) sources.set(url.href, hint.slice(0, 100));
    } catch {}
  }
  function srcset(text, hint) {
    // Commas inside a URL (data URI, CDN transformation) belong to the URL token.
    let rest = (text || '').trim();
    while (rest) {
      const token = /^\S+/.exec(rest)[0];
      add(token.replace(/,+$/, ''), hint);
      rest = rest.slice(token.length);
      if (!token.endsWith(',')) {
        const comma = rest.indexOf(',');
        if (comma < 0) break;
        rest = rest.slice(comma + 1);
      }
      rest = rest.trimStart();
    }
  }
  function css(value) {
    if (!value || !value.includes('url(')) return;
    for (const match of value.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi))
      add(match[1] || match[2] || match[3], 'background');
  }
  function scan(root) {
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) scan(el.shadowRoot);
      if (el.matches('img, picture source, input[type=image], link[as=image]')) {
        const alt = el.alt || '';
        add(el.currentSrc, alt);
        for (const key of ['src','data-src','data-lazy-src','data-original','data-full','data-zoom-image']) add(el.getAttribute(key),alt);
        for (const key of ['srcset','data-srcset','data-lazy-srcset','imagesrcset']) srcset(el.getAttribute(key), alt);
      }
      if (el.matches('video[poster]')) add(el.poster, 'poster');
      if (el.matches('link[rel~=icon],link[rel=apple-touch-icon],link[as=image]')) add(el.href, 'icon');
      if (el.matches('meta[property="og:image"],meta[property="og:image:secure_url"],meta[name="twitter:image"]')) add(el.content, 'preview');
      if (el.matches('a[href]') && typeof el.href === 'string') {
        if (/\.(png|jpe?g|gif|webp|bmp|ico|avif|svg|tiff?)(?:[?#]|$)/i.test(el.href)) add(el.href);
        else {
          const nav = !!el.closest('nav,header,[role=navigation]');
          links.push({href:el.href, isNavigation:nav, prio:nav ? 0 : 1});
        }
      }
      if (el.matches('svg image')) add(el.getAttribute('href') || el.getAttribute('xlink:href'));
      if (el.localName === 'svg' && !el.ownerSVGElement) {
        const clone = el.cloneNode(true);
        clone.querySelectorAll('script,foreignObject').forEach(node => node.remove());
        for (const node of [clone,...clone.querySelectorAll('*')])
          for (const attr of [...node.attributes]) if (/^on/i.test(attr.name)) node.removeAttributeNode(attr);
        const xml = new XMLSerializer().serializeToString(clone);
        add('data:image/svg+xml,' + encodeURIComponent(xml), el.getAttribute('aria-label') || 'graphic');
      }
      const style = getComputedStyle(el);
      css(style.backgroundImage); css(style.maskImage); css(style.listStyleImage); css(style.borderImageSource);
      for (const pseudo of ['::before','::after']) {
        const s = getComputedStyle(el,pseudo);
        if (s.content !== 'none') { css(s.content); css(s.backgroundImage); css(s.maskImage); }
      }
    }
  }
  scan(document);
  return { sources:[...sources], links, title:document.title };
}
