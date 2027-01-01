// Registro de atajos reprogramables (Ajustes > Atajos).
// Cada acción tiene una tecla por defecto (def, código KeyboardEvent.code);
// el usuario puede cambiarla y se guarda en settings.shortcuts[id] = código.

export type ShortcutScope = 'photo' | 'video';

export interface ShortcutDef {
  id: string;
  label: string;
  scope: ShortcutScope;
  def: string;
}

export const SHORTCUT_DEFS: ShortcutDef[] = [
  // Fotos
  { id: 'photo.tool.select', label: 'Herramienta Seleccionar', scope: 'photo', def: 'KeyV' },
  { id: 'photo.tool.crop', label: 'Herramienta Recortar', scope: 'photo', def: 'KeyC' },
  { id: 'photo.tool.rotate', label: 'Herramienta Rotar / voltear', scope: 'photo', def: 'KeyR' },
  { id: 'photo.tool.filter', label: 'Herramienta Filtros', scope: 'photo', def: 'KeyF' },
  { id: 'photo.tool.adjust', label: 'Herramienta Ajustes', scope: 'photo', def: 'KeyA' },
  { id: 'photo.tool.text', label: 'Herramienta Texto', scope: 'photo', def: 'KeyT' },
  { id: 'photo.tool.draw', label: 'Herramienta Dibujar', scope: 'photo', def: 'KeyB' },
  { id: 'photo.tool.sticker', label: 'Herramienta Stickers', scope: 'photo', def: 'KeyS' },
  { id: 'photo.tool.layers', label: 'Herramienta Capas', scope: 'photo', def: 'KeyL' },
  { id: 'photo.brush.smaller', label: 'Pincel más pequeño', scope: 'photo', def: 'BracketLeft' },
  { id: 'photo.brush.bigger', label: 'Pincel más grande', scope: 'photo', def: 'BracketRight' },
  // Vídeo
  { id: 'video.frameBack', label: 'Un frame atrás', scope: 'video', def: 'ArrowLeft' },
  { id: 'video.frameFwd', label: 'Un frame adelante', scope: 'video', def: 'ArrowRight' },
  { id: 'video.back10', label: '10 frames atrás', scope: 'video', def: 'ArrowUp' },
  { id: 'video.fwd10', label: '10 frames adelante', scope: 'video', def: 'ArrowDown' },
  { id: 'video.back1s', label: '1 segundo atrás', scope: 'video', def: 'KeyJ' },
  { id: 'video.fwd1s', label: '1 segundo adelante', scope: 'video', def: 'KeyL' },
  { id: 'video.pause', label: 'Pausar', scope: 'video', def: 'KeyK' },
  { id: 'video.home', label: 'Ir al inicio', scope: 'video', def: 'Home' },
  { id: 'video.end', label: 'Ir al final', scope: 'video', def: 'End' },
  { id: 'video.trimIn', label: 'Recortar inicio del clip al playhead', scope: 'video', def: 'KeyI' },
  { id: 'video.trimOut', label: 'Recortar fin del clip al playhead', scope: 'video', def: 'KeyO' },
  { id: 'video.tool.select', label: 'Herramienta Selección', scope: 'video', def: 'KeyV' },
  { id: 'video.tool.trim', label: 'Herramienta Recortar', scope: 'video', def: 'KeyT' },
  { id: 'video.tool.split', label: 'Herramienta Dividir', scope: 'video', def: 'KeyC' },
  { id: 'video.tool.slip', label: 'Herramienta Slip', scope: 'video', def: 'KeyB' },
  { id: 'video.splitAtPlayhead', label: 'Dividir clip en el playhead', scope: 'video', def: 'KeyX' },
  { id: 'video.snap', label: 'Activar/desactivar Snap', scope: 'video', def: 'KeyN' },
  { id: 'video.delete', label: 'Eliminar clip seleccionado', scope: 'video', def: 'Delete' },
];

// Atajos fijos (combinaciones con modificadores o de sistema): se muestran
// en Ajustes pero no se reprograman.
export const FIXED_SHORTCUTS: Array<{ label: string; keys: string; scope: ShortcutScope | 'general' }> = [
  { label: 'Guardar proyecto', keys: 'Ctrl+S', scope: 'general' },
  { label: 'Exportar', keys: 'Ctrl+E', scope: 'general' },
  { label: 'Deshacer', keys: 'Ctrl+Z', scope: 'general' },
  { label: 'Rehacer', keys: 'Ctrl+Y / Ctrl+Mayús+Z', scope: 'general' },
  { label: 'Abrir foto (desde el editor)', keys: 'Ctrl+O', scope: 'photo' },
  { label: 'Zoom del lienzo', keys: 'Ctrl+rueda', scope: 'photo' },
  { label: 'Mover la vista (pan)', keys: 'Espacio + arrastrar', scope: 'photo' },
  { label: 'Cuentagotas (con Dibujar)', keys: 'Alt+clic', scope: 'photo' },
  { label: 'Reproducir / Pausar', keys: 'Espacio', scope: 'video' },
  { label: 'Zoom del timeline', keys: 'Ctrl+rueda / Ctrl+= / Ctrl+-', scope: 'video' },
  { label: 'Zoom del timeline al 100%', keys: 'Ctrl+0', scope: 'video' },
];

export function getBoundCode(map: Record<string, string> | undefined, id: string): string {
  const def = SHORTCUT_DEFS.find((d) => d.id === id)?.def ?? '';
  const custom = map?.[id];
  return custom && custom !== '' ? custom : def;
}

export function codeLabel(code: string): string {
  if (!code) return '—';
  const map: Record<string, string> = {
    BracketLeft: '[',
    BracketRight: ']',
    Minus: '-',
    Equal: '=',
    Comma: ',',
    Period: '.',
    Slash: '/',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑',
    ArrowDown: '↓',
    Home: 'Inicio',
    End: 'Fin',
    Delete: 'Supr',
    Space: 'Espacio',
    PageUp: 'Re Pág',
    PageDown: 'Av Pág',
  };
  if (map[code]) return map[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}

export function isReservedCode(code: string): boolean {
  return ['Escape', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'ShiftLeft', 'ShiftRight', 'MetaLeft', 'MetaRight'].includes(code);
}

// Código de tecla para comparar atajos. Los teclados reales siempre traen
// e.code (scan code); el fallback por e.key solo se usa cuando llega vacío
// (eventos sintéticos o de accesibilidad), para que el atajo no se pierda.
const SYMBOL_CODES: Record<string, string> = {
  ',': 'Comma', '.': 'Period', '/': 'Slash', ';': 'Semicolon', "'": 'Quote',
  '[': 'BracketLeft', ']': 'BracketRight', '\\': 'Backslash', '-': 'Minus', '=': 'Equal',
};

export function eventCode(e: KeyboardEvent): string {
  if (e.code) return e.code;
  if (e.key === ' ') return 'Space';
  if (/^[a-zA-Z]$/.test(e.key)) return 'Key' + e.key.toUpperCase();
  if (/^[0-9]$/.test(e.key)) return 'Digit' + e.key;
  if (SYMBOL_CODES[e.key]) return SYMBOL_CODES[e.key];
  return e.key;
}
