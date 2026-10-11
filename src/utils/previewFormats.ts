/** RFC-style quoted CSV fields, including escaped quotes and embedded newlines. */
export function parseCsv(text: string, limit = 201): { rows: string[][]; truncated: boolean } {
  const rows: string[][] = []; let row: string[] = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i++; }
      else if (quoted || field === '') quoted = !quoted;
      else field += c;
    } else if (!quoted && c === ',') { row.push(field); field = ''; }
    else if (!quoted && (c === '\n' || c === '\r')) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); field = ''; row = [];
      if (rows.length >= limit) return { rows, truncated: i < text.length - 1 };
    } else field += c;
  }
  if (quoted) throw new Error('Unclosed quoted CSV field. Use Raw to inspect the source.');
  if (field || row.length) { row.push(field); rows.push(row); }
  return { rows, truncated: false };
}
/** Isolated document: no parent origin, network, forms, nested frames or popups. */
export function previewDocument(source: string): string {
  const doc = new DOMParser().parseFromString(source, 'text/html');
  doc.querySelectorAll('base,meta,iframe,object,embed,link,script').forEach(n => n.remove());
  doc.querySelectorAll('*').forEach(el => {
    for (const attr of ['href', 'xlink:href', 'action', 'formaction']) {
      const v = el.getAttribute(attr);
      if (v && !v.startsWith('#')) el.removeAttribute(attr);
    }
    if (el.tagName === 'SCRIPT') el.removeAttribute('src');
  });
  const policy = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
  return `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer"><style>body{margin:16px;font-family:system-ui;color:#17212b;background:#fff}svg{max-width:100%;height:auto}*{box-sizing:border-box}</style>${doc.head.innerHTML}</head><body>${doc.body.innerHTML}</body></html>`;
}
