import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useAppStore, useElectron } from '../store';
import { createPhotoProjectFromFile } from '../lib/mediaImport';
import { getBoundCode, eventCode } from '../lib/shortcuts';
import { useToast } from '../components/ui/ToastContainer';
import { useLoader } from '../components/ui/Loader';
import { 
  RotateCcw, RotateCw, FlipHorizontal, FlipVertical,
  Crop, Sliders, Image, Type, PenTool, Sticker,
  Undo2, Redo2, Save, Download, X, ChevronDown, MoreHorizontal,
  Sun, Moon, Contrast, Zap, Eye, EyeOff, Plus, CheckCircle, Eraser,
} from 'lucide-react';

// Filtros predefinidos
const FILTERS = [
  { id: 'none', name: 'Sin filtro', css: 'none' },
  { id: 'grayscale', name: 'Blanco y negro', css: 'grayscale(1)' },
  { id: 'sepia', name: 'Sepia', css: 'sepia(1)' },
  { id: 'vintage', name: 'Vintage', css: 'sepia(0.5) contrast(1.2) brightness(1.1)' },
  { id: 'warm', name: 'Cálido', css: 'sepia(0.3) brightness(1.1) hue-rotate(-10deg)' },
  { id: 'cool', name: 'Frío', css: 'brightness(1.1) hue-rotate(180deg) saturate(1.2)' },
  { id: 'dramatic', name: 'Dramático', css: 'contrast(1.5) brightness(0.9) saturate(1.3)' },
];

// Fuentes disponibles
const FONTS = [
  'Inter, system-ui, sans-serif',
  'Georgia, serif',
  'Arial, sans-serif',
  'Helvetica, sans-serif',
  'Times New Roman, serif',
  'Courier New, monospace',
  'Verdana, sans-serif',
  'Impact, sans-serif',
];

// Ajustes por defecto + HSL por canal (se usan en useState, reset y redraw)
export const HSL_CHANNELS = [
  { id: 'reds', label: 'Rojos', center: 0 },
  { id: 'oranges', label: 'Naranjas', center: 30 },
  { id: 'yellows', label: 'Amarillos', center: 60 },
  { id: 'greens', label: 'Verdes', center: 120 },
  { id: 'cyans', label: 'Cianes', center: 180 },
  { id: 'blues', label: 'Azules', center: 240 },
  { id: 'purples', label: 'Morados', center: 270 },
  { id: 'magentas', label: 'Magentas', center: 330 },
] as const;

export const DEFAULT_ADJUSTMENTS = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  blur: 0,
  sharpen: 0,
  vignette: 0,
  exposure: 0,
  vibrance: 0,
  shadows: 0,
  highlights: 0,
  temperature: 0,
  tint: 0,
  fade: 0,
  clarity: 0,
  grain: 0,
  hsl: {
    reds: { h: 0, s: 0, l: 0 },
    oranges: { h: 0, s: 0, l: 0 },
    yellows: { h: 0, s: 0, l: 0 },
    greens: { h: 0, s: 0, l: 0 },
    cyans: { h: 0, s: 0, l: 0 },
    blues: { h: 0, s: 0, l: 0 },
    purples: { h: 0, s: 0, l: 0 },
    magentas: { h: 0, s: 0, l: 0 },
  },
};

function cloneDefaultAdjustments() {
  return JSON.parse(JSON.stringify(DEFAULT_ADJUSTMENTS)) as typeof DEFAULT_ADJUSTMENTS;
}

// Escala un filtro CSS preset hacia "sin filtro" según la intensidad (0-100)
function filterWithIntensity(css: string, intensity: number): string {
  if (!css || css === 'none' || intensity >= 100) return css;
  const k = Math.max(0, Math.min(100, intensity)) / 100;
  return css.replace(/([a-z-]+)\(([^)]+)\)/gi, (_m, name: string, args: string) => {
    const nums = (args.match(/-?\d+(\.\d+)?/g) || []).map(Number);
    if (!nums.length) return `${name}(${args})`;
    const unit = args.includes('deg') ? 'deg' : args.includes('px') ? 'px' : '';
    const unity = ['contrast', 'brightness', 'saturate'].includes(name);
    const vals = nums.map((n) => (unity ? 1 + (n - 1) * k : n * k));
    return `${name}(${vals.map((v) => `${+v.toFixed(3)}${unit}`).join(' ')})`;
  });
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s * 100, l * 100];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = (((h % 360) + 360) % 360) / 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (tt: number) => {
    let x = tt;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [Math.round(hue2rgb(h + 1 / 3) * 255), Math.round(hue2rgb(h) * 255), Math.round(hue2rgb(h - 1 / 3) * 255)];
}

