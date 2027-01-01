import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useAppStore, useElectron } from '../store';
import {
  createAudioClipFromFile,
  createVideoClipFromFile,
  createVideoProject,
  dataUrlFromBase64,
  mimeFromExtension,
} from '../lib/mediaImport';
import { getBoundCode, eventCode } from '../lib/shortcuts';
import type { VideoTextElement } from '../store';
import { useToast } from '../components/ui/ToastContainer';
import { useLoader } from '../components/ui/Loader';
import { 
  Plus, X, Trash2, Scissors, Copy, Loader2, Play, Pause,
  Volume2, VolumeX, RotateCcw, RotateCw, Maximize2, Minimize2,
  FastForward, SkipBack, SkipForward, Settings, Download,
  Image as ImageIcon, Film, Music, Clock, ChevronDown, ChevronLeft, ChevronRight,
  Layers, Sparkles, Sliders, Square, MousePointer,
  ZoomIn, ZoomOut, Link2, Unlink2,
  Eye, EyeOff, Lock, Upload, Save, Undo2, Redo2, Library, Type, Pencil,
} from 'lucide-react';

// ============================================
// TIPOS
// ============================================
interface VideoClip {
  id: string;
  name: string;
  fileData: string;
  duration: number;
  width: number;
  height: number;
  track: number;
  startTime: number;
  endTime: number;
  inPoint: number;
  outPoint: number;
  speed: number;
  volume: number;
  muted: boolean;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  opacity: number;
  transform: { x: number; y: number; scaleX: number; scaleY: number };
  colorGrade?: { brightness: number; contrast: number; saturation: number; temperature: number; tint: number; vibrance?: number; sharpen?: number; lut?: string };
  keyframes?: KeyframeData[];
  chromaKey?: { enabled: boolean; color?: string; similarity?: number; blend?: number };
}

interface KeyframeData {
  property: 'position' | 'scale' | 'rotation' | 'opacity' | 'volume';
  time: number;
  value: number | { x: number; y: number };
  easing?: 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
}

interface AudioClip {
  id: string;
  name: string;
  fileData: string;
  duration: number;
  track: number;
  startTime: number;
  endTime: number;
  inPoint: number;
  outPoint: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  muted: boolean;
  peaks?: number[];
}

interface Transition {
  id: string;
  type: 'crossfade' | 'slide' | 'wipe' | 'zoom' | 'dip' | 'none';
  duration: number;
  alignment: 'center' | 'start' | 'end';
}

interface TimelineTrack {
  id: string;
  type: 'video' | 'audio';
  name: string;
  clips: (VideoClip | AudioClip)[];
  height: number;
  visible: boolean;
  locked: boolean;
  volume: number;
  muted: boolean;
}

// Invariante de velocidad: la duración en timeline es la del tramo
// fuente entre la velocidad (endTime = startTime + (out-in)/speed).
const normalizeVideoClip = (c: VideoClip): VideoClip => {
  const sp = c.speed && c.speed > 0 ? c.speed : 1;
  const src = c.outPoint - c.inPoint;
  if (!(src > 0)) return c;
  return { ...c, endTime: c.startTime + src / sp };
};

const sameNumberArray = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);

interface ExportPreset {
  id: string;
  name: string;
  platform: string;
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  codec: 'h264' | 'hevc' | 'vp9' | 'gif';
  audioBitrate: number;
  description: string;
}

const EXPORT_PRESETS: ExportPreset[] = [
  { id: 'youtube-1080', name: 'YouTube 1080p', platform: 'YouTube', width: 1920, height: 1080, fps: 30, bitrate: 15000, codec: 'h264', audioBitrate: 320, description: 'Estándar YouTube 1080p30' },
  { id: 'youtube-4k', name: 'YouTube 4K', platform: 'YouTube', width: 3840, height: 2160, fps: 30, bitrate: 45000, codec: 'h264', audioBitrate: 320, description: 'YouTube 4K30' },
  { id: 'instagram-feed', name: 'Instagram Feed', platform: 'Instagram', width: 1080, height: 1080, fps: 30, bitrate: 8000, codec: 'h264', audioBitrate: 128, description: 'Post cuadrado 1:1' },
  { id: 'instagram-story', name: 'Instagram Story/Reels', platform: 'Instagram', width: 1080, height: 1920, fps: 30, bitrate: 8000, codec: 'h264', audioBitrate: 128, description: 'Vertical 9:16' },
  { id: 'tiktok', name: 'TikTok', platform: 'TikTok', width: 1080, height: 1920, fps: 30, bitrate: 8000, codec: 'h264', audioBitrate: 128, description: 'Vertical 9:16 para TikTok' },
  { id: 'twitter', name: 'Twitter/X', platform: 'Twitter', width: 1280, height: 720, fps: 30, bitrate: 8000, codec: 'h264', audioBitrate: 128, description: 'Twitter/X video' },
  { id: 'gif', name: 'GIF', platform: 'GIF', width: 480, height: 480, fps: 15, bitrate: 0, codec: 'gif', audioBitrate: 0, description: 'GIF animado 480×480 (sin audio)' },
  { id: 'custom', name: 'Personalizado', platform: 'Custom', width: 1920, height: 1080, fps: 30, bitrate: 15000, codec: 'h264', audioBitrate: 320, description: 'Configuración manual' },
];

// ===== KEYFRAMES =====
// Los keyframes usan el tipo KeyframeData (property/time relativo al inicio del
// clip/value). Interpolación lineal entre keyframes y clamp fuera de rango.
function kfLerpValue(a: any, b: any, k: number) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * k;
  const ax = Number(a?.x) || 0, ay = Number(a?.y) || 0, bx = Number(b?.x) || 0, by = Number(b?.y) || 0;
  return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k };
}
function kfAt(kfs: KeyframeData[] | undefined, property: KeyframeData['property'], rel: number, fallback: any) {
  const list = (kfs || []).filter((k) => k.property === property).slice().sort((a, b) => a.time - b.time);
  if (!list.length) return fallback;
  if (rel <= list[0].time) return list[0].value;
  if (rel >= list[list.length - 1].time) return list[list.length - 1].value;
  for (let i = 1; i < list.length; i++) {
    if (rel <= list[i].time) {
      const a = list[i - 1], b = list[i];
      const k = (rel - a.time) / Math.max(1e-6, b.time - a.time);
      return kfLerpValue(a.value, b.value, k);
    }
  }
  return fallback;
}

const TRANSITION_TYPES = [
  { id: 'crossfade', name: 'Fundido cruzado', icon: '☰' },
  { id: 'slide', name: 'Deslizar', icon: '→' },
  { id: 'wipe', name: 'Barrido', icon: '⌵' },
  { id: 'zoom', name: 'Zoom', icon: '🔍' },
  { id: 'dip', name: 'Negro', icon: '●' },
  { id: 'none', name: 'Sin transición', icon: '—' },
];

const DEFAULT_TRANSITION: Transition = { id: 'crossfade', type: 'crossfade', duration: 1.0, alignment: 'center' };
const TIMELINE_ZOOM_MIN = 10;
const TIMELINE_ZOOM_MAX = 500;
const TRACK_HEADER_WIDTH = 144;

