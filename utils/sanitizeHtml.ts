import DOMPurify from 'dompurify';

/**
 * Sanitizes generated HTML strings (badges, proposal previews) before DOM injection
 * while preserving inline styles and SVG/img attributes needed for PDF layouts.
 */
export function sanitizeHtml(html: string): string {
  if (!html) return '';
  return DOMPurify.sanitize(html, {
    ADD_TAGS: ['style'],
    ADD_ATTR: ['style', 'class', 'data-page', 'viewBox', 'xmlns'],
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur'],
  });
}
