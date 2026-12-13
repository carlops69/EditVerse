import type { AudioClip, PhotoProject, TimelineTrack, VideoClip, VideoProject } from '../store';

// Único camino para convertir un archivo real (input, drag & drop o diálogo
// de Electron) en proyectos/clips del store. Antes cada página fabricaba su
// propia forma (Home usaba `clips`/`timeline`, el editor `videoClips`/`tracks`)
// y los archivos se perdían entre la inconsistencia.

export function extOf(name: string): string {
  const parts = name.split('.');
  return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';
}

export function nameWithoutExt(name: string): string {
  return name.replace(/\.[^/.]+$/, '');
}

export function mimeFromExtension(name: string, fallback: string): string {
  switch (extOf(name)) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    case 'bmp':
      return 'image/bmp';
    case 'mp4':
    case 'm4v':
      return 'video/mp4';
    case 'mov':
      return 'video/quicktime';
    case 'webm':
      return 'video/webm';
    case 'mkv':
      return 'video/x-matroska';
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    case 'ogg':
      return 'audio/ogg';
    case 'm4a':
      return 'audio/mp4';
    case 'flac':
      return 'audio/flac';
    default:
      return fallback;
  }
}

export function dataUrlFromBase64(base64: string, mime: string): string {
  return base64.startsWith('data:') ? base64 : `data:${mime};base64,${base64}`;
}

/** Ruta real del archivo cuando viene de Electron (input/dialog/drag & drop). */
export function getFilePath(file: File): string | undefined {
  const p = (file as unknown as { path?: string }).path;
  return p && p.length > 0 ? p : undefined;
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function loadImageMeta(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = document.createElement('img');
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('No se pudo leer la imagen (formato no soportado o archivo dañado).'));
    img.src = src;
  });
}

export function loadVideoMeta(src: string): Promise<{ duration: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () =>
      resolve({ duration: video.duration || 0, width: video.videoWidth, height: video.videoHeight });
    video.onerror = () => reject(new Error('No se pudo leer el vídeo (formato no soportado o archivo dañado).'));
    video.src = src;
  });
}

export function loadAudioMeta(src: string): Promise<{ duration: number }> {
  return new Promise((resolve, reject) => {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => resolve({ duration: audio.duration || 0 });
    audio.onerror = () => reject(new Error('No se pudo leer el audio (formato no soportado o archivo dañado).'));
    audio.src = src;
  });
}

export function createDefaultTracks(): TimelineTrack[] {
  return [
    { id: 'v1', type: 'video', name: 'V1', clips: [], height: 80, visible: true, locked: false, volume: 1, muted: false },
    { id: 'v2', type: 'video', name: 'V2', clips: [], height: 80, visible: true, locked: false, volume: 1, muted: false },
    { id: 'a1', type: 'audio', name: 'A1', clips: [], height: 60, visible: true, locked: false, volume: 1, muted: false },
    { id: 'a2', type: 'audio', name: 'A2', clips: [], height: 60, visible: true, locked: false, volume: 1, muted: false },
  ];
}

export async function createPhotoProjectFromDataUrl(
  dataUrl: string,
  name: string,
  // La foto vive en imageData (persistida); filePath solo se acepta por
  // uniformidad con vídeo/audio y no se guarda en el proyecto de foto.
  _filePath?: string
): Promise<PhotoProject> {
  const meta = await loadImageMeta(dataUrl);
  return {
    id: `photo-${Date.now()}`,
    name: nameWithoutExt(name),
    imageData: dataUrl,
    width: meta.width,
    height: meta.height,
    history: [{ imageData: dataUrl, width: meta.width, height: meta.height }],
    historyIndex: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export async function createPhotoProjectFromFile(file: File): Promise<PhotoProject> {
  const dataUrl = await fileToDataUrl(file);
  return createPhotoProjectFromDataUrl(dataUrl, file.name, getFilePath(file));
}

export function createVideoClipFromDataUrl(
  dataUrl: string,
  name: string,
  meta: { duration: number; width: number; height: number },
  opts: { track?: number; startTime?: number; filePath?: string } = {}
): VideoClip {
  const track = opts.track ?? 0;
  const startTime = opts.startTime ?? 0;
  return {
    id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    name,
    fileData: dataUrl,
    filePath: opts.filePath,
    duration: meta.duration,
    width: meta.width,
    height: meta.height,
    track,
    startTime,
    endTime: startTime + meta.duration,
    inPoint: 0,
    outPoint: meta.duration,
    speed: 1,
    volume: 1,
    muted: false,
    rotation: 0,
    flipH: false,
    flipV: false,
    opacity: 1,
    transform: { x: 0, y: 0, scaleX: 1, scaleY: 1 },
  };
}

export async function createVideoClipFromFile(
  file: File,
  opts: { track?: number; startTime?: number } = {}
): Promise<VideoClip> {
  const dataUrl = await fileToDataUrl(file);
  const meta = await loadVideoMeta(dataUrl);
  return createVideoClipFromDataUrl(dataUrl, file.name, meta, { ...opts, filePath: getFilePath(file) });
}

export function createAudioClipFromDataUrl(
  dataUrl: string,
  name: string,
  duration: number,
  opts: { track?: number; startTime?: number; filePath?: string } = {}
): AudioClip {
  const track = opts.track ?? 0;
  const startTime = opts.startTime ?? 0;
  return {
    id: `audio-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    name,
    fileData: dataUrl,
    filePath: opts.filePath,
    duration,
    track,
    startTime,
    endTime: startTime + duration,
    inPoint: 0,
    outPoint: duration,
    volume: 1,
    fadeIn: 0,
    fadeOut: 0,
    muted: false,
  };
}

export async function createAudioClipFromFile(
  file: File,
  opts: { track?: number; startTime?: number } = {}
): Promise<AudioClip> {
  const dataUrl = await fileToDataUrl(file);
  const meta = await loadAudioMeta(dataUrl);
  return createAudioClipFromDataUrl(dataUrl, file.name, meta.duration, { ...opts, filePath: getFilePath(file) });
}

export function createVideoProject(
  name: string,
  videoClips: VideoClip[] = [],
  audioClips: AudioClip[] = []
): VideoProject {
  return {
    id: `video-${Date.now()}`,
    name: nameWithoutExt(name),
    videoClips,
    audioClips,
    tracks: createDefaultTracks(),
    transitions: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}