export function PhotoEditorPage() {
  const { t } = useTranslation();
  const { 
    currentPhotoProject, 
    setCurrentPhotoProject, 
    addPhotoProject, 
    updatePhotoProject,
    activeView,
  } = useAppStore();
  const { showToast, hideToast } = useToast();
  const { showLoader, hideLoader, updateProgress } = useLoader();
  const electronAPI = useElectron();

  // Estado del editor
  const [activeTool, setActiveTool] = useState<'select' | 'crop' | 'rotate' | 'filter' | 'adjust' | 'text' | 'draw' | 'sticker'>('select');
  const [canvasScale, setCanvasScale] = useState(1);
  const canvasScaleRef = useRef(1);
  canvasScaleRef.current = canvasScale;
  type DrawPath = { id: string; points: {x: number, y: number}[]; color: string; size: number; opacity: number; style?: 'pen' | 'marker' | 'neon' };
  type TextItem = {
    id: string; text: string; x: number; y: number; fontSize: number; fontFamily: string;
    color: string; align: 'left' | 'center' | 'right'; rotation: number;
    bold?: boolean; italic?: boolean; underline?: boolean; stroke?: boolean; shadow?: boolean; opacity?: number;
  };
  type StickerItem = {
    id: string; imageData: string; x: number; y: number; width: number; height: number;
    rotation: number; scale: number; opacity?: number; flipH?: boolean;
  };
  type OverlayState = { drawPaths: DrawPath[]; textElements: TextItem[]; stickers: StickerItem[] };
  type HistoryEntry = { imageData: string; width: number; height: number; drawPaths: DrawPath[]; textElements: TextItem[]; stickers: StickerItem[]; fineAngle: number };
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  
  // Crop
  const [cropRect, setCropRect] = useState({ x: 0, y: 0, width: 0, height: 0 });
  const [cropAspect, setCropAspect] = useState<'free' | '1:1' | '4:5' | '16:9' | '9:16' | '3:2' | '2:3'>('free');
  const [isCropping, setIsCropping] = useState(false);
  const [fineAngle, setFineAngle] = useState(0);
  const [showGrid, setShowGrid] = useState(true);
  
  // Filtros y ajustes
  const [activeFilter, setActiveFilter] = useState('none');
  const [filterIntensity, setFilterIntensity] = useState(100);
  const [adjustments, setAdjustments] = useState(() => cloneDefaultAdjustments());
  
  // Texto
  const [textElements, setTextElements] = useState<TextItem[]>([]);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [isAddingText, setIsAddingText] = useState(false);
  
  // Dibujo
  const [drawPaths, setDrawPaths] = useState<DrawPath[]>([]);
  const drawPathsRef = useRef<DrawPath[]>([]);
  useEffect(() => { drawPathsRef.current = drawPaths; }, [drawPaths]);
  const textRef = useRef<TextItem[]>([]);
  useEffect(() => { textRef.current = textElements; }, [textElements]);
  const stickerRef = useRef<StickerItem[]>([]);
  const historyRef = useRef<HistoryEntry[]>([]);
  const historyIndexRef = useRef(-1);
  const idCounterRef = useRef(0);
  const nextId = (prefix: string) => `${prefix}-${Date.now()}-${++idCounterRef.current}`;
  const [drawColor, setDrawColor] = useState('#000000');
  const [drawSize, setDrawSize] = useState(5);
  const [drawOpacity, setDrawOpacity] = useState(1);
  const [isDrawing, setIsDrawing] = useState(false);
  // El trazo en vivo vive en un ref (sin renders de React en cada movimiento)
  const currentPathRef = useRef<{x: number, y: number}[]>([]);
  const [drawMode, setDrawMode] = useState<'brush' | 'eraser'>('brush');
  const [brushStyle, setBrushStyle] = useState<'pen' | 'marker' | 'neon'>('pen');
  const [shapeColor, setShapeColor] = useState('#0ea5e9');
  
  // Stickers
  const [stickers, setStickers] = useState<StickerItem[]>([]);
  useEffect(() => { stickerRef.current = stickers; }, [stickers]);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  
  // Referencias
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasScrollRef = useRef<HTMLDivElement>(null);
  const [spacePan, setSpacePan] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stickerInputRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const stickerImgCacheRef = useRef(new Map<string, HTMLImageElement>());
  // Cachés de rendimiento: base ya filtrada, tinta reutilizable, snapshot PNG de la base
  const baseCacheRef = useRef<{ src: any; key: string; canvas: HTMLCanvasElement } | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseSnapCacheRef = useRef<{ src: any; width: number; height: number; dataUrl: string } | null>(null);
  const skipRedrawRef = useRef(0); // hasta cuándo (timestamp) saltarse el repintado del efecto
  const previewRafRef = useRef(0);
  const storeSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const storeSyncPendingRef = useRef<{ pid: string; canvas: HTMLCanvasElement } | null>(null);
  const redrawFnRef = useRef<any>(null);
  const noSelectionRef = useRef(false); // true mientras se captura: el recuadro de selección no se hornea
  const restoreTokenRef = useRef(0);
  const zoomRafRef = useRef(0);
  const lastFitProjectRef = useRef<string | null>(null);
  const initializedProjectRef = useRef<string | null>(null);

  // Imagen actual
  const currentImage = useMemo(() => {
    if (!currentPhotoProject) return null;
    return currentPhotoProject.imageData;
  }, [currentPhotoProject]);

  // Inicializar canvas SOLO al cambiar de proyecto. Guardar en el historial
  // actualiza el store (y por tanto currentImage), pero NO debe reiniciar
  // el estado local: eso borraba deshacer/rehacer tras cada edición.
  useEffect(() => {
    if (!currentPhotoProject?.id) return;
    if (initializedProjectRef.current === currentPhotoProject.id) return;
    initializedProjectRef.current = currentPhotoProject.id;
    if (currentImage && canvasRef.current) {
      const img = document.createElement('img');
      img.onload = () => {
        const canvas = canvasRef.current!;
        const ctx = canvas.getContext('2d')!;
        
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);
        
        // Reset estado
        const initialEntry: HistoryEntry = { imageData: currentImage, width: img.width, height: img.height, drawPaths: [], textElements: [], stickers: [], fineAngle: 0 };
        historyRef.current = [initialEntry];
        historyIndexRef.current = 0;
        textRef.current = [];
        stickerRef.current = [];
        drawPathsRef.current = [];
        setHistory([initialEntry]);
        setHistoryIndex(0);
        setSelectedTextId(null);
        setSelectedStickerId(null);
        setCropRect({ x: 0, y: 0, width: img.width, height: img.height });
        setIsCropping(false);
        setActiveFilter('none');
        setAdjustments(cloneDefaultAdjustments());
        setFineAngle(0);
        setFilterIntensity(100);
        setTextElements([]);
        setDrawPaths([]);
        setStickers([]);
        // Hash limpio = estado recién reseteado (para no marcar «sin guardar» al abrir)
        savedStateRef.current = JSON.stringify({ h: 0, a: cloneDefaultAdjustments(), f: 'none', fi: 100, t: [], d: [], s: [], fa: 0 });
        lastLoadedPidRef.current = currentPhotoProject?.id ?? null;
        // Ajustar el zoom solo al cambiar de proyecto: este efecto también
        // corre tras cada guardado en el historial (rotar, dibujar, aplicar
        // ajustes...) y antes reajustaba la vista en cada edición.
        if (lastFitProjectRef.current !== currentPhotoProject?.id) {
          lastFitProjectRef.current = currentPhotoProject?.id ?? null;
          fitCanvasToWrapper();
        }
      };
      img.src = currentImage;
      imageRef.current = img;
    }
  }, [currentPhotoProject?.id]);

  // Ajustar canvas al contenedor de scroll (nunca al propio wrapper: su tamaño
  // ya es canvas*escala, medirlo es un círculo vicioso que descentraba el puntero)
  const fitCanvasToWrapper = useCallback(() => {
    const canvas = canvasRef.current;
    const scroller = canvasScrollRef.current;
    if (!canvas || !scroller || !canvas.width || !canvas.height) return;
    const availW = Math.max(50, scroller.clientWidth - 32);
    const availH = Math.max(50, scroller.clientHeight - 32);
    const scale = Math.min(availW / canvas.width, availH / canvas.height, 1);
    if (isFinite(scale) && scale > 0) setCanvasScale(scale);
  }, []);

  // --- Base e overlays ---
  // Invariante: imageRef guarda SOLO la imagen base (sin filtros ni overlays).
  // redrawCanvas compone filtros + dibujo + stickers + textos encima cada vez.
  // Así undo/redo restauran base+overlays sin duplicar nada.
  const sourceSize = (src: any) => ({
    width: src?.naturalWidth || src?.width || 0,
    height: src?.naturalHeight || src?.height || 0,
  });
  const sourceDataUrl = (src: any) => {
    const { width, height } = sourceSize(src);
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    c.getContext('2d')!.drawImage(src, 0, 0);
    return { dataUrl: c.toDataURL('image/png'), width, height };
  };
  const overlaysFromRefs = (): OverlayState => ({
    drawPaths: drawPathsRef.current,
    textElements: textRef.current,
    stickers: stickerRef.current,
  });
  const applyOverlays = (next: Partial<OverlayState>): OverlayState => {
    const merged: OverlayState = {
      drawPaths: next.drawPaths ?? drawPathsRef.current,
      textElements: next.textElements ?? textRef.current,
      stickers: next.stickers ?? stickerRef.current,
    };
    drawPathsRef.current = merged.drawPaths;
    textRef.current = merged.textElements;
    stickerRef.current = merged.stickers;
    setDrawPaths(merged.drawPaths);
    setTextElements(merged.textElements);
    setStickers(merged.stickers);
    return merged;
  };

  // Redibujar canvas con todos los efectos
  const redrawCanvas = useCallback((ov?: Partial<OverlayState> & { fineAngle?: number; currentPath?: {x: number, y: number}[] }) => {
    if (!canvasRef.current || !imageRef.current) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d')!;
    const img = imageRef.current;
    const paths = ov?.drawPaths ?? drawPaths;
    const texts = ov?.textElements ?? textElements;
    const stickersAll = ov?.stickers ?? stickers;
    const livePath = ov?.currentPath ?? currentPathRef.current;

    // Rotación fina: se aplica solo al dibujar; la imagen base no se toca
    // hasta que una operación hornea la base (rotar 90°, recortar...)
    const fineRad = ((ov?.fineAngle ?? fineAngle) * Math.PI) / 180;
    if (fineRad !== 0) {
      const cos = Math.abs(Math.cos(fineRad));
      const sin = Math.abs(Math.sin(fineRad));
      const nw = Math.round(img.width * cos + img.height * sin);
      const nh = Math.round(img.width * sin + img.height * cos);
      if (canvas.width !== nw || canvas.height !== nh) { canvas.width = nw; canvas.height = nh; }
    } else if (canvas.width !== img.width || canvas.height !== img.height) {
      canvas.width = img.width;
      canvas.height = img.height;
    }

    // Caché de la base ya filtrada: dibujar/añadir textos no repite filtros ni
    // la pasada por píxeles; solo se reconstruye si cambia base/filtro/ajustes/fina.
    const adjForCache = { ...cloneDefaultAdjustments(), ...adjustments };
    const cacheKey = [activeFilter, filterIntensity, ov?.fineAngle ?? fineAngle, JSON.stringify(adjForCache)].join('|');
    const cachedBase = baseCacheRef.current;
    const useCachedBase = !!cachedBase && cachedBase.src === img && cachedBase.key === cacheKey
      && cachedBase.canvas.width === canvas.width && cachedBase.canvas.height === canvas.height;
    if (useCachedBase) {
      ctx.filter = 'none';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(cachedBase.canvas, 0, 0);
    } else {
    // Limpiar
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Aplicar filtros CSS
    const filter = filterWithIntensity(FILTERS.find(f => f.id === activeFilter)?.css || 'none', filterIntensity);
    const adj = { ...cloneDefaultAdjustments(), ...adjustments };
    const cssFilter = `
      ${filter}
      brightness(${(adj.brightness / 100) * (1 + (adj.exposure || 0) / 100)})
      contrast(${adj.contrast / 100})
      saturate(${adj.saturation / 100})
      hue-rotate(${adj.hue}deg)
      blur(${adj.blur}px)
    `.trim();
    
    ctx.filter = cssFilter;
    if (fineRad !== 0) {
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(fineRad);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      ctx.restore();
    } else {
      ctx.drawImage(img, 0, 0);
    }
    
    // Vignette (manual)
    if (adj.vignette > 0) {
      const gradient = ctx.createRadialGradient(
        canvas.width / 2, canvas.height / 2, 0,
        canvas.width / 2, canvas.height / 2, Math.max(canvas.width, canvas.height) / 2
      );
      gradient.addColorStop(0, 'rgba(0,0,0,0)');
      gradient.addColorStop(1, `rgba(0,0,0,${adj.vignette / 100 * 0.5})`);
      ctx.filter = 'none';
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    
    // Ajustes por píxel: nitidez/claridad, sombras/altas luces,
    // temperatura/tinte, desvanecido, vibración, HSL por canal y grano.
    const hslAdj = adj.hsl || cloneDefaultAdjustments().hsl;
    const hslValues = Object.values(hslAdj) as Array<{ h: number; s: number; l: number }>;
    const needsPixelPass =
      adj.sharpen > 0 || adj.clarity !== 0 || adj.vibrance !== 0 || adj.shadows !== 0 ||
      adj.highlights !== 0 || adj.temperature !== 0 || adj.tint !== 0 || adj.fade !== 0 ||
      adj.grain > 0 || hslValues.some((c) => c.h || c.s || c.l);
    if (needsPixelPass) {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      const src = new Uint8ClampedArray(data);
      const width = canvas.width;
      const height = canvas.height;
      const kernel = adj.sharpen / 100 + adj.clarity / 100 * 0.4;
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const idx = (y * width + x) * 4;
          if (src[idx + 3] < 5) continue;
          let r = src[idx];
          let g = src[idx + 1];
          let b = src[idx + 2];
          if (kernel !== 0) {
            const vals = [r, g, b];
            for (let c = 0; c < 3; c++) {
              const center = src[idx + c];
              const lap = center * 4 - src[((y - 1) * width + x) * 4 + c] - src[((y + 1) * width + x) * 4 + c] - src[(y * width + x - 1) * 4 + c] - src[(y * width + x + 1) * 4 + c];
              vals[c] = center + kernel * lap;
            }
            r = vals[0]; g = vals[1]; b = vals[2];
          }
          const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
          const toneF = (1 + (adj.shadows / 100) * 0.45 * (1 - lum) * (1 - lum)) * (1 - (adj.highlights / 100) * 0.4 * lum * lum);
          r *= toneF; g *= toneF; b *= toneF;
          r *= 1 + adj.temperature * 0.0012;
          b *= 1 - adj.temperature * 0.001;
          g *= 1 - adj.tint * 0.0008;
          r *= 1 + adj.tint * 0.0004;
          b *= 1 + adj.tint * 0.0004;
          const fadeA = adj.fade / 100;
          r = r * (1 - fadeA * 0.35) + fadeA * 32;
          g = g * (1 - fadeA * 0.35) + fadeA * 32;
          b = b * (1 - fadeA * 0.35) + fadeA * 32;
          if (adj.vibrance !== 0) {
            const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            const chroma = Math.max(r, g, b) - Math.min(r, g, b);
            const boost = 1 + (adj.vibrance / 100) * (1 - chroma / 255) * 1.3;
            r = gray + (r - gray) * boost;
            g = gray + (g - gray) * boost;
            b = gray + (b - gray) * boost;
          }
          if (hslValues.some((c) => c.h || c.s || c.l)) {
            const clamped = [Math.max(0, Math.min(255, r)), Math.max(0, Math.min(255, g)), Math.max(0, Math.min(255, b))];
            let [hh, ss, ll] = rgbToHsl(clamped[0], clamped[1], clamped[2]);
            let dH = 0, dS = 0, dL = 0;
            HSL_CHANNELS.forEach((ch) => {
              const a = (hslAdj as Record<string, { h: number; s: number; l: number }>)[ch.id];
              if (!a) return;
              const dist = Math.min(Math.abs(hh - ch.center), 360 - Math.abs(hh - ch.center));
              const w = Math.max(0, 1 - dist / 45);
              dH += a.h * w; dS += a.s * w; dL += a.l * w;
            });
            if (dH || dS || dL) {
              const [nr, ng, nb] = hslToRgb(hh + dH, ss * (1 + dS / 100), ll + dL);
              r = nr; g = ng; b = nb;
            }
          }
          if (adj.grain > 0) {
            const hsh = ((x * 374761393 + y * 668265263) ^ ((x * 374761393 + y * 668265263) >> 13)) >>> 0;
            const noise = (hsh / 4294967295 - 0.5) * adj.grain * 2.55;
            r += noise; g += noise; b += noise;
          }
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
        }
      }
      ctx.putImageData(imageData, 0, 0);
    }
    // Guardar copia de la base recién filtrada para los próximos repintados
    {
      const copy = document.createElement('canvas');
      copy.width = canvas.width;
      copy.height = canvas.height;
      copy.getContext('2d')!.drawImage(canvas, 0, 0);
      baseCacheRef.current = { src: img, key: cacheKey, canvas: copy };
    }
    } // fin else (sin caché)

    // Dibujo en capa intermedia de solo-tinta: el borrador limpia ahí dentro,
    // nunca sobre la foto (antes dejaba un agujero transparente).
    let ink = inkCanvasRef.current;
    if (!ink) { ink = document.createElement('canvas'); inkCanvasRef.current = ink; }
    if (ink.width !== canvas.width || ink.height !== canvas.height) { ink.width = canvas.width; ink.height = canvas.height; }
    const ictx = ink.getContext('2d')!;
    ictx.setTransform(1, 0, 0, 1, 0, 0);
    ictx.clearRect(0, 0, ink.width, ink.height);
    const strokeOnInk = (path: DrawPath, erase: boolean) => {
      if (path.points.length < 2) return;
      ictx.save();
      ictx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
      ictx.strokeStyle = erase ? '#000' : path.color;
      ictx.globalAlpha = path.opacity;
      ictx.lineWidth = path.size;
      ictx.lineCap = 'round';
      ictx.lineJoin = 'round';
      if (!erase) {
        if (path.style === 'marker') { ictx.lineWidth = path.size * 2.4; ictx.globalAlpha = path.opacity * 0.55; }
        else if (path.style === 'neon') { ictx.lineWidth = path.size * 0.7; ictx.shadowColor = path.color; ictx.shadowBlur = path.size * 2.2; }
      }
      ictx.beginPath();
      ictx.moveTo(path.points[0].x, path.points[0].y);
      for (let i = 1; i < path.points.length; i++) {
        ictx.lineTo(path.points[i].x, path.points[i].y);
      }
      ictx.stroke();
      ictx.restore();
    };
    // Los overlays viven en el espacio de la base: con rotación fina se giran
    // igual que ella para que la vista previa coincida con el horneado final.
    if (fineRad !== 0) {
      // Mismo centro que la base: centro expandido → rotar → centro de la imagen fuente
      ictx.translate(canvas.width / 2, canvas.height / 2);
      ictx.rotate(fineRad);
      ictx.translate(-img.width / 2, -img.height / 2);
    }
    paths.forEach(path => strokeOnInk(path, path.color === 'rgba(0,0,0,0)'));
    if (livePath.length >= 2) {
      strokeOnInk(
        {
          id: 'current',
          points: livePath,
          color: drawMode === 'eraser' ? 'rgba(0,0,0,0)' : drawColor,
          size: drawSize,
          opacity: drawMode === 'eraser' ? 1 : drawOpacity,
          style: drawMode === 'eraser' ? undefined : brushStyle,
        },
        drawMode === 'eraser'
      );
    }
    ctx.filter = 'none';
    ctx.drawImage(ink, 0, 0);

    // Stickers y textos bajo la misma rotación fina que la base
    ctx.save();
    if (fineRad !== 0) {
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(fineRad);
      ctx.translate(-img.width / 2, -img.height / 2);
    }
    ctx.filter = 'none';

    // Dibujar stickers (imágenes cacheadas: decodificar una vez por sticker)
    stickersAll.forEach(sticker => {
      let stickerImg = stickerImgCacheRef.current.get(sticker.id);
      if (!stickerImg) {
        stickerImg = document.createElement('img');
        stickerImg.src = sticker.imageData;
        stickerImg.onload = () => redrawCanvas();
        stickerImgCacheRef.current.set(sticker.id, stickerImg);
      }
      if (!stickerImg.complete || stickerImg.naturalWidth === 0) return;
      ctx.save();
      ctx.translate(sticker.x + sticker.width * sticker.scale / 2, sticker.y + sticker.height * sticker.scale / 2);
      ctx.rotate(sticker.rotation * Math.PI / 180);
      if (sticker.flipH) ctx.scale(-1, 1);
      ctx.globalAlpha = sticker.opacity ?? 1;
      ctx.drawImage(
        stickerImg,
        -sticker.width * sticker.scale / 2,
        -sticker.height * sticker.scale / 2,
        sticker.width * sticker.scale,
        sticker.height * sticker.scale
      );
      ctx.restore();
    });
    
    // Dibujar textos
    texts.forEach(textEl => {
      ctx.save();
      ctx.translate(textEl.x, textEl.y);
      ctx.rotate(textEl.rotation * Math.PI / 180);
      ctx.font = `${textEl.italic ? 'italic ' : ''}${textEl.bold ? 'bold ' : ''}${textEl.fontSize}px ${textEl.fontFamily}`;
      ctx.fillStyle = textEl.color;
      ctx.textAlign = textEl.align;
      ctx.filter = 'none';
      ctx.globalAlpha = textEl.opacity ?? 1;
      if (textEl.shadow) {
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = textEl.fontSize / 6;
        ctx.shadowOffsetY = textEl.fontSize / 16;
      }
      ctx.fillText(textEl.text, 0, 0);
      if (textEl.stroke) {
        ctx.strokeStyle = textEl.color;
        ctx.lineWidth = Math.max(1, textEl.fontSize / 14);
        ctx.lineJoin = 'round';
        ctx.strokeText(textEl.text, 0, 0);
      }
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      if (textEl.underline) {
        const m = ctx.measureText(textEl.text);
        const x0 = textEl.align === 'center' ? -m.width / 2 : textEl.align === 'right' ? -m.width : 0;
        ctx.fillRect(x0, textEl.fontSize * 0.14, m.width, Math.max(1, textEl.fontSize * 0.06));
      }
      ctx.globalAlpha = 1;
      
      // Resaltado si seleccionado (nunca en capturas: ver noSelectionRef)
      if (textEl.id === selectedTextId && !noSelectionRef.current) {
        const metrics = ctx.measureText(textEl.text);
        ctx.strokeStyle = '#0ea5e9';
        ctx.lineWidth = 2;
        ctx.strokeRect(
          textEl.align === 'center' ? -metrics.width / 2 : textEl.align === 'right' ? -metrics.width : 0,
          -textEl.fontSize,
          metrics.width,
          textEl.fontSize * 1.2
        );
      }
      ctx.restore();
    });
    ctx.restore();

    // (El marco de recorte es solo UI DOM: CropOverlay. No se dibuja en el canvas para que nunca se hornee en exports/historial.)

  }, [activeFilter, filterIntensity, adjustments, drawPaths, drawMode, drawColor, drawSize, drawOpacity, brushStyle, stickers, textElements, selectedTextId, fineAngle]);
  redrawFnRef.current = redrawCanvas;

  // Capturas limpias: repintan sin el recuadro de selección, capturan y
  // restauran el resaltado. Así no se hornea en store, historial, export ni
  // en el proyecto guardado.
  const cleanSnapshotCanvas = (ov?: any) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    let copy: HTMLCanvasElement | null = null;
    noSelectionRef.current = true;
    try {
      redrawFnRef.current?.(ov);
      copy = document.createElement('canvas');
      copy.width = canvas.width;
      copy.height = canvas.height;
      copy.getContext('2d')!.drawImage(canvas, 0, 0);
    } finally {
      // Pase lo que pase, el resaltado de selección vuelve (si no, se
      // quedaría oculto para siempre).
      noSelectionRef.current = false;
      redrawFnRef.current?.(ov);
    }
    return copy;
  };
  const cleanDataUrl = (mime = 'image/png', quality?: number, ov?: any) => {
    const copy = cleanSnapshotCanvas(ov);
    return copy ? copy.toDataURL(mime, quality) : '';
  };

  // Vuelca el compuesto capturado al store (con debounce desde saveToHistory).
  // La foto se captura al programar (copia del canvas), nunca al disparar el
  // timer: si cambias de proyecto en la ventana, no se mezcla el canvas nuevo.
  const flushStoreSync = () => {
    if (storeSyncTimerRef.current) { clearTimeout(storeSyncTimerRef.current); storeSyncTimerRef.current = null; }
    const pending = storeSyncPendingRef.current;
    storeSyncPendingRef.current = null;
    if (pending) {
      updatePhotoProject(pending.pid, {
        imageData: pending.canvas.toDataURL('image/png'),
        width: pending.canvas.width,
        height: pending.canvas.height,
      });
    }
  };
  useEffect(() => () => { flushStoreSync(); }, []); // al desmontar, no perder el último estado

  // Guardar en historial: entrada = imagen base + overlays completos.
  // Se captura la base desde imageRef (no el canvas compuesto), así al
  // restaurar no se duplica nada. Dedupe: si overlays+base no cambian, no-op.
  const saveToHistory = useCallback((next?: Partial<OverlayState>, fineOverride?: number, force = false) => {
    if (!canvasRef.current || !imageRef.current) return;
    const merged: OverlayState = {
      drawPaths: next?.drawPaths ?? drawPathsRef.current,
      textElements: next?.textElements ?? textRef.current,
      stickers: next?.stickers ?? stickerRef.current,
    };
    const fine = fineOverride ?? fineAngle;
    const idx = historyIndexRef.current;
    const top = historyRef.current[idx];
    const dims = sourceSize(imageRef.current);
    // Pre-dedupe barato (sin codificar la base): overlays+dimensiones+rotación.
    // Los cambios de base (rotar/voltear/recortar) pasan force=true y siempre cuentan.
    if (!force && top && top.fineAngle === fine && top.width === dims.width && top.height === dims.height
      && JSON.stringify([top.drawPaths, top.textElements, top.stickers]) === JSON.stringify([merged.drawPaths, merged.textElements, merged.stickers])) {
      return;
    }
    // Snapshot PNG de la base cacheado por identidad de la fuente: los commits
    // de texto/dibujo reutilizan la cadena en vez de re-codificar la foto entera.
    let snap = baseSnapCacheRef.current;
    if (!snap || snap.src !== imageRef.current || snap.width !== dims.width || snap.height !== dims.height) {
      const encoded = sourceDataUrl(imageRef.current);
      snap = { src: imageRef.current, width: encoded.width, height: encoded.height, dataUrl: encoded.dataUrl };
      baseSnapCacheRef.current = snap;
    }
    const entry: HistoryEntry = {
      imageData: snap.dataUrl, width: snap.width, height: snap.height,
      drawPaths: merged.drawPaths, textElements: merged.textElements, stickers: merged.stickers,
      fineAngle: fine,
    };
    if (!force && top && top.imageData === entry.imageData && top.fineAngle === entry.fineAngle && top.width === entry.width && top.height === entry.height
      && JSON.stringify([top.drawPaths, top.textElements, top.stickers]) === JSON.stringify([entry.drawPaths, entry.textElements, entry.stickers])) {
      return;
    }
    const newHistory = historyRef.current.slice(0, idx + 1);
    newHistory.push(entry);
    if (newHistory.length > 20) newHistory.shift();
    historyRef.current = newHistory;
    historyIndexRef.current = newHistory.length - 1;
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
    window.dispatchEvent(new CustomEvent('editverse:dirty', { detail: true }));
    // El store guarda el COMPUESTO (canvas ya redibujado): al salir y volver
    // al editor, el proyecto se recarga desde ahí y se ve todo tal cual.
    // En debounce: varios commits seguidos = un solo volcado al store/localStorage.
    if (currentPhotoProject) {
      // Si había un volcado pendiente de OTRO proyecto, se aplica ya (no se pierde ni se mezcla)
      if (storeSyncPendingRef.current && storeSyncPendingRef.current.pid !== currentPhotoProject.id) flushStoreSync();
      const copy = cleanSnapshotCanvas({ ...merged, fineAngle: fine, currentPath: [] });
      if (copy) storeSyncPendingRef.current = { pid: currentPhotoProject.id, canvas: copy };
      if (storeSyncTimerRef.current) clearTimeout(storeSyncTimerRef.current);
      storeSyncTimerRef.current = setTimeout(() => flushStoreSync(), 200);
    }
  }, [currentPhotoProject, updatePhotoProject, fineAngle]);

  // Cambio en vivo (sliders/inputs): actualiza refs+estado y redibuja, sin historial.
  const updateOverlaysLive = (next: Partial<OverlayState>) => {
    const merged = applyOverlays(next);
    redrawCanvas({ ...merged, fineAngle });
    skipRedrawRef.current = performance.now() + 90;
    return merged;
  };

  // Cambio que SÍ entra en el historial: primero redibuja con el estado nuevo
  // pasándoselo explícito (sin esperar al state de React) y luego captura.
  const commitOverlays = (next: Partial<OverlayState>, fineOverride?: number, force = false) => {
    const merged = applyOverlays(next);
    const fine = fineOverride ?? fineAngle;
    redrawCanvas({ ...merged, fineAngle: fine, currentPath: [] });
    skipRedrawRef.current = performance.now() + 90; // el efecto no repite este repintado (con caducidad, por si no llega a correr)
    saveToHistory(merged, fine, force);
    return merged;
  };

  const deleteTextById = (id: string) => {
    commitOverlays({ textElements: textRef.current.filter(t => t.id !== id) });
    setSelectedTextId(cur => (cur === id ? null : cur));
  };
  const deleteStickerById = (id: string) => {
    commitOverlays({ stickers: stickerRef.current.filter(s => s.id !== id) });
    stickerImgCacheRef.current.delete(id);
    setSelectedStickerId(cur => (cur === id ? null : cur));
  };

  // Deshacer/Rehacer: restauran base + textos + stickers + dibujo + rotación fina
  const restoreEntry = useCallback((entry: HistoryEntry) => {
    const token = ++restoreTokenRef.current;
    const img = document.createElement('img');
    img.onload = () => {
      if (token !== restoreTokenRef.current) return; // un undo más rápido ya ganó
      if (!canvasRef.current) return;
      imageRef.current = img as any;
      drawPathsRef.current = entry.drawPaths ?? [];
      textRef.current = entry.textElements ?? [];
      stickerRef.current = entry.stickers ?? [];
      setDrawPaths(entry.drawPaths ?? []);
      setTextElements(entry.textElements ?? []);
      setStickers(entry.stickers ?? []);
      setFineAngle(entry.fineAngle ?? 0);
      setSelectedTextId(cur => (cur && (entry.textElements ?? []).some(t => t.id === cur) ? cur : null));
      setSelectedStickerId(cur => (cur && (entry.stickers ?? []).some(s => s.id === cur) ? cur : null));
      redrawCanvas({
        drawPaths: entry.drawPaths ?? [],
        textElements: entry.textElements ?? [],
        stickers: entry.stickers ?? [],
        fineAngle: entry.fineAngle ?? 0,
        currentPath: [],
      });
      // Sincronizar el store con el estado restaurado (imagen y dimensiones)
      if (currentPhotoProject) {
        updatePhotoProject(currentPhotoProject.id, {
          imageData: cleanDataUrl('image/png', undefined, {
            drawPaths: entry.drawPaths ?? [],
            textElements: entry.textElements ?? [],
            stickers: entry.stickers ?? [],
            fineAngle: entry.fineAngle ?? 0,
            currentPath: [],
          }),
          width: canvasRef.current.width,
          height: canvasRef.current.height,
        });
      }
    };
    img.onerror = () => console.error('restoreEntry: no se pudo cargar la imagen del historial');
    img.src = entry.imageData;
  }, [redrawCanvas, currentPhotoProject, updatePhotoProject]);

  const undo = useCallback(() => {
    const idx = historyIndexRef.current;
    if (idx > 0) {
      const ni = idx - 1;
      historyIndexRef.current = ni;
      setHistoryIndex(ni);
      restoreEntry(historyRef.current[ni]);
    }
  }, [restoreEntry]);

  const redo = useCallback(() => {
    const idx = historyIndexRef.current;
    if (idx < historyRef.current.length - 1) {
      const ni = idx + 1;
      historyIndexRef.current = ni;
      setHistoryIndex(ni);
      restoreEntry(historyRef.current[ni]);
    }
  }, [restoreEntry]);

  // Entrar en Recortar: rectángulo a la imagen entera actual y recorte activo.
  const initCrop = () => {
    const c = canvasRef.current;
    if (!c) return;
    setCropAspect('free');
    setCropRect({ x: 0, y: 0, width: c.width, height: c.height });
    setIsCropping(true);
  };

  const selectTool = (tool: typeof activeTool) => {
    setActiveTool(tool);
    if (tool === 'text') setSelectedStickerId(null);
    if (tool === 'sticker') setSelectedTextId(null);
    if (tool === 'crop') initCrop();
    else if (isCropping) setIsCropping(false);
  };

  // Event listeners globales
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      // Sliders y color no bloquean atajos (tras soltar un slider, Ctrl+Z/Supr deben seguir)
      const inField = !!target?.closest?.('input:not([type="range"]):not([type="color"]), textarea, select');
      const code = eventCode(e);
      if ((e.ctrlKey || e.metaKey) && code === 'KeyO') { e.preventDefault(); fileInputRef.current?.click(); }
      if ((e.ctrlKey || e.metaKey) && code === 'KeyS') { e.preventDefault(); saveProject(); }
      if ((e.ctrlKey || e.metaKey) && code === 'KeyE') { e.preventDefault(); exportImage(); }
      if (!inField && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const sc = useAppStore.getState().settings.shortcuts;
        const bound = (id: string) => getBoundCode(sc, id);
        if (code === bound('photo.tool.select')) selectTool('select');
        else if (code === bound('photo.tool.crop')) selectTool('crop');
        else if (code === bound('photo.tool.rotate')) selectTool('rotate');
        else if (code === bound('photo.tool.filter')) selectTool('filter');
        else if (code === bound('photo.tool.adjust')) selectTool('adjust');
        else if (code === bound('photo.tool.text')) selectTool('text');
        else if (code === bound('photo.tool.draw')) selectTool('draw');
        else if (code === bound('photo.tool.sticker')) selectTool('sticker');
        else if (code === bound('photo.brush.smaller')) setDrawSize((s) => Math.max(1, s - 2));
        else if (code === bound('photo.brush.bigger')) setDrawSize((s) => Math.min(50, s + 2));
        else if (code === 'Space' && !e.repeat) { e.preventDefault(); setSpacePan(true); }
      }
      // Escribiendo en un campo: las teclas son del campo (texto, Supr, Ctrl+Z nativos)
      if (inField) return;
      if ((e.ctrlKey || e.metaKey) && code === 'KeyZ') {
        if (e.shiftKey) redo();
        else undo();
        e.preventDefault();
      }
      if ((e.ctrlKey || e.metaKey) && code === 'KeyY') {
        redo();
        e.preventDefault();
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        // Solo el elemento de la herramienta activa (nada de borrar texto+sticker a la vez)
        if (activeTool === 'text' && selectedTextId) deleteTextById(selectedTextId);
        else if (activeTool === 'sticker' && selectedStickerId) deleteStickerById(selectedStickerId);
        e.preventDefault();
      }
    };
    
    const handleKeyUp = (e: KeyboardEvent) => {
      if (eventCode(e) === 'Space') {
        // Sin esto, un botón con foco se activaría con la barra al soltarla
        e.preventDefault();
        setSpacePan(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    const onBlur = () => setSpacePan(false); // si se pierde el foco con Espacio pulsado, no dejar el pan pegado
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', fitCanvasToWrapper);
    
    // Escuchar eventos del menú
    const handleNewProject = () => {
      fileInputRef.current?.click();
    };
    const handleOpenProject = () => {
      // Se maneja en el sidebar
    };
    const handleSave = () => {
      saveProject();
    };
    const handleExport = () => {
      exportImage();
    };
    const handleUndo = () => undo();
    const handleRedo = () => redo();
    
    window.addEventListener('photo:new-project', handleNewProject as EventListener);
    window.addEventListener('photo:open-project', handleOpenProject as EventListener);
    window.addEventListener('photo:save', handleSave as EventListener);
    window.addEventListener('photo:export', handleExport as EventListener);
    window.addEventListener('photo:undo', handleUndo as EventListener);
    window.addEventListener('photo:redo', handleRedo as EventListener);
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', fitCanvasToWrapper);
      window.removeEventListener('photo:new-project', handleNewProject as EventListener);
      window.removeEventListener('photo:open-project', handleOpenProject as EventListener);
      window.removeEventListener('photo:save', handleSave as EventListener);
      window.removeEventListener('photo:export', handleExport as EventListener);
      window.removeEventListener('photo:undo', handleUndo as EventListener);
      window.removeEventListener('photo:redo', handleRedo as EventListener);
    };
  }, [undo, redo, fitCanvasToWrapper, selectedTextId, selectedStickerId, redrawCanvas, activeTool]);

  // Redibujar cuando cambian las propiedades (throttle a un frame por rAF:
  // arrastrar un slider dispara muchos cambios en el mismo frame)
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (performance.now() < skipRedrawRef.current) return;
      redrawCanvas();
    });
    return () => cancelAnimationFrame(id);
  }, [redrawCanvas]);

  // Aviso de cambios sin guardar (App pregunta al cerrar); se omite la
  // primera pasada tras cargar un proyecto (los resets no ensucian)
  const savedStateRef = useRef('');
  const lastLoadedPidRef = useRef<string | null>(null);
  const photoStateHash = () =>
    JSON.stringify({
      h: historyIndex,
      a: adjustments,
      f: activeFilter,
      fi: filterIntensity,
      t: textElements,
      d: drawPaths.map((pth) => [pth.id, pth.points.length]),
      s: stickers.map((s) => [s.id, s.x, s.y, s.scale, s.rotation, s.opacity, s.flipH]),
      fa: fineAngle,
    });
  useEffect(() => {
    const pid = currentPhotoProject?.id;
    if (!pid) return;
    if (lastLoadedPidRef.current !== pid) {
      // El hash limpio lo fija el efecto de carga al resetear el proyecto;
      // aquí no se toca (con el estado viejo marcaba «sin guardar» al abrir otro)
      lastLoadedPidRef.current = pid;
      return;
    }
    window.dispatchEvent(new CustomEvent('editverse:dirty', { detail: photoStateHash() !== savedStateRef.current }));
  }, [adjustments, activeFilter, filterIntensity, textElements, drawPaths, stickers, fineAngle, historyIndex, currentPhotoProject?.id]);

  // Zoom con Ctrl+rueda anclado al cursor (la imagen crece desde donde miras)
  useEffect(() => {
    const el = canvasScrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const oldScale = canvasScaleRef.current || 1;
      const newScale = Math.max(0.05, Math.min(4, oldScale * (e.deltaY < 0 ? 1.1 : 0.9)));
      if (newScale === oldScale) return;
      canvasScaleRef.current = newScale;
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const pad = 16; // p-4 del contenedor
      const innerX = el.scrollLeft + mx - pad;
      const innerY = el.scrollTop + my - pad;
      const ratio = newScale / oldScale;
      setCanvasScale(newScale);
      if (zoomRafRef.current) cancelAnimationFrame(zoomRafRef.current);
      zoomRafRef.current = requestAnimationFrame(() => {
        zoomRafRef.current = requestAnimationFrame(() => {
          zoomRafRef.current = 0;
          el.scrollLeft = pad + innerX * ratio - mx;
          el.scrollTop = pad + innerY * ratio - my;
        });
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [currentPhotoProject]);

  // Handlers de herramientas
  // --- Transformación de overlays (rotar/voltear/recortar transforman base y overlays igual) ---
  type Pt = { x: number; y: number };
  const mapOverlays = (ov: OverlayState, fn: (p: Pt) => Pt, rot: (r: number) => number, mirrorStickers = false): OverlayState => ({
    drawPaths: ov.drawPaths.map(path => ({ ...path, points: path.points.map(pt => fn(pt)) })),
    textElements: ov.textElements.map(t => { const q = fn({ x: t.x, y: t.y }); return { ...t, x: q.x, y: q.y, rotation: rot(t.rotation) }; }),
    stickers: ov.stickers.map(s => {
      const cx = s.x + (s.width * s.scale) / 2;
      const cy = s.y + (s.height * s.scale) / 2;
      const q = fn({ x: cx, y: cy });
      return { ...s, x: q.x - (s.width * s.scale) / 2, y: q.y - (s.height * s.scale) / 2, rotation: rot(s.rotation), flipH: mirrorStickers ? !s.flipH : s.flipH };
    }),
  });

  // Hornea la rotación fina solo en la base; los overlays se transforman igual.
  const bakeFineBase = () => {
    const src: any = imageRef.current;
    if (!src) return null;
    const { width: sw, height: sh } = sourceSize(src);
    const ov = overlaysFromRefs();
    if (!fineAngle) return { source: src, width: sw, height: sh, overlays: ov };
    const rad = (fineAngle * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const nw = Math.round(sw * cos + sh * sin);
    const nh = Math.round(sw * sin + sh * cos);
    const out = document.createElement('canvas');
    out.width = nw;
    out.height = nh;
    const octx = out.getContext('2d')!;
    octx.translate(nw / 2, nh / 2);
    octx.rotate(rad);
    octx.drawImage(src, -sw / 2, -sh / 2);
    // Los overlays viven en el espacio de la base: al hornear se giran igual.
    const cr = Math.cos(rad);
    const sr = Math.sin(rad);
    const fn = (p: Pt): Pt => {
      const dx = p.x - sw / 2;
      const dy = p.y - sh / 2;
      return { x: nw / 2 + dx * cr - dy * sr, y: nh / 2 + dx * sr + dy * cr };
    };
    return { source: out as any, width: nw, height: nh, overlays: mapOverlays(ov, fn, r => r + fineAngle) };
  };

  const handleRotate = (direction: 'left' | 'right') => {
    if (!canvasRef.current || !imageRef.current) return;
    const baked = bakeFineBase();
    if (!baked) return;
    const W = baked.width;
    const H = baked.height;

    const out = document.createElement('canvas');
    out.width = H;
    out.height = W;
    const octx = out.getContext('2d')!;
    octx.translate(H / 2, W / 2);
    octx.rotate(direction === 'left' ? -Math.PI / 2 : Math.PI / 2);
    octx.drawImage(baked.source, -W / 2, -H / 2);

    const fn = (p: Pt): Pt => (direction === 'left' ? { x: p.y, y: W - p.x } : { x: H - p.y, y: p.x });
    const next = mapOverlays(baked.overlays, fn, r => r + (direction === 'left' ? -90 : 90));

    imageRef.current = out as any;
    setFineAngle(0);
    // Sin fitCanvasToWrapper: el zoom se mantiene donde el usuario lo tenga
    commitOverlays(next, 0, true);
  };

  const handleFlip = (direction: 'horizontal' | 'vertical') => {
    if (!canvasRef.current || !imageRef.current) return;
    const baked = bakeFineBase();
    if (!baked) return;
    const W = baked.width;
    const H = baked.height;

    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const octx = out.getContext('2d')!;
    octx.translate(W / 2, H / 2);
    octx.scale(direction === 'horizontal' ? -1 : 1, direction === 'vertical' ? -1 : 1);
    octx.drawImage(baked.source, -W / 2, -H / 2);

    const fn = (p: Pt): Pt => (direction === 'horizontal' ? { x: W - p.x, y: p.y } : { x: p.x, y: H - p.y });
    const next = mapOverlays(baked.overlays, fn, r => -r, true);

    imageRef.current = out as any;
    setFineAngle(0);
    commitOverlays(next, 0, true);
  };

  const applyCrop = () => {
    const canvas = canvasRef.current;
    if (!canvas || !isCropping || !imageRef.current) return;

    // Rect entero y dentro de la imagen sí o sí
    const W = canvas.width;
    const H = canvas.height;
    const rx = Math.max(0, Math.min(W - 1, Math.round(cropRect.x)));
    const ry = Math.max(0, Math.min(H - 1, Math.round(cropRect.y)));
    const rw = Math.max(1, Math.min(W - rx, Math.round(cropRect.width)));
    const rh = Math.max(1, Math.min(H - ry, Math.round(cropRect.height)));
    if (rw < 1 || rh < 1) return;

    // La rotación fina se hornea en la base (y en los overlays) antes de recortar
    const baked = bakeFineBase();
    if (!baked) return;

    const out = document.createElement('canvas');
    out.width = rw;
    out.height = rh;
    out.getContext('2d')!.drawImage(baked.source, rx, ry, rw, rh, 0, 0, rw, rh);

    const next = mapOverlays(baked.overlays, p => ({ x: p.x - rx, y: p.y - ry }), r => r);

    imageRef.current = out as any;
    setFineAngle(0);
    setIsCropping(false);
    setCropRect({ x: 0, y: 0, width: rw, height: rh });
    commitOverlays(next, 0, true);
    fitCanvasToWrapper();
  };

  const cancelCrop = () => {
    const c = canvasRef.current;
    setIsCropping(false);
    if (c) setCropRect({ x: 0, y: 0, width: c.width, height: c.height });
  };

  const handleCropAspectChange = (aspect: typeof cropAspect) => {
    setCropAspect(aspect);
    const c = canvasRef.current;
    if (!c) return;
    const W = c.width;
    const H = c.height;
    const centered = (w: number, h: number) => ({
      x: Math.max(0, Math.round((W - w) / 2)),
      y: Math.max(0, Math.round((H - h) / 2)),
      width: Math.max(1, Math.round(w)),
      height: Math.max(1, Math.round(h)),
    });
    const fitAspect = (ratio: number) => {
      let w = W;
      let h = W / ratio;
      if (h > H) { h = H; w = H * ratio; }
      return centered(w, h);
    };
    const ratios: Record<string, number> = { '1:1': 1, '4:5': 4 / 5, '3:2': 3 / 2, '2:3': 2 / 3, '16:9': 16 / 9, '9:16': 9 / 16 };
    setCropRect(aspect === 'free' ? { x: 0, y: 0, width: W, height: H } : fitAspect(ratios[aspect]));
    setIsCropping(true);
  };

  // Manejo de archivos (mismo camino que Home y Sidebar: lib/mediaImport)
  const importPhotoFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast({ type: 'error', title: 'Formato no soportado', message: 'Selecciona un archivo de imagen.' });
      return;
    }
    try {
      const project = await createPhotoProjectFromFile(file);
      addPhotoProject(project);
      setCurrentPhotoProject(project);
    } catch (error) {
      showToast({ type: 'error', title: 'No se pudo abrir la foto', message: String(error) });
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await importPhotoFile(file);
    e.target.value = '';
  };

  const handleDropPhoto = async (e: React.DragEvent) => {
    e.preventDefault();
    const file = Array.from(e.dataTransfer.files || []).find((f) => f.type.startsWith('image/'));
    if (!file) {
      showToast({ type: 'error', title: 'Formato no soportado', message: 'Suelta un archivo de imagen.' });
      return;
    }
    await importPhotoFile(file);
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const loadImage = (src: string): Promise<HTMLImageElement> => {
    return new Promise((resolve, reject) => {
      const img = document.createElement('img');
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  };

  // Guardar proyecto
  const saveProject = async () => {
    if (!canvasRef.current || !currentPhotoProject) return;
    
    try {
      const dataUrl = cleanDataUrl('image/png');
      
      if (electronAPI) {
        const result = await electronAPI.saveFile({
          title: 'Guardar proyecto',
          defaultPath: currentPhotoProject.name + '.json',
          filters: [{ name: 'EditVerse Project', extensions: ['json'] }],
        });
        
        if (!result.canceled && result.filePath) {
          const projectData = {
            ...currentPhotoProject,
            imageData: dataUrl,
            width: canvasRef.current.width,
            height: canvasRef.current.height,
            updatedAt: Date.now(),
          };
          
          await electronAPI.writeFile(result.filePath, JSON.stringify(projectData));
          showToast({ type: 'success', title: t('toast.saved') });
          savedStateRef.current = photoStateHash(); window.dispatchEvent(new CustomEvent('editverse:saved'));
        }
      }
    } catch (error) {
      showToast({ type: 'error', title: t('toast.errorSave'), message: String(error) });
    }
  };

  // Exportar imagen
  const exportImage = async () => {
    if (!canvasRef.current) return;
    
    try {
      if (electronAPI) {
        const result = await electronAPI.saveFile({
          title: 'Exportar imagen',
          defaultPath: (currentPhotoProject?.name || 'editverse') + '.png',
          filters: [
            { name: 'PNG', extensions: ['png'] },
            { name: 'JPEG', extensions: ['jpg', 'jpeg'] },
            { name: 'WebP', extensions: ['webp'] },
          ],
        });
        
        if (!result.canceled && result.filePath) {
          const format = result.filePath.split('.').pop()?.toLowerCase() || 'png';
          let mimeType = 'image/png';
          if (format === 'jpg' || format === 'jpeg') mimeType = 'image/jpeg';
          if (format === 'webp') mimeType = 'image/webp';
          
          const exportDataUrl = cleanDataUrl(mimeType, 0.95);
          const base64 = exportDataUrl.split(',')[1];
          
          await electronAPI.writeFile(result.filePath, base64, 'base64');
          showToast({ type: 'success', title: t('toast.exported') });
          savedStateRef.current = photoStateHash(); window.dispatchEvent(new CustomEvent('editverse:saved'));
        }
      }
    } catch (error) {
      showToast({ type: 'error', title: t('toast.errorExport'), message: String(error) });
    }
  };

  // Handlers de dibujo
  const getCanvasCoords = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    // Desde el rectángulo REAL del canvas (incluye zoom y scroll): inmune a
    // recortes, cambios de escala y al antiguo offset fantasma que descentraba.
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    let x = ((clientX - rect.left) / rect.width) * canvas.width;
    let y = ((clientY - rect.top) / rect.height) * canvas.height;
    // El click llega en el marco visible (con rotación fina); los overlays se
    // guardan en el espacio de la base: deshacer la rotación alrededor del centro.
    if (fineAngle) {
      // Inversa del transform de dibujo: centro visible (expandido) → centro de la base
      const rad = (fineAngle * Math.PI) / 180;
      const src: any = imageRef.current;
      const sw = src?.naturalWidth || src?.width || canvas.width;
      const sh = src?.naturalHeight || src?.height || canvas.height;
      const dx = x - canvas.width / 2;
      const dy = y - canvas.height / 2;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      x = sw / 2 + dx * cos + dy * sin;
      y = sh / 2 - dx * sin + dy * cos;
    }
    return { x, y };
  };

  // Selección por click en el lienzo: último dibujado encima (texto > sticker)
  const hitTest = (pt: { x: number; y: number }): { type: 'text'; id: string } | { type: 'sticker'; id: string } | null => {
    const mctx = canvasRef.current?.getContext('2d');
    for (let i = textRef.current.length - 1; i >= 0; i--) {
      const t = textRef.current[i];
      const dx = pt.x - t.x;
      const dy = pt.y - t.y;
      const rad = -(t.rotation * Math.PI) / 180;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
      let w = t.text.length * t.fontSize * 0.6;
      if (mctx) {
        mctx.font = `${t.italic ? 'italic ' : ''}${t.bold ? 'bold ' : ''}${t.fontSize}px ${t.fontFamily}`;
        w = mctx.measureText(t.text).width;
      }
      const x0 = t.align === 'center' ? -w / 2 : t.align === 'right' ? -w : 0;
      if (lx >= x0 - 4 && lx <= x0 + w + 4 && ly >= -t.fontSize - 4 && ly <= t.fontSize * 0.35 + 4) {
        return { type: 'text', id: t.id };
      }
    }
    for (let i = stickerRef.current.length - 1; i >= 0; i--) {
      const s = stickerRef.current[i];
      const cx = s.x + (s.width * s.scale) / 2;
      const cy = s.y + (s.height * s.scale) / 2;
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      const rad = -(s.rotation * Math.PI) / 180;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
      if (Math.abs(lx) <= (s.width * s.scale) / 2 + 4 && Math.abs(ly) <= (s.height * s.scale) / 2 + 4) {
        return { type: 'sticker', id: s.id };
      }
    }
    return null;
  };

  // Trazo en vivo: de espacio-base a espacio-visible (para pintar el preview sin repintar todo)
  const toDisplayPt = (p: { x: number; y: number }) => {
    const canvas = canvasRef.current;
    if (!canvas || !fineAngle) return p;
    const rad = (fineAngle * Math.PI) / 180;
    const { width: sw, height: sh } = sourceSize(imageRef.current);
    const dx = p.x - sw / 2;
    const dy = p.y - sh / 2;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return { x: canvas.width / 2 + dx * cos - dy * sin, y: canvas.height / 2 + dx * sin + dy * cos };
  };

  const drawLiveSegment = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const pa = toDisplayPt(a);
    const pb = toDisplayPt(b);
    ctx.save();
    ctx.filter = 'none';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = drawColor;
    ctx.globalAlpha = drawOpacity;
    ctx.lineWidth = drawSize;
    if (brushStyle === 'marker') { ctx.lineWidth = drawSize * 2.4; ctx.globalAlpha = drawOpacity * 0.55; }
    else if (brushStyle === 'neon') { ctx.lineWidth = drawSize * 0.7; ctx.shadowColor = drawColor; ctx.shadowBlur = drawSize * 2.2; }
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
    ctx.restore();
  };

  const schedulePreviewRedraw = () => {
    if (previewRafRef.current) return;
    previewRafRef.current = requestAnimationFrame(() => {
      previewRafRef.current = 0;
      (redrawFnRef.current || redrawCanvas)();
    });
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (spacePan) {
      const el = canvasScrollRef.current;
      if (el) {
        const startX = e.clientX;
        const startY = e.clientY;
        const sl = el.scrollLeft;
        const st = el.scrollTop;
        const move = (ev: PointerEvent) => {
          el.scrollLeft = sl - (ev.clientX - startX);
          el.scrollTop = st - (ev.clientY - startY);
        };
        const up = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      }
      return;
    }
    if (e.altKey && activeTool === 'draw') {
      const coords = getCanvasCoords(e);
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx && canvasRef.current) {
        const px = ctx.getImageData(
          Math.max(0, Math.min(canvasRef.current.width - 1, Math.floor(coords.x))),
          Math.max(0, Math.min(canvasRef.current.height - 1, Math.floor(coords.y))),
          1, 1
        ).data;
        setDrawColor(`#${[px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
      }
      return;
    }
    if (activeTool !== 'draw') {
      // Click en un texto/sticker del lienzo = seleccionarlo (para editarlo/borrarlo)
      if ((activeTool === 'text' || activeTool === 'sticker' || activeTool === 'select') && !isAddingText) {
        const hit = hitTest(getCanvasCoords(e));
        if (hit?.type === 'text') {
          setSelectedTextId(hit.id);
          setSelectedStickerId(null);
          if (activeTool !== 'text') setActiveTool('text');
        } else if (hit?.type === 'sticker') {
          setSelectedStickerId(hit.id);
          setSelectedTextId(null);
          if (activeTool !== 'sticker') setActiveTool('sticker');
        }
      }
      return;
    }
    const coords = getCanvasCoords(e);
    currentPathRef.current = [coords];
    setIsDrawing(true);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    if (drawMode === 'brush') drawLiveSegment(coords, coords);
    else schedulePreviewRedraw();
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDrawing || activeTool !== 'draw') return;
    const coords = getCanvasCoords(e);
    const prev = currentPathRef.current[currentPathRef.current.length - 1];
    currentPathRef.current.push(coords);
    if (drawMode === 'eraser') schedulePreviewRedraw();
    else if (prev) drawLiveSegment(prev, coords);
  };

  const handlePointerUp = () => {
    if (!isDrawing || activeTool !== 'draw') return;
    // Un preview pendiente del borrador no debe repintar DESPUÉS del commit (revertiría el borrado)
    if (previewRafRef.current) { cancelAnimationFrame(previewRafRef.current); previewRafRef.current = 0; }
    const pts = currentPathRef.current;
    if (pts.length >= 1) {
      const points = pts.length === 1 ? [pts[0], pts[0]] : pts; // un toque = un punto (con punta redonda se ve)
      const newPath: DrawPath = drawMode === 'eraser'
        ? { id: nextId('path'), points, color: 'rgba(0,0,0,0)', size: drawSize, opacity: 1 }
        : { id: nextId('path'), points, color: drawColor, style: brushStyle, size: drawSize, opacity: drawOpacity };
      commitOverlays({ drawPaths: [...drawPathsRef.current, newPath] });
    }
    currentPathRef.current = [];
    setIsDrawing(false);
  };

  // Handlers de texto
  const handleCanvasClick = (e: React.MouseEvent) => {
    if (isAddingText) {
      const coords = getCanvasCoords(e);
      const hit = hitTest(coords);
      if (hit?.type === 'text') {
        setSelectedTextId(hit.id);
        setIsAddingText(false);
        return;
      }
      const newText: TextItem = {
        id: nextId('text'),
        text: 'Texto',
        x: coords.x,
        y: coords.y,
        fontSize: 48,
        fontFamily: FONTS[0],
        color: '#ffffff',
        align: 'center',
        rotation: 0,
      };
      commitOverlays({ textElements: [...textRef.current, newText] });
      setSelectedTextId(newText.id);
      setIsAddingText(false);
    }
  };

  const handleTextDoubleClick = (textId: string) => {
    setSelectedTextId(textId);
    // En una implementación completa, abrirías un modal de edición
  };

  // Handlers de stickers
  const addSticker = async (file: File) => {
    try {
      const base64 = await fileToBase64(file);
      const img = await loadImage(base64);
      const cw = canvasRef.current?.width || 800;
      const ch = canvasRef.current?.height || 600;
      // Centrado y escalado para que quepa en la mitad del lienzo como máximo
      const scale = Math.min(1, (cw * 0.5) / img.width, (ch * 0.5) / img.height);
      const newSticker: StickerItem = {
        id: nextId('sticker'),
        imageData: base64,
        x: cw / 2 - (img.width * scale) / 2,
        y: ch / 2 - (img.height * scale) / 2,
        width: img.width,
        height: img.height,
        rotation: 0,
        scale,
      };
      commitOverlays({ stickers: [...stickerRef.current, newSticker] });
      setSelectedStickerId(newSticker.id);
    } catch (err) {
      showToast({ type: 'error', title: 'No se pudo agregar el sticker', message: String(err) });
    }
  };

  const handleStickerFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith('image/')) {
      addSticker(file);
    }
    e.target.value = '';
  };

  const addShape = (kind: 'rect' | 'circle' | 'line') => {
    const c = document.createElement('canvas');
    c.width = 240;
    c.height = 240;
    const x = c.getContext('2d')!;
    x.fillStyle = shapeColor;
    x.strokeStyle = shapeColor;
    if (kind === 'rect') {
      x.fillRect(20, 70, 200, 100);
    } else if (kind === 'circle') {
      x.beginPath();
      x.arc(120, 120, 85, 0, Math.PI * 2);
      x.fill();
    } else {
      x.lineWidth = 18;
      x.lineCap = 'round';
      x.beginPath();
      x.moveTo(25, 215);
      x.lineTo(215, 25);
      x.stroke();
    }
    const newSticker = {
      id: nextId('shape'),
      imageData: c.toDataURL('image/png'),
      x: (canvasRef.current?.width || 800) / 2 - 120,
      y: (canvasRef.current?.height || 600) / 2 - 120,
      width: 240,
      height: 240,
      rotation: 0,
      scale: 1,
      opacity: 1,
    };
    commitOverlays({ stickers: [...stickerRef.current, newSticker] });
    setSelectedStickerId(newSticker.id);
  };

  if (!currentPhotoProject) {
    return (
      <div
        className="flex-1 flex items-center justify-center"
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDropPhoto}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center p-8"
        >
          <Image className="w-16 h-16 mx-auto text-gray-300 dark:text-gray-600 mb-4" />
          <h2 className="text-2xl font-semibold text-gray-900 dark:text-gray-100 mb-2">
            {t('photoEditor.title')}
          </h2>
          <p className="text-gray-500 dark:text-gray-400 mb-6">
            Selecciona una foto del panel izquierdo o arrastra una aquí
          </p>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="btn-primary"
          >
            <Plus className="w-4 h-4 mr-2" />
            Abrir foto
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileSelect}
            className="hidden"
          />
        </motion.div>
      </div>
    );
  }

  return (
    <div
      className="flex h-full flex-1 flex-col overflow-hidden"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDropPhoto}
    >
      {/* Topbar: proyecto, historial, zoom, guardar/exportar */}
      <div className="flex h-12 flex-shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-3 dark:border-dark-border dark:bg-dark-card">
        <span className="min-w-0 truncate text-sm font-medium text-gray-800 dark:text-gray-100">
          {currentPhotoProject.name}
          <span className="ml-2 text-xs font-normal text-gray-400">
            {currentPhotoProject.width}×{currentPhotoProject.height}
          </span>
        </span>
        <div className="ml-2 flex items-center gap-1">
          <button onClick={undo} title="Deshacer (Ctrl+Z)" aria-label="Deshacer" className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-dark-hover">
            <Undo2 className="h-4 w-4" />
          </button>
          <button onClick={redo} title="Rehacer (Ctrl+Y)" aria-label="Rehacer" className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-dark-hover">
            <Redo2 className="h-4 w-4" />
          </button>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={() => setCanvasScale((s) => Math.max(0.05, s / 1.2))}
            title="Alejar"
            aria-label="Alejar"
            className="rounded-lg px-2 py-1.5 text-sm text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-dark-hover"
          >
            −
          </button>
          <span className="min-w-[3.5rem] text-center text-xs tabular-nums text-gray-500 dark:text-gray-400">{Math.round(canvasScale * 100)}%</span>
          <button
            onClick={() => setCanvasScale((s) => Math.min(4, s * 1.2))}
            title="Acercar"
            aria-label="Acercar"
            className="rounded-lg px-2 py-1.5 text-sm text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-dark-hover"
          >
            +
          </button>
          <button
            onClick={fitCanvasToWrapper}
            title="Ajustar a la pantalla"
            className="rounded-lg px-2 py-1.5 text-sm text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-dark-hover"
          >
            Ajustar
          </button>
          <button
            onClick={saveProject}
            title="Guardar proyecto (Ctrl+S)"
            className="ml-1 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-dark-hover"
          >
            <Save className="h-4 w-4" /> Guardar
          </button>
          <button
            onClick={exportImage}
            title="Exportar imagen (Ctrl+E)"
            className="btn-primary flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm"
          >
            <Download className="h-4 w-4" /> Exportar
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Rail de herramientas */}
        <div className="flex w-[68px] flex-shrink-0 flex-col items-stretch gap-1 overflow-y-auto border-r border-gray-200 bg-white p-1.5 dark:border-dark-border dark:bg-dark-card">
          {[
            { id: 'select', icon: Image, label: 'Seleccionar', shortcut: 'V' },
            { id: 'crop', icon: Crop, label: t('photoEditor.tools.crop'), shortcut: 'C' },
            { id: 'rotate', icon: RotateCcw, label: t('photoEditor.tools.rotate'), shortcut: 'R' },
            { id: 'filter', icon: Sliders, label: t('photoEditor.tools.filters'), shortcut: 'F' },
            { id: 'adjust', icon: Contrast, label: t('photoEditor.tools.adjust'), shortcut: 'A' },
            { id: 'text', icon: Type, label: t('photoEditor.tools.text'), shortcut: 'T' },
            { id: 'draw', icon: PenTool, label: t('photoEditor.tools.draw'), shortcut: 'B' },
            { id: 'sticker', icon: Sticker, label: t('photoEditor.tools.stickers'), shortcut: 'S' },
          ].map((tool) => (
            <button
              key={tool.id}
              onClick={() => selectTool(tool.id as typeof activeTool)}
              aria-label={tool.label}
              aria-pressed={activeTool === tool.id}
              title={`${tool.label} (${tool.shortcut})`}
              className={`flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-center transition-colors ${
                activeTool === tool.id
                  ? 'bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
                  : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-dark-hover'
              }`}
            >
              <tool.icon className="h-5 w-5" />
              <span className="text-[10px] leading-tight">{tool.label}</span>
            </button>
          ))}
        </div>

      {/* Canvas principal */}
      <div ref={canvasScrollRef} className="flex-1 flex overflow-auto bg-gray-200 dark:bg-gray-800 p-4">
        <div
          ref={wrapperRef}
          className="canvas-wrapper checkerboard-dark m-auto shrink-0"
          style={{
            width: canvasRef.current ? canvasRef.current.width * canvasScale : 'auto',
            height: canvasRef.current ? canvasRef.current.height * canvasScale : 'auto',
            transformOrigin: 'top left',
            cursor: spacePan ? 'grab' : undefined,
          }}
          onClick={handleCanvasClick}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          <canvas
            ref={canvasRef}
            className="canvas-container"
            style={{
              transform: `scale(${canvasScale})`,
              transformOrigin: 'top left',
            }}
            onContextMenu={(e) => e.preventDefault()}
          />
          
          {/* Overlay de recorte interactivo */}
          {isCropping && activeTool === 'crop' && (
            <CropOverlay
              cropRect={cropRect}
              canvasScale={canvasScale}
              bounds={{ width: canvasRef.current?.width || 0, height: canvasRef.current?.height || 0 }}
              onChange={setCropRect}
              showGrid={showGrid}
              aspectRatio={cropAspect === 'free' ? null :
                cropAspect === '1:1' ? 1 :
                cropAspect === '4:5' ? 4/5 :
                cropAspect === '3:2' ? 3/2 :
                cropAspect === '2:3' ? 2/3 :
                cropAspect === '16:9' ? 16/9 : 9/16}
            />
          )}
        </div>
      </div>
      {activeTool !== 'select' && (
        <aside className="w-72 flex-shrink-0 overflow-y-auto border-l border-gray-200 bg-white p-3 dark:border-dark-border dark:bg-dark-card">
          {/* Opciones de la herramienta activa */}
          <AnimatePresence mode="wait">
            {activeTool === 'crop' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="panel p-4 space-y-4"
              >
                <h4 className="font-medium text-gray-900 dark:text-gray-100">{t('photoEditor.crop.free')}</h4>
                <div className="space-y-2">
                  {['free', '1:1', '4:5', '3:2', '2:3', '16:9', '9:16'].map(aspect => (
                    <button
                      key={aspect}
                      onClick={() => handleCropAspectChange(aspect as any)}
                      className={`w-full px-3 py-2 rounded-lg text-left text-sm border transition-colors ${
                        cropAspect === aspect
                          ? 'bg-primary-100 dark:bg-primary-900/30 border-primary-300 text-primary-700 dark:text-primary-300'
                          : 'border-gray-200 dark:border-dark-border hover:bg-gray-100 dark:hover:bg-dark-hover'
                      }`}
                    >
                      {aspect === 'free' ? t('photoEditor.crop.free') :
                       aspect === '1:1' ? t('photoEditor.crop.square') :
                       aspect === '4:5' ? t('photoEditor.crop.portrait') :
                       aspect === '3:2' ? '3:2 (foto)' :
                       aspect === '2:3' ? '2:3 (vertical)' :
                       aspect === '16:9' ? t('photoEditor.crop.landscape') :
                       t('photoEditor.crop.story')}
                    </button>
                  ))}
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                  <input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} className="h-4 w-4 accent-primary-500" />
                  Rejilla de tercios
                </label>
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  onClick={applyCrop}
                  disabled={!isCropping}
                  className="w-full btn-primary"
                >
                  Aplicar recorte
                </motion.button>
                <button
                  onClick={cancelCrop}
                  disabled={!isCropping}
                  className="w-full btn-secondary"
                >
                  Cancelar recorte
                </button>
              </motion.div>
            )}

            {activeTool === 'rotate' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="panel p-4 space-y-3"
              >
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handleRotate('left')}
                    className="btn-secondary flex flex-col items-center gap-1 py-3"
                  >
                    <RotateCcw className="w-6 h-6" />
                    <span className="text-xs">{t('photoEditor.rotate.left')}</span>
                  </button>
                  <button
                    onClick={() => handleRotate('right')}
                    className="btn-secondary flex flex-col items-center gap-1 py-3"
                  >
                    <RotateCw className="w-6 h-6" />
                    <span className="text-xs">{t('photoEditor.rotate.right')}</span>
                  </button>
                  <button
                    onClick={() => handleFlip('horizontal')}
                    className="btn-secondary flex flex-col items-center gap-1 py-3"
                  >
                    <FlipHorizontal className="w-6 h-6" />
                    <span className="text-xs">{t('photoEditor.rotate.flipH')}</span>
                  </button>
                  <button
                    onClick={() => handleFlip('vertical')}
                    className="btn-secondary flex flex-col items-center gap-1 py-3"
                  >
                    <FlipVertical className="w-6 h-6" />
                    <span className="text-xs">{t('photoEditor.rotate.flipV')}</span>
                  </button>
                </div>
                <div>
                  <label className="label flex items-center justify-between">
                    <span>Rotación fina: {fineAngle}°</span>
                    <button
                      onClick={() => setFineAngle(0)}
                      disabled={fineAngle === 0}
                      className="text-xs text-primary-600 hover:underline disabled:no-underline disabled:opacity-40"
                    >
                      Restablecer
                    </button>
                  </label>
                  <input
                    type="range"
                    min={-45}
                    max={45}
                    step={0.5}
                    value={fineAngle}
                    onChange={(e) => setFineAngle(parseFloat(e.target.value))}
                    className="slider"
                  />
                  <p className="text-[11px] text-gray-400">Gira la vista; se fija al guardar en el historial (p. ej. al dibujar o recortar).</p>
                </div>
              </motion.div>
            )}

            {activeTool === 'filter' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="panel p-4 space-y-3"
              >
                <h4 className="font-medium text-gray-900 dark:text-gray-100">{t('photoEditor.filters.none')}</h4>
                <div>
                  <label className="label flex items-center justify-between">
                    <span>Intensidad: {filterIntensity}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={filterIntensity}
                    onChange={(e) => setFilterIntensity(parseInt(e.target.value))}
                    className="slider"
                  />
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {FILTERS.map(filter => (
                    <button
                      key={filter.id}
                      onClick={() => setActiveFilter(filter.id)}
                      className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all ${
                        activeFilter === filter.id
                          ? 'border-primary-500 ring-2 ring-primary-500'
                          : 'border-gray-200 dark:border-dark-border hover:border-gray-300 dark:hover:border-gray-600'
                      }`}
                    >
                      <canvas 
                        className="w-full h-full" 
                        width="60" height="60"
                        ref={(el) => {
                          if (el && imageRef.current) {
                            const ctx = el.getContext('2d')!;
                            ctx.filter = filter.css;
                            ctx.drawImage(imageRef.current, 0, 0, 60, 60);
                          }
                        }}
                      />
                      {activeFilter === filter.id && (
                        <div className="absolute inset-0 bg-primary-600/20 flex items-center justify-center">
                          <CheckCircle className="w-5 h-5 text-white" />
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {activeTool === 'adjust' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="panel p-4 space-y-4"
              >
                {([
                  {
                    title: 'Luz',
                    items: [
                      { key: 'exposure', label: 'Exposición', icon: Sun, min: -100, max: 100, step: 1 },
                      { key: 'brightness', label: t('photoEditor.adjust.brightness'), icon: Sun, min: 0, max: 200, step: 1 },
                      { key: 'contrast', label: t('photoEditor.adjust.contrast'), icon: Contrast, min: 0, max: 200, step: 1 },
                      { key: 'highlights', label: 'Altas luces', icon: Sun, min: -100, max: 100, step: 1 },
                      { key: 'shadows', label: 'Sombras', icon: Moon, min: -100, max: 100, step: 1 },
                      { key: 'fade', label: 'Desvanecido', icon: EyeOff, min: 0, max: 100, step: 1 },
                    ],
                  },
                  {
                    title: 'Color',
                    items: [
                      { key: 'saturation', label: t('photoEditor.adjust.saturation'), icon: Zap, min: 0, max: 300, step: 1 },
                      { key: 'vibrance', label: 'Vibración', icon: Zap, min: -100, max: 100, step: 1 },
                      { key: 'temperature', label: 'Temperatura', icon: Sun, min: -100, max: 100, step: 1 },
                      { key: 'tint', label: 'Tinte', icon: Zap, min: -100, max: 100, step: 1 },
                      { key: 'hue', label: t('photoEditor.adjust.hue'), icon: Zap, min: -180, max: 180, step: 1 },
                    ],
                  },
                  {
                    title: 'Detalle',
                    items: [
                      { key: 'sharpen', label: t('photoEditor.adjust.sharpen'), icon: Eye, min: 0, max: 100, step: 1 },
                      { key: 'clarity', label: 'Claridad', icon: Eye, min: -100, max: 100, step: 1 },
                      { key: 'blur', label: t('photoEditor.adjust.blur'), icon: EyeOff, min: 0, max: 20, step: 0.5 },
                      { key: 'grain', label: 'Grano', icon: EyeOff, min: 0, max: 100, step: 1 },
                      { key: 'vignette', label: t('photoEditor.adjust.vignette'), icon: Moon, min: 0, max: 100, step: 1 },
                    ],
                  },
                ] as const).map((group) => (
                  <div key={group.title} className="space-y-3">
                    <h5 className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">{group.title}</h5>
                    {group.items.map((adj) => (
                      <div
                        key={adj.key}
                        className="space-y-1"
                        title="Doble clic para restablecer este ajuste"
                        onDoubleClick={() =>
                          setAdjustments((prev) => ({ ...prev, [adj.key]: (DEFAULT_ADJUSTMENTS as Record<string, number>)[adj.key] }))
                        }
                      >
                        <label className="flex items-center justify-between text-sm">
                          <span className="flex items-center gap-1">
                            <adj.icon className="w-4 h-4" />
                            {adj.label}
                          </span>
                          <span className="font-mono text-xs text-gray-500 dark:text-gray-400">
                            {adjustments[adj.key]}{adj.key === 'hue' ? '°' : adj.key === 'blur' ? 'px' : '%'}
                          </span>
                        </label>
                        <input
                          type="range"
                          min={adj.min}
                          max={adj.max}
                          step={adj.step}
                          value={adjustments[adj.key]}
                          onChange={(e) => setAdjustments((prev) => ({ ...prev, [adj.key]: parseFloat(e.target.value) }))}
                          className="slider"
                        />
                      </div>
                    ))}
                  </div>
                ))}
                <div className="space-y-3 border-t border-gray-200 pt-3 dark:border-dark-border">
                  <h5 className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Color por canal (HSL)</h5>
                  {HSL_CHANNELS.map((ch) => (
                    <div key={ch.id} className="space-y-1">
                      <span className="text-sm text-gray-700 dark:text-gray-200">{ch.label}</span>
                      {([
                        ['h', 'Tono', -180, 180],
                        ['s', 'Sat.', -100, 100],
                        ['l', 'Lum.', -100, 100],
                      ] as const).map(([k, lbl, mn, mx]) => (
                        <div key={k} className="flex items-center gap-2">
                          <span className="w-12 text-[11px] text-gray-500 dark:text-gray-400">{lbl}</span>
                          <input
                            type="range"
                            min={mn}
                            max={mx}
                            step={1}
                            value={adjustments.hsl[ch.id][k]}
                            title="Doble clic para restablecer el canal"
                            onDoubleClick={() =>
                              setAdjustments((prev) => ({ ...prev, hsl: { ...prev.hsl, [ch.id]: { h: 0, s: 0, l: 0 } } }))
                            }
                            onChange={(e) =>
                              setAdjustments((prev) => ({
                                ...prev,
                                hsl: { ...prev.hsl, [ch.id]: { ...prev.hsl[ch.id], [k]: parseInt(e.target.value) } },
                              }))
                            }
                            className="slider flex-1"
                          />
                          <span className="w-9 text-right font-mono text-[11px] text-gray-500 dark:text-gray-400">{adjustments.hsl[ch.id][k]}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                  <button
                    onClick={() => setAdjustments((prev) => ({ ...prev, hsl: cloneDefaultAdjustments().hsl }))}
                    className="btn-secondary w-full text-sm"
                  >
                    Restablecer HSL
                  </button>
                </div>
              </motion.div>
            )}

            {activeTool === 'text' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="panel p-4 space-y-4"
              >
                <button
                  onClick={() => setIsAddingText(true)}
                  className="w-full btn-secondary justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  {t('photoEditor.text.add')}
                </button>

                {textElements.length > 0 && (
                  <div className="border-t border-gray-200 pt-3 dark:border-dark-border">
                    <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-2">Textos actuales</h4>
                    <div className="space-y-1">
                      {textElements.map(tx => (
                        <button
                          key={tx.id}
                          onClick={() => setSelectedTextId(tx.id)}
                          aria-pressed={tx.id === selectedTextId}
                          className={`flex w-full items-center rounded-lg border px-2.5 py-1.5 text-left text-sm ${tx.id === selectedTextId ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30' : 'border-gray-200 hover:bg-gray-100 dark:border-dark-border dark:hover:bg-dark-hover'}`}
                        >
                          <span className="min-w-0 truncate">{tx.text || '(sin texto)'}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedTextId && (
                  <div className="space-y-3 border-t border-gray-200 dark:border-dark-border pt-4">
                    <h4 className="font-medium text-gray-900 dark:text-gray-100">Editar texto</h4>
                    <div>
                      <label className="label">{t('photoEditor.text.placeholder')}</label>
                      <input
                        type="text"
                        value={textElements.find(t => t.id === selectedTextId)?.text || ''}
                        onChange={(e) => updateOverlaysLive({ textElements: textRef.current.map(t => t.id === selectedTextId ? { ...t, text: e.target.value } : t) })}
                        onBlur={() => commitOverlays({ textElements: textRef.current })}
                        className="input"
                        placeholder={t('photoEditor.text.placeholder')}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="label">{t('photoEditor.text.font')}</label>
                        <select
                          value={textElements.find(t => t.id === selectedTextId)?.fontFamily || FONTS[0]}
                          onChange={(e) => commitOverlays({ textElements: textRef.current.map(t => t.id === selectedTextId ? { ...t, fontFamily: e.target.value } : t) })}
                          className="input"
                        >
                          {FONTS.map(font => (
                            <option key={font} value={font} style={{ fontFamily: font }}>
                              {font.split(',')[0]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="label">{t('photoEditor.text.size')}</label>
                        <input
                          type="number"
                          value={textElements.find(t => t.id === selectedTextId)?.fontSize || 48}
                          onChange={(e) => updateOverlaysLive({ textElements: textRef.current.map(t => t.id === selectedTextId ? { ...t, fontSize: parseInt(e.target.value) || 48 } : t) })}
                          onBlur={() => commitOverlays({ textElements: textRef.current })}
                          min={8}
                          max={200}
                          className="input"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="label">{t('photoEditor.text.color')}</label>
                      <input
                        type="color"
                        value={textElements.find(t => t.id === selectedTextId)?.color || '#ffffff'}
                        onChange={(e) => updateOverlaysLive({ textElements: textRef.current.map(t => t.id === selectedTextId ? { ...t, color: e.target.value } : t) })}
                        onBlur={() => commitOverlays({ textElements: textRef.current })}
                        className="w-full h-10 rounded-lg border border-gray-300 dark:border-dark-border cursor-pointer"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {([
                        ['bold', 'Negrita'],
                        ['italic', 'Cursiva'],
                        ['underline', 'Subrayado'],
                        ['stroke', 'Borde'],
                        ['shadow', 'Sombra'],
                      ] as const).map(([field, lbl]) => (
                        <button
                          key={field}
                          onClick={() =>
                            commitOverlays({
                              textElements: textRef.current.map((tx) => (tx.id === selectedTextId ? { ...tx, [field]: !tx[field] } : tx)),
                            })
                          }
                          aria-pressed={!!textElements.find((tx) => tx.id === selectedTextId)?.[field]}
                          className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                            textElements.find((tx) => tx.id === selectedTextId)?.[field]
                              ? 'bg-primary-600 text-white'
                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-dark-hover dark:text-gray-300'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                    <div>
                      <label className="label flex items-center justify-between">
                        <span>Opacidad: {Math.round((textElements.find((tx) => tx.id === selectedTextId)?.opacity ?? 1) * 100)}%</span>
                      </label>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        step={1}
                        value={Math.round((textElements.find((tx) => tx.id === selectedTextId)?.opacity ?? 1) * 100)}
                        onChange={(e) =>
                          updateOverlaysLive({
                            textElements: textRef.current.map((tx) => (tx.id === selectedTextId ? { ...tx, opacity: parseInt(e.target.value) / 100 } : tx)),
                          })
                        }
                        onMouseUp={() => commitOverlays({ textElements: textRef.current })}
                        onBlur={() => commitOverlays({ textElements: textRef.current })}
                        className="slider"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {['left', 'center', 'right'].map(align => (
                        <button
                          key={align}
                          onClick={() => commitOverlays({ textElements: textRef.current.map(t => t.id === selectedTextId ? { ...t, align: align as any } : t) })}
                          className={`p-2 rounded ${textElements.find(t => t.id === selectedTextId)?.align === align ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-dark-hover'}`}
                        >
                          {align === 'left' && <span className="text-xs">◀</span>}
                          {align === 'center' && <span className="text-xs">◆</span>}
                          {align === 'right' && <span className="text-xs">▶</span>}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => deleteTextById(selectedTextId)}
                      className="w-full btn-danger text-sm"
                    >
                      Eliminar texto
                    </button>
                  </div>
                )}
              </motion.div>
            )}

            {activeTool === 'draw' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="panel p-4 space-y-4"
              >
                <div className="flex gap-2">
                  <button
                    onClick={() => setDrawMode('brush')}
                    className={`flex-1 btn ${drawMode === 'brush' ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    <PenTool className="w-4 h-4 mr-1" />
                    Pincel
                  </button>
                  <button
                    onClick={() => setDrawMode('eraser')}
                    className={`flex-1 btn ${drawMode === 'eraser' ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    <Eraser className="w-4 h-4 mr-1" />
                    Borrador
                  </button>
                </div>
                <div className="flex gap-2">
                  {([
                    ['pen', 'Pluma'],
                    ['marker', 'Marcador'],
                    ['neon', 'Neón'],
                  ] as const).map(([style, lbl]) => (
                    <button
                      key={style}
                      onClick={() => setBrushStyle(style)}
                      aria-pressed={brushStyle === style}
                      className={`flex-1 rounded-lg px-2 py-1.5 text-sm transition-colors ${
                        brushStyle === style ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-dark-hover dark:text-gray-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                
                <div className="space-y-3">
                  <div>
                    <label className="label flex items-center justify-between">
                      <span>Color</span>
                      <input
                        type="color"
                        value={drawColor}
                        onChange={(e) => setDrawColor(e.target.value)}
                        className="w-8 h-8 rounded border-0 p-0 cursor-pointer"
                      />
                    </label>
                  </div>
                  <div>
                    <label className="label flex items-center justify-between">
                      <span>Tamaño: {drawSize}px</span>
                    </label>
                    <input
                      type="range"
                      min={1}
                      max={50}
                      value={drawSize}
                      onChange={(e) => setDrawSize(parseInt(e.target.value))}
                      className="slider"
                    />
                  </div>
                  <div>
                    <label className="label flex items-center justify-between">
                      <span>Opacidad: {Math.round(drawOpacity * 100)}%</span>
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={drawOpacity}
                      onChange={(e) => setDrawOpacity(parseFloat(e.target.value))}
                      className="slider"
                    />
                  </div>
                </div>
              </motion.div>
            )}

            {activeTool === 'sticker' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="panel p-4 space-y-3"
              >
                <label className="cursor-pointer">
                  <input
                    ref={stickerInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleStickerFileSelect}
                    className="hidden"
                  />
                  <button
                    className="w-full btn-secondary justify-center gap-2"
                    onClick={(e) => {
                      e.preventDefault();
                      stickerInputRef.current?.click();
                    }}
                  >
                    <Plus className="w-4 h-4" />
                    Agregar sticker
                  </button>
                </label>

                <div className="border-t border-gray-200 pt-3 dark:border-dark-border">
                  <h4 className="mb-2 font-medium text-gray-900 dark:text-gray-100">Formas</h4>
                  <div className="mb-2 flex items-center gap-2">
                    <span className="text-sm text-gray-600 dark:text-gray-300">Color</span>
                    <input
                      type="color"
                      value={shapeColor}
                      onChange={(e) => setShapeColor(e.target.value)}
                      className="h-8 w-10 cursor-pointer rounded border-0 p-0"
                      aria-label="Color de la forma"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button onClick={() => addShape('rect')} className="btn-secondary min-w-0 px-1 text-xs">Rectángulo</button>
                    <button onClick={() => addShape('circle')} className="btn-secondary min-w-0 px-1 text-xs">Círculo</button>
                    <button onClick={() => addShape('line')} className="btn-secondary min-w-0 px-1 text-xs">Línea</button>
                  </div>
                </div>

                {selectedStickerId && (
                  <div className="space-y-2 border-t border-gray-200 pt-3 dark:border-dark-border">
                    <h4 className="font-medium text-gray-900 dark:text-gray-100">Sticker seleccionado</h4>
                    <div>
                      <label className="label flex items-center justify-between">
                        <span>Opacidad: {Math.round((stickers.find((s) => s.id === selectedStickerId)?.opacity ?? 1) * 100)}%</span>
                      </label>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        step={1}
                        value={Math.round((stickers.find((s) => s.id === selectedStickerId)?.opacity ?? 1) * 100)}
                        onChange={(e) =>
                          updateOverlaysLive({
                            stickers: stickerRef.current.map((s) => (s.id === selectedStickerId ? { ...s, opacity: parseInt(e.target.value) / 100 } : s)),
                          })
                        }
                        onMouseUp={() => commitOverlays({ stickers: stickerRef.current })}
                        onBlur={() => commitOverlays({ stickers: stickerRef.current })}
                        className="slider"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => commitOverlays({ stickers: stickerRef.current.map((s) => (s.id === selectedStickerId ? { ...s, flipH: !s.flipH } : s)) })}
                        className="btn-secondary flex-1 text-sm"
                      >
                        Voltear
                      </button>
                      <button
                        onClick={() => {
                          const src = stickerRef.current.find((s) => s.id === selectedStickerId);
                          if (!src) return;
                          const copy = { ...src, id: nextId('sticker'), x: src.x + 24, y: src.y + 24 };
                          commitOverlays({ stickers: [...stickerRef.current, copy] });
                          setSelectedStickerId(copy.id);
                        }}
                        className="btn-secondary flex-1 text-sm"
                      >
                        Duplicar
                      </button>
                    </div>
                    <button
                      onClick={() => deleteStickerById(selectedStickerId)}
                      className="w-full btn-danger text-sm"
                    >
                      Eliminar sticker
                    </button>
                  </div>
                )}

                {stickers.length > 0 && (
                  <div className="border-t border-gray-200 dark:border-dark-border pt-3">
                    <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-2">Stickers actuales</h4>
                    <div className="flex flex-wrap gap-2">
                      {stickers.map(sticker => (
                        <div key={sticker.id} className="relative h-16 w-16">
                          <button
                            onClick={() => setSelectedStickerId(sticker.id)}
                            aria-pressed={selectedStickerId === sticker.id}
                            className={`h-full w-full rounded-lg overflow-hidden border-2 ${
                              selectedStickerId === sticker.id
                                ? 'border-primary-500'
                                : 'border-gray-200 dark:border-dark-border'
                            }`}
                          >
                            <img src={sticker.imageData} alt="" className="w-full h-full object-cover" />
                          </button>
                          <button
                            aria-label="Eliminar sticker"
                            title="Eliminar sticker"
                            onClick={(e) => { e.stopPropagation(); deleteStickerById(sticker.id); }}
                            className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[11px] font-bold leading-none text-white shadow"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </aside>
      )}
      </div>
    </div>
  );
}

// Componente para el overlay de recorte interactivo
function CropOverlay({
  cropRect,
  canvasScale,
  bounds,
  onChange,
  aspectRatio,
  showGrid,
}: {
  cropRect: { x: number; y: number; width: number; height: number };
  canvasScale: number;
  bounds: { width: number; height: number };
  onChange: (rect: { x: number; y: number; width: number; height: number }) => void;
  aspectRatio: number | null;
  showGrid?: boolean;
}) {
  const [dragging, setDragging] = useState<{ type: 'move' | 'corner'; corner?: string; startX: number; startY: number; startRect: typeof cropRect } | null>(null);
  
  const handleMouseDown = (e: React.MouseEvent, type: 'move' | 'corner', corner?: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging({ type, corner, startX: e.clientX, startY: e.clientY, startRect: { ...cropRect } });
  };
  
  const MIN = 10;
  const clampNum = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging) return;

    const dx = (e.clientX - dragging.startX) / canvasScale;
    const dy = (e.clientY - dragging.startY) / canvasScale;
    const start = dragging.startRect;
    const BW = bounds.width || start.x + start.width;
    const BH = bounds.height || start.y + start.height;

    if (dragging.type === 'move') {
      onChange({
        x: clampNum(Math.round(start.x + dx), 0, Math.max(0, BW - start.width)),
        y: clampNum(Math.round(start.y + dy), 0, Math.max(0, BH - start.height)),
        width: start.width,
        height: start.height,
      });
      return;
    }

    // Esquinas: la esquina opuesta queda fija de ancla; la arrastrada se engancha
    // a los límites de la imagen y al tamaño mínimo, y la proporción se mantiene
    // desde el ancla (sin saltos).
    const corner = dragging.corner || 'br';
    const anchor = {
      tl: { x: start.x + start.width, y: start.y + start.height, sx: -1, sy: -1, cx: start.x, cy: start.y },
      tr: { x: start.x, y: start.y + start.height, sx: 1, sy: -1, cx: start.x + start.width, cy: start.y },
      bl: { x: start.x + start.width, y: start.y, sx: -1, sy: 1, cx: start.x, cy: start.y + start.height },
      br: { x: start.x, y: start.y, sx: 1, sy: 1, cx: start.x + start.width, cy: start.y + start.height },
    }[corner] || { x: start.x, y: start.y, sx: 1, sy: 1, cx: start.x + start.width, cy: start.y + start.height };

    let px = clampNum(anchor.cx + dx, 0, BW);
    let py = clampNum(anchor.cy + dy, 0, BH);
    px = anchor.sx > 0 ? Math.max(px, anchor.x + MIN) : Math.min(px, anchor.x - MIN);
    py = anchor.sy > 0 ? Math.max(py, anchor.y + MIN) : Math.min(py, anchor.y - MIN);
    px = clampNum(px, 0, BW);
    py = clampNum(py, 0, BH);

    if (aspectRatio) {
      let w = Math.abs(px - anchor.x);
      let h = w / aspectRatio;
      const maxW = anchor.sx > 0 ? BW - anchor.x : anchor.x;
      const maxH = anchor.sy > 0 ? BH - anchor.y : anchor.y;
      if (h > maxH) { h = maxH; w = h * aspectRatio; }
      if (w > maxW) { w = maxW; h = w / aspectRatio; }
      px = anchor.x + anchor.sx * w;
      py = anchor.y + anchor.sy * h;
    }

    onChange({
      x: Math.round(Math.min(anchor.x, px)),
      y: Math.round(Math.min(anchor.y, py)),
      width: Math.max(MIN, Math.round(Math.abs(px - anchor.x))),
      height: Math.max(MIN, Math.round(Math.abs(py - anchor.y))),
    });
  };
  
  const handleMouseUp = () => {
    setDragging(null);
  };
  
  useEffect(() => {
    if (dragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [dragging]);
  
  const s = canvasScale;
  const corners = [
    { name: 'tl', x: 0, y: 0, cursor: 'nwse-resize' },
    { name: 'tr', x: cropRect.width, y: 0, cursor: 'nesw-resize' },
    { name: 'bl', x: 0, y: cropRect.height, cursor: 'nesw-resize' },
    { name: 'br', x: cropRect.width, y: cropRect.height, cursor: 'nwse-resize' },
  ];

  return (
    <div className="pointer-events-none absolute inset-0">
      {/* Zonas oscurecidas fuera del recorte (4 franjas, hueco limpio) */}
      <div className="absolute left-0 right-0 top-0 bg-black/50" style={{ height: cropRect.y * s }} />
      <div className="absolute bottom-0 left-0 right-0 bg-black/50" style={{ height: `calc(100% - ${(cropRect.y + cropRect.height) * s}px)` }} />
      <div className="absolute left-0 bg-black/50" style={{ top: cropRect.y * s, width: cropRect.x * s, height: cropRect.height * s }} />
      <div className="absolute right-0 bg-black/50" style={{ top: cropRect.y * s, width: `calc(100% - ${(cropRect.x + cropRect.width) * s}px)`, height: cropRect.height * s }} />

      {/* Caja de recorte (coordenadas de imagen multiplicadas por el zoom) */}
      <div
        className="pointer-events-auto absolute border-2 border-primary-500"
        style={{
          left: cropRect.x * s,
          top: cropRect.y * s,
          width: cropRect.width * s,
          height: cropRect.height * s,
        }}
        onMouseDown={(e) => handleMouseDown(e, 'move')}
      >
        {showGrid && (
          <>
            <div className="absolute bottom-0 top-0 w-px bg-white/70" style={{ left: '33.333%' }} />
            <div className="absolute bottom-0 top-0 w-px bg-white/70" style={{ left: '66.666%' }} />
            <div className="absolute left-0 right-0 h-px bg-white/70" style={{ top: '33.333%' }} />
            <div className="absolute left-0 right-0 h-px bg-white/70" style={{ top: '66.666%' }} />
          </>
        )}
        {corners.map(corner => (
          <div
            key={corner.name}
            className="pointer-events-auto absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-sm border-2 border-white bg-primary-500"
            style={{
              left: corner.x * s,
              top: corner.y * s,
              cursor: corner.cursor,
            }}
            onMouseDown={(e) => handleMouseDown(e, 'corner', corner.name)}
          />
        ))}
      </div>
    </div>
  );
}
