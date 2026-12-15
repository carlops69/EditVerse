// Las notas llegan del updater en HTML (GitHub las entrega convertidas),
// pero la app las pinta como texto: sin limpiar se ven las etiquetas <li>.
// Esto las deja en texto plano legible (acepta HTML, markdown o array).
export function releaseNotesToText(notes: unknown): string {
  if (!notes) return '';
  const raw = Array.isArray(notes)
    ? notes.map((n) => (typeof n === 'string' ? n : (n as { note?: string })?.note || '')).join('\n')
    : String(notes);
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(li|p|h[1-6]|ul|div|tr)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*-\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
