import React, { useEffect, useState } from 'react';
import DOMPurify from 'dompurify';

/** Browser DOM sanitizer, after hydration. No raw untrusted HTML reaches the SSR/client DOM. */
export default function SafeHtml({ html, className }: { html: string; className?: string }) {
  const [safe, setSafe] = useState<{ source: string; html: string } | null>(null);
  useEffect(() => {
    setSafe({ source: html, html: DOMPurify.sanitize(html, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ['iframe', 'form', 'input', 'button', 'style', 'object', 'embed'],
    }) });
  }, [html]);
  return <div className={className} dangerouslySetInnerHTML={{ __html: safe?.source === html ? safe.html : '' }} />;
}
