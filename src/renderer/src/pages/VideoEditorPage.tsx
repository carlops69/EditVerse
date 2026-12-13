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
  Eye, EyeOff, Lock, Upload, Save, Undo2, Redo2, Library,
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

const TRANSITION_TYPES = [
  { id: 'crossfade', name: 'Fundido cruzado', icon: '☰' },
  { id: 'slide', name: 'Deslizar', icon: '→' },
  { id: 'wipe', name: 'Barrido', icon: '⌵' },
  { id: 'zoom', name: 'Zoom', icon: '🔍' },
  { id: 'dip', name: 'Negro', icon: '●' },
  { id: 'none', name: 'Sin transición', icon: '—' },
];

const DEFAULT_TRANSITION: Transition = { id: 'crossfade', type: 'crossfade', duration: 1.0, alignment: 'center' };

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

  const [clips, setClips] = useState<VideoClip[]>([]);
  const [audioClips, setAudioClips] = useState<AudioClip[]>([]);
  const [transitions, setTransitions] = useState<Map<string, Transition>>(new Map());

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
  const [newText, setNewText] = useState('');
  const [newTextColor, setNewTextColor] = useState('#ffffff');
  const [newTextSize, setNewTextSize] = useState(28);
  const srtInputRef = useRef<HTMLInputElement>(null);
  const [peaksById, setPeaksById] = useState<Record<string, number[]>>({});
  const peaksLoadingRef = useRef<Set<string>>(new Set());

  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);
  const timelineScrollRef = useRef<HTMLDivElement>(null);

  const totalDuration = useMemo(() => {
    const maxEnd = Math.max(
      ...clips.map(c => c.endTime),
      ...audioClips.map(c => c.endTime),
      0
    );
    return Math.max(maxEnd, 30);
  }, [clips, audioClips]);

  const selectedClip = useMemo(() => 
    clips.find(c => c.id === selectedClipId) || 
    audioClips.find(c => c.id === selectedClipId) || 
    null
  , [clips, audioClips, selectedClipId]);

  // ===== MONITOR: clip activo según el playhead =====
  const clipAtPosition = (pos: number): VideoClip | null => {
    const candidates = clips.filter(
      (c) => pos >= c.startTime && pos < c.endTime && tracks[c.track]?.visible !== false
    );
    candidates.sort((a, b) => b.track - a.track);
    return candidates[0] || null;
  };

  const audioClipAtPosition = (pos: number): AudioClip | null => {
    const candidates = audioClips.filter(
      (c) => pos >= c.startTime && pos < c.endTime && tracks[c.track + 2]?.visible !== false
    );
    candidates.sort((a, b) => b.track - a.track);
    return candidates[0] || null;
  };

  const mediaTimeFor = (pos: number, clip: VideoClip): number =>
    Math.max(clip.inPoint, Math.min(clip.outPoint, clip.inPoint + (pos - clip.startTime)));

  const previewClip = useMemo(() => {
    const atPlayhead = clipAtPosition(timelinePosition);
    if (atPlayhead) return atPlayhead;
    return clips.find((c) => c.id === selectedClipId) || null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clips, tracks, timelinePosition, selectedClipId]);

  const previewAudioClip = useMemo(() => {
    const atPlayhead = audioClipAtPosition(timelinePosition);
    if (atPlayhead) return atPlayhead;
    return audioClips.find((c) => c.id === selectedClipId) || null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioClips, tracks, timelinePosition, selectedClipId]);

  const previewFilter = previewClip?.colorGrade
    ? `brightness(${1 + (previewClip.colorGrade.brightness || 0) / 100}) contrast(${1 + (previewClip.colorGrade.contrast || 0) / 100}) saturate(${(1 + (previewClip.colorGrade.saturation || 0) / 100) * (1 + (previewClip.colorGrade.vibrance || 0) / 100)})${previewClip.colorGrade.temperature ? ` sepia(${Math.abs(previewClip.colorGrade.temperature) / 220}) hue-rotate(${previewClip.colorGrade.temperature > 0 ? -12 : 14}deg)` : ''}${previewClip.colorGrade.tint ? ` hue-rotate(${previewClip.colorGrade.tint * 0.15}deg)` : ''}`
    : undefined;

  const audioGainAt = (pos: number, clip: AudioClip): number => {
    const track = tracks[clip.track + 2];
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
    const track = tracks[previewClip.track];
    v.volume = previewClip.muted || track?.muted ? 0 : Math.min(1, previewClip.volume * (track?.volume ?? 1));
    if (isPlaying) v.play().catch(() => {});
    else v.pause();
    // Solo al cambiar de clip; la posición continua la lleva el bucle rAF
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewClip?.id]);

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
      if (Math.abs(a.currentTime - t) > 0.05) a.currentTime = t;
      a.volume = audioGainAt(timelinePosition, previewAudioClip);
    }
  }, [timelinePosition, isPlaying, previewClip, previewAudioClip]);

  // Hash del estado guardable (para el aviso de cierre sin guardar)
  const clipsHash = useCallback(
    (cs: VideoClip[], as: AudioClip[], ts: TimelineTrack[], tx: VideoTextElement[]) =>
      JSON.stringify({
        c: cs.map((c) => [c.id, c.startTime, c.endTime, c.inPoint, c.outPoint, c.speed, c.volume, c.muted, c.opacity, c.rotation, c.flipH, c.flipV, c.transform, c.colorGrade]),
        a: as.map((c) => [c.id, c.startTime, c.endTime, c.inPoint, c.outPoint, c.volume, c.muted, c.fadeIn, c.fadeOut]),
        t: ts.map((x) => [x.id, x.visible, x.locked, x.volume]),
        x: tx.map((x) => [x.id, x.text, x.start, x.end, x.x, x.y, x.size, x.color, x.opacity]),
      }),
    []
  );
  const savedHashRef = useRef('');
  const savedHashPidRef = useRef<string | null>(null);

  // ===== EFECTOS =====
  useEffect(() => {
    const currentVideoProject = useAppStore.getState().currentVideoProject;
    if (currentVideoProject) {
      setClips(currentVideoProject.videoClips || []);
      setAudioClips(currentVideoProject.audioClips || []);
      setTracks(currentVideoProject.tracks || tracks);
      setTextElementsV(currentVideoProject.textElements || []);
      if (savedHashPidRef.current !== currentVideoProject.id) {
        savedHashPidRef.current = currentVideoProject.id;
        savedHashRef.current = clipsHash(
          currentVideoProject.videoClips || [],
          currentVideoProject.audioClips || [],
          currentVideoProject.tracks || tracks,
          currentVideoProject.textElements || []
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
            setClips(filledClips);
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
    if (project.videoClips === clips && project.audioClips === audioClips && project.tracks === tracks && project.textElements === textElementsV) {
      return;
    }
    updateVideoProject(project.id, {
      videoClips: clips,
      audioClips: audioClips,
      tracks,
      textElements: textElementsV
    });
  }, [clips, audioClips, tracks, textElementsV, updateVideoProject]);

  // Aviso de cambios sin guardar frente al baseline guardado/cargado
  useEffect(() => {
    if (!currentVideoProject) return;
    if (savedHashPidRef.current !== currentVideoProject.id) return;
    const h = clipsHash(clips, audioClips, tracks, textElementsV);
    window.dispatchEvent(new CustomEvent('editverse:dirty', { detail: h !== savedHashRef.current }));
  }, [clips, audioClips, tracks, textElementsV, clipsHash, currentVideoProject]);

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
      if (videoRef.current && pc) videoRef.current.currentTime = mediaTimeFor(newPos, pc);
      const ac = audioClipAtPosition(newPos);
      if (audioRef.current && ac) {
        audioRef.current.currentTime = Math.max(ac.inPoint, Math.min(ac.outPoint, ac.inPoint + (newPos - ac.startTime)));
        audioRef.current.volume = audioGainAt(newPos, ac);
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
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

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
          const inP = Math.max(0, Math.min(sel.duration, sel.inPoint + (timelinePositionRef.current - sel.startTime)));
          if ('transform' in sel) updateClip(sel.id, { startTime: timelinePositionRef.current, inPoint: inP });
          else updateAudioClip(sel.id, { startTime: timelinePositionRef.current, inPoint: inP });
          return;
        }
        if (code === bound('video.trimOut') && sel && timelinePositionRef.current > sel.startTime && timelinePositionRef.current < sel.endTime) {
          const outP = Math.max(sel.inPoint + 0.1, Math.min(sel.duration, sel.outPoint + (timelinePositionRef.current - sel.endTime)));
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
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); setTimelineScale(s => Math.min(s * 1.2, 500)); }
          break;
        case 'Minus':
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); setTimelineScale(s => Math.max(s / 1.2, 10)); }
          break;
        case 'Digit0':
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); setTimelineScale(100); }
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
  }, [activeTool, selectedClipId, isPlaying]);

  // Zoom del timeline con Ctrl+rueda
  useEffect(() => {
    const el = timelineScrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setTimelineScale((s) => Math.max(10, Math.min(500, s * (e.deltaY < 0 ? 1.1 : 0.9))));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // ===== FUNCIONES =====
  const togglePlay = () => {
    setIsPlaying(prev => {
      const next = !prev;
      if (next) {
        if (videoRef.current) videoRef.current.play().catch(() => {});
        if (audioRef.current) audioRef.current.play().catch(() => {});
      } else {
        if (videoRef.current) videoRef.current.pause();
        if (audioRef.current) audioRef.current.pause();
      }
      return next;
    });
  };

  const stepFrame = (frames: number) => {
    const frameDuration = 1 / 30;
    const newPos = Math.max(0, Math.min(totalDurationRef.current, timelinePositionRef.current + frames * frameDuration));
    timelinePositionRef.current = newPos;
    playBaseRef.current = { time: performance.now(), pos: newPos };
    setTimelinePosition(newPos);
    const pc = clipAtPosition(newPos);
    if (videoRef.current && pc) videoRef.current.currentTime = mediaTimeFor(newPos, pc);
    const ac = audioClipAtPosition(newPos);
    if (audioRef.current && ac)
      audioRef.current.currentTime = Math.max(ac.inPoint, Math.min(ac.outPoint, ac.inPoint + (newPos - ac.startTime)));
  };

  const seekTo = (time: number) => {
    const clamped = Math.max(0, Math.min(time, totalDurationRef.current));
    timelinePositionRef.current = clamped;
    playBaseRef.current = { time: performance.now(), pos: clamped };
    setTimelinePosition(clamped);
    const pc = clipAtPosition(clamped);
    if (videoRef.current && pc) videoRef.current.currentTime = mediaTimeFor(clamped, pc);
    const ac = audioClipAtPosition(clamped);
    if (audioRef.current && ac)
      audioRef.current.currentTime = Math.max(ac.inPoint, Math.min(ac.outPoint, ac.inPoint + (clamped - ac.startTime)));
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
    if (!selectedClipId) return;
    setClips(prev => prev.filter(c => c.id !== selectedClipId));
    setAudioClips(prev => prev.filter(c => c.id !== selectedClipId));
    setSelectedClipId(null);
  };

  const updateClip = (clipId: string, updates: Partial<VideoClip>) => {
    setClips(prev => prev.map(c => c.id === clipId ? { ...c, ...updates } : c));
  };

  const updateAudioClip = (clipId: string, updates: Partial<AudioClip>) => {
    setAudioClips(prev => prev.map(c => c.id === clipId ? { ...c, ...updates } : c));
  };

  const updateSelectedClip = (updates: Partial<VideoClip> & Partial<AudioClip>) => {
    if (!selectedClip) return;
    if (clips.some((c) => c.id === selectedClip.id)) updateClip(selectedClip.id, updates as Partial<VideoClip>);
    else updateAudioClip(selectedClip.id, updates as Partial<AudioClip>);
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
    const existing = tracks.filter(t => t.type === type).length;
    const newTrack: TimelineTrack = {
      id: `${type}${existing + 1}`,
      type,
      name: `${type.toUpperCase()}${existing + 1}`,
      clips: [],
      height: type === 'video' ? 80 : 60,
      visible: true,
      locked: false,
      volume: 1,
      muted: false,
    };
    setTracks(prev => [...prev, newTrack]);
  };

  const deleteTrack = (trackId: string) => {
    const track = tracks.find(t => t.id === trackId);
    if (!track || tracks.length <= 1) return;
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

  const historyRef = useRef<Array<{ clips: VideoClip[]; audioClips: AudioClip[]; tracks: TimelineTrack[] }>>([]);
  const historyIndexRef = useRef(-1);
  const applyingHistoryRef = useRef(false);

  // Historial automático: cada cambio de clips/audio/pistas deja una entrada
  // (deshacer/rehacer se saltan a sí mismos con la guarda applyingHistoryRef).
  useEffect(() => {
    const current = historyRef.current[historyIndexRef.current];
    if (current && current.clips === clips && current.audioClips === audioClips && current.tracks === tracks) {
      applyingHistoryRef.current = false;
      return;
    }
    if (applyingHistoryRef.current) return; // batch de undo/redo aún llegando
    historyRef.current = historyRef.current.slice(0, historyIndexRef.current + 1);
    historyRef.current.push({ clips, audioClips, tracks });
    historyIndexRef.current++;
    if (historyRef.current.length > 50) {
      historyRef.current.shift();
      historyIndexRef.current--;
    }
  }, [clips, audioClips, tracks]);

  const undo = () => {
    if (historyIndexRef.current > 0) {
      historyIndexRef.current--;
      const state = historyRef.current[historyIndexRef.current];
      applyingHistoryRef.current = true;
      setClips(state.clips);
      setAudioClips(state.audioClips);
      setTracks(state.tracks);
    }
  };

  const redo = () => {
    if (historyIndexRef.current < historyRef.current.length - 1) {
      historyIndexRef.current++;
      const state = historyRef.current[historyIndexRef.current];
      applyingHistoryRef.current = true;
      setClips(state.clips);
      setAudioClips(state.audioClips);
      setTracks(state.tracks);
    }
  };

  const saveProject = async () => {
    if (!currentVideoProject) return;
    
    try {
      showLoader('Guardando proyecto...', 0);
      updateVideoProject(currentVideoProject.id, { 
        videoClips: clips, 
        audioClips: audioClips,
        tracks 
      });
      showToast({ type: 'success', title: 'Proyecto guardado' });
      savedHashRef.current = clipsHash(clips, audioClips, tracks, textElementsV);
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
    if (clips.length === 0 && audioClips.length === 0) {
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
      });
      
      try {
        const exportData = {
          clips,
          audioClips,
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

  const getSnapTargets = () => {
    if (!snapEnabled) return [];
    const targets: number[] = [];
    clips.forEach(c => {
      targets.push(c.startTime, c.endTime, (c.startTime + c.endTime) / 2);
    });
    audioClips.forEach(c => {
      targets.push(c.startTime, c.endTime, (c.startTime + c.endTime) / 2);
    });
    return targets;
  };

  // Memoizado: que los items del timeline no se re-rendericen en cada frame
  const snapTargets = useMemo(() => getSnapTargets(), [clips, audioClips, snapEnabled]);

  const splitClip = (clipId: string, time: number) => {
    const clip = clips.find(c => c.id === clipId);
    if (!clip || time <= clip.startTime || time >= clip.endTime) return;
    
    const rel = time - clip.startTime;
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
    setNewText('');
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
  const trackClipCount = (track: TimelineTrack, index: number) =>
    track.type === 'video'
      ? clips.filter((c) => c.track === index).length
      : audioClips.filter((c) => c.track === index - 2).length;

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden bg-gray-900 text-white"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void handleDropMediaFiles(Array.from(e.dataTransfer.files || []));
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
                    onClick={() => setSelectedClipId(clip.id)}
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
                    onClick={() => setSelectedClipId(clip.id)}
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
              <div className="relative flex max-h-full max-w-full items-center justify-center">
              <video
                key={previewClip.id}
                ref={videoRef}
                src={previewClip.fileData}
                className="block max-h-full max-w-full min-h-0 bg-black object-contain"
                style={{
                  transform: `translate(${previewClip.transform?.x || 0}px, ${previewClip.transform?.y || 0}px) rotate(${previewClip.rotation || 0}deg) scale(${(previewClip.transform?.scaleX || 1) * (previewClip.flipH ? -1 : 1)}, ${(previewClip.transform?.scaleY || 1) * (previewClip.flipV ? -1 : 1)})`,
                  opacity: previewClip.opacity,
                  filter: previewFilter,
                }}
                playsInline
                preload="auto"
              />
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                {textElementsV
                  .filter((el) => timelinePosition >= el.start && timelinePosition < el.end)
                  .map((el) => (
                    <div
                      key={el.id}
                      className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-semibold"
                      style={{
                        left: `${el.x}%`,
                        top: `${el.y}%`,
                        fontSize: el.size,
                        color: el.color,
                        opacity: el.opacity,
                        textShadow: '0 1px 6px rgba(0,0,0,0.85)',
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
              </div>

              {inspectorTab === 'clip' && isVideoSelected && (
                <>
                  <div>
                    <h4 className="mb-2 text-sm font-medium text-gray-200">Transformación</h4>
                    <div className="grid grid-cols-2 gap-2">
                      <input type="number" step="0.1" placeholder="X" value={(selectedClip as VideoClip).transform.x} onChange={(e) => updateClip(selectedClip.id, { transform: { ...(selectedClip as VideoClip).transform, x: parseFloat(e.target.value) || 0 } })} className="input-field bg-gray-700 text-white" />
                      <input type="number" step="0.1" placeholder="Y" value={(selectedClip as VideoClip).transform.y} onChange={(e) => updateClip(selectedClip.id, { transform: { ...(selectedClip as VideoClip).transform, y: parseFloat(e.target.value) || 0 } })} className="input-field bg-gray-700 text-white" />
                      <input type="number" step="0.01" min="0.1" max="5" placeholder="Escala X" value={(selectedClip as VideoClip).transform.scaleX} onChange={(e) => updateClip(selectedClip.id, { transform: { ...(selectedClip as VideoClip).transform, scaleX: parseFloat(e.target.value) || 1 } })} className="input-field bg-gray-700 text-white" />
                      <input type="number" step="0.01" min="0.1" max="5" placeholder="Escala Y" value={(selectedClip as VideoClip).transform.scaleY} onChange={(e) => updateClip(selectedClip.id, { transform: { ...(selectedClip as VideoClip).transform, scaleY: parseFloat(e.target.value) || 1 } })} className="input-field bg-gray-700 text-white" />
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

              {inspectorTab === 'texto' && (
                <div className="space-y-3">
                  <p className="text-xs text-gray-400">El texto aparece sobre el monitor y se quema en el export. Se añade en el playhead ({formatTime(timelinePosition)}).</p>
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
                        <div key={el.id} className="flex items-center gap-2 rounded-lg bg-gray-700/60 px-2 py-1.5">
                          <span className="min-w-0 flex-1 truncate text-sm text-gray-200">{el.text}</span>
                          <span className="flex-shrink-0 font-mono text-[11px] text-gray-400">
                            {formatTime(el.start)} → {formatTime(el.end)}
                          </span>
                          <button
                            onClick={() => setTextElementsV((prev) => prev.filter((x) => x.id !== el.id))}
                            className="flex-shrink-0 rounded px-1.5 py-0.5 text-xs text-red-300 hover:bg-red-600/30"
                            aria-label={`Borrar texto ${el.text}`}
                          >
                            ×
                          </button>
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
          <button onClick={() => setTimelineScale((s) => Math.max(10, s / 1.2))} title="Alejar timeline" className="rounded-lg p-1.5 text-gray-300 hover:bg-gray-700 hover:text-white">
            <ZoomOut className="h-4 w-4" />
          </button>
          <input
            type="range"
            min="10"
            max="400"
            step="1"
            value={timelineScale}
            onChange={(e) => setTimelineScale(parseInt(e.target.value))}
            className="w-28 accent-primary-500"
            aria-label="Zoom del timeline"
          />
          <button onClick={() => setTimelineScale((s) => Math.min(s * 1.2, 500))} title="Acercar timeline" className="rounded-lg p-1.5 text-gray-300 hover:bg-gray-700 hover:text-white">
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
                <motion.div
                  key={track.id}
                  layout
                  className={`relative flex border-b border-gray-800 ${track.locked ? 'opacity-50' : ''} ${!track.visible ? 'hidden' : ''}`}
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
                      <span className={`text-xs font-medium ${track.type === 'video' ? 'text-blue-400' : 'text-green-400'}`}>{track.name}</span>
                      <span className="ml-auto text-[11px] text-gray-500">{trackClipCount(track, trackIndex)} clips</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Volume2 className="h-3.5 w-3.5 text-gray-400" />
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
                  <div className="relative flex-shrink-0" style={{ width: timeToPixel(totalDuration) + 200 }} onClick={handleTimelineClick}>
                    {track.type === 'video'
                      ? clips
                          .filter((c) => c.track === trackIndex)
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
                              const inP = Math.max(0, Math.min(clip.duration, clip.inPoint + (start - clip.startTime)));
                              const outP = Math.max(inP + 0.1, Math.min(clip.duration, clip.outPoint + (end - clip.endTime)));
                              updateClip(clip.id, { startTime: start, endTime: end, inPoint: inP, outPoint: outP });
                            }}
                              onMove={(newStart) => updateClip(clip.id, { startTime: newStart })}
                              onSlip={(newIn) => updateClip(clip.id, { inPoint: newIn, outPoint: newIn + (clip.outPoint - clip.inPoint) })}
                              snapTargets={snapTargets}
                              activeTool={activeTool}
                            />
                          ))
                      : audioClips
                          .filter((c) => c.track === trackIndex - 2)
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
                              onMove={(newStart) => updateAudioClip(clip.id, { startTime: newStart })}
                              snapTargets={snapTargets}
                              peaks={peaksById[clip.id] || clip.peaks}
                            />
                          ))}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg border-2 border-dashed border-gray-600/30 text-[11px] text-gray-500" style={{ opacity: 0.5 }}>
                      Arrastra clips aquí
                    </div>
                  </div>
                </motion.div>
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
              onClick={() => setShowExportModal(false)}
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
                  <button onClick={() => setShowExportModal(false)} className="text-gray-400 hover:text-white">×</button>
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
                        <input type="number" value={selectedExportPreset.width} onChange={(e) => setSelectedExportPreset((prev) => ({ ...prev, width: parseInt(e.target.value) || prev.width }))} className="input-field w-full bg-gray-700 text-white" />
                      </div>
                      <div>
                        <label className="block text-gray-400 mb-1">Alto</label>
                        <input type="number" value={selectedExportPreset.height} onChange={(e) => setSelectedExportPreset((prev) => ({ ...prev, height: parseInt(e.target.value) || prev.height }))} className="input-field w-full bg-gray-700 text-white" />
                      </div>
                      <div>
                        <label className="block text-gray-400 mb-1">FPS</label>
                        <input type="number" value={selectedExportPreset.fps} onChange={(e) => setSelectedExportPreset((prev) => ({ ...prev, fps: parseInt(e.target.value) || prev.fps }))} className="input-field w-full bg-gray-700 text-white" />
                      </div>
                      <div>
                        <label className="block text-gray-400 mb-1">Bitrate (kbps)</label>
                        <input type="number" value={selectedExportPreset.bitrate} onChange={(e) => setSelectedExportPreset((prev) => ({ ...prev, bitrate: parseInt(e.target.value) || prev.bitrate }))} className="input-field w-full bg-gray-700 text-white" />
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
                  <button onClick={() => setShowExportModal(false)} className="btn-secondary px-4 py-2">Cancelar</button>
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

// Video Clip en timeline
const VideoClipItem = React.memo(function VideoClipItem({ 
  clip, selected, timelineScale, timeToPixel, transition, 
  onSelect, onSplit, onTrim, onMove,
  onSlip, snapTargets, activeTool 
}: {
  clip: VideoClip;
  selected: boolean;
  timelineScale: number;
  timeToPixel: (time: number) => number;
  transition: Transition | undefined;
  onSelect: () => void;
  onSplit: (time: number) => void;
  onTrim: (start: number, end: number) => void;
  onMove: (newStart: number) => void;
  onSlip?: (newInPoint: number) => void;
  snapTargets: number[];
  activeTool: string;
}) {
  const width = timeToPixel(clip.endTime - clip.startTime);
  const left = timeToPixel(clip.startTime);
  
  const handleMouseDown = (e: React.MouseEvent, edge: 'left' | 'right' | 'move') => {
    e.stopPropagation();
    e.preventDefault();
    onSelect();
    
    const startX = e.clientX;
    const startLeft = left;
    const startWidth = width;
    const clipStart = clip.startTime;
    const clipEnd = clip.endTime;
    const clipInPoint = clip.inPoint;
    const clipOutPoint = clip.outPoint;
    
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
        let newStart = clipStart + dt;
        if (snapTargets.length > 0) {
          const snapped = snapTargets.reduce((prev, curr) => 
            Math.abs(curr - newStart) < Math.abs(prev - newStart) ? curr : prev
          );
          if (Math.abs(snapped - newStart) < 10 / timelineScale) {
            newStart = snapped;
          }
        }
        onMove(Math.max(0, newStart));
      } else if (edge === 'left') {
        const newInPoint = clipInPoint + dt;
        const newStart = clipStart + dt;
        if (newInPoint >= 0 && newInPoint <= clip.duration && newStart >= 0 && newStart < clipEnd - 0.1) {
          onTrim(newStart, clipEnd);
        }
      } else if (edge === 'right') {
        const newOutPoint = clipOutPoint + dt;
        const newEnd = clipEnd + dt;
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
      className={`absolute top-1 bottom-1 rounded-lg cursor-pointer transition-all ${
        selected ? 'ring-2 ring-primary-400 shadow-lg' : ''
      } ${clip.muted ? 'opacity-50' : ''}`}
      style={{ left, width: Math.max(width, 2), height: 'calc(100% - 2px)' }}
      onClick={onSelect}
      onContextMenu={e => e.preventDefault()}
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
          <span className="text-xs font-bold text-white drop-shadow">{TRANSITION_TYPES.find(t => t.id === transition.type)?.icon}</span>
        </div>
      )}
      
      {/* Resize handles */}
      <div
        className="absolute left-0 top-0 bottom-0 w-2 cursor-w-resize hover:bg-primary-400/50"
        onMouseDown={e => handleMouseDown(e, 'left')}
      />
      <div
        className="absolute right-0 top-0 bottom-0 w-2 cursor-e-resize hover:bg-primary-400/50"
        onMouseDown={e => handleMouseDown(e, 'right')}
      />
      <div
        className="absolute top-0 left-2 right-2 h-4 cursor-move hover:bg-primary-400/30"
        onMouseDown={e => handleMouseDown(e, 'move')}
      />
      
      {/* Split tool */}
      {activeTool === 'split' && (
        <div className="absolute top-0 bottom-0 w-px bg-red-400/50 pointer-events-none" 
          style={{ left: width / 2 }} />
      )}
    </div>
  );
}, (prev, next) => prev.clip === next.clip && prev.selected === next.selected && prev.timelineScale === next.timelineScale && prev.transition === next.transition);

// Audio Clip en timeline
const AudioClipItem = React.memo(function AudioClipItem({ 
  clip, selected, timelineScale, timeToPixel, 
  onSelect, onTrim, onMove, snapTargets, peaks 
}: {
  clip: AudioClip;
  selected: boolean;
  timelineScale: number;
  timeToPixel: (time: number) => number;
  onSelect: () => void;
  onTrim: (start: number, end: number) => void;
  onMove: (newStart: number) => void;
  onSlip?: (newInPoint: number) => void;
  snapTargets: number[];
  peaks?: number[];
}) {
  const width = timeToPixel(clip.endTime - clip.startTime);
  const left = timeToPixel(clip.startTime);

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
    const clipStart = clip.startTime;
    const clipEnd = clip.endTime;
    const clipInPoint = clip.inPoint;
    const clipOutPoint = clip.outPoint;
    
    const handleMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - startX;
      const dt = dx / timelineScale;
      
      if (edge === 'move') {
        let newStart = clipStart + dt;
        if (snapTargets.length > 0) {
          const snapped = snapTargets.reduce((prev, curr) => 
            Math.abs(curr - newStart) < Math.abs(prev - newStart) ? curr : prev
          );
          if (Math.abs(snapped - newStart) < 10 / timelineScale) {
            newStart = snapped;
          }
        }
        onMove(Math.max(0, newStart));
      } else if (edge === 'left') {
        const newStart = clipStart + dt;
        if (newStart < clipEnd - 0.1) onTrim(newStart, clipEnd);
      } else if (edge === 'right') {
        const newEnd = clip.endTime + dt;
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
      className={`absolute top-1 bottom-1 rounded-lg cursor-pointer transition-all ${selected ? 'ring-2 ring-green-400 shadow-lg' : ''} ${clip.muted ? 'opacity-50' : ''}`}
      style={{ left, width: Math.max(width, 2), height: 'calc(100% - 2px)' }}
      onClick={onSelect}
      onContextMenu={e => e.preventDefault()}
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
      <div className="absolute left-0 top-0 bottom-0 w-2 cursor-w-resize hover:bg-green-400/50" onMouseDown={(e) => handleMouseDown(e, 'left')} />
      <div className="absolute right-0 top-0 bottom-0 w-2 cursor-e-resize hover:bg-green-400/50" onMouseDown={(e) => handleMouseDown(e, 'right')} />
      <div className="absolute top-0 left-2 right-2 h-4 cursor-move hover:bg-green-400/30" onMouseDown={(e) => handleMouseDown(e, 'move')} />
    </div>
  );
}, (prev, next) => prev.clip === next.clip && prev.selected === next.selected && prev.timelineScale === next.timelineScale && prev.peaks === next.peaks);

export default VideoEditorPage;