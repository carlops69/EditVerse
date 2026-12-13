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
    addPhotoHistory,
    activeView,
  } = useAppStore();
  const { showToast, hideToast } = useToast();
  const { showLoader, hideLoader, updateProgress } = useLoader();
  const electronAPI = useElectron();

  // Estado del editor
  const [activeTool, setActiveTool] = useState<'select' | 'crop' | 'rotate' | 'filter' | 'adjust' | 'text' | 'draw' | 'sticker'>('select');
  const [canvasScale, setCanvasScale] = useState(1);
  const [canvasOffset, setCanvasOffset] = useState({ x: 0, y: 0 });
  const [history, setHistory] = useState<{imageData: string, width: number, height: number, drawPaths?: DrawPath[]}[]>([]);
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
  const [textElements, setTextElements] = useState<Array<{
    id: string;
    text: string;
    x: number;
    y: number;
    fontSize: number;
    fontFamily: string;
    color: string;
    align: 'left' | 'center' | 'right';
    rotation: number;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    stroke?: boolean;
    shadow?: boolean;
    opacity?: number;
  }>>([]);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [isAddingText, setIsAddingText] = useState(false);
  
  // Dibujo
  type DrawPath = { id: string; points: {x: number, y: number}[]; color: string; size: number; opacity: number; style?: 'pen' | 'marker' | 'neon' };
  const [drawPaths, setDrawPaths] = useState<DrawPath[]>([]);
  const drawPathsRef = useRef<DrawPath[]>([]);
  useEffect(() => { drawPathsRef.current = drawPaths; }, [drawPaths]);
  const [drawColor, setDrawColor] = useState('#000000');
  const [drawSize, setDrawSize] = useState(5);
  const [drawOpacity, setDrawOpacity] = useState(1);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPath, setCurrentPath] = useState<{x: number, y: number}[]>([]);
  const [drawMode, setDrawMode] = useState<'brush' | 'eraser'>('brush');
  const [brushStyle, setBrushStyle] = useState<'pen' | 'marker' | 'neon'>('pen');
  const [shapeColor, setShapeColor] = useState('#0ea5e9');
  
  // Stickers
  const [stickers, setStickers] = useState<Array<{
    id: string;
    imageData: string;
    x: number;
    y: number;
    width: number;
    height: number;
    rotation: number;
    scale: number;
    opacity?: number;
    flipH?: boolean;
  }>>([]);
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
        setHistory([{ imageData: currentImage, width: img.width, height: img.height, drawPaths: [] }]);
        setHistoryIndex(0);
        setCropRect({ x: 0, y: 0, width: img.width, height: img.height });
        setIsCropping(false);
        setActiveFilter('none');
        setAdjustments(cloneDefaultAdjustments());
        setFineAngle(0);
        setFilterIntensity(100);
        setTextElements([]);
        setDrawPaths([]);
        setStickers([]);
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

  // Ajustar canvas al wrapper
  const fitCanvasToWrapper = useCallback(() => {
    if (!canvasRef.current || !wrapperRef.current) return;
    
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    const wrapperRect = wrapper.getBoundingClientRect();
    
    const scaleX = (wrapperRect.width - 40) / canvas.width;
    const scaleY = (wrapperRect.height - 40) / canvas.height;
    const scale = Math.min(scaleX, scaleY, 1);
    
    setCanvasScale(scale);
    setCanvasOffset({
      x: (wrapperRect.width - canvas.width * scale) / 2,
      y: (wrapperRect.height - canvas.height * scale) / 2,
    });
  }, []);

  // Redibujar canvas con todos los efectos
  const redrawCanvas = useCallback(() => {
    if (!canvasRef.current || !imageRef.current) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d')!;
    const img = imageRef.current;
    
    // Rotación fina: se aplica solo al dibujar; la imagen base no se toca
    // hasta que una operación hornea el canvas (rotar 90°, recortar, undo...)
    const fineRad = (fineAngle * Math.PI) / 180;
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

    // Dibujar paths de dibujo
    drawPaths.forEach(path => {
      if (path.points.length < 2) return;
      if (path.color === 'rgba(0,0,0,0)') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = '#000';
      } else {
        ctx.strokeStyle = path.color;
      }
      ctx.globalAlpha = path.opacity;
      ctx.lineWidth = path.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.filter = 'none';
      if (path.color !== 'rgba(0,0,0,0)') {
        if (path.style === 'marker') { ctx.lineWidth = path.size * 2.4; ctx.globalAlpha = path.opacity * 0.55; }
        else if (path.style === 'neon') { ctx.lineWidth = path.size * 0.7; ctx.shadowColor = path.color; ctx.shadowBlur = path.size * 2.2; }
      }
      ctx.beginPath();
      ctx.moveTo(path.points[0].x, path.points[0].y);
      for (let i = 1; i < path.points.length; i++) {
        ctx.lineTo(path.points[i].x, path.points[i].y);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      ctx.globalCompositeOperation = 'source-over';
    });
    
    // Dibujar path actual
    if (currentPath.length >= 2) {
      if (drawMode === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = '#000';
      } else {
        ctx.strokeStyle = drawColor;
      }
      ctx.globalAlpha = drawOpacity;
      ctx.lineWidth = drawSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.filter = 'none';
      if (drawMode === 'brush') {
        if (brushStyle === 'marker') { ctx.lineWidth = drawSize * 2.4; ctx.globalAlpha = drawOpacity * 0.55; }
        else if (brushStyle === 'neon') { ctx.lineWidth = drawSize * 0.7; ctx.shadowColor = drawColor; ctx.shadowBlur = drawSize * 2.2; }
      }
      ctx.beginPath();
      ctx.moveTo(currentPath[0].x, currentPath[0].y);
      for (let i = 1; i < currentPath.length; i++) {
        ctx.lineTo(currentPath[i].x, currentPath[i].y);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.shadowBlur = 0;
    }

    // Dibujar stickers (imágenes cacheadas: decodificar una vez por sticker)
    stickers.forEach(sticker => {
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
    textElements.forEach(textEl => {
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
      
      // Resaltado si seleccionado
      if (textEl.id === selectedTextId) {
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
    
    // (El marco de recorte es solo UI DOM: CropOverlay. No se dibuja en el canvas para que nunca se hornee en exports/historial.)

  }, [activeFilter, filterIntensity, adjustments, drawPaths, currentPath, drawMode, drawColor, drawSize, drawOpacity, brushStyle, stickers, textElements, selectedTextId, isCropping, cropRect, canvasScale, fineAngle, showGrid]);

  // Guardar en historial
  const saveToHistory = useCallback(() => {
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL('image/png');
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push({ imageData: dataUrl, width: canvasRef.current.width, height: canvasRef.current.height, drawPaths: drawPathsRef.current });
    if (newHistory.length > 20) newHistory.shift();
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
    window.dispatchEvent(new CustomEvent('editverse:dirty', { detail: true }));
    
    // También actualizar el store
    if (currentPhotoProject) {
      addPhotoHistory(currentPhotoProject.id, { imageData: dataUrl, width: canvasRef.current.width, height: canvasRef.current.height });
    }
  }, [history, historyIndex, currentPhotoProject, addPhotoHistory]);

  // Deshacer/Rehacer
  const undo = useCallback(() => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      const state = history[newIndex];
      const img = document.createElement('img');
      img.onload = () => {
        if (canvasRef.current) {
          const ctx = canvasRef.current.getContext('2d')!;
          canvasRef.current.width = state.width;
          canvasRef.current.height = state.height;
          ctx.drawImage(img, 0, 0);
          imageRef.current = img;
          setFineAngle(0);
          if (state.drawPaths) {
            drawPathsRef.current = state.drawPaths;
            setDrawPaths(state.drawPaths);
          }
          redrawCanvas();
        }
      };
      img.src = state.imageData;
    }
  }, [history, historyIndex, redrawCanvas]);

  const redo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1;
      setHistoryIndex(newIndex);
      const state = history[newIndex];
      const img = document.createElement('img');
      img.onload = () => {
        if (canvasRef.current) {
          const ctx = canvasRef.current.getContext('2d')!;
          canvasRef.current.width = state.width;
          canvasRef.current.height = state.height;
          ctx.drawImage(img, 0, 0);
          imageRef.current = img;
          setFineAngle(0);
          if (state.drawPaths) {
            drawPathsRef.current = state.drawPaths;
            setDrawPaths(state.drawPaths);
          }
          redrawCanvas();
        }
      };
      img.src = state.imageData;
    }
  }, [history, historyIndex, redrawCanvas]);

  // Event listeners globales
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField = !!target?.closest?.('input, textarea, select');
      const code = eventCode(e);
      if ((e.ctrlKey || e.metaKey) && code === 'KeyO') { e.preventDefault(); fileInputRef.current?.click(); }
      if ((e.ctrlKey || e.metaKey) && code === 'KeyS') { e.preventDefault(); saveProject(); }
      if ((e.ctrlKey || e.metaKey) && code === 'KeyE') { e.preventDefault(); exportImage(); }
      if (!inField && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const sc = useAppStore.getState().settings.shortcuts;
        const bound = (id: string) => getBoundCode(sc, id);
        if (code === bound('photo.tool.select')) setActiveTool('select');
        else if (code === bound('photo.tool.crop')) setActiveTool('crop');
        else if (code === bound('photo.tool.rotate')) setActiveTool('rotate');
        else if (code === bound('photo.tool.filter')) setActiveTool('filter');
        else if (code === bound('photo.tool.adjust')) setActiveTool('adjust');
        else if (code === bound('photo.tool.text')) setActiveTool('text');
        else if (code === bound('photo.tool.draw')) setActiveTool('draw');
        else if (code === bound('photo.tool.sticker')) setActiveTool('sticker');
        else if (code === bound('photo.brush.smaller')) setDrawSize((s) => Math.max(1, s - 2));
        else if (code === bound('photo.brush.bigger')) setDrawSize((s) => Math.min(50, s + 2));
        else if (code === 'Space' && !e.repeat && !target?.closest?.('button')) { e.preventDefault(); setSpacePan(true); }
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
        if (selectedTextId) {
          setTextElements(prev => prev.filter(t => t.id !== selectedTextId));
          setSelectedTextId(null);
        }
        if (selectedStickerId) {
          setStickers(prev => prev.filter(s => s.id !== selectedStickerId));
          setSelectedStickerId(null);
        }
      }
    };
    
    const handleKeyUp = (e: KeyboardEvent) => {
      if (eventCode(e) === 'Space') setSpacePan(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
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
      window.removeEventListener('resize', fitCanvasToWrapper);
      window.removeEventListener('photo:new-project', handleNewProject as EventListener);
      window.removeEventListener('photo:open-project', handleOpenProject as EventListener);
      window.removeEventListener('photo:save', handleSave as EventListener);
      window.removeEventListener('photo:export', handleExport as EventListener);
      window.removeEventListener('photo:undo', handleUndo as EventListener);
      window.removeEventListener('photo:redo', handleRedo as EventListener);
    };
  }, [undo, redo, fitCanvasToWrapper, selectedTextId, selectedStickerId, redrawCanvas]);

  // Redibujar cuando cambian las propiedades (throttle a un frame por rAF:
  // arrastrar un slider dispara muchos cambios en el mismo frame)
  useEffect(() => {
    const id = requestAnimationFrame(() => redrawCanvas());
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
      lastLoadedPidRef.current = pid;
      savedStateRef.current = photoStateHash();
      return;
    }
    window.dispatchEvent(new CustomEvent('editverse:dirty', { detail: photoStateHash() !== savedStateRef.current }));
  }, [adjustments, activeFilter, filterIntensity, textElements, drawPaths, stickers, fineAngle, historyIndex, currentPhotoProject?.id]);

  // Zoom con Ctrl+rueda sobre el lienzo (Photoshop)
  useEffect(() => {
    const el = canvasScrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setCanvasScale((s) => Math.max(0.05, Math.min(4, s * (e.deltaY < 0 ? 1.1 : 0.9))));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [currentPhotoProject]);

  // Handlers de herramientas
  const handleRotate = (direction: 'left' | 'right') => {
    if (!canvasRef.current || !imageRef.current) return;
    setFineAngle(0); // el canvas ya incluye la rotación fina: no reaplicarla

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d')!;
    // Hornear el canvas actual completo (ajustes, textos, dibujo, stickers),
    // no solo la imagen base
    const src = document.createElement('canvas');
    src.width = canvas.width;
    src.height = canvas.height;
    src.getContext('2d')!.drawImage(canvas, 0, 0);

    const newWidth = canvas.height;
    const newHeight = canvas.width;

    canvas.width = newWidth;
    canvas.height = newHeight;

    ctx.translate(newWidth / 2, newHeight / 2);
    ctx.rotate(direction === 'left' ? -Math.PI / 2 : Math.PI / 2);
    ctx.drawImage(src, -src.height / 2, -src.width / 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    imageRef.current = canvas;
    // Sin fitCanvasToWrapper: el zoom se mantiene donde el usuario lo tenga
    saveToHistory();
  };

  const handleFlip = (direction: 'horizontal' | 'vertical') => {
    if (!canvasRef.current || !imageRef.current) return;
    setFineAngle(0); // el canvas ya incluye la rotación fina: no reaplicarla

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d')!;
    // Hornear el canvas actual completo, no solo la imagen base
    const src = document.createElement('canvas');
    src.width = canvas.width;
    src.height = canvas.height;
    src.getContext('2d')!.drawImage(canvas, 0, 0);

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (direction === 'horizontal') {
      ctx.scale(-1, 1);
      ctx.drawImage(src, -canvas.width, 0);
    } else {
      ctx.scale(1, -1);
      ctx.drawImage(src, 0, -canvas.height);
    }
    ctx.restore();

    imageRef.current = canvas;
    // Sin reajustar el zoom (saveToHistory no lo toca; fitCanvasToWrapper sí)
    saveToHistory();
  };

  const applyCrop = () => {
    if (!canvasRef.current || !isCropping) return;
    setFineAngle(0); // el recorte hornea el canvas tal cual: no reaplicar rotación
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d')!;
    
    const croppedCanvas = document.createElement('canvas');
    croppedCanvas.width = cropRect.width;
    croppedCanvas.height = cropRect.height;
    const croppedCtx = croppedCanvas.getContext('2d')!;
    
    croppedCtx.drawImage(
      canvas,
      cropRect.x, cropRect.y, cropRect.width, cropRect.height,
      0, 0, cropRect.width, cropRect.height
    );
    
    canvas.width = cropRect.width;
    canvas.height = cropRect.height;
    ctx.drawImage(croppedCanvas, 0, 0);
    
    imageRef.current = canvas;
    setIsCropping(false);
    fitCanvasToWrapper();
    saveToHistory();
  };

  const handleCropAspectChange = (aspect: typeof cropAspect) => {
    setCropAspect(aspect);
    if (!canvasRef.current || !imageRef.current) return;
    
    const img = imageRef.current;
    let newRect = { ...cropRect };
    
    switch (aspect) {
      case '1:1':
        const size = Math.min(img.width, img.height);
        newRect = {
          x: (img.width - size) / 2,
          y: (img.height - size) / 2,
          width: size,
          height: size,
        };
        break;
      case '4:5':
        const h45 = img.height;
        const w45 = h45 * 4 / 5;
        if (w45 <= img.width) {
          newRect = { x: (img.width - w45) / 2, y: 0, width: w45, height: h45 };
        } else {
          const newW = img.width;
          const newH = newW * 5 / 4;
          newRect = { x: 0, y: (img.height - newH) / 2, width: newW, height: newH };
        }
        break;
      case '3:2': {
        const h32 = img.height;
        const w32 = (h32 * 3) / 2;
        if (w32 <= img.width) {
          newRect = { x: (img.width - w32) / 2, y: 0, width: w32, height: h32 };
        } else {
          const newW = img.width;
          const newH = (newW * 2) / 3;
          newRect = { x: 0, y: (img.height - newH) / 2, width: newW, height: newH };
        }
        break;
      }
      case '2:3': {
        const w23 = img.width;
        const h23 = (w23 * 3) / 2;
        if (h23 <= img.height) {
          newRect = { x: 0, y: (img.height - h23) / 2, width: w23, height: h23 };
        } else {
          const newH = img.height;
          const newW = (newH * 2) / 3;
          newRect = { x: (img.width - newW) / 2, y: 0, width: newW, height: newH };
        }
        break;
      }
      case '16:9':
        const w169 = img.width;
        const h169 = w169 * 9 / 16;
        if (h169 <= img.height) {
          newRect = { x: 0, y: (img.height - h169) / 2, width: w169, height: h169 };
        } else {
          const newH = img.height;
          const newW = newH * 16 / 9;
          newRect = { x: (img.width - newW) / 2, y: 0, width: newW, height: newH };
        }
        break;
      case '9:16':
        const h916 = img.height;
        const w916 = h916 * 9 / 16;
        if (w916 <= img.width) {
          newRect = { x: (img.width - w916) / 2, y: 0, width: w916, height: h916 };
        } else {
          const newW = img.width;
          const newH = newW * 16 / 9;
          newRect = { x: 0, y: (img.height - newH) / 2, width: newW, height: newH };
        }
        break;
      case 'free':
      default:
        newRect = { x: 0, y: 0, width: img.width, height: img.height };
    }
    
    setCropRect(newRect);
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
      const dataUrl = canvasRef.current.toDataURL('image/png');
      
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
      const dataUrl = canvasRef.current.toDataURL('image/png');
      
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
          
          const exportCanvas = document.createElement('canvas');
          exportCanvas.width = canvasRef.current.width;
          exportCanvas.height = canvasRef.current.height;
          const exportCtx = exportCanvas.getContext('2d')!;
          exportCtx.drawImage(canvasRef.current, 0, 0);
          
          const exportDataUrl = exportCanvas.toDataURL(mimeType, 0.95);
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
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return { x: 0, y: 0 };
    
    const rect = wrapper.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    
    return {
      x: (clientX - rect.left - canvasOffset.x) / canvasScale,
      y: (clientY - rect.top - canvasOffset.y) / canvasScale,
    };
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
    if (activeTool !== 'draw') return;
    const coords = getCanvasCoords(e);
    setCurrentPath([coords]);
    setIsDrawing(true);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDrawing || activeTool !== 'draw') return;
    const coords = getCanvasCoords(e);
    setCurrentPath(prev => [...prev, coords]);
  };

  const handlePointerUp = () => {
    if (!isDrawing || activeTool !== 'draw') return;
    if (currentPath.length >= 2) {
      const newPath: DrawPath = drawMode === 'eraser'
        ? { id: `path-${Date.now()}`, points: currentPath, color: 'rgba(0,0,0,0)', size: drawSize, opacity: 1 }
        : { id: `path-${Date.now()}`, points: currentPath, color: drawColor, style: brushStyle, size: drawSize, opacity: drawOpacity };
      drawPathsRef.current = [...drawPathsRef.current, newPath];
      setDrawPaths(drawPathsRef.current);
      saveToHistory();
    }
    setCurrentPath([]);
    setIsDrawing(false);
  };

  // Handlers de texto
  const handleCanvasClick = (e: React.MouseEvent) => {
    if (isAddingText) {
      const coords = getCanvasCoords(e);
      const newText = {
        id: `text-${Date.now()}`,
        text: 'Texto',
        x: coords.x,
        y: coords.y,
        fontSize: 48,
        fontFamily: FONTS[0],
        color: '#ffffff',
        align: 'center' as const,
        rotation: 0,
      };
      setTextElements(prev => [...prev, newText]);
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
    const base64 = await fileToBase64(file);
    const img = await loadImage(base64);
    
    const newSticker = {
      id: `sticker-${Date.now()}`,
      imageData: base64,
      x: canvasRef.current?.width / 2 || 400,
      y: canvasRef.current?.height / 2 || 300,
      width: img.width,
      height: img.height,
      rotation: 0,
      scale: 1,
    };
    
    setStickers(prev => [...prev, newSticker]);
    setSelectedStickerId(newSticker.id);
    saveToHistory();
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
      id: `shape-${Date.now()}`,
      imageData: c.toDataURL('image/png'),
      x: (canvasRef.current?.width || 800) / 2 - 120,
      y: (canvasRef.current?.height || 600) / 2 - 120,
      width: 240,
      height: 240,
      rotation: 0,
      scale: 1,
      opacity: 1,
    };
    setStickers((prev) => [...prev, newSticker]);
    setSelectedStickerId(newSticker.id);
    requestAnimationFrame(() => saveToHistory());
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
              onClick={() => setActiveTool(tool.id as any)}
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
      <div ref={canvasScrollRef} className="flex-1 flex items-center justify-center overflow-auto bg-gray-200 dark:bg-gray-800 p-4">
        <div 
          ref={wrapperRef} 
          className="canvas-wrapper checkerboard-dark"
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
                {isCropping && (
                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    onClick={applyCrop}
                    className="w-full btn-primary"
                  >
                    Aplicar recorte
                  </motion.button>
                )}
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
                
                {selectedTextId && (
                  <div className="space-y-3 border-t border-gray-200 dark:border-dark-border pt-4">
                    <h4 className="font-medium text-gray-900 dark:text-gray-100">Editar texto</h4>
                    <div>
                      <label className="label">{t('photoEditor.text.placeholder')}</label>
                      <input
                        type="text"
                        value={textElements.find(t => t.id === selectedTextId)?.text || ''}
                        onChange={(e) => setTextElements(prev => prev.map(t => t.id === selectedTextId ? { ...t, text: e.target.value } : t))}
                        className="input"
                        placeholder={t('photoEditor.text.placeholder')}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="label">{t('photoEditor.text.font')}</label>
                        <select
                          value={textElements.find(t => t.id === selectedTextId)?.fontFamily || FONTS[0]}
                          onChange={(e) => setTextElements(prev => prev.map(t => t.id === selectedTextId ? { ...t, fontFamily: e.target.value } : t))}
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
                          onChange={(e) => setTextElements(prev => prev.map(t => t.id === selectedTextId ? { ...t, fontSize: parseInt(e.target.value) } : t))}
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
                        onChange={(e) => setTextElements(prev => prev.map(t => t.id === selectedTextId ? { ...t, color: e.target.value } : t))}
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
                            setTextElements((prev) =>
                              prev.map((tx) => (tx.id === selectedTextId ? { ...tx, [field]: !tx[field] } : tx))
                            )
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
                          setTextElements((prev) =>
                            prev.map((tx) => (tx.id === selectedTextId ? { ...tx, opacity: parseInt(e.target.value) / 100 } : tx))
                          )
                        }
                        className="slider"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {['left', 'center', 'right'].map(align => (
                        <button
                          key={align}
                          onClick={() => setTextElements(prev => prev.map(t => t.id === selectedTextId ? { ...t, align: align as any } : t))}
                          className={`p-2 rounded ${textElements.find(t => t.id === selectedTextId)?.align === align ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-dark-hover'}`}
                        >
                          {align === 'left' && <span className="text-xs">◀</span>}
                          {align === 'center' && <span className="text-xs">◆</span>}
                          {align === 'right' && <span className="text-xs">▶</span>}
                        </button>
                      ))}
                    </div>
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
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={shapeColor}
                      onChange={(e) => setShapeColor(e.target.value)}
                      className="h-8 w-10 cursor-pointer rounded border-0 p-0"
                      aria-label="Color de la forma"
                    />
                    <button onClick={() => addShape('rect')} className="btn-secondary flex-1 text-sm">Rectángulo</button>
                    <button onClick={() => addShape('circle')} className="btn-secondary flex-1 text-sm">Círculo</button>
                    <button onClick={() => addShape('line')} className="btn-secondary flex-1 text-sm">Línea</button>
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
                          setStickers((prev) =>
                            prev.map((s) => (s.id === selectedStickerId ? { ...s, opacity: parseInt(e.target.value) / 100 } : s))
                          )
                        }
                        className="slider"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setStickers((prev) => prev.map((s) => (s.id === selectedStickerId ? { ...s, flipH: !s.flipH } : s)))}
                        className="btn-secondary flex-1 text-sm"
                      >
                        Voltear
                      </button>
                      <button
                        onClick={() => {
                          const src = stickers.find((s) => s.id === selectedStickerId);
                          if (!src) return;
                          const copy = { ...src, id: `sticker-${Date.now()}`, x: src.x + 24, y: src.y + 24 };
                          setStickers((prev) => [...prev, copy]);
                          setSelectedStickerId(copy.id);
                          requestAnimationFrame(() => saveToHistory());
                        }}
                        className="btn-secondary flex-1 text-sm"
                      >
                        Duplicar
                      </button>
                    </div>
                  </div>
                )}

                {stickers.length > 0 && (
                  <div className="border-t border-gray-200 dark:border-dark-border pt-3">
                    <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-2">Stickers actuales</h4>
                    <div className="flex flex-wrap gap-2">
                      {stickers.map(sticker => (
                        <button
                          key={sticker.id}
                          onClick={() => setSelectedStickerId(sticker.id)}
                          className={`w-16 h-16 rounded-lg overflow-hidden relative border-2 ${
                            selectedStickerId === sticker.id
                              ? 'border-primary-500'
                              : 'border-gray-200 dark:border-dark-border'
                          }`}
                        >
                          <img src={sticker.imageData} alt="" className="w-full h-full object-cover" />
                        </button>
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
  onChange, 
  aspectRatio,
  showGrid,
}: { 
  cropRect: { x: number; y: number; width: number; height: number };
  canvasScale: number;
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
  
  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging) return;
    
    const dx = (e.clientX - dragging.startX) / canvasScale;
    const dy = (e.clientY - dragging.startY) / canvasScale;
    
    let newRect = { ...dragging.startRect };
    
    if (dragging.type === 'move') {
      newRect.x = Math.max(0, dragging.startRect.x + dx);
      newRect.y = Math.max(0, dragging.startRect.y + dy);
    } else if (dragging.type === 'corner') {
      const corner = dragging.corner;
      if (corner === 'tl') {
        newRect.x = Math.max(0, dragging.startRect.x + dx);
        newRect.width = Math.max(10, dragging.startRect.width - dx);
        newRect.y = Math.max(0, dragging.startRect.y + dy);
        newRect.height = Math.max(10, dragging.startRect.height - dy);
      } else if (corner === 'tr') {
        newRect.width = Math.max(10, dragging.startRect.width + dx);
        newRect.y = Math.max(0, dragging.startRect.y + dy);
        newRect.height = Math.max(10, dragging.startRect.height - dy);
      } else if (corner === 'bl') {
        newRect.x = Math.max(0, dragging.startRect.x + dx);
        newRect.width = Math.max(10, dragging.startRect.width - dx);
        newRect.height = Math.max(10, dragging.startRect.height + dy);
      } else if (corner === 'br') {
        newRect.width = Math.max(10, dragging.startRect.width + dx);
        newRect.height = Math.max(10, dragging.startRect.height + dy);
      }
      
      // Mantener aspect ratio si está definido
      if (aspectRatio) {
        if (['tl', 'bl'].includes(corner || '')) {
          newRect.height = newRect.width / aspectRatio;
        } else {
          newRect.width = newRect.height * aspectRatio;
        }
      }
    }
    
    onChange(newRect);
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
