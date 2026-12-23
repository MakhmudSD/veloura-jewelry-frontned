import React, { useEffect, useState } from 'react';
import DOMPurify from 'dompurify';
import { resolvePublicMedia, publicMediaError, PUBLIC_MEDIA_PLACEHOLDER } from '../../config';

/** Sanitize before inserting into the active document, including image sources.
 * Forbid alternate source attributes and inline CSS resource loaders; only upload media is supported. */
export function sanitizePublicHtml(html: string): string {
  const normalizeImage = (node: Element) => {
    if (node.nodeName === 'IMG') {
      const source = resolvePublicMedia(node.getAttribute('src'));
      node.setAttribute('src', source);
      if (source === PUBLIC_MEDIA_PLACEHOLDER) node.setAttribute('alt', 'Image not available');
    }
  };
  DOMPurify.addHook('afterSanitizeAttributes', normalizeImage);
  try {
    return DOMPurify.sanitize(html, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ['iframe', 'form', 'input', 'button', 'style', 'object', 'embed', 'video', 'audio', 'source', 'track'],
      FORBID_ATTR: ['srcset', 'style', 'poster', 'background'],
    });
  } finally {
    DOMPurify.removeHook('afterSanitizeAttributes', normalizeImage);
  }
}
export function handleRichMediaError(event: React.SyntheticEvent) {
  if (event.target instanceof HTMLImageElement) publicMediaError({currentTarget:event.target}, 'article or notice');
}

/** Browser DOM sanitizer, after hydration. No raw untrusted HTML reaches the SSR/client DOM. */
export default function SafeHtml({ html, className }: { html: string; className?: string }) {
  const [safe, setSafe] = useState<{ source: string; html: string } | null>(null);
  useEffect(() => { setSafe({source:html,html:sanitizePublicHtml(html)}); }, [html]);
  return <div className={className} onErrorCapture={handleRichMediaError} dangerouslySetInnerHTML={{ __html: safe?.source === html ? safe.html : '' }} />;
}
