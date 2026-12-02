import { useEffect } from 'react';

function setMeta(selector, create, attrs) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = create();
    document.head.appendChild(el);
  }
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
}

function toAbsoluteUrl(url) {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  return `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`;
}

/** Sets title, description, canonical URL, Open Graph, Twitter Card, and robots tags for the current page. */
export function useDocumentMeta({ title, description, canonicalPath, image, type = 'website', noIndex = false }) {
  useEffect(() => {
    setMeta('meta[property="og:site_name"]', () => Object.assign(document.createElement('meta'), { property: 'og:site_name' }), { content: 'Gokaasa' });
    setMeta('meta[property="og:type"]', () => Object.assign(document.createElement('meta'), { property: 'og:type' }), { content: type });
    setMeta('meta[name="robots"]', () => Object.assign(document.createElement('meta'), { name: 'robots' }), {
      content: noIndex ? 'noindex, nofollow' : 'index, follow',
    });

    if (title) {
      document.title = title;
      setMeta('meta[property="og:title"]', () => Object.assign(document.createElement('meta'), { property: 'og:title' }), { content: title });
      setMeta('meta[name="twitter:title"]', () => Object.assign(document.createElement('meta'), { name: 'twitter:title' }), { content: title });
    }
    if (description) {
      setMeta('meta[name="description"]', () => Object.assign(document.createElement('meta'), { name: 'description' }), { content: description });
      setMeta('meta[property="og:description"]', () => Object.assign(document.createElement('meta'), { property: 'og:description' }), { content: description });
      setMeta('meta[name="twitter:description"]', () => Object.assign(document.createElement('meta'), { name: 'twitter:description' }), { content: description });
    }

    const resolvedImage = toAbsoluteUrl(image || '/logo.png');
    if (resolvedImage) {
      setMeta('meta[name="twitter:card"]', () => Object.assign(document.createElement('meta'), { name: 'twitter:card' }), {
        content: image ? 'summary_large_image' : 'summary',
      });
      setMeta('meta[property="og:image"]', () => Object.assign(document.createElement('meta'), { property: 'og:image' }), { content: resolvedImage });
      setMeta('meta[name="twitter:image"]', () => Object.assign(document.createElement('meta'), { name: 'twitter:image' }), { content: resolvedImage });
    }

    if (canonicalPath) {
      const href = `${window.location.origin}${canonicalPath}`;
      setMeta('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' }), { href });
      setMeta('meta[property="og:url"]', () => Object.assign(document.createElement('meta'), { property: 'og:url' }), { content: href });
    }
  }, [title, description, canonicalPath, image, type, noIndex]);
}