// ============================================
// COMPONENTE PRINCIPAL
// ============================================
export function VideoEditorPage() {
  const { t } = useTranslation();
  const { 
    currentVideoProject, 
    setCurrentVideoProject, 
    addVideoProject, 
    updateVideoProject,
    activeView,
    setActiveView,
  } = useAppStore();
  const { showToast, hideToast } = useToast();
  const { showLoader, hideLoader, updateProgress } = useLoader();
  const electronAPI = useElectron();

  // ===== ESTADO =====
  const [tracks, setTracks] = useState<TimelineTrack[]>([
    { id: 'v1', type: 'video', name: 'V1', clips: [], height: 80, visible: true, locked: false, volume: 1, muted: false },
    { id: 'v2', type: 'video', name: 'V2', clips: [], height: 80, visible: true, locked: false, volume: 1, muted: false },
    { id: 'a1', type: 'audio', name: 'A1', clips: [], height: 60, visible: true, locked: false, volume: 1, muted: false },
    { id: 'a2', type: 'audio', name: 'A2', clips: [], height: 60, visible: true, locked: false, volume: 1, muted: false },
  ]);
  // Espejo siempre actual: los handlers de los clips memorizados pueden
  // tener callbacks de un render anterior, pero esta referencia no caduca.
  const tracksRef = useRef(tracks);
  tracksRef.current = tracks;

  const [clips, setClips] = useState<VideoClip[]>([]);
  const [audioClips, setAudioClips] = useState<AudioClip[]>([]);
  // Espejos siempre actuales para callbacks de larga vida (bucle rAF,
  // atajos): leen el estado del último render, no el de su creación.
  const clipsRef = useRef(clips);
  clipsRef.current = clips;
  const audioClipsRef = useRef(audioClips);
  audioClipsRef.current = audioClips;
  const [transitions, setTransitions] = useState<Map<string, Transition>>(new Map());
  const transitionsSavedRef = useRef<string>('[]');

  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<string>('v1');
  const [timelineScale, setTimelineScale] = useState(100);
  const [timelinePosition, setTimelinePosition] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeTool, setActiveTool] = useState<'select' | 'trim' | 'split' | 'slip' | 'pen'>('select');
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [showExportModal, setShowExportModal] = useState(false);
  const [selectedExportPreset, setSelectedExportPreset] = useState<ExportPreset>(EXPORT_PRESETS[0]);
  const [showTransitionsPanel, setShowTransitionsPanel] = useState(false);
  const [showColorGradePanel, setShowColorGradePanel] = useState(false);
  const [showAudioPanel, setShowAudioPanel] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [showKeyframes, setShowKeyframes] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'clip' | 'color' | 'audio' | 'texto'>('clip');
  const [textElementsV, setTextElementsV] = useState<VideoTextElement[]>([]);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [newText, setNewText] = useState('');
  const [newTextColor, setNewTextColor] = useState('#ffffff');
  const [newTextSize, setNewTextSize] = useState(28);
  const srtInputRef = useRef<HTMLInputElement>(null);
  const [peaksById, setPeaksById] = useState<Record<string, number[]>>({});
  const peaksLoadingRef = useRef<Set<string>>(new Set());

  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  // Clip cargado en el <audio> de preview: el bucle rAF solo hace seek al
  // cambiar de clip o si hay deriva; sin esto, asignar currentTime en cada
  // frame era un seek constante (~60/s) y el audio se oía entrecortado.
  const audioLoadedClipIdRef = useRef<string | null>(null);
  // Arrastre de textos en el monitor: posición inicial y tamaño del overlay
  const textDragRef = useRef<{ id: string; pointerId: number; startX: number; startY: number; origX: number; origY: number; width: number; height: number } | null>(null);
  // Arrastre de clips de texto en su línea del timeline (mover / recortar bordes)
  const textClipDragRef = useRef<{ id: string; pointerId: number; mode: 'move' | 'left' | 'right'; startX: number; origStart: number; origEnd: number } | null>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);
  const timelineScrollRef = useRef<HTMLDivElement>(null);
  const timelineScaleRef = useRef(timelineScale);
  const pendingScrollLeftRef = useRef<number | null>(null);
  useEffect(() => { timelineScaleRef.current = timelineScale; }, [timelineScale]);

  // Zoom del timeline anclado: mantiene el punto bajo el cursor (o el centro
  // de la vista) en el mismo sitio de la pantalla al cambiar la escala.
  const zoomTimelineTo = (nextScale: number, anchorClientX?: number) => {
    const clamped = Math.max(TIMELINE_ZOOM_MIN, Math.min(TIMELINE_ZOOM_MAX, nextScale));
    const oldScale = timelineScaleRef.current;
    timelineScaleRef.current = clamped;
    const el = timelineScrollRef.current;
    if (!el || oldScale === clamped) { setTimelineScale(clamped); return; }
    const rect = el.getBoundingClientRect();
    const anchorOffset = anchorClientX != null ? anchorClientX - rect.left : el.clientWidth / 2;
    const curScroll = pendingScrollLeftRef.current ?? el.scrollLeft;
    const anchorTime = Math.max(0, (curScroll + anchorOffset - TRACK_HEADER_WIDTH) / oldScale);
    const newScroll = Math.max(0, TRACK_HEADER_WIDTH + anchorTime * clamped - anchorOffset);
    pendingScrollLeftRef.current = newScroll;
    setTimelineScale(clamped);
    requestAnimationFrame(() => {
      const el2 = timelineScrollRef.current;
      if (el2 && pendingScrollLeftRef.current != null) {
        el2.scrollLeft = pendingScrollLeftRef.current;
        pendingScrollLeftRef.current = null;
      }
    });
  };

  const totalDuration = useMemo(() => {
    const maxEnd = Math.max(
      ...clips.map(c => c.endTime),
      ...audioClips.map(c => c.endTime),
      // Los textos (p. ej. cues SRT) pueden rebasar el final del medio: si no
      // contaran, moverlos en la lane los clampaba de golpe a este total.
      ...textElementsV.map((t) => t.end),
      0
    );
    return Math.max(maxEnd, 30);
  }, [clips, audioClips, textElementsV]);

  // Reparto de los textos en filas para que no se solapen en la lane:
  // cada texto va a la primera fila que esté libre en su inicio.
  const textRows = useMemo(() => {
    const sorted = [...textElementsV].sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
    const rowEnds: number[] = [];
    const rowOf = new Map<string, number>();
    for (const t of sorted) {
      let r = rowEnds.findIndex((end) => end <= t.start + 1e-6);
      if (r === -1) { r = rowEnds.length; rowEnds.push(t.end); }
      else rowEnds[r] = t.end;
      rowOf.set(t.id, r);
    }
    return { rowOf, count: Math.max(1, rowEnds.length) };
  }, [textElementsV]);

  const selectedClip = useMemo(() => 
    clips.find(c => c.id === selectedClipId) || 
    audioClips.find(c => c.id === selectedClipId) || 
    null
  , [clips, audioClips, selectedClipId]);

  // clip.track es el índice DENTRO de su tipo (0,1,2…), no la posición
  // global en tracks[]: se resuelve siempre filtrando por tipo.
  const videoTrackOf = (clip: { track: number }) => tracksRef.current.filter((t) => t.type === 'video')[clip.track];
  const audioTrackOf = (clip: { track: number }) => tracksRef.current.filter((t) => t.type === 'audio')[clip.track];

  // ===== MONITOR: clip activo según el playhead =====
  const clipAtPosition = (pos: number): VideoClip | null => {
    const candidates = clipsRef.current.filter(
      (c) => pos >= c.startTime && pos < c.endTime && videoTrackOf(c)?.visible !== false
    );
    candidates.sort((a, b) => b.track - a.track);
    return candidates[0] || null;
  };

  const audioClipAtPosition = (pos: number): AudioClip | null => {
    const candidates = audioClipsRef.current.filter(
      (c) => pos >= c.startTime && pos < c.endTime && audioTrackOf(c)?.visible !== false
    );
    candidates.sort((a, b) => b.track - a.track);
    return candidates[0] || null;
  };

  const mediaTimeFor = (pos: number, clip: VideoClip): number =>
    Math.max(clip.inPoint, Math.min(clip.outPoint, clip.inPoint + (pos - clip.startTime) * (clip.speed || 1)));

  const previewClip = useMemo(() => {
    const atPlayhead = clipAtPosition(timelinePosition);
    if (atPlayhead) return atPlayhead;
    return clips.find((c) => c.id === selectedClipId && videoTrackOf(c)?.visible !== false) || null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clips, tracks, timelinePosition, selectedClipId]);

  const previewAudioClip = useMemo(() => {
    const atPlayhead = audioClipAtPosition(timelinePosition);
    if (atPlayhead) return atPlayhead;
    return audioClips.find((c) => c.id === selectedClipId && audioTrackOf(c)?.visible !== false) || null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioClips, tracks, timelinePosition, selectedClipId]);

  // Transición activa en el playhead para el monitor: A = clip que sale
  // (anterior, pegado), B = clip que entra. p = 0..1 dentro de la ventana.
  const transitionPreview = useMemo(() => {
    const vis = clips.filter((c) => videoTrackOf(c)?.visible !== false);
    for (const b of vis) {
      const tr = transitions.get(b.id);
      if (!tr || tr.type === 'none' || !(tr.duration > 0)) continue;
      // Clip anterior: el que termina más cerca antes de que empiece B (el
      // export los encadena en orden aunque haya hueco, así que no se exige
      // que estén pegados).
      const a = vis
        .filter((c) => c.id !== b.id && c.startTime < b.startTime && c.endTime <= b.startTime + 0.05)
        .sort((x, y) => y.endTime - x.endTime)[0];
      if (!a) continue;
      // Mismo tope que el export: la mezcla no puede comerse los clips.
      const d = Math.min(tr.duration, (a.endTime - a.startTime) * 0.9, (b.endTime - b.startTime) * 0.9);
      if (!(d > 0.05)) continue;
      // Igual que el export (xfade): la mezcla ocupa la cola del clip que sale
      // y la cabeza del que entra, terminando justo en el corte.
      const w0 = b.startTime - d;
      const w1 = b.startTime;
      if (timelinePosition >= w0 && timelinePosition < w1) {
        return { a, b, p: (timelinePosition - w0) / d, type: tr.type, mainIsB: false, w0 };
      }
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clips, tracks, transitions, timelinePosition]);

  // Capa superior visible en el playhead (pista de vídeo 1 o más = V2, V3…)
  const previewOverlayClip = useMemo(() => {
    const top = clips
      .filter((c) => (c.track || 0) > 0 && videoTrackOf(c)?.visible !== false && timelinePosition >= c.startTime && timelinePosition < c.endTime)
      .sort((a, b) => (b.track || 0) - (a.track || 0))[0];
    return top || null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clips, tracks, timelinePosition]);
  const layerVideoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = layerVideoRef.current;
    if (!v || !previewOverlayClip) return;
    const t = mediaTimeFor(timelinePositionRef.current, previewOverlayClip);
    if (Math.abs(v.currentTime - t) > 0.12) v.currentTime = t;
    v.playbackRate = previewOverlayClip.speed || 1;
    if (isPlaying) v.play().catch(() => {});
    else v.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewOverlayClip?.id, isPlaying, previewOverlayClip ? timelinePosition : 0]);

  const overlayVideoRef = useRef<HTMLVideoElement>(null);

  // El vídeo superpuesto de la transición se coloca en su tiempo al entrar.
  useEffect(() => {
    const v = overlayVideoRef.current;
    if (!v || !transitionPreview) return;
    const clip = transitionPreview.mainIsB ? transitionPreview.a : transitionPreview.b;
    // El clip que entra (B) aún no ha empezado según el timeline (pos < startTime),
    // así que su tiempo se calcula desde el arranque de la mezcla, no con
    // mediaTimeFor (que lo dejaría congelado en su primer fotograma).
    const pos = timelinePositionRef.current;
    const t = transitionPreview.mainIsB
      ? mediaTimeFor(pos, clip)
      : Math.max(clip.inPoint ?? 0, Math.min(clip.outPoint ?? clip.duration ?? 0, (clip.inPoint ?? 0) + (pos - transitionPreview.w0) * (clip.speed || 1)));
    if (Math.abs(v.currentTime - t) > 0.12) v.currentTime = t;
    v.playbackRate = clip.speed || 1;
    if (isPlaying) v.play().catch(() => {});
    else v.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transitionPreview?.a?.id, transitionPreview?.b?.id, transitionPreview?.mainIsB, isPlaying, transitionPreview ? timelinePosition : 0]);

  const previewFilter = previewClip?.colorGrade
    ? `brightness(${1 + (previewClip.colorGrade.brightness || 0) / 100}) contrast(${(1 + (previewClip.colorGrade.contrast || 0) / 100) * (1 + (previewClip.colorGrade.sharpen || 0) / 250)}) saturate(${(1 + (previewClip.colorGrade.saturation || 0) / 100) * (1 + (previewClip.colorGrade.vibrance || 0) / 100)})${previewClip.colorGrade.temperature ? ` sepia(${Math.abs(previewClip.colorGrade.temperature) / 220}) hue-rotate(${previewClip.colorGrade.temperature > 0 ? -12 : 14}deg)` : ''}${previewClip.colorGrade.tint ? ` hue-rotate(${previewClip.colorGrade.tint * 0.15}deg)` : ''}`
    : undefined;

  // Keyframes del clip visible en el monitor (tiempo relativo a su inicio)
  const previewAnim = useMemo(() => {
    if (!previewClip) return null;
    if (!previewClip.keyframes?.length) return null;
    const rel = timelinePosition - previewClip.startTime;
    const pos = kfAt(previewClip.keyframes, 'position', rel, { x: previewClip.transform?.x || 0, y: previewClip.transform?.y || 0 });
    const scale = kfAt(previewClip.keyframes, 'scale', rel, 1);
    const rotation = kfAt(previewClip.keyframes, 'rotation', rel, previewClip.rotation || 0);
    return { x: Number(pos?.x) || 0, y: Number(pos?.y) || 0, scale: Number(scale) || 1, rotation: Number(rotation) || 0 };
  }, [previewClip, timelinePosition]);

  const audioGainAt = (pos: number, clip: AudioClip): number => {
    const track = audioTrackOf(clip);
    let vol = clip.muted || track?.muted ? 0 : (clip.volume ?? 1) * (track?.volume ?? 1);
    const into = pos - clip.startTime;
    const dur = Math.max(0.01, clip.endTime - clip.startTime);
    if (clip.fadeIn > 0) vol *= Math.max(0, Math.min(1, into / clip.fadeIn));
    if (clip.fadeOut > 0) vol *= Math.max(0, Math.min(1, (dur - into) / clip.fadeOut));
    return Math.max(0, Math.min(1, vol));
  };

  // Waveform real: decodifica cada audio una vez y cachea sus picos
  useEffect(() => {
    const missing = audioClips.filter(
      (c) => c.fileData && !c.peaks && !peaksById[c.id] && !peaksLoadingRef.current.has(c.id)
    );
    if (missing.length === 0) return;
    const actx: AudioContext = (window as unknown as { __evAudioCtx?: AudioContext }).__evAudioCtx || ((window as unknown as { __evAudioCtx?: AudioContext }).__evAudioCtx = new AudioContext());
    missing.forEach(async (clip) => {
      peaksLoadingRef.current.add(clip.id);
      try {
        const buf = await (await fetch(clip.fileData)).arrayBuffer();
        const decoded = await actx.decodeAudioData(buf);
        const ch0 = decoded.getChannelData(0);
        const ch1 = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : null;
        const buckets = 72;
        const block = Math.max(1, Math.floor(ch0.length / buckets));
        const peaks: number[] = [];
        for (let i = 0; i < buckets; i++) {
          let max = 0;
          const start = i * block;
          const step = Math.max(1, Math.floor(block / 64));
          for (let j = 0; j < block; j += step) {
            const idx = start + j;
            if (idx >= ch0.length) break;
            const v = Math.abs(ch0[idx] + (ch1 ? ch1[idx] : 0)) / (ch1 ? 2 : 1);
            if (v > max) max = v;
          }
          peaks.push(Math.min(1, max));
        }
        setPeaksById((prev) => ({ ...prev, [clip.id]: peaks }));
      } catch {
        // Sin waveform para este archivo: el clip usa la representación simple
      } finally {
        peaksLoadingRef.current.delete(clip.id);
      }
    });
  }, [audioClips, peaksById]);

  // Al cambiar el clip del monitor: cargar su tiempo, velocidad y volumen
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !previewClip) return;
    const t = mediaTimeFor(timelinePositionRef.current, previewClip);
    if (Math.abs(v.currentTime - t) > 0.35) v.currentTime = t;
    v.playbackRate = previewClip.speed || 1;
    const track = videoTrackOf(previewClip);
    v.volume = previewClip.muted || track?.muted ? 0 : Math.min(1, previewClip.volume * (track?.volume ?? 1));
    if (isPlaying) v.play().catch(() => {});
    else v.pause();
    // Al cambiar de clip y también si cambian velocidad/volumen en vivo
    // (la posición continua la lleva el bucle rAF)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewClip?.id, previewClip?.speed, previewClip?.volume, previewClip?.muted, tracks]);

  // En pausa, el monitor sigue al playhead (seek, step frame, cambio de clip)
  useEffect(() => {
    if (isPlaying) return;
    const v = videoRef.current;
    if (v && previewClip) {
      const t = mediaTimeFor(timelinePosition, previewClip);
      if (Math.abs(v.currentTime - t) > 0.05) v.currentTime = t;
    }
    const a = audioRef.current;
    if (a && previewAudioClip) {
      const t = Math.max(
        previewAudioClip.inPoint,
        Math.min(previewAudioClip.outPoint, previewAudioClip.inPoint + (timelinePosition - previewAudioClip.startTime))
      );
      if (Math.abs(a.currentTime - t) > 0.05) {
        a.currentTime = t;
        audioLoadedClipIdRef.current = previewAudioClip.id;
      }
      a.volume = audioGainAt(timelinePosition, previewAudioClip);
    }
  }, [timelinePosition, isPlaying, previewClip, previewAudioClip]);

  // Hash del estado guardable (para el aviso de cierre sin guardar)
  const clipsHash = useCallback(
    (cs: VideoClip[], as: AudioClip[], ts: TimelineTrack[], tx: VideoTextElement[], tr?: Map<string, Transition>) =>
      JSON.stringify({
        c: cs.map((c) => [c.id, c.startTime, c.endTime, c.inPoint, c.outPoint, c.speed, c.volume, c.muted, c.opacity, c.rotation, c.flipH, c.flipV, c.transform, c.colorGrade]),
        a: as.map((c) => [c.id, c.startTime, c.endTime, c.inPoint, c.outPoint, c.volume, c.muted, c.fadeIn, c.fadeOut]),
        t: ts.map((x) => [x.id, x.visible, x.locked, x.volume]),
        x: tx.map((x) => [x.id, x.text, x.start, x.end, x.x, x.y, x.size, x.color, x.opacity]),
        r: tr ? Array.from(tr.entries()) : [],
      }),
    []
  );
  const savedHashRef = useRef('');
  const savedHashPidRef = useRef<string | null>(null);

  // ===== EFECTOS =====
  useEffect(() => {
    const currentVideoProject = useAppStore.getState().currentVideoProject;
    if (currentVideoProject) {
      const normalizedClips = (currentVideoProject.videoClips || []).map(normalizeVideoClip);
      setClips(normalizedClips);
      setAudioClips(currentVideoProject.audioClips || []);
      setTracks(currentVideoProject.tracks || tracks);
      // Transiciones guardadas en el proyecto (pares [clipId, Transition])
      const savedTr = ((currentVideoProject as any).transitions || []) as [string, Transition][];
      transitionsSavedRef.current = JSON.stringify(savedTr);
      setTransitions(new Map(savedTr));
      // Normalizar textos de proyectos viejos al cargar: color no-hex, size u
      // opacity ausentes rompían el picker del inspector y el export.
      setTextElementsV((currentVideoProject.textElements || []).map((t) => ({
        ...t,
        color: /^#[0-9a-fA-F]{6}$/.test(t.color || '') ? t.color : '#ffffff',
        size: Number.isFinite(t.size) && t.size > 0 ? t.size : 28,
        opacity: Number.isFinite(t.opacity) ? Math.min(1, Math.max(0, t.opacity)) : 1,
        x: Number.isFinite(t.x) ? t.x : 50,
        y: Number.isFinite(t.y) ? t.y : 85,
      })));
      if (savedHashPidRef.current !== currentVideoProject.id) {
        savedHashPidRef.current = currentVideoProject.id;
        savedHashRef.current = clipsHash(
          normalizedClips,
          currentVideoProject.audioClips || [],
          currentVideoProject.tracks || tracks,
          currentVideoProject.textElements || [],
          new Map(savedTr)
        );
      }
      if (currentVideoProject.videoClips?.[0]) {
        setSelectedClipId(currentVideoProject.videoClips[0].id);
      }
      // Clips reabiertos desde disco: fileData no se persistió (ver store),
      // se recarga el contenido desde su ruta real para preview/export.
      const projectId = currentVideoProject.id;
      const needsReload =
        (currentVideoProject.videoClips || []).some((c) => c.filePath && !c.fileData) ||
        (currentVideoProject.audioClips || []).some((c) => c.filePath && !c.fileData);
      if (needsReload && electronAPI?.readFile) {
        let cancelled = false;
        (async () => {
          const failedNames: string[] = [];
          const fill = async <T extends { filePath?: string; fileData: string; name: string }>(list: T[], fallbackMime: string): Promise<T[]> =>
            Promise.all(
              list.map(async (c) => {
                if (!c.filePath || c.fileData) return c;
                const r = await electronAPI.readFile(c.filePath);
                if (r.success && r.data) return { ...c, fileData: dataUrlFromBase64(r.data, mimeFromExtension(c.name, fallbackMime)) };
                failedNames.push(c.name);
                return c;
              })
            );
          const filledClips = await fill(currentVideoProject.videoClips || [], 'video/mp4');
          const filledAudio = await fill(currentVideoProject.audioClips || [], 'audio/mpeg');
          if (!cancelled && useAppStore.getState().currentVideoProject?.id === projectId) {
            setClips(filledClips.map(normalizeVideoClip));
            setAudioClips(filledAudio);
            if (failedNames.length > 0) {
              showToast({
                type: 'error',
                title: 'Archivos no encontrados',
                message: `No se pudo recargar: ${failedNames.slice(0, 3).join(', ')}. Puede que se hayan movido o borrado de su ruta original.`,
              });
            }
          }
        })();
        return () => {
          cancelled = true;
        };
      }
    } else {
      setClips([]);
      setAudioClips([]);
      setTextElementsV([]);
      setSelectedClipId(null);
    }
  }, [currentVideoProject?.id]);

  const syncedProjectRef = useRef<string | null>(null);
  useEffect(() => {
    const project = useAppStore.getState().currentVideoProject;
    if (!project) {
      syncedProjectRef.current = null;
      return;
    }
    if (!useAppStore.getState().settings.autoSave) return;
    if (syncedProjectRef.current !== project.id) {
      syncedProjectRef.current = project.id;
      return;
    }
    // Si el store ya tiene estas mismas referencias, no volver a escribir:
    // escribir crea un proyecto nuevo y dispararía el efecto de carga en bucle.
    const trJson = JSON.stringify(Array.from(transitions.entries()));
    if (project.videoClips === clips && project.audioClips === audioClips && project.tracks === tracks && project.textElements === textElementsV && transitionsSavedRef.current === trJson) {
      return;
    }
    transitionsSavedRef.current = trJson;
    updateVideoProject(project.id, {
      videoClips: clips,
      audioClips: audioClips,
      tracks,
      textElements: textElementsV,
      transitions: JSON.parse(trJson)
    });
  }, [clips, audioClips, tracks, textElementsV, transitions, updateVideoProject]);

  // Aviso de cambios sin guardar frente al baseline guardado/cargado
  useEffect(() => {
    if (!currentVideoProject) return;
    if (savedHashPidRef.current !== currentVideoProject.id) return;
    const h = clipsHash(clips, audioClips, tracks, textElementsV, transitions);
    window.dispatchEvent(new CustomEvent('editverse:dirty', { detail: h !== savedHashRef.current }));
  }, [clips, audioClips, tracks, textElementsV, transitions, clipsHash, currentVideoProject]);

  // Base de reproducción: el bucle rAF calcula la posición desde aquí y los
  // seeks la actualizan, así saltar durante la reproducción se respeta.
  const timelinePositionRef = useRef(0);
  const playBaseRef = useRef({ time: 0, pos: 0 });
  useEffect(() => {
    timelinePositionRef.current = timelinePosition;
  }, [timelinePosition]);
  const totalDurationRef = useRef(0);
  totalDurationRef.current = totalDuration;

  useEffect(() => {
    if (!isPlaying) return;
    playBaseRef.current = { time: performance.now(), pos: timelinePositionRef.current };

    let rafId = 0;
    const animate = (now: number) => {
      const base = playBaseRef.current;
      const newPos = Math.min(base.pos + (now - base.time) / 1000, totalDuration);
      setTimelinePosition(newPos);

      const pc = clipAtPosition(newPos);
      const v = videoRef.current;
      if (v && pc) {
        // Solo corregir deriva real: un seek por frame entrecortaba igual el vídeo.
        const t = mediaTimeFor(newPos, pc);
        if (Math.abs(v.currentTime - t) > 0.35) v.currentTime = t;
        // Recuperar el vídeo pausado en un hueco al entrar en el clip (si el
        // play() anterior se abortó en el cambio de src, reintentarlo aquí).
        if (v.paused && v.readyState >= 2) v.play().catch(() => {});
      } else if (v && !v.paused) {
        v.pause();
      }
      const ac = audioClipAtPosition(newPos);
      const a = audioRef.current;
      if (a) {
        if (!ac) {
          if (!a.paused) a.pause();
          audioLoadedClipIdRef.current = null;
        } else {
          const t = Math.max(ac.inPoint, Math.min(ac.outPoint, ac.inPoint + (newPos - ac.startTime)));
          if (audioLoadedClipIdRef.current !== ac.id || Math.abs(a.currentTime - t) > 0.3) {
            audioLoadedClipIdRef.current = ac.id;
            a.currentTime = t;
            if (a.paused) a.play().catch(() => {});
          }
          const vol = audioGainAt(newPos, ac);
          if (Math.abs(a.volume - vol) > 0.01) a.volume = vol;
          // Si el play() del cambio de clip se abortó al cargar la nueva src,
          // el elemento queda pausado: reintentarlo (la deriva lo taparía 0,3s).
          if (a.paused && a.readyState >= 2) a.play().catch(() => {});
        }
      }

      if (newPos < totalDuration) {
        rafId = requestAnimationFrame(animate);
      } else {
        setIsPlaying(false);
        setTimelinePosition(0);
        if (videoRef.current) videoRef.current.pause();
        if (audioRef.current) audioRef.current.pause();
      }
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, totalDuration]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const code = eventCode(e);
      // Con el foco en un campo de texto no se disparan los atajos simples,
      // pero Ctrl+S / Ctrl+E siguen funcionando (guardar / exportar).
      const tgt = e.target;
      const isField = tgt instanceof HTMLInputElement || tgt instanceof HTMLTextAreaElement
        || tgt instanceof HTMLSelectElement || (tgt instanceof HTMLElement && tgt.isContentEditable);
      if (isField) {
        if (e.ctrlKey || e.metaKey) {
          if (code === 'KeyS') { e.preventDefault(); saveProject(); }
          else if (code === 'KeyE') { e.preventDefault(); setShowExportModal(true); }
        }
        return;
      }

      // Atajos reprogramables (Ajustes > Atajos)
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const sc = useAppStore.getState().settings.shortcuts;
        const bound = (id: string) => getBoundCode(sc, id);
        const sel = selectedClip;
        if (code === bound('video.frameBack')) { e.preventDefault(); stepFrame(-1); return; }
        if (code === bound('video.frameFwd')) { e.preventDefault(); stepFrame(1); return; }
        if (code === bound('video.back10')) { e.preventDefault(); stepFrame(-10); return; }
        if (code === bound('video.fwd10')) { e.preventDefault(); stepFrame(10); return; }
        if (code === bound('video.back1s')) { seekTo(timelinePositionRef.current - 1); return; }
        if (code === bound('video.fwd1s')) { seekTo(timelinePositionRef.current + 1); return; }
        if (code === bound('video.pause')) { if (isPlaying) togglePlay(); return; }
        if (code === bound('video.home')) { e.preventDefault(); seekTo(0); return; }
        if (code === bound('video.end')) { e.preventDefault(); seekTo(totalDurationRef.current); return; }
        if (code === bound('video.tool.select')) { setActiveTool('select'); return; }
        if (code === bound('video.tool.trim')) { setActiveTool('trim'); return; }
        if (code === bound('video.tool.split')) { setActiveTool('split'); return; }
        if (code === bound('video.tool.slip')) { setActiveTool('slip'); return; }
        if (code === bound('video.splitAtPlayhead')) { splitAtPlayhead(); return; }
        if (code === bound('video.snap')) { setSnapEnabled((s) => !s); return; }
        if (code === bound('video.delete')) { if (selectedClipId) deleteSelectedClip(); return; }
        if (code === bound('video.trimIn') && sel && timelinePositionRef.current > sel.startTime && timelinePositionRef.current < sel.endTime) {
          const spIn = 'transform' in sel ? ((sel as VideoClip).speed || 1) : 1;
          const inP = Math.max(0, Math.min(sel.duration, sel.inPoint + (timelinePositionRef.current - sel.startTime) * spIn));
          if ('transform' in sel) updateClip(sel.id, { startTime: timelinePositionRef.current, inPoint: inP });
          else updateAudioClip(sel.id, { startTime: timelinePositionRef.current, inPoint: inP });
          return;
        }
        if (code === bound('video.trimOut') && sel && timelinePositionRef.current > sel.startTime && timelinePositionRef.current < sel.endTime) {
          const spOut = 'transform' in sel ? ((sel as VideoClip).speed || 1) : 1;
          const outP = Math.max(sel.inPoint + 0.1, Math.min(sel.duration, sel.outPoint + (timelinePositionRef.current - sel.endTime) * spOut));
          if ('transform' in sel) updateClip(sel.id, { endTime: timelinePositionRef.current, outPoint: outP });
          else updateAudioClip(sel.id, { endTime: timelinePositionRef.current, outPoint: outP });
          return;
        }
      }

      switch (code) {
        case 'Space':
          // Con un botón enfocado, Espacio ya lo activa: evitar el doble toggle
          if (e.target instanceof Element && e.target.closest('button')) break;
          e.preventDefault();
          togglePlay();
          break;
        case 'Equal':
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomTimelineTo(timelineScaleRef.current * 1.2); }
          break;
        case 'Minus':
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomTimelineTo(timelineScaleRef.current / 1.2); }
          break;
        case 'Digit0':
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomTimelineTo(100); }
          break;
        case 'KeyZ':
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
          break;
        case 'KeyS':
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); saveProject(); }
          break;
        case 'KeyE':
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); setShowExportModal(true); }
          break;
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTool, selectedClipId, isPlaying, selectedClip, transitions]);

  // Zoom del timeline con Ctrl+rueda
  useEffect(() => {
    const el = timelineScrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        zoomTimelineTo(timelineScaleRef.current * (e.deltaY < 0 ? 1.1 : 0.9), e.clientX);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // ===== FUNCIONES =====
  const togglePlay = () => {
    if (clips.length === 0 && audioClips.length === 0) return;
    // Sin efectos dentro del updater de setState: React puede invocarlo dos
    // veces (StrictMode) y el play/pause se dispararía duplicado.
    const next = !isPlaying;
    setIsPlaying(next);
    if (next) {
      if (videoRef.current) videoRef.current.play().catch(() => {});
      if (audioRef.current) audioRef.current.play().catch(() => {});
    } else {
      if (videoRef.current) videoRef.current.pause();
      if (audioRef.current) audioRef.current.pause();
    }
  };

  const stepFrame = (frames: number) => {
    if (clips.length === 0 && audioClips.length === 0) return;
    const frameDuration = 1 / 30;
    const newPos = Math.max(0, Math.min(totalDurationRef.current, timelinePositionRef.current + frames * frameDuration));
    timelinePositionRef.current = newPos;
    playBaseRef.current = { time: performance.now(), pos: newPos };
    setTimelinePosition(newPos);
    const pc = clipAtPosition(newPos);
    if (videoRef.current && pc) videoRef.current.currentTime = mediaTimeFor(newPos, pc);
    const ac = audioClipAtPosition(newPos);
    if (audioRef.current && ac) {
      audioRef.current.currentTime = Math.max(ac.inPoint, Math.min(ac.outPoint, ac.inPoint + (newPos - ac.startTime)));
      audioLoadedClipIdRef.current = null;
    }
  };

  const seekTo = (time: number) => {
    const clamped = Math.max(0, Math.min(time, totalDurationRef.current));
    timelinePositionRef.current = clamped;
    playBaseRef.current = { time: performance.now(), pos: clamped };
    setTimelinePosition(clamped);
    const pc = clipAtPosition(clamped);
    if (videoRef.current && pc) videoRef.current.currentTime = mediaTimeFor(clamped, pc);
    const ac = audioClipAtPosition(clamped);
    if (audioRef.current && ac) {
      audioRef.current.currentTime = Math.max(ac.inPoint, Math.min(ac.outPoint, ac.inPoint + (clamped - ac.startTime)));
      audioLoadedClipIdRef.current = null;
    }
  };

  // Importación real (mismo camino que Home/Sidebar: lib/mediaImport).
  // Sin proyecto abierto se crea uno; con proyecto, los clips entran al timeline.
  const importVideoFiles = async (files: File[]) => {
    const videos = files.filter((f) => f.type.startsWith('video/') || ['mp4', 'mov', 'webm', 'mkv', 'm4v'].includes(f.name.split('.').pop()?.toLowerCase() || ''));
    if (videos.length === 0) return;
    const loaded: VideoClip[] = [];
    let cursor = clips.length > 0 ? Math.max(...clips.map((c) => c.endTime)) + 0.5 : 0;
    for (const file of videos) {
      try {
        showLoader(`Cargando ${file.name}...`, 0);
        const clip = await createVideoClipFromFile(file, { track: 0, startTime: cursor });
        loaded.push(clip);
        cursor = clip.endTime + 0.5;
      } catch (error) {
        showToast({ type: 'error', title: 'Error cargando vídeo', message: `${file.name}: ${String(error)}` });
      }
    }
    hideLoader();
    if (loaded.length === 0) return;
    if (currentVideoProject) {
      setClips((prev) => [...prev, ...loaded]);
    } else {
      const project = createVideoProject(loaded[0].name, loaded, []);
      addVideoProject(project);
      setCurrentVideoProject(project);
    }
    setSelectedClipId(loaded[0].id);
  };

  const importAudioFiles = async (files: File[]) => {
    const audios = files.filter((f) => f.type.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a', 'flac'].includes(f.name.split('.').pop()?.toLowerCase() || ''));
    if (audios.length === 0) return;
    const loaded: AudioClip[] = [];
    let cursor = audioClips.length > 0 ? Math.max(...audioClips.map((c) => c.endTime)) + 0.5 : 0;
    for (const file of audios) {
      try {
        showLoader(`Cargando ${file.name}...`, 0);
        const clip = await createAudioClipFromFile(file, { track: 0, startTime: cursor });
        loaded.push(clip);
        cursor = clip.endTime + 0.5;
      } catch (error) {
        showToast({ type: 'error', title: 'Error cargando audio', message: `${file.name}: ${String(error)}` });
      }
    }
    hideLoader();
    if (loaded.length === 0) return;
    if (currentVideoProject) {
      setAudioClips((prev) => [...prev, ...loaded]);
    } else {
      const project = createVideoProject(loaded[0].name, [], loaded);
      addVideoProject(project);
      setCurrentVideoProject(project);
    }
    setSelectedClipId(loaded[0].id);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length > 0) await importVideoFiles(files);
  };

  const handleAudioFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length > 0) await importAudioFiles(files);
  };

  const handleDropMediaFiles = async (files: FileList | File[]) => {
    const list = Array.from(files as ArrayLike<File>);
    const hasVideo = list.some((f) => f.type.startsWith('video/'));
    const hasAudio = list.some((f) => f.type.startsWith('audio/'));
    if (!hasVideo && !hasAudio) {
      showToast({ type: 'error', title: 'Formato no soportado', message: 'Suelta archivos de vídeo o audio.' });
      return;
    }
    if (hasVideo) await importVideoFiles(list);
    if (hasAudio) await importAudioFiles(list);
  };

  const findInsertPosition = (duration: number) => {
    void duration;
    const allClips = [...clips, ...audioClips];
    if (allClips.length === 0) return 0;
    return Math.max(...allClips.map(c => c.endTime)) + 0.5;
  };


  const deleteSelectedClip = () => {
    if (!selectedClipId || !selectedClip) return;
    if (clips.some((c) => c.id === selectedClipId) ? videoTrackOf(selectedClip as VideoClip)?.locked : audioTrackOf(selectedClip as AudioClip)?.locked) return;
    setClips(prev => prev.filter(c => c.id !== selectedClipId));
    setAudioClips(prev => prev.filter(c => c.id !== selectedClipId));
    setTransitions(prev => { if (!prev.has(selectedClipId)) return prev; const n = new Map(prev); n.delete(selectedClipId); return n; });
    setSelectedClipId(null);
  };

  const updateClip = (clipId: string, updates: Partial<VideoClip>) => {
    setClips(prev => prev.map(c => {
      if (c.id !== clipId) return c;
      if (videoTrackOf(c)?.locked) return c;
      return normalizeVideoClip({ ...c, ...updates });
    }));
  };

  const updateAudioClip = (clipId: string, updates: Partial<AudioClip>) => {
    setAudioClips(prev => prev.map(c => {
      if (c.id !== clipId) return c;
      if (audioTrackOf(c)?.locked) return c;
      return { ...c, ...updates };
    }));
  };

  const updateSelectedClip = (updates: Partial<VideoClip> & Partial<AudioClip>) => {
    if (!selectedClip) return;
    if (clips.some((c) => c.id === selectedClip.id)) updateClip(selectedClip.id, updates as Partial<VideoClip>);
    else updateAudioClip(selectedClip.id, updates as Partial<AudioClip>);
  };

  // Añade un keyframe de la propiedad elegida en la posición actual del
  // playhead, con el valor que tiene ahora mismo el clip.
  const [kfProp, setKfProp] = useState<'position' | 'scale' | 'rotation'>('scale');
  const addKeyframeAtPlayhead = () => {
    if (!selectedClipId || !(selectedClip as VideoClip | null) || !('transform' in (selectedClip as any))) return;
    const c = selectedClip as VideoClip;
    const rel = Math.max(0, timelinePosition - c.startTime);
    const value = kfProp === 'position'
      ? { x: c.transform?.x || 0, y: c.transform?.y || 0 }
      : kfProp === 'scale' ? (c.transform?.scaleX ?? 1) : (c.rotation || 0);
    const rest = (c.keyframes || []).filter((k) => !(k.property === kfProp && Math.abs(k.time - rel) < 0.05));
    updateClip(c.id, {
      keyframes: [...rest, { property: kfProp, time: rel, value } as any].sort((a, b) => a.time - b.time),
    });
  };
  const removeKeyframe = (clip: VideoClip, i: number) => {
    const next = (clip.keyframes || []).filter((_, idx) => idx !== i);
    updateClip(clip.id, { keyframes: next });
  };

  const setTransition = (clipId: string, transition: Transition) => {
    setTransitions(prev => {
      const next = new Map(prev);
      next.set(clipId, transition);
      return next;
    });
  };

  const removeTransition = (clipId: string) => {
    setTransitions(prev => {
      const next = new Map(prev);
      next.delete(clipId);
      return next;
    });
  };

  const addTrack = (type: 'video' | 'audio') => {
    const prefix = type === 'video' ? 'V' : 'A';
    const maxSuffix = tracks
      .filter(t => t.type === type)
      .reduce((m, t) => {
        const mm = new RegExp(`^${prefix}(\\d+)$`).exec(t.name);
        return mm ? Math.max(m, parseInt(mm[1])) : m;
      }, 0);
    const newTrack: TimelineTrack = {
      id: `${type}-${Date.now()}`,
      type,
      name: `${prefix}${maxSuffix + 1}`,
      clips: [],
      height: type === 'video' ? 80 : 60,
      visible: true,
      locked: false,
      volume: 1,
      muted: false,
    };
    // Las pistas de vídeo van antes que las de audio (los índices por tipo
    // y la vista previa/exportación asumen ese orden).
    setTracks((prev) => {
      if (type === 'audio') return [...prev, newTrack];
      const lastVideoIdx = prev.map((t) => t.type).lastIndexOf('video');
      const next = [...prev];
      next.splice(lastVideoIdx + 1, 0, newTrack);
      return next;
    });
  };

  const deleteTrack = (trackId: string) => {
    const track = tracks.find(t => t.id === trackId);
    if (!track || track.locked || tracks.length <= 1) return;
    // Ojo: clip.track es el índice DENTRO de su tipo (vídeo: 0,1…; audio: 0,1…),
    // no la posición global en tracks[] (audio vive tras los vídeos). Se borra
    // y remapea solo dentro del tipo de la pista eliminada.
    const sameTypeIndex = tracks.filter(t => t.type === track.type).findIndex(t => t.id === trackId);
    setTracks(prev => prev.filter(t => t.id !== trackId));
    if (track.type === 'video') {
      setClips(prev => prev.filter(c => c.track !== sameTypeIndex).map(c => (c.track > sameTypeIndex ? { ...c, track: c.track - 1 } : c)));
    } else {
      setAudioClips(prev => prev.filter(c => c.track !== sameTypeIndex).map(c => (c.track > sameTypeIndex ? { ...c, track: c.track - 1 } : c)));
    }
  };

  const toggleTrackVisibility = (trackId: string) => {
    setTracks(prev => prev.map(t => t.id === trackId ? { ...t, visible: !t.visible } : t));
  };

  const toggleTrackLock = (trackId: string) => {
    setTracks(prev => prev.map(t => t.id === trackId ? { ...t, locked: !t.locked } : t));
  };

  const historyRef = useRef<Array<{ clips: VideoClip[]; audioClips: AudioClip[]; tracks: TimelineTrack[]; textElements: VideoTextElement[]; transitions: Map<string, Transition> }>>([]);
  const historyIndexRef = useRef(-1);
  const lastHistoryAtRef = useRef(0);
  const applyingHistoryRef = useRef(false);
  const historyProjectIdRef = useRef<string | null | undefined>(undefined);

  // Historial automático: cada cambio de clips/audio/pistas deja una entrada
  // (deshacer/rehacer se saltan a sí mismos con la guarda applyingHistoryRef).
  useEffect(() => {
    // Cambio de proyecto: el historial anterior no vale (Deshacer restauraría
    // clips de otro proyecto). Se salta este commit (lleva el estado viejo
    // mientras el efecto de carga aplica el nuevo) y se empieza de cero.
    const pid = currentVideoProject?.id ?? null;
    if (historyProjectIdRef.current !== pid) {
      historyProjectIdRef.current = pid;
      historyRef.current = [];
      historyIndexRef.current = -1;
      lastHistoryAtRef.current = 0;
      applyingHistoryRef.current = false;
      return;
    }
    const current = historyRef.current[historyIndexRef.current];
    if (current && current.clips === clips && current.audioClips === audioClips && current.tracks === tracks && current.textElements === textElementsV && current.transitions === transitions) {
      applyingHistoryRef.current = false;
      return;
    }
    if (applyingHistoryRef.current) return; // batch de undo/redo aún llegando
    // Gestos continuos (arrastrar, recortar, sliders) disparan decenas de
    // cambios por segundo: se fusionan en una sola entrada hasta que el
    // gesto termina (pausa >700 ms) o cambia la estructura (dividir,
    // duplicar, borrar…), para que Deshacer salte por gesto completo.
    const now = Date.now();
    const prevEntry = historyRef.current[historyIndexRef.current];
    const sameStructure = !!prevEntry
      && prevEntry.clips.length === clips.length
      && prevEntry.audioClips.length === audioClips.length
      && prevEntry.textElements.length === textElementsV.length
      && prevEntry.clips.every((c, i) => c.id === clips[i].id)
      && prevEntry.audioClips.every((c, i) => c.id === audioClips[i].id)
      && prevEntry.textElements.every((t, i) => t.id === textElementsV[i].id)
      && prevEntry.transitions.size === transitions.size
      && Array.from(transitions.keys()).every((k) => prevEntry.transitions.has(k));
    if (sameStructure && now - lastHistoryAtRef.current < 700) {
      historyRef.current = historyRef.current.slice(0, historyIndexRef.current + 1);
      historyRef.current[historyIndexRef.current] = { clips, audioClips, tracks, textElements: textElementsV, transitions };
      lastHistoryAtRef.current = now;
      return;
    }
    lastHistoryAtRef.current = now;
    historyRef.current = historyRef.current.slice(0, historyIndexRef.current + 1);
    historyRef.current.push({ clips, audioClips, tracks, textElements: textElementsV, transitions });
    historyIndexRef.current++;
    if (historyRef.current.length > 50) {
      historyRef.current.shift();
      historyIndexRef.current--;
    }
  }, [clips, audioClips, tracks, textElementsV, transitions, currentVideoProject?.id]);

  const undo = () => {
    if (historyIndexRef.current > 0) {
      historyIndexRef.current--;
      lastHistoryAtRef.current = 0;
      const state = historyRef.current[historyIndexRef.current];
      applyingHistoryRef.current = true;
      setClips(state.clips);
      setAudioClips(state.audioClips);
      setTracks(state.tracks);
      setTextElementsV(state.textElements);
      setTransitions(state.transitions);
    }
  };

  const redo = () => {
    if (historyIndexRef.current < historyRef.current.length - 1) {
      historyIndexRef.current++;
      lastHistoryAtRef.current = 0;
      const state = historyRef.current[historyIndexRef.current];
      applyingHistoryRef.current = true;
      setClips(state.clips);
      setAudioClips(state.audioClips);
      setTracks(state.tracks);
      setTextElementsV(state.textElements);
      setTransitions(state.transitions);
    }
  };

  const saveProject = async () => {
    if (!currentVideoProject) return;
    
    try {
      showLoader('Guardando proyecto...', 0);
      updateVideoProject(currentVideoProject.id, { 
        videoClips: clips, 
        audioClips: audioClips,
        tracks,
        transitions: Array.from(transitions.entries()) as any
      });
      showToast({ type: 'success', title: 'Proyecto guardado' });
      savedHashRef.current = clipsHash(clips, audioClips, tracks, textElementsV, transitions);
      window.dispatchEvent(new CustomEvent('editverse:saved'));
      hideLoader();
    } catch (error) {
      hideLoader();
      showToast({ type: 'error', title: 'Error guardando', message: String(error) });
    }
  };

  // El aviso de cierre (App) guarda vía este evento; la ref siempre apunta
  // al saveProject actual sin re-suscribir el listener.
  const saveProjectRef = useRef(saveProject);
  saveProjectRef.current = saveProject;
  useEffect(() => {
    const h = () => saveProjectRef.current();
    window.addEventListener('video:save', h as EventListener);
    return () => window.removeEventListener('video:save', h as EventListener);
  }, []);

  const handleExport = async (preset: ExportPreset) => {
    // Las pistas ocultas no entran en la exportación (tampoco en la vista previa)
    // En orden de timeline (pista y luego tiempo): el export encadena en este
    // orden y las transiciones se aplican entre consecutivos.
    const exportClips = clips
      .filter((c) => videoTrackOf(c)?.visible !== false)
      .slice()
      .sort((a, b) => a.startTime - b.startTime || (a.track || 0) - (b.track || 0));
    const exportAudioClips = audioClips.filter((c) => audioTrackOf(c)?.visible !== false);
    if (exportClips.length === 0 && exportAudioClips.length === 0) {
      showToast({ type: 'error', title: 'Sin clips para exportar', message: 'Agrega al menos un clip de video o audio antes de exportar.' });
      return;
    }
    
    try {
      setExporting(true);
      setExportProgress(0);
      showLoader('Preparando exportación...', 0);
      
      const api = electronAPI;
      if (!api?.exportVideo) {
        throw new Error('API de exportación no disponible');
      }
      
      const result = await api.saveFile({
        title: 'Exportar video',
        defaultPath: (currentVideoProject?.name || 'editverse') + getExtension(preset.codec),
        filters: getExportFilters(preset.codec),
      });
      
      if (result.canceled || !result.filePath) {
        hideLoader();
        setExporting(false);
        return;
      }
      
      showLoader(`Exportando ${preset.name}...`, 0);
      
      const unsubscribeProgress = api.onVideoExportProgress((progress: number) => {
        setExportProgress(progress);
        updateProgress(progress);
      });
      
      try {
        const exportData = {
          clips: exportClips,
          audioClips: exportAudioClips,
          transitions: Array.from(transitions.entries()),
          tracks,
          textElements: textElementsV,
          preset: { ...preset, customWidth: preset.width, customHeight: preset.height },
        };
        
        const res = await api.exportVideo(exportData, result.filePath);
        unsubscribeProgress();
        
        if (res.success) {
          setExportProgress(100);
          hideLoader();
          setExporting(false);
          setShowExportModal(false);
          showToast({ type: 'success', title: `Exportado: ${preset.name}` });
          if (res.audioDropped) {
            showToast({ type: 'info', title: 'Exportado sin audio', message: 'El audio falló (clip sin pista compatible) y se exportó solo el vídeo.' });
          }
          if (res.textDropped) {
            showToast({ type: 'info', title: 'Textos omitidos', message: 'No se encontró una fuente compatible en el sistema y los textos no se quemaron en el export.' });
          }
        } else {
          throw new Error(res.error || 'Error desconocido al exportar');
        }
      } catch (err) {
        unsubscribeProgress();
        throw err;
      }
    } catch (error) {
      hideLoader();
      setExporting(false);
      showToast({ type: 'error', title: 'Error exportando', message: String(error) });
    }
  };

  const getExtension = (codec: string) => {
    switch (codec) {
      case 'hevc': return '.mp4';
      case 'vp9': return '.webm';
      case 'gif': return '.gif';
      default: return '.mp4';
    }
  };

  const getExportFilters = (codec: string) => {
    if (codec === 'gif') return [{ name: 'GIF', extensions: ['gif'] }];
    const base = [{ name: 'MP4', extensions: ['mp4'] }];
    if (codec === 'vp9') base.push({ name: 'WebM', extensions: ['webm'] });
    if (codec === 'hevc') base.push({ name: 'MP4 (HEVC)', extensions: ['mp4'] });
    return base;
  };

  // ===== RENDER =====
  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    const f = Math.floor((seconds % 1) * 30);
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}:${f.toString().padStart(2, '0')}`;
  };

  const pixelToTime = useCallback((px: number) => px / timelineScale, [timelineScale]);
  const timeToPixel = useCallback((time: number) => time * timelineScale, [timelineScale]);

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const time = pixelToTime(e.clientX - rect.left);
    seekTo(time);
  };

  const handleRulerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const time = pixelToTime(e.clientX - rect.left);
    seekTo(time);
  };

  // Targets de snap por clip: bordes y centro de los DEMÁS clips (los del
  // propio clip se excluyen, si no el arrastre se pega a su propio origen)
  // más el inicio del timeline. Memoizado por clip para no re-renderizar
  // los items en cada frame.
  const snapTargetsByClip = useMemo(() => {
    const byId: Record<string, number[]> = {};
    const build = (id: string) => {
      if (!snapEnabled) return [];
      const targets = [0];
      clips.forEach((c) => { if (c.id !== id) targets.push(c.startTime, c.endTime, (c.startTime + c.endTime) / 2); });
      audioClips.forEach((c) => { if (c.id !== id) targets.push(c.startTime, c.endTime, (c.startTime + c.endTime) / 2); });
      return targets;
    };
    clips.forEach((c) => { byId[c.id] = build(c.id); });
    audioClips.forEach((c) => { byId[c.id] = build(c.id); });
    return byId;
  }, [clips, audioClips, snapEnabled]);

  const splitClip = (clipId: string, time: number) => {
    const clip = clips.find(c => c.id === clipId);
    if (!clip || time <= clip.startTime || time >= clip.endTime) return;
    if (videoTrackOf(clip)?.locked) return;

    const rel = (time - clip.startTime) * (clip.speed || 1);
    const firstPart = {
      ...clip,
      id: `clip-${Date.now()}-1`,
      name: `${clip.name} (parte 1)`,
      endTime: time,
      outPoint: clip.inPoint + rel,
    };

    const secondPart = {
      ...clip,
      id: `clip-${Date.now()}-2`,
      name: `${clip.name} (parte 2)`,
      startTime: time,
      inPoint: clip.inPoint + rel,
    };
    
    setClips(prev => prev.map(c => c.id === clipId ? firstPart : c).concat(secondPart));
  };

  const splitAudioClip = (clipId: string, time: number) => {
    const clip = audioClips.find((c) => c.id === clipId);
    if (!clip || time <= clip.startTime || time >= clip.endTime) return;
    if (audioTrackOf(clip)?.locked) return;
    const rel = time - clip.startTime;
    const firstPart: AudioClip = {
      ...clip,
      id: `audio-${Date.now()}-1`,
      name: `${clip.name} (parte 1)`,
      endTime: time,
      outPoint: clip.inPoint + rel,
    };
    const secondPart: AudioClip = {
      ...clip,
      id: `audio-${Date.now()}-2`,
      name: `${clip.name} (parte 2)`,
      startTime: time,
      inPoint: clip.inPoint + rel,
    };
    setAudioClips((prev) => prev.map((c) => (c.id === clipId ? firstPart : c)).concat(secondPart));
  };

  const duplicateSelectedClip = () => {
    if (!selectedClip) return;
    if (clips.some((c) => c.id === selectedClip.id) ? videoTrackOf(selectedClip as VideoClip)?.locked : audioTrackOf(selectedClip as AudioClip)?.locked) return;
    if ('transform' in selectedClip) {
      const c = selectedClip as VideoClip;
      const copy: VideoClip = { ...c, id: `clip-${Date.now()}-dup`, startTime: c.endTime + 0.1, endTime: c.endTime + 0.1 + (c.endTime - c.startTime) };
      setClips((prev) => [...prev, copy]);
      setSelectedClipId(copy.id);
    } else {
      const c = selectedClip as AudioClip;
      const copy: AudioClip = { ...c, id: `audio-${Date.now()}-dup`, startTime: c.endTime + 0.1, endTime: c.endTime + 0.1 + (c.endTime - c.startTime) };
      setAudioClips((prev) => [...prev, copy]);
      setSelectedClipId(copy.id);
    }
  };

  const splitAtPlayhead = () => {
    if (!selectedClip) return;
    if ('transform' in selectedClip) splitClip(selectedClip.id, timelinePosition);
    else splitAudioClip(selectedClip.id, timelinePosition);
  };

  const addTextElement = () => {
    if (!newText.trim()) return;
    const el = {
      id: `text-${Date.now()}`,
      text: newText.trim(),
      start: timelinePosition,
      end: Math.min(totalDuration, timelinePosition + 3),
      x: 50,
      y: 85,
      size: newTextSize,
      color: newTextColor,
      opacity: 1,
    };
    setTextElementsV((prev) => [...prev, el].sort((a, b) => a.start - b.start));
    setSelectedTextId(el.id);
    setNewText('');
  };

  const updateTextElement = (id: string, updates: Partial<VideoTextElement>) =>
    // Reordenar por inicio: la lista del inspector y el orden de pintado en
    // monitor/export quedan cronológicos también tras arrastrar.
    setTextElementsV((prev) => prev.map((x) => (x.id === id ? { ...x, ...updates } : x)).sort((a, b) => a.start - b.start));

  // Editar un texto ya creado: selecciona, abre la pestaña Texto y enfoca el campo.
  const editTextElement = (el: VideoTextElement) => {
    setSelectedTextId(el.id);
    setInspectorTab('texto');
    // Sin clip seleccionado el inspector muestra un placeholder y el campo de
    // edición ni siquiera existe en el DOM: seleccionar el primer clip.
    if (!selectedClip) {
      const first = clipsRef.current[0] || audioClipsRef.current[0];
      if (first) setSelectedClipId(first.id);
    }
    const tryFocus = () => {
      const input = document.getElementById(`text-edit-${el.id}`) as HTMLInputElement | null;
      if (!input) return;
      input.focus();
      input.select();
    };
    requestAnimationFrame(() => {
      tryFocus();
      setTimeout(tryFocus, 80);
    });
  };

  // Arrastrar textos en el monitor: la capa no tenía ningún manejador (ni
  // pointer-events), así que el texto nacía centrado abajo y no se movía.
  const handleTextPointerDown = (e: React.PointerEvent<HTMLDivElement>, el: VideoTextElement) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.isPrimary) return;
    setSelectedTextId(el.id);
    const rect = e.currentTarget.parentElement?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    textDragRef.current = {
      id: el.id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: el.x,
      origY: el.y,
      width: rect.width,
      height: rect.height,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Sin captura el arrastre sigue con los eventos del elemento
    }
  };

  const handleTextPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = textDragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) return;
    const x = Math.max(0, Math.min(100, drag.origX + ((e.clientX - drag.startX) / drag.width) * 100));
    const y = Math.max(0, Math.min(100, drag.origY + ((e.clientY - drag.startY) / drag.height) * 100));
    updateTextElement(drag.id, { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
  };

  const endTextDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = textDragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    textDragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // La captura ya estaba liberada
    }
  };

  // Clips de la línea de textos: arrastrar el cuerpo mueve el texto en el
  // tiempo; los bordes recortan su duración (mínima 0,1s).
  const handleTextClipDown = (e: React.PointerEvent<HTMLDivElement>, el: VideoTextElement) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.isPrimary) return;
    setSelectedTextId(el.id);
    // La zona manda: a <=10px de un borde se recorta, en el centro se mueve.
    // (Los tiradores visuales son pointer-events-none para no robar la captura.)
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = e.clientX - rect.left;
    const mode: 'move' | 'left' | 'right' =
      rect.width <= 20
        ? rel <= rect.width / 2
          ? 'left'
          : 'right'
        : rel <= 10
          ? 'left'
          : rel >= rect.width - 10
            ? 'right'
            : 'move';
    textClipDragRef.current = { id: el.id, pointerId: e.pointerId, mode, startX: e.clientX, origStart: el.start, origEnd: el.end };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Sin captura el arrastre sigue con los eventos del elemento
    }
  };

  const handleTextClipMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = textClipDragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) return;
    const scale = timelineScaleRef.current || 100;
    const round05 = (v: number) => Math.round(v * 20) / 20;
    const dt = (e.clientX - drag.startX) / scale;
    const total = totalDurationRef.current;
    if (drag.mode === 'move') {
      const dur = drag.origEnd - drag.origStart;
      const start = Math.max(0, Math.min(Math.max(0, total - dur), round05(drag.origStart + dt)));
      updateTextElement(drag.id, { start, end: start + dur });
    } else if (drag.mode === 'left') {
      const start = Math.max(0, Math.min(drag.origEnd - 0.1, round05(drag.origStart + dt)));
      updateTextElement(drag.id, { start });
    } else {
      const end = Math.max(drag.origStart + 0.1, Math.min(total, round05(drag.origEnd + dt)));
      updateTextElement(drag.id, { end });
    }
  };

  const handleTextClipUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = textClipDragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    textClipDragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // La captura ya estaba liberada
    }
  };

  const parseSrtTime = (s: string): number => {
    const m = s.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
    if (!m) return 0;
    return parseInt(m[1]) * 3600 + parseInt(m[2]) * 60 + parseInt(m[3]) + parseInt(m[4]) / 1000;
  };

  const handleSrtImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const txt = await f.text();
    const els: typeof textElementsV = [];
    txt.replace(/\r/g, '').split(/\n\n+/).forEach((block) => {
      const lines = block.split('\n');
      const ti = lines.findIndex((l) => l.includes('-->'));
      if (ti < 0) return;
      const [a, b] = lines[ti].split('-->');
      const text = lines.slice(ti + 1).join(' ').trim();
      if (!text) return;
      els.push({
        id: `text-${Date.now()}-${els.length}`,
        text,
        start: parseSrtTime(a),
        end: parseSrtTime(b),
        x: 50,
        y: 85,
        size: 28,
        color: '#ffffff',
        opacity: 1,
      });
    });
    if (els.length > 0) {
      setTextElementsV((prev) => [...prev, ...els].sort((a, b) => a.start - b.start));
      showToast({ type: 'success', title: 'Subtítulos importados', message: `${els.length} textos desde ${f.name}` });
    } else {
      showToast({ type: 'error', title: 'SRT sin textos', message: 'No se encontraron subtítulos en el archivo.' });
    }
  };

  const isVideoSelected = !!selectedClip && 'transform' in selectedClip;
  const trackClipCount = (track: TimelineTrack, typeIndex: number) =>
    track.type === 'video'
      ? clips.filter((c) => c.track === typeIndex).length
      : audioClips.filter((c) => c.track === typeIndex).length;

  // Índice de una pista dentro de su tipo (vídeo: 0,1,2…; audio: 0,1,2…)
  const typeIndexOfTrack = (trackId: string) => {
    const idx = tracks.findIndex((t) => t.id === trackId);
    if (idx < 0) return 0;
    return tracks.slice(0, idx + 1).filter((t) => t.type === tracks[idx].type).length - 1;
  };

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden bg-gray-900 text-white"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!e.dataTransfer.files?.length) return;
        void handleDropMediaFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <input ref={fileInputRef} type="file" accept="video/*,.mkv,.mov,.m4v" multiple className="hidden" onChange={handleFileSelect} />
      <input ref={audioFileInputRef} type="file" accept="audio/*" multiple className="hidden" onChange={handleAudioFileSelect} />

      {/* ===== TOPBAR ===== */}
      <header className="flex h-12 flex-shrink-0 items-center justify-between border-b border-gray-700 bg-gray-800/80 px-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            onClick={() => setActiveView('home')}
            title="Ir al inicio"
            className="flex items-center gap-2 rounded-lg bg-primary-600 px-3 py-1.5 font-bold text-white hover:bg-primary-700"
          >
            EV
          </button>
          <span className="min-w-0 truncate text-sm text-gray-300">
            {currentVideoProject?.name || 'Sin proyecto — importa un vídeo para empezar'}
          </span>
          <button onClick={undo} title="Deshacer (Ctrl+Z)" className="rounded-lg p-2 text-gray-300 hover:bg-gray-700 hover:text-white">
            <Undo2 className="h-4 w-4" />
          </button>
          <button onClick={redo} title="Rehacer (Ctrl+Mayús+Z)" className="rounded-lg p-2 text-gray-300 hover:bg-gray-700 hover:text-white">
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            onClick={saveProject}
            title="Guardar proyecto (Ctrl+S)"
            className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-gray-300 hover:bg-gray-700 hover:text-white"
          >
            <Save className="h-4 w-4" /> Guardar
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-lg bg-gray-700 px-3 py-1.5 text-sm text-white hover:bg-gray-600"
          >
            <Upload className="h-4 w-4" /> Importar vídeo
          </button>
          <button
            onClick={() => audioFileInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-lg bg-gray-700 px-3 py-1.5 text-sm text-white hover:bg-gray-600"
          >
            <Music className="h-4 w-4" /> Importar audio
          </button>
          <button
            onClick={() => setShowExportModal(true)}
            className="flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-700"
          >
            <Download className="h-4 w-4" /> Exportar
          </button>
        </div>
      </header>

      {/* ===== FILA CENTRAL: MEDIOS + MONITOR + INSPECTOR ===== */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* MEDIOS */}
        <aside className="flex w-64 flex-shrink-0 flex-col overflow-hidden border-r border-gray-700 bg-gray-800">
          <div className="flex items-center gap-2 border-b border-gray-700 p-3">
            <Library className="h-4 w-4 text-gray-400" />
            <h3 className="text-sm font-semibold text-gray-100">Medios</h3>
            <span className="ml-auto rounded-full bg-gray-700 px-2 text-xs text-gray-300">{clips.length + audioClips.length}</span>
          </div>
          <div className="flex gap-2 p-3 pb-1">
            <button onClick={() => fileInputRef.current?.click()} className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-gray-700 px-2 py-1.5 text-xs text-white hover:bg-gray-600">
              <Plus className="h-3.5 w-3.5" /> Vídeo
            </button>
            <button onClick={() => audioFileInputRef.current?.click()} className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-gray-700 px-2 py-1.5 text-xs text-white hover:bg-gray-600">
              <Plus className="h-3.5 w-3.5" /> Audio
            </button>
          </div>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3">
            {clips.length === 0 && audioClips.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-500">
                Sin medios todavía.
                <br />
                Importa un vídeo o arrástralo aquí.
              </p>
            ) : (
              <>
                {clips.map((clip) => (
                  <button
                    key={clip.id}
                    draggable
                    onDragStart={(e) => { e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'video', id: clip.id })); e.dataTransfer.effectAllowed = 'move'; }}
                    onClick={() => setSelectedClipId(clip.id)}
                    title="Arrastra a una pista del timeline"
                    className={`flex w-full items-center gap-2 rounded-lg p-2 text-left transition-colors ${
                      selectedClipId === clip.id ? 'border border-primary-500 bg-primary-600/30' : 'hover:bg-gray-700'
                    }`}
                  >
                    <Film className="h-5 w-5 flex-shrink-0 text-blue-400" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{clip.name}</span>
                      <span className="block text-xs text-gray-400">
                        {formatTime(clip.duration)} · {clip.width}×{clip.height}
                      </span>
                    </span>
                  </button>
                ))}
                {audioClips.map((clip) => (
                  <button
                    key={clip.id}
                    draggable
                    onDragStart={(e) => { e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'audio', id: clip.id })); e.dataTransfer.effectAllowed = 'move'; }}
                    onClick={() => setSelectedClipId(clip.id)}
                    title="Arrastra a una pista del timeline"
                    className={`flex w-full items-center gap-2 rounded-lg p-2 text-left transition-colors ${
                      selectedClipId === clip.id ? 'border border-primary-500 bg-primary-600/30' : 'hover:bg-gray-700'
                    }`}
                  >
                    <Music className="h-5 w-5 flex-shrink-0 text-green-400" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{clip.name}</span>
                      <span className="block text-xs text-gray-400">{formatTime(clip.duration)}</span>
                    </span>
                  </button>
                ))}
              </>
            )}
          </div>
          <div className="border-t border-gray-700 p-2">
            <button onClick={() => addTrack('video')} className="flex w-full items-center justify-center gap-1 rounded py-1 text-xs text-gray-400 hover:text-white">
              <Plus className="h-3.5 w-3.5" /> Pista de vídeo
            </button>
            <button onClick={() => addTrack('audio')} className="flex w-full items-center justify-center gap-1 rounded py-1 text-xs text-gray-400 hover:text-white">
              <Plus className="h-3.5 w-3.5" /> Pista de audio
            </button>
          </div>
        </aside>

        {/* MONITOR + TRANSPORTE */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden bg-gray-950">
          <div id="ev-monitor" className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black p-3">
            {previewClip?.fileData ? (
              <div className="relative flex max-h-full max-w-full items-center justify-center" onPointerDown={() => setSelectedTextId(null)}>
              <video
                key={previewClip.id}
                ref={videoRef}
                src={previewClip.fileData}
                className="block max-h-full max-w-full min-h-0 bg-black object-contain"
                style={{
                  transform: `translate(${previewAnim ? previewAnim.x : previewClip.transform?.x || 0}px, ${previewAnim ? previewAnim.y : previewClip.transform?.y || 0}px) rotate(${previewAnim ? previewAnim.rotation : previewClip.rotation || 0}deg) scale(${(previewClip.transform?.scaleX || 1) * (previewAnim?.scale ?? 1) * (previewClip.flipH ? -1 : 1)}, ${(previewClip.transform?.scaleY || 1) * (previewAnim?.scale ?? 1) * (previewClip.flipV ? -1 : 1)})`,
                  opacity: previewClip.opacity,
                  filter: previewFilter,
                }}
                playsInline
                preload="auto"
              />
              {previewOverlayClip && (
                <video
                  key={`lay-${previewOverlayClip.id}`}
                  ref={layerVideoRef}
                  src={previewOverlayClip.fileData}
                  className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                  style={{
                    transform: `translate(${previewOverlayClip.transform?.x || 0}px, ${previewOverlayClip.transform?.y || 0}px) rotate(${previewOverlayClip.rotation || 0}deg) scale(${(previewOverlayClip.transform?.scaleX || 1) * (previewOverlayClip.flipH ? -1 : 1)}, ${(previewOverlayClip.transform?.scaleY || 1) * (previewOverlayClip.flipV ? -1 : 1)})`,
                    opacity: previewOverlayClip.opacity,
                  }}
                  muted
                  playsInline
                  preload="auto"
                />
              )}
              {transitionPreview && (() => {
                const tp = transitionPreview;
                const p = Math.min(1, Math.max(0, tp.p));
                const overlayClip = tp.mainIsB ? tp.a : tp.b;
                const style: React.CSSProperties = { opacity: 1 };
                if (tp.type === 'crossfade' || tp.type === 'zoom') style.opacity = tp.mainIsB ? 1 - p : p;
                if (tp.type === 'dip') style.opacity = 0;
                if (tp.type === 'wipe') style.clipPath = tp.mainIsB ? `inset(0 0 0 ${p * 100}%)` : `inset(0 ${(1 - p) * 100}% 0 0)`;
                if (tp.type === 'slide') style.transform = tp.mainIsB ? `translateX(${-p * 100}%)` : `translateX(${(1 - p) * 100}%)`;
                if (tp.type === 'zoom') style.transform = `scale(${tp.mainIsB ? 1 + p * 0.3 : 1 + (1 - p) * 0.15})`;
                return (
                  <>
                    <video
                      key={`tr-${tp.a.id}-${tp.b.id}`}
                      ref={overlayVideoRef}
                      src={overlayClip.fileData}
                      className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                      style={style}
                      muted
                      playsInline
                      preload="auto"
                    />
                    {tp.type === 'dip' && (
                      <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: 1 - Math.abs(2 * p - 1) }} />
                    )}
                  </>
                );
              })()}
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                {textElementsV
                  .filter((el) => timelinePosition >= el.start && timelinePosition < el.end)
                  .map((el) => (
                    <div
                      key={el.id}
                      className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 cursor-move touch-none select-none whitespace-nowrap rounded px-1 font-semibold ${selectedTextId === el.id ? 'ring-2 ring-primary-400' : ''}`}
                      style={{
                        left: `${el.x}%`,
                        top: `${el.y}%`,
                        fontSize: el.size,
                        color: el.color,
                        opacity: el.opacity,
                        textShadow: '0 1px 6px rgba(0,0,0,0.85)',
                      }}
                      onPointerDown={(e) => handleTextPointerDown(e, el)}
                      onPointerMove={handleTextPointerMove}
                      onPointerUp={endTextDrag}
                      onPointerCancel={endTextDrag}
                      onLostPointerCapture={endTextDrag}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        editTextElement(el);
                      }}
                    >
                      {el.text}
                    </div>
                  ))}
              </div>
              </div>
            ) : (
              <div className="text-center text-gray-500">
                <Film className="mx-auto mb-3 h-12 w-12 opacity-40" />
                <p className="text-sm">Importa un vídeo para verlo aquí</p>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-3 flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-sm text-white hover:bg-primary-700"
                >
                  <Upload className="h-4 w-4" /> Importar vídeo
                </button>
              </div>
            )}
            <audio ref={audioRef} src={previewAudioClip?.fileData || undefined} preload="auto" className="hidden" />
          </div>
          <div className="relative z-20 flex h-11 flex-shrink-0 items-center justify-center gap-1 border-t border-gray-800 bg-gray-900 px-3">
            <button onClick={() => seekTo(0)} title="Ir al inicio" className="rounded-lg p-1.5 text-gray-300 hover:bg-gray-700 hover:text-white">
              <SkipBack className="h-4 w-4" />
            </button>
            <button onClick={() => stepFrame(-30)} title="Retroceder 1 s" className="rounded-lg p-1.5 text-gray-300 hover:bg-gray-700 hover:text-white">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button onClick={() => stepFrame(-1)} title="Un frame atrás" className="rounded-lg p-1.5 text-gray-300 hover:bg-gray-700 hover:text-white">
              <span className="block px-0.5 text-[10px] leading-none">−1f</span>
            </button>
            <button onClick={togglePlay} title={isPlaying ? 'Pausar (Espacio)' : 'Reproducir (Espacio)'} className="rounded-lg bg-primary-600 p-2 text-white hover:bg-primary-700" aria-label={isPlaying ? 'Pausar' : 'Reproducir'}>
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
            <button onClick={() => stepFrame(1)} title="Un frame adelante" className="rounded-lg p-1.5 text-gray-300 hover:bg-gray-700 hover:text-white">
              <span className="block px-0.5 text-[10px] leading-none">+1f</span>
            </button>
            <button onClick={() => stepFrame(30)} title="Avanzar 1 s" className="rounded-lg p-1.5 text-gray-300 hover:bg-gray-700 hover:text-white">
              <ChevronRight className="h-4 w-4" />
            </button>
            <button onClick={() => seekTo(totalDuration)} title="Ir al final" className="rounded-lg p-1.5 text-gray-300 hover:bg-gray-700 hover:text-white">
              <SkipForward className="h-4 w-4" />
            </button>
            <span className="ml-3 font-mono text-sm text-gray-300">
              {formatTime(timelinePosition)} <span className="text-gray-500">/</span> {formatTime(totalDuration)}
            </span>
            <button
              onClick={() => document.getElementById('ev-monitor')?.requestFullscreen?.().catch(() => {})}
              title="Monitor a pantalla completa"
              className="ml-2 rounded-lg p-1.5 text-gray-300 hover:bg-gray-700 hover:text-white"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* INSPECTOR */}
        <aside className="flex w-80 flex-shrink-0 flex-col overflow-hidden border-l border-gray-700 bg-gray-800">
          <div className="flex border-b border-gray-700">
            {(
              [
                ['clip', 'Clip'],
                ['color', 'Color'],
                ['audio', 'Audio'],
                ['texto', 'Texto'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                disabled={id === 'color' && !isVideoSelected}
                onClick={() => setInspectorTab(id)}
                className={`flex-1 px-2 py-2.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40 ${
                  inspectorTab === id ? 'border-b-2 border-primary-500 text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {!selectedClip ? (
            <div className="flex flex-1 items-center justify-center p-4 text-center text-sm text-gray-500">
              Selecciona un clip en Medios o en el timeline para ver sus propiedades
            </div>
          ) : (
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              <div>
                <p className="truncate text-sm font-semibold text-gray-100">{selectedClip.name}</p>
                <p className="mt-0.5 text-xs text-gray-400">
                  {formatTime(selectedClip.duration)} · En timeline {formatTime(selectedClip.startTime)} → {formatTime(selectedClip.endTime)}
                </p>
                <div className="mt-2 flex gap-1.5">
                  <button onClick={splitAtPlayhead} className="flex-1 rounded-lg bg-gray-700 px-2 py-1.5 text-xs text-white hover:bg-gray-600">
                    Dividir en playhead
                  </button>
                  <button onClick={duplicateSelectedClip} className="flex-1 rounded-lg bg-gray-700 px-2 py-1.5 text-xs text-white hover:bg-gray-600">
                    Duplicar
                  </button>
                  <button onClick={deleteSelectedClip} className="flex-1 rounded-lg bg-red-700/80 px-2 py-1.5 text-xs text-white hover:bg-red-600">
                    Eliminar
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <label className="text-xs text-gray-400" htmlFor="ev-clip-track">Pista</label>
                  <select
                    id="ev-clip-track"
                    value={selectedClip.track}
                    onChange={(e) => {
                      const tr = parseInt(e.target.value);
                      const typeTracks = isVideoSelected ? tracks.filter((t) => t.type === 'video') : tracks.filter((t) => t.type === 'audio');
                      if (typeTracks[tr]?.locked) return;
                      if (isVideoSelected) updateClip(selectedClip.id, { track: tr });
                      else updateAudioClip(selectedClip.id, { track: tr });
                    }}
                    className="input-field flex-1 bg-gray-700 text-white"
                    title="Pista del clip (también puedes arrastrarlo arriba/abajo en el timeline)"
                  >
                    {(isVideoSelected ? tracks.filter((t) => t.type === 'video') : tracks.filter((t) => t.type === 'audio')).map((t, i) => (
                      <option key={t.id} value={i}>{t.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {inspectorTab === 'clip' && isVideoSelected && (
                <>
                  <div>
                    <h4 className="mb-2 text-sm font-medium text-gray-200">Transformación</h4>
                    <div className="grid grid-cols-2 gap-2">
                      <DecimalInput value={(selectedClip as VideoClip).transform.x} fallback={0} placeholder="X" ariaLabel="X" onCommit={(n) => updateClip(selectedClip.id, { transform: { ...(selectedClip as VideoClip).transform, x: n } })} />
                      <DecimalInput value={(selectedClip as VideoClip).transform.y} fallback={0} placeholder="Y" ariaLabel="Y" onCommit={(n) => updateClip(selectedClip.id, { transform: { ...(selectedClip as VideoClip).transform, y: n } })} />
                      <DecimalInput value={(selectedClip as VideoClip).transform.scaleX} min={0.1} max={5} fallback={1} placeholder="Escala X" ariaLabel="Escala X" onCommit={(n) => updateClip(selectedClip.id, { transform: { ...(selectedClip as VideoClip).transform, scaleX: n } })} />
                      <DecimalInput value={(selectedClip as VideoClip).transform.scaleY} min={0.1} max={5} fallback={1} placeholder="Escala Y" ariaLabel="Escala Y" onCommit={(n) => updateClip(selectedClip.id, { transform: { ...(selectedClip as VideoClip).transform, scaleY: n } })} />
                    </div>
                    <label className="mt-3 block text-xs text-gray-400">Rotación: {(selectedClip as VideoClip).rotation}°</label>
                    <input type="range" min="-180" max="180" step="1" value={(selectedClip as VideoClip).rotation} onChange={(e) => updateClip(selectedClip.id, { rotation: parseInt(e.target.value) })} className="w-full accent-primary-500" />
                  </div>
                  <div>
                    <h4 className="mb-2 text-sm font-medium text-gray-200">Composición</h4>
                    <label className="block text-xs text-gray-400">Opacidad: {Math.round((selectedClip as VideoClip).opacity * 100)}%</label>
                    <input type="range" min="0" max="1" step="0.01" value={(selectedClip as VideoClip).opacity} onChange={(e) => updateClip(selectedClip.id, { opacity: parseFloat(e.target.value) })} className="w-full accent-primary-500" />
                    <label className="mt-2 flex items-center gap-2 text-sm text-gray-300">
                      <input type="checkbox" checked={(selectedClip as VideoClip).flipH} onChange={(e) => updateClip(selectedClip.id, { flipH: e.target.checked })} className="h-4 w-4 accent-primary-500" /> Voltear horizontal
                    </label>
                    <label className="mt-1 flex items-center gap-2 text-sm text-gray-300">
                      <input type="checkbox" checked={(selectedClip as VideoClip).flipV} onChange={(e) => updateClip(selectedClip.id, { flipV: e.target.checked })} className="h-4 w-4 accent-primary-500" /> Voltear vertical
                    </label>
                  </div>
                  <div>
                    <h4 className="mb-2 text-sm font-medium text-gray-200">Velocidad</h4>
                    <label className="block text-xs text-gray-400">{(selectedClip as VideoClip).speed}×</label>
                    <input type="range" min="0.25" max="4" step="0.25" value={(selectedClip as VideoClip).speed} onChange={(e) => updateClip(selectedClip.id, { speed: parseFloat(e.target.value) })} className="w-full accent-primary-500" />
                  </div>
                  <div>
                    <h4 className="mb-2 text-sm font-medium text-gray-200">Transición con el clip anterior</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {[{ id: 'none', name: 'Ninguna' }, ...TRANSITION_TYPES.filter((t) => t.id !== 'none')].map((t) => {
                        const cur = transitions.get(selectedClip.id);
                        const activeType = cur?.type || 'none';
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              if (t.id === 'none') removeTransition(selectedClip.id);
                              else setTransition(selectedClip.id, { ...(cur || DEFAULT_TRANSITION), type: t.id });
                            }}
                            className={`rounded-md px-2 py-1 text-xs ${activeType === t.id ? 'bg-primary-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}
                          >
                            {t.name}
                          </button>
                        );
                      })}
                    </div>
                    {transitions.get(selectedClip.id) && transitions.get(selectedClip.id)!.type !== 'none' && (() => {
                      const tr = transitions.get(selectedClip.id)!;
                      return (
                        <div className="mt-2 space-y-2">
                          <label className="block text-xs text-gray-400">Duración: {tr.duration.toFixed(1)} s</label>
                          <input
                            type="range" min="0.2" max="3" step="0.1" value={tr.duration}
                            onChange={(e) => setTransition(selectedClip.id, { ...tr, duration: parseFloat(e.target.value) })}
                            className="w-full accent-primary-500"
                          />
                          <p className="text-[11px] text-gray-500">La mezcla ocupa el final del clip anterior y el comienzo de este.</p>
                        </div>
                      );
                    })()}
                  </div>
                  {(selectedClip as VideoClip).track > 0 && (() => {
                    const vc = selectedClip as VideoClip;
                    const ck = vc.chromaKey || { enabled: false, color: '#00ff00', similarity: 0.1, blend: 0.1 };
                    const setCk = (patch: Partial<NonNullable<VideoClip['chromaKey']>>) =>
                      updateClip(vc.id, { chromaKey: { ...ck, ...patch } });
                    return (
                      <div>
                        <h4 className="mb-2 text-sm font-medium text-gray-200">Croma (pantalla verde)</h4>
                        <label className="flex items-center gap-2 text-sm text-gray-300">
                          <input type="checkbox" checked={!!ck.enabled} onChange={(e) => setCk({ enabled: e.target.checked })} className="h-4 w-4 accent-primary-500" />
                          Quitar el fondo verde de esta capa
                        </label>
                        {ck.enabled && (
                          <div className="mt-2 space-y-1">
                            <label className="block text-xs text-gray-400">Similitud: {(ck.similarity ?? 0.1).toFixed(2)}</label>
                            <input type="range" min="0.01" max="0.5" step="0.01" value={ck.similarity ?? 0.1} onChange={(e) => setCk({ similarity: parseFloat(e.target.value) })} className="w-full accent-primary-500" />
                            <label className="block text-xs text-gray-400">Mezcla: {(ck.blend ?? 0.1).toFixed(2)}</label>
                            <input type="range" min="0" max="0.5" step="0.01" value={ck.blend ?? 0.1} onChange={(e) => setCk({ blend: parseFloat(e.target.value) })} className="w-full accent-primary-500" />
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  <div>
                    <h4 className="mb-2 text-sm font-medium text-gray-200">Keyframes (animación)</h4>
                    <div className="flex gap-1.5">
                      <select
                        value={kfProp}
                        onChange={(e) => setKfProp(e.target.value as 'position' | 'scale' | 'rotation')}
                        className="input-field flex-1 bg-gray-700 text-xs text-white"
                        aria-label="Propiedad del keyframe"
                      >
                        <option value="position">Posición (X/Y)</option>
                        <option value="scale">Escala</option>
                        <option value="rotation">Rotación</option>
                      </select>
                      <button
                        type="button"
                        onClick={addKeyframeAtPlayhead}
                        className="rounded-md bg-primary-600 px-2 py-1 text-xs text-white hover:bg-primary-700"
                        title="Añade un keyframe en la posición actual del playhead con el valor actual del clip"
                      >
                        Añadir keyframe
                      </button>
                    </div>
                    {((selectedClip as VideoClip).keyframes || []).length > 0 ? (
                      <div className="mt-2 space-y-1">
                        {(selectedClip as VideoClip).keyframes!.map((k, i) => (
                          <div key={`${k.property}-${k.time}-${i}`} className="flex items-center justify-between rounded bg-gray-700/60 px-2 py-1 text-[11px] text-gray-200">
                            <span>
                              {k.property === 'position' ? 'Posición' : k.property === 'scale' ? 'Escala' : 'Rotación'} @ {Number(k.time).toFixed(2)}s ·{' '}
                              {typeof k.value === 'number' ? Number(k.value).toFixed(2) : `(${Math.round((k.value as any).x)}, ${Math.round((k.value as any).y)})`}
                            </span>
                            <button type="button" onClick={() => removeKeyframe(selectedClip as VideoClip, i)} className="ml-2 text-gray-400 hover:text-white" aria-label="Quitar keyframe">×</button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-[11px] text-gray-500">Sin keyframes. Se animan en el monitor y en el export.</p>
                    )}
                  </div>
                </>
              )}

              {inspectorTab === 'clip' && !isVideoSelected && (
                <p className="text-sm text-gray-400">Este es un clip de audio: ajusta su volumen en la pestaña Audio.</p>
              )}

              {inspectorTab === 'color' && isVideoSelected && (
                <div className="space-y-3">
                  {([
                    { key: 'brightness', label: 'Brillo', min: -100, max: 100 },
                    { key: 'contrast', label: 'Contraste', min: -100, max: 100 },
                    { key: 'saturation', label: 'Saturación', min: -100, max: 100 },
                    { key: 'temperature', label: 'Temperatura', min: -100, max: 100 },
                    { key: 'tint', label: 'Tinte', min: -100, max: 100 },
                    { key: 'vibrance', label: 'Vibración', min: -100, max: 100 },
                    { key: 'sharpen', label: 'Nitidez', min: 0, max: 100 },
                  ] as const).map(({ key, label, min, max }) => (
                    <div key={key}>
                      <label className="mb-1 block text-xs text-gray-400">
                        {label}: <span className="text-white">{(selectedClip as VideoClip).colorGrade?.[key] || 0}</span>
                      </label>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step={1}
                        value={(selectedClip as VideoClip).colorGrade?.[key] || 0}
                        onChange={(e) =>
                          updateClip(selectedClip.id, {
                            colorGrade: { ...((selectedClip as VideoClip).colorGrade || ({} as VideoClip['colorGrade'])), [key]: parseInt(e.target.value) },
                          })
                        }
                        className="w-full accent-primary-500"
                      />
                    </div>
                  ))}
                  <button
                    onClick={() => updateClip(selectedClip.id, { colorGrade: { brightness: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, vibrance: 0, sharpen: 0 } })}
                    className="w-full rounded-lg bg-gray-700 px-2 py-1.5 text-sm text-white hover:bg-gray-600"
                  >
                    Restablecer color
                  </button>
                </div>
              )}

              {inspectorTab === 'color' && !isVideoSelected && (
                <p className="text-sm text-gray-400">Este es un clip de audio: el color se aplica a clips de vídeo.</p>
              )}

              {inspectorTab === 'texto' && (
                <div className="space-y-3">
                  <p className="text-xs text-gray-400">El texto aparece sobre el monitor y se quema en el export. Se añade en el playhead ({formatTime(timelinePosition)}). Arrastra el texto en el monitor para moverlo de sitio, y en su línea del timeline para cambiar cuándo aparece y cuánto dura.</p>
                  <input
                    type="text"
                    value={newText}
                    onChange={(e) => setNewText(e.target.value)}
                    placeholder="Escribe el texto…"
                    className="input-field w-full bg-gray-700 text-white"
                  />
                  <div className="flex items-center gap-2">
                    <input type="color" value={newTextColor} onChange={(e) => setNewTextColor(e.target.value)} className="h-8 w-10 cursor-pointer rounded border-0 p-0" aria-label="Color del texto" />
                    <input type="range" min={12} max={72} step={1} value={newTextSize} onChange={(e) => setNewTextSize(parseInt(e.target.value))} className="flex-1 accent-primary-500" aria-label="Tamaño del texto" />
                    <span className="w-10 text-right font-mono text-xs text-gray-400">{newTextSize}px</span>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={addTextElement} className="btn-primary flex-1 px-2 py-1.5 text-sm">Añadir texto (3 s)</button>
                    <button onClick={() => srtInputRef.current?.click()} className="btn-secondary flex-1 px-2 py-1.5 text-sm">Importar .srt</button>
                  </div>
                  <input ref={srtInputRef} type="file" accept=".srt" className="hidden" onChange={handleSrtImport} />
                  {textElementsV.length === 0 ? (
                    <p className="text-xs text-gray-500">Sin textos todavía.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {textElementsV.map((el) => (
                        <div key={el.id}>
                          <div
                            className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 ${selectedTextId === el.id ? 'bg-primary-600/40' : 'bg-gray-700/60'}`}
                            onClick={() => {
                              setSelectedTextId(el.id);
                              seekTo(el.start);
                            }}
                          >
                            <span className="min-w-0 flex-1 truncate text-sm text-gray-200">{el.text}</span>
                            <span className="flex-shrink-0 font-mono text-[11px] text-gray-400">
                              {formatTime(el.start)} → {formatTime(el.end)}
                            </span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                editTextElement(el);
                              }}
                              className="flex-shrink-0 rounded px-1.5 py-0.5 text-xs text-primary-300 hover:bg-primary-600/30"
                              aria-label={`Editar texto ${el.text}`}
                              title="Editar texto"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setTextElementsV((prev) => prev.filter((x) => x.id !== el.id));
                                if (selectedTextId === el.id) setSelectedTextId(null);
                              }}
                              className="flex-shrink-0 rounded px-1.5 py-0.5 text-xs text-red-300 hover:bg-red-600/30"
                              aria-label={`Borrar texto ${el.text}`}
                            >
                              ×
                            </button>
                          </div>
                          {selectedTextId === el.id && (
                            <div className="mt-1 space-y-2 px-0.5">
                              <div>
                                <label className="mb-0.5 block text-[11px] text-gray-400">Texto</label>
                                <input
                                  id={`text-edit-${el.id}`}
                                  type="text"
                                  value={el.text}
                                  onChange={(e) => updateTextElement(el.id, { text: e.target.value })}
                                  onBlur={(e) => {
                                    // Texto vacío al salir del campo: fuera (nada de clips fantasma)
                                    if (!e.target.value.trim()) {
                                      setTextElementsV((prev) => prev.filter((x) => x.id !== el.id));
                                      if (selectedTextId === el.id) setSelectedTextId(null);
                                    }
                                  }}
                                  placeholder="Texto de este clip…"
                                  aria-label="Contenido del texto"
                                  className="input-field w-full bg-gray-700 text-white"
                                />
                              </div>
                              <div className="flex items-center gap-2">
                                <input type="color" value={el.color} onChange={(e) => updateTextElement(el.id, { color: e.target.value })} className="h-8 w-10 cursor-pointer rounded border-0 p-0" aria-label="Color del texto creado" />
                                <input type="range" min={12} max={72} step={1} value={el.size} onChange={(e) => updateTextElement(el.id, { size: parseInt(e.target.value) })} className="flex-1 accent-primary-500" aria-label="Tamaño del texto creado" />
                                <span className="w-10 text-right font-mono text-xs text-gray-400">{el.size}px</span>
                              </div>
                              <div>
                                <label className="mb-0.5 block text-[11px] text-gray-400">Opacidad: {Math.round(el.opacity * 100)}%</label>
                                <input type="range" min={5} max={100} step={1} value={Math.round(el.opacity * 100)} onChange={(e) => updateTextElement(el.id, { opacity: parseInt(e.target.value) / 100 })} className="w-full accent-primary-500" aria-label="Opacidad del texto creado" />
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="mb-0.5 block text-[11px] text-gray-400">Inicio (s)</label>
                                  <DecimalInput
                                    value={Math.round(el.start * 20) / 20}
                                    min={0}
                                    max={Math.max(0, totalDuration - (el.end - el.start))}
                                    fallback={el.start}
                                    placeholder="Inicio"
                                    ariaLabel="Inicio del texto en segundos"
                                    onCommit={(n) => {
                                      // Mover el inicio conserva la duración (como arrastrar en la lane)
                                      const dur = el.end - el.start;
                                      const ns = Math.max(0, Math.min(n, Math.max(0, totalDuration - dur)));
                                      updateTextElement(el.id, { start: ns, end: ns + dur });
                                    }}
                                  />
                                </div>
                                <div>
                                  <label className="mb-0.5 block text-[11px] text-gray-400">Duración (s)</label>
                                  <DecimalInput
                                    value={Math.round((el.end - el.start) * 20) / 20}
                                    min={0.1}
                                    max={Math.max(0.1, totalDuration - el.start)}
                                    fallback={el.end - el.start}
                                    placeholder="Duración"
                                    ariaLabel="Duración del texto en segundos"
                                    onCommit={(n) => updateTextElement(el.id, { end: Math.min(totalDuration, el.start + n) })}
                                  />
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {inspectorTab === 'audio' && (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs text-gray-400">Volumen: {Math.round(selectedClip.volume * 100)}%</label>
                    <input type="range" min="0" max="2" step="0.01" value={selectedClip.volume} onChange={(e) => updateSelectedClip({ volume: parseFloat(e.target.value) })} className="w-full accent-primary-500" />
                  </div>
                  <label className="flex items-center gap-2 text-sm text-gray-300">
                    <input type="checkbox" checked={selectedClip.muted} onChange={(e) => updateSelectedClip({ muted: e.target.checked })} className="h-4 w-4 accent-primary-500" /> Silenciar clip
                  </label>
                  {!isVideoSelected && (
                    <>
                      <div>
                        <label className="mb-1 block text-xs text-gray-400">Fundido de entrada: {(selectedClip as AudioClip).fadeIn.toFixed(1)} s</label>
                        <input type="range" min="0" max="5" step="0.1" value={(selectedClip as AudioClip).fadeIn} onChange={(e) => updateAudioClip(selectedClip.id, { fadeIn: parseFloat(e.target.value) })} className="w-full accent-primary-500" />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-gray-400">Fundido de salida: {(selectedClip as AudioClip).fadeOut.toFixed(1)} s</label>
                        <input type="range" min="0" max="5" step="0.1" value={(selectedClip as AudioClip).fadeOut} onChange={(e) => updateAudioClip(selectedClip.id, { fadeOut: parseFloat(e.target.value) })} className="w-full accent-primary-500" />
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* ===== TIMELINE (abajo, a todo ancho) ===== */}
      <section className="flex h-[300px] flex-shrink-0 flex-col border-t border-gray-700 bg-gray-900">
        <div className="flex h-10 flex-shrink-0 items-center gap-1 overflow-x-auto border-b border-gray-700 bg-gray-800 px-2">
          {[
            { id: 'select' as const, icon: MousePointer, label: 'Selección', shortcut: 'V' },
            { id: 'trim' as const, icon: Scissors, label: 'Recortar', shortcut: 'T' },
            { id: 'split' as const, icon: Scissors, label: 'Dividir', shortcut: 'C' },
            { id: 'slip' as const, icon: Sliders, label: 'Slip', shortcut: 'B' },
          ].map((tool) => (
            <button
              key={tool.id}
              onClick={() => setActiveTool(tool.id)}
              title={`${tool.label} (${tool.shortcut})`}
              aria-pressed={activeTool === tool.id}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors ${
                activeTool === tool.id ? 'bg-primary-600 text-white' : 'text-gray-300 hover:bg-gray-700 hover:text-white'
              }`}
            >
              <tool.icon className="h-4 w-4" /> {tool.label}
            </button>
          ))}
          <span className="mx-1 h-5 w-px bg-gray-600" />
          <button
            onClick={() => setSnapEnabled((s) => !s)}
            title="Ajustar a bordes (snap)"
            aria-pressed={snapEnabled}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors ${snapEnabled ? 'bg-primary-600/30 text-white' : 'text-gray-400 hover:bg-gray-700 hover:text-white'}`}
          >
            {snapEnabled ? <Link2 className="h-4 w-4" /> : <Unlink2 className="h-4 w-4" />} Snap
          </button>
          <span className="mx-1 h-5 w-px bg-gray-600" />
          <button onClick={() => zoomTimelineTo(timelineScale / 1.2)} title="Alejar timeline" className="rounded-lg p-1.5 text-gray-300 hover:bg-gray-700 hover:text-white">
            <ZoomOut className="h-4 w-4" />
          </button>
          <input
            type="range"
            min={TIMELINE_ZOOM_MIN}
            max={TIMELINE_ZOOM_MAX}
            step="1"
            value={timelineScale}
            onChange={(e) => zoomTimelineTo(parseInt(e.target.value))}
            className="w-28 accent-primary-500"
            aria-label="Zoom del timeline"
          />
          <button onClick={() => zoomTimelineTo(timelineScale * 1.2)} title="Acercar timeline" className="rounded-lg p-1.5 text-gray-300 hover:bg-gray-700 hover:text-white">
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>

        <div ref={timelineScrollRef} className="flex min-h-0 flex-1 overflow-auto">
          <div className="relative" style={{ width: 'max-content', minWidth: '100%' }}>
            {/* Ruler con cabecera de pista alineada */}
            <div className="relative flex h-8 border-b border-gray-700 bg-gray-800">
              <div className="flex w-36 flex-shrink-0 items-center px-2 text-[11px] uppercase tracking-wide text-gray-500">Pistas</div>
              <div ref={rulerRef} onClick={handleRulerClick} className="relative flex-shrink-0 overflow-hidden" style={{ width: timeToPixel(totalDuration) + 200 }}>
                <div style={{ width: timeToPixel(totalDuration) + 200, height: '100%' }} className="relative">
                  {Array.from({ length: Math.ceil(totalDuration) + 1 }, (_, i) => i).map((sec) => (
                    <div key={sec} className="absolute bottom-0 top-0 w-px bg-gray-600" style={{ left: timeToPixel(sec) }} />
                  ))}
                  {Array.from({ length: Math.ceil(totalDuration / 5) + 1 }, (_, i) => i * 5).map((sec) => (
                    <div key={`label-${sec}`} className="absolute left-[2px] top-1 font-mono text-[11px] text-gray-400" style={{ left: timeToPixel(sec) + 2 }}>
                      {formatTime(sec)}
                    </div>
                  ))}
                  <motion.div
                    className="pointer-events-none absolute bottom-0 top-0 z-10 w-1 bg-primary-400"
                    style={{ left: timeToPixel(timelinePosition) }}
                    animate={{ left: timeToPixel(timelinePosition) }}
                    transition={{ duration: isPlaying ? 0 : 0.05, ease: 'linear' }}
                  />
                </div>
              </div>
            </div>

            {/* Pistas */}
            <div className="relative" style={{ minHeight: tracks.length * 64 }}>
              {tracks.map((track, trackIndex) => (
                <React.Fragment key={track.id}>
                <motion.div
                  key={track.id}
                  layout
                  className={`relative flex border-b border-gray-800 ${track.locked ? 'opacity-50' : ''}`}
                  style={{ height: track.type === 'video' ? 64 : 48 }}
                >
                  <div className="flex w-36 flex-shrink-0 flex-col justify-center gap-1 border-r border-gray-700 bg-gray-800 px-2 py-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => toggleTrackVisibility(track.id)}
                        title={track.visible ? 'Ocultar pista' : 'Mostrar pista'}
                        aria-label={`${track.visible ? 'Ocultar' : 'Mostrar'} pista ${track.name}`}
                        className="rounded p-1 text-gray-300 hover:bg-gray-700"
                      >
                        {track.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-gray-500" />}
                      </button>
                      <button
                        onClick={() => toggleTrackLock(track.id)}
                        title={track.locked ? 'Desbloquear pista' : 'Bloquear pista'}
                        aria-label={`${track.locked ? 'Desbloquear' : 'Bloquear'} pista ${track.name}`}
                        className={`rounded p-1 hover:bg-gray-700 ${track.locked ? 'text-amber-400' : 'text-gray-300'}`}
                      >
                        <Lock className="h-3.5 w-3.5" />
                      </button>
                      <span className={`whitespace-nowrap text-xs font-medium ${track.type === 'video' ? 'text-blue-400' : 'text-green-400'}`}>{track.name}</span>
                      <span className="ml-auto whitespace-nowrap text-[11px] text-gray-500">{trackClipCount(track, typeIndexOfTrack(track.id))} clips</span>
                      <button
                        onClick={() => deleteTrack(track.id)}
                        disabled={track.locked || tracks.filter((t) => t.type === track.type).length <= 1}
                        title={track.locked ? 'Pista bloqueada: desbloquéala para eliminarla' : tracks.filter((t) => t.type === track.type).length <= 1 ? 'Debe quedar al menos una pista de este tipo' : 'Eliminar pista (borra sus clips; Deshacer lo revierte)'}
                        aria-label={`Eliminar pista ${track.name}`}
                        className="rounded p-1 text-gray-400 hover:bg-red-600/30 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setTracks((prev) => prev.map((t) => (t.id === track.id ? { ...t, muted: !t.muted } : t)))}
                        title={track.muted ? 'Activar sonido de la pista' : 'Silenciar pista'}
                        aria-label={`${track.muted ? 'Activar' : 'Silenciar'} pista ${track.name}`}
                        className="rounded p-0.5 text-gray-300 hover:bg-gray-700"
                      >
                        {track.muted ? <VolumeX className="h-3.5 w-3.5 text-red-400" /> : <Volume2 className="h-3.5 w-3.5 text-gray-400" />}
                      </button>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.01"
                        value={track.volume}
                        aria-label={`Volumen pista ${track.name}`}
                        onChange={(e) => setTracks((prev) => prev.map((t) => (t.id === track.id ? { ...t, volume: parseFloat(e.target.value) } : t)))}
                        className="h-1 w-full accent-primary-500"
                      />
                    </div>
                  </div>
                  <div
                    className={`relative flex-shrink-0 ${!track.visible ? 'opacity-40' : ''}`}
                    style={{ width: timeToPixel(totalDuration) + 200 }}
                    onClick={handleTimelineClick}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (e.dataTransfer.files?.length) { void handleDropMediaFiles(Array.from(e.dataTransfer.files)); return; }
                      let data: { kind?: string; id?: string } = {};
                      try { data = JSON.parse(e.dataTransfer.getData('text/plain') || '{}'); } catch { return; }
                      if (!data.id || data.kind !== track.type || track.locked) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const dropTime = Math.max(0, (e.clientX - rect.left) / timelineScale);
                      const targets = snapTargetsByClip[data.id] ?? [];
                      const snapped = targets.length
                        ? targets.reduce((prev, curr) => (Math.abs(curr - dropTime) < Math.abs(prev - dropTime) ? curr : prev))
                        : dropTime;
                      const startTime = Math.abs(snapped - dropTime) < 10 / timelineScale ? snapped : dropTime;
                      const typeIdx = typeIndexOfTrack(track.id);
                      if (data.kind === 'video') {
                        const c = clips.find((x) => x.id === data.id);
                        if (c) { setSelectedClipId(c.id); updateClip(c.id, { track: typeIdx, startTime, endTime: startTime + (c.endTime - c.startTime) }); }
                      } else {
                        const c = audioClips.find((x) => x.id === data.id);
                        if (c) { setSelectedClipId(c.id); updateAudioClip(c.id, { track: typeIdx, startTime, endTime: startTime + (c.endTime - c.startTime) }); }
                      }
                    }}
                  >
                    {track.type === 'video'
                      ? clips
                          .filter((c) => c.track === typeIndexOfTrack(track.id))
                          .map((clip) => (
                            <VideoClipItem
                              key={clip.id}
                              clip={clip}
                              selected={selectedClipId === clip.id}
                              timelineScale={timelineScale}
                              timeToPixel={timeToPixel}
                              transition={transitions.get(clip.id)}
                              onSelect={() => setSelectedClipId(clip.id)}
                              onSplit={(time) => splitClip(clip.id, time)}
                              onTrim={(start, end) => {
                              const sp = clip.speed || 1;
                              const inP = Math.max(0, Math.min(clip.duration, clip.inPoint + (start - clip.startTime) * sp));
                              const outP = Math.max(inP + 0.1, Math.min(clip.duration, clip.outPoint + (end - clip.endTime) * sp));
                              updateClip(clip.id, { startTime: start, endTime: end, inPoint: inP, outPoint: outP });
                            }}
                              onMove={(newStart, newTrack) => {
                                const vt = tracksRef.current.filter((t) => t.type === 'video');
                                const destTrack = newTrack != null && vt[newTrack] && !vt[newTrack].locked ? newTrack : clip.track;
                                updateClip(clip.id, { startTime: newStart, endTime: newStart + (clip.endTime - clip.startTime), track: destTrack });
                              }}
                              onSlip={(newIn) => updateClip(clip.id, { inPoint: newIn, outPoint: newIn + (clip.outPoint - clip.inPoint) })}
                              snapTargets={snapTargetsByClip[clip.id] ?? []}
                              activeTool={activeTool}
                              trackCount={tracks.filter((t) => t.type === 'video').length}
                            />
                          ))
                      : audioClips
                          .filter((c) => c.track === typeIndexOfTrack(track.id))
                          .map((clip) => (
                            <AudioClipItem
                              key={clip.id}
                              clip={clip}
                              selected={selectedClipId === clip.id}
                              timelineScale={timelineScale}
                              timeToPixel={timeToPixel}
                              onTrim={(start, end) => {
                              const inP = Math.max(0, Math.min(clip.duration, clip.inPoint + (start - clip.startTime)));
                              const outP = Math.max(inP + 0.1, Math.min(clip.duration, clip.outPoint + (end - clip.endTime)));
                              updateAudioClip(clip.id, { startTime: start, endTime: end, inPoint: inP, outPoint: outP });
                            }}
                              onMove={(newStart, newTrack) => {
                                const at = tracksRef.current.filter((t) => t.type === 'audio');
                                const destTrack = newTrack != null && at[newTrack] && !at[newTrack].locked ? newTrack : clip.track;
                                updateAudioClip(clip.id, { startTime: newStart, endTime: newStart + (clip.endTime - clip.startTime), track: destTrack });
                              }}
                              onSlip={(newIn) => updateAudioClip(clip.id, { inPoint: newIn, outPoint: newIn + (clip.outPoint - clip.inPoint) })}
                              onSplit={(time) => splitAudioClip(clip.id, time)}
                              activeTool={activeTool}
                              trackCount={tracks.filter((t) => t.type === 'audio').length}
                              snapTargets={snapTargetsByClip[clip.id] ?? []}
                              peaks={peaksById[clip.id] || clip.peaks}
                            />
                          ))}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg border-2 border-dashed border-gray-600/30 text-[11px] text-gray-500" style={{ opacity: 0.5 }}>
                      Arrastra clips aquí
                    </div>
                  </div>
                </motion.div>
                {/* Línea de textos tras la última pista de vídeo: un clip por texto */}
                {track.type === 'video' && tracks.filter((t) => t.type === 'video').pop()?.id === track.id && (
                  <div className="relative flex border-b border-gray-800" style={{ height: Math.max(36, textRows.count * 28 + 8) }}>
                    <div className="flex w-36 flex-shrink-0 items-center gap-1.5 border-r border-gray-700 bg-gray-800 px-2">
                      <Type className="h-3.5 w-3.5 text-purple-400" />
                      <span className="whitespace-nowrap text-xs font-medium text-purple-400">Textos</span>
                      <span className="ml-auto whitespace-nowrap text-[11px] text-gray-500">{textElementsV.length} textos</span>
                    </div>
                    <div
                      className="relative flex-shrink-0"
                      style={{ width: timeToPixel(totalDuration) + 200 }}
                      onClick={handleTimelineClick}
                    >
                      {textElementsV.map((el) => {
                        const active = timelinePosition >= el.start && timelinePosition < el.end;
                        const sel = selectedTextId === el.id;
                        const row = textRows.rowOf.get(el.id) ?? 0;
                        return (
                          <div
                            key={el.id}
                            title={`Texto: ${el.text} (${el.start.toFixed(1)}s → ${el.end.toFixed(1)}s). Arrastra para moverlo en el tiempo; tira de los bordes para cambiar cuánto dura.`}
                            className={`absolute flex cursor-grab touch-none items-center overflow-hidden rounded active:cursor-grabbing ${active ? 'bg-purple-500' : 'bg-purple-700/80'} ${sel ? 'z-10 ring-2 ring-white/90' : ''}`}
                            style={{ left: timeToPixel(el.start), width: Math.max(10, timeToPixel(el.end - el.start)), top: row * 28 + 4, height: 24 }}
                            onPointerDown={(e) => handleTextClipDown(e, el)}
                            onPointerMove={handleTextClipMove}
                            onPointerUp={handleTextClipUp}
                            onPointerCancel={handleTextClipUp}
                            onLostPointerCapture={handleTextClipUp}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              editTextElement(el);
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="pointer-events-none absolute bottom-0 left-0 top-0 flex w-2.5 items-center justify-center">
                              <span className="h-3 w-0.5 rounded-full bg-white/70" />
                            </div>
                            <span className="min-w-0 flex-1 truncate px-3 text-[11px] font-medium text-white">{el.text}</span>
                            <span className="flex-shrink-0 pr-3 text-[10px] text-white/70">{(el.end - el.start).toFixed(1)}s</span>
                            <div className="pointer-events-none absolute bottom-0 right-0 top-0 flex w-2.5 items-center justify-center">
                              <span className="h-3 w-0.5 rounded-full bg-white/70" />
                            </div>
                          </div>
                        );
                      })}
                      {textElementsV.length === 0 && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] text-gray-500">
                          Añade un texto en la pestaña Texto y aparecerá aquí como clip
                        </div>
                      )}
                    </div>
                  </div>
                )}
                </React.Fragment>
              ))}
              <motion.div
                className="pointer-events-none absolute bottom-0 top-0 z-20 w-1 bg-primary-400"
                style={{ left: 144 + timeToPixel(timelinePosition) }}
                animate={{ left: 144 + timeToPixel(timelinePosition) }}
                transition={{ duration: isPlaying ? 0 : 0.05, ease: 'linear' }}
              />
            </div>
          </div>
        </div>
      </section>

        {/* ===== MODAL EXPORT ===== */}
        <AnimatePresence>
          {showExportModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/70 flex items-center justify-center z-50"
              onClick={() => { if (!exporting) setShowExportModal(false); }}
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-gray-800 rounded-xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto"
                onClick={e => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-bold">Exportar video</h2>
                  <button onClick={() => { if (!exporting) setShowExportModal(false); }} disabled={exporting} className="text-gray-400 hover:text-white disabled:cursor-not-allowed disabled:opacity-40">×</button>
                </div>

                <div className="space-y-4 mb-6">
                  <h3 className="font-semibold">Presets</h3>
                  <div className="grid grid-cols-2 gap-3 max-h-64 overflow-y-auto">
                    {EXPORT_PRESETS.map(preset => (
                      <motion.button
                        key={preset.id}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => setSelectedExportPreset(preset)}
                        className={`p-4 rounded-lg text-left border-2 transition-colors ${
                          selectedExportPreset.id === preset.id
                            ? 'border-primary-500 bg-primary-600/20'
                            : 'border-gray-700 hover:border-gray-600'
                        }`}
                      >
                        <div className="font-medium">{preset.name}</div>
                        <div className="text-sm text-gray-400">{preset.width}×{preset.height} @ {preset.fps}fps</div>
                        <div className="text-xs text-gray-500 mt-1">{preset.description}</div>
                      </motion.button>
                    ))}
                  </div>
                </div>

                {selectedExportPreset.id === 'custom' && (
                  <div className="space-y-3 mb-6 p-4 bg-gray-700/50 rounded-lg">
                    <h3 className="font-semibold mb-3">Configuración personalizada</h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-gray-400 mb-1">Ancho</label>
                        <DecimalInput value={selectedExportPreset.width} min={16} max={7680} fallback={1920} placeholder="Ancho" ariaLabel="Ancho" onCommit={(n) => setSelectedExportPreset((prev) => ({ ...prev, width: Math.round(n) }))} />
                      </div>
                      <div>
                        <label className="block text-gray-400 mb-1">Alto</label>
                        <DecimalInput value={selectedExportPreset.height} min={16} max={4320} fallback={1080} placeholder="Alto" ariaLabel="Alto" onCommit={(n) => setSelectedExportPreset((prev) => ({ ...prev, height: Math.round(n) }))} />
                      </div>
                      <div>
                        <label className="block text-gray-400 mb-1">FPS</label>
                        <DecimalInput value={selectedExportPreset.fps} min={1} max={240} fallback={30} placeholder="FPS" ariaLabel="FPS" onCommit={(n) => setSelectedExportPreset((prev) => ({ ...prev, fps: Math.round(n) }))} />
                      </div>
                      <div>
                        <label className="block text-gray-400 mb-1">Bitrate (kbps)</label>
                        <DecimalInput value={selectedExportPreset.bitrate} min={100} max={200000} fallback={15000} placeholder="Bitrate (kbps)" ariaLabel="Bitrate (kbps)" onCommit={(n) => setSelectedExportPreset((prev) => ({ ...prev, bitrate: Math.round(n) }))} />
                      </div>
                      <div>
                        <label className="block text-gray-400 mb-1">Codec</label>
                        <select value={selectedExportPreset.codec} onChange={(e) => setSelectedExportPreset((prev) => ({ ...prev, codec: e.target.value as ExportPreset['codec'] }))} className="input-field w-full bg-gray-700 text-white">
                          <option value="h264">H.264</option>
                          <option value="hevc">H.265 (HEVC)</option>
                          <option value="vp9">VP9</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-4 border-t border-gray-700">
                  <button onClick={() => setShowExportModal(false)} disabled={exporting} className="btn-secondary px-4 py-2 disabled:cursor-not-allowed disabled:opacity-40">Cancelar</button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => handleExport(selectedExportPreset)}
                    disabled={exporting}
                    className="btn-primary px-6 py-2 flex items-center gap-2"
                  >
                    {exporting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Exportando... {exportProgress}%
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" />
                        Exportar
                      </>
                    )}
                  </motion.button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Toast notifications handled by ToastProvider */}
    </div>
  );
}

// ============================================
// SUB-COMPONENTES
// ============================================

// Campo numérico decimal: guarda el texto mientras escribes (“1.” no se
// pierde) y confirma el número al salir o pulsar Enter.
function DecimalInput({ value, min, max, fallback, placeholder, ariaLabel, onCommit }: {
  value: number; min?: number; max?: number; fallback: number; placeholder: string; ariaLabel: string;
  onCommit: (n: number) => void;
}) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setText(String(value)); }, [value, focused]);
  const commit = () => {
    if (!text.trim()) { setText(String(value)); return; }
    const parsed = parseFloat(text.trim().replace(',', '.'));
    let n = Number.isNaN(parsed) ? fallback : parsed;
    if (min != null) n = Math.max(min, n);
    if (max != null) n = Math.min(max, n);
    onCommit(n);
    setText(String(n));
  };
  return (
    <input
      type="text"
      inputMode="decimal"
      placeholder={placeholder}
      aria-label={ariaLabel}
      value={text}
      onFocus={() => setFocused(true)}
      onBlur={() => { setFocused(false); commit(); }}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      className="input-field bg-gray-700 text-white"
    />
  );
}

// Video Clip en timeline
const VideoClipItem = React.memo(function VideoClipItem({
  clip, selected, timelineScale, timeToPixel, transition,
  onSelect, onSplit, onTrim, onMove,
  onSlip, snapTargets, activeTool, trackCount
}: {
  clip: VideoClip;
  selected: boolean;
  timelineScale: number;
  timeToPixel: (time: number) => number;
  transition: Transition | undefined;
  onSelect: () => void;
  onSplit: (time: number) => void;
  onTrim: (start: number, end: number) => void;
  onMove: (newStart: number, newTrack?: number) => void;
  onSlip?: (newInPoint: number) => void;
  snapTargets: number[];
  activeTool: string;
  trackCount: number;
}) {
  const width = timeToPixel(clip.endTime - clip.startTime);
  const left = timeToPixel(clip.startTime);
  const [splitHoverX, setSplitHoverX] = useState<number | null>(null);

  const handleMouseDown = (e: React.MouseEvent, edge: 'left' | 'right' | 'move') => {
    e.stopPropagation();
    e.preventDefault();
    onSelect();

    const startX = e.clientX;
    const startY = e.clientY;
    const clipStart = clip.startTime;
    const clipEnd = clip.endTime;
    const clipInPoint = clip.inPoint;
    const clipOutPoint = clip.outPoint;

    const applySnap = (t: number) => {
      if (snapTargets.length === 0) return t;
      const snapped = snapTargets.reduce((prev, curr) =>
        Math.abs(curr - t) < Math.abs(prev - t) ? curr : prev
      );
      return Math.abs(snapped - t) < 10 / timelineScale ? snapped : t;
    };

    const handleMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - startX;
      const dt = dx / timelineScale;

      if (edge === 'move') {
        if (activeTool === 'slip' && onSlip) {
          const len = clipOutPoint - clipInPoint;
          const maxIn = Math.max(0, clip.duration - len);
          onSlip(Math.max(0, Math.min(maxIn, clipInPoint + dt)));
          return;
        }
        if (activeTool === 'trim') return; // con Recortar, el cuerpo no mueve
        let newStart = clipStart + dt;
        const snappedStart = applySnap(newStart);
        const snappedEndShift = applySnap(clipEnd + dt) - clipEnd;
        newStart = Math.abs(applySnap(clipEnd + dt) - (clipEnd + dt)) < Math.abs(snappedStart - (clipStart + dt))
          ? clipStart + snappedEndShift
          : snappedStart;
        const newTrack = Math.max(0, Math.min(trackCount - 1, clip.track + Math.round((e.clientY - startY) / 64)));
        onMove(Math.max(0, newStart), newTrack);
      } else if (edge === 'left') {
        const newInPoint = clipInPoint + dt * (clip.speed || 1);
        const newStart = applySnap(clipStart + dt);
        if (newInPoint >= 0 && newInPoint <= clip.duration && newStart >= 0 && newStart < clipEnd - 0.1) {
          onTrim(newStart, clipEnd);
        }
      } else if (edge === 'right') {
        const newOutPoint = clipOutPoint + dt * (clip.speed || 1);
        const newEnd = applySnap(clipEnd + dt);
        if (newOutPoint <= clip.duration && newEnd > clipStart + 0.1) {
          onTrim(clipStart, newEnd);
        }
      }
    };
    
    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
    
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  return (
    <div
      className={`absolute top-1 bottom-1 rounded-lg transition-all ${
        activeTool === 'split' ? 'cursor-crosshair' : activeTool === 'trim' ? 'cursor-default' : 'cursor-pointer'
      } ${
        selected ? 'ring-2 ring-primary-400 shadow-lg' : ''
      } ${clip.muted ? 'opacity-50' : ''}`}
      style={{ left, width: Math.max(width, 2), height: 'calc(100% - 2px)' }}
      onClick={onSelect}
      onContextMenu={e => e.preventDefault()}
      onMouseDown={activeTool === 'split' ? (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const rel = (e.clientX - rect.left) / timelineScale;
        if (rel > 0 && rel < clip.endTime - clip.startTime) {
          e.preventDefault();
          e.stopPropagation();
          onSelect();
          onSplit(clip.startTime + rel);
        }
      } : undefined}
      onMouseMove={activeTool === 'split' ? (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setSplitHoverX(e.clientX - rect.left);
      } : undefined}
      onMouseLeave={() => setSplitHoverX(null)}
    >
      {/* Thumbnail / Preview */}
      <div className="absolute inset-0 bg-gray-700 overflow-hidden rounded-lg">
        <video
          src={clip.fileData}
          className="w-full h-full object-cover opacity-30"
          muted
          preload="metadata"
        />
        {clip.colorGrade && (
          <div className="absolute inset-0 bg-black/20 pointer-events-none" />
        )}
      </div>
      
      {/* Clip Info */}
      <div className="absolute top-0 left-1 right-1 h-5 flex items-center justify-between px-1 pointer-events-none">
        <span className="text-xs font-medium text-white truncate pr-2">{clip.name}</span>
        <span className="text-xs text-gray-400 font-mono">{clip.endTime - clip.startTime > 60 
          ? `${Math.floor((clip.endTime - clip.startTime)/60)}:${((clip.endTime - clip.startTime)%60).toFixed(1).padStart(4,'0')}`
          : `${(clip.endTime - clip.startTime).toFixed(1)}s`}</span>
      </div>
      
      {/* Speed indicator */}
      {clip.speed !== 1 && (
        <div className="absolute bottom-0 left-1 right-1 h-4 bg-primary-600/80 text-white text-xs flex items-center justify-center px-1">
          {clip.speed}x
        </div>
      )}
      
      {/* Transition */}
      {transition && transition.type !== 'none' && (
        <div 
          className="absolute top-0 bottom-0 w-4 flex items-center justify-center bg-gradient-to-r from-transparent via-primary-400/50 to-transparent"
          style={{ left: transition.alignment === 'end' ? width - 20 : transition.alignment === 'start' ? 0 : width/2 - 10 }}
          title={`${transition.type} ${transition.duration}s`}
        >
          <span className="rounded bg-black/60 px-0.5 text-[9px] font-bold leading-tight text-white">fx</span>
        </div>
      )}
      
      {/* Resize handles */}
      <div
        className="absolute left-0 top-0 bottom-0 w-3 cursor-w-resize hover:bg-primary-400/50"
        onMouseDown={e => handleMouseDown(e, 'left')}
      />
      <div
        className="absolute right-0 top-0 bottom-0 w-3 cursor-e-resize hover:bg-primary-400/50"
        onMouseDown={e => handleMouseDown(e, 'right')}
      />
      <div
        className="absolute top-0 left-2 right-2 h-4 cursor-move hover:bg-primary-400/30"
        onMouseDown={e => handleMouseDown(e, 'move')}
      />
      
      {/* Split tool: línea en el punto exacto donde se va a dividir */}
      {activeTool === 'split' && splitHoverX != null && (
        <div className="absolute top-0 bottom-0 w-px bg-red-400 pointer-events-none"
          style={{ left: splitHoverX }} />
      )}
    </div>
  );
}, (prev, next) => prev.clip === next.clip && prev.selected === next.selected && prev.timelineScale === next.timelineScale && prev.transition === next.transition && prev.activeTool === next.activeTool && sameNumberArray(prev.snapTargets, next.snapTargets) && prev.trackCount === next.trackCount);

// Audio Clip en timeline
const AudioClipItem = React.memo(function AudioClipItem({
  clip, selected, timelineScale, timeToPixel,
  onSelect, onTrim, onMove, onSlip, onSplit, snapTargets, peaks, activeTool, trackCount
}: {
  clip: AudioClip;
  selected: boolean;
  timelineScale: number;
  timeToPixel: (time: number) => number;
  onSelect: () => void;
  onTrim: (start: number, end: number) => void;
  onMove: (newStart: number, newTrack?: number) => void;
  onSlip?: (newInPoint: number) => void;
  onSplit?: (time: number) => void;
  snapTargets: number[];
  peaks?: number[];
  activeTool?: string;
  trackCount?: number;
}) {
  const width = timeToPixel(clip.endTime - clip.startTime);
  const left = timeToPixel(clip.startTime);
  const [splitHoverX, setSplitHoverX] = useState<number | null>(null);

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    const f = Math.floor((seconds % 1) * 30);
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}:${f.toString().padStart(2, '0')}`;
  };
  
  const handleMouseDown = (e: React.MouseEvent, edge: 'left' | 'right' | 'move') => {
    e.stopPropagation();
    e.preventDefault();
    onSelect();
    
    const startX = e.clientX;
    const startY = e.clientY;
    const clipStart = clip.startTime;
    const clipEnd = clip.endTime;
    const clipInPoint = clip.inPoint;
    const clipOutPoint = clip.outPoint;

    const applySnap = (t: number) => {
      if (snapTargets.length === 0) return t;
      const snapped = snapTargets.reduce((prev, curr) =>
        Math.abs(curr - t) < Math.abs(prev - t) ? curr : prev
      );
      return Math.abs(snapped - t) < 10 / timelineScale ? snapped : t;
    };

    const handleMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - startX;
      const dt = dx / timelineScale;

      if (edge === 'move') {
        if (activeTool === 'slip' && onSlip) {
          const len = clipOutPoint - clipInPoint;
          const maxIn = Math.max(0, clip.duration - len);
          onSlip(Math.max(0, Math.min(maxIn, clipInPoint + dt)));
          return;
        }
        if (activeTool === 'trim') return;
        let newStart = clipStart + dt;
        const snappedStart = applySnap(newStart);
        const snappedEndShift = applySnap(clipEnd + dt) - clipEnd;
        newStart = Math.abs(applySnap(clipEnd + dt) - (clipEnd + dt)) < Math.abs(snappedStart - (clipStart + dt))
          ? clipStart + snappedEndShift
          : snappedStart;
        const newTrack = Math.max(0, Math.min((trackCount ?? 1) - 1, clip.track + Math.round((e.clientY - startY) / 48)));
        onMove(Math.max(0, newStart), newTrack);
      } else if (edge === 'left') {
        const newStart = applySnap(clipStart + dt);
        if (newStart >= 0 && newStart < clipEnd - 0.1) onTrim(newStart, clipEnd);
      } else if (edge === 'right') {
        const newEnd = applySnap(clip.endTime + dt);
        if (newEnd > clipStart + 0.1) onTrim(clipStart, newEnd);
      }
    };
    
    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
    
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  return (
    <div
      className={`absolute top-1 bottom-1 rounded-lg transition-all ${activeTool === 'split' ? 'cursor-crosshair' : activeTool === 'trim' ? 'cursor-default' : 'cursor-pointer'} ${selected ? 'ring-2 ring-green-400 shadow-lg' : ''} ${clip.muted ? 'opacity-50' : ''}`}
      style={{ left, width: Math.max(width, 2), height: 'calc(100% - 2px)' }}
      onClick={onSelect}
      onContextMenu={e => e.preventDefault()}
      onMouseDown={activeTool === 'split' && onSplit ? (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const rel = (e.clientX - rect.left) / timelineScale;
        if (rel > 0 && rel < clip.endTime - clip.startTime) {
          e.preventDefault();
          e.stopPropagation();
          onSelect();
          onSplit(clip.startTime + rel);
        }
      } : undefined}
      onMouseMove={activeTool === 'split' ? (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setSplitHoverX(e.clientX - rect.left);
      } : undefined}
      onMouseLeave={() => setSplitHoverX(null)}
    >
      {/* Waveform visualization */}
      <div className="absolute inset-0 flex items-center gap-px overflow-hidden rounded-lg bg-green-600/20 px-1">
        {(peaks && peaks.length > 0
          ? peaks.map((pk, i) => (
              <div key={i} className="w-px shrink-0 bg-green-400/80" style={{ height: `${Math.max(6, pk * 92)}%` }} />
            ))
          : Array.from({ length: 36 }, (_, i) => (
              <div key={i} className="w-px shrink-0 bg-green-400/50" style={{ height: `${28 + ((i * 37) % 45)}%` }} />
            )))}
      </div>
      
      {/* Clip Info */}
      <div className="absolute top-0 left-1 right-1 h-5 flex items-center justify-between px-1 pointer-events-none">
        <span className="text-xs font-medium text-white truncate pr-2">{clip.name}</span>
        <span className="text-xs text-gray-400 font-mono">{formatTime(clip.endTime - clip.startTime)}</span>
      </div>
      
      {/* Fade handles */}
      {clip.fadeIn > 0 && (
        <div className="absolute left-0 top-0 bottom-0 w-4 bg-gradient-to-r from-green-400/50 to-transparent" />
      )}
      {clip.fadeOut > 0 && (
        <div className="absolute right-0 top-0 bottom-0 w-4 bg-gradient-to-l from-green-400/50 to-transparent" />
      )}
      
      {/* Resize handles */}
      <div className="absolute left-0 top-0 bottom-0 w-3 cursor-w-resize hover:bg-green-400/50" onMouseDown={(e) => handleMouseDown(e, 'left')} />
      <div className="absolute right-0 top-0 bottom-0 w-3 cursor-e-resize hover:bg-green-400/50" onMouseDown={(e) => handleMouseDown(e, 'right')} />
      <div className="absolute top-0 left-2 right-2 h-4 cursor-move hover:bg-green-400/30" onMouseDown={(e) => handleMouseDown(e, 'move')} />

      {/* Split tool: línea en el punto exacto de división */}
      {activeTool === 'split' && splitHoverX != null && (
        <div className="absolute top-0 bottom-0 w-px bg-red-400 pointer-events-none" style={{ left: splitHoverX }} />
      )}
    </div>
  );
}, (prev, next) => prev.clip === next.clip && prev.selected === next.selected && prev.timelineScale === next.timelineScale && prev.peaks === next.peaks && prev.activeTool === next.activeTool && sameNumberArray(prev.snapTargets, next.snapTargets) && prev.trackCount === next.trackCount);

export default VideoEditorPage;