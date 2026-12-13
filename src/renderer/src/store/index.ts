import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

// Tipos
export interface PhotoProject {
  id: string;
  name: string;
  imageData: string; // base64
  width: number;
  height: number;
  history: PhotoHistoryState[];
  historyIndex: number;
  createdAt: number;
  updatedAt: number;
}

export interface PhotoHistoryState {
  imageData: string;
  width: number;
  height: number;
}

// ===== VIDEO TYPES (Professional) =====
export interface VideoTextElement {
  id: string;
  text: string;
  start: number;
  end: number;
  x: number; // % horizontal (centro del texto)
  y: number; // % vertical (centro del texto)
  size: number;
  color: string;
  opacity: number;
}

export interface VideoProject {
  id: string;
  name: string;
  videoClips: VideoClip[];
  audioClips: AudioClip[];
  tracks: TimelineTrack[];
  transitions: Transition[];
  textElements?: VideoTextElement[];
  createdAt: number;
  updatedAt: number;
}

export interface VideoClip {
  id: string;
  name: string;
  fileData: string; // base64 (data URL)
  filePath?: string; // ruta real en disco (preferida sobre fileData al exportar/reabrir)
  duration: number;
  width: number;
  height: number;
  track: number;
  startTime: number;      // en timeline (segundos)
  endTime: number;        // en timeline (segundos)
  inPoint: number;        // en clip original (segundos)
  outPoint: number;       // en clip original (segundos)
  speed: number;
  volume: number;
  muted: boolean;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  opacity: number;
  transform: {
    x: number;
    y: number;
    scaleX: number;
    scaleY: number;
  };
  colorGrade?: {
    brightness: number;
    contrast: number;
    saturation: number;
    temperature: number;
    tint: number;
    vibrance?: number;
    sharpen?: number;
    lut?: string;
  };
  keyframes?: KeyframeData[];
}

export interface AudioClip {
  id: string;
  name: string;
  fileData: string; // base64 (data URL)
  filePath?: string; // ruta real en disco (preferida sobre fileData al exportar/reabrir)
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
  peaks?: number[]; // waveform cacheada (0..1 por bucket)
}

export interface KeyframeData {
  property: 'position' | 'scale' | 'rotation' | 'opacity' | 'volume';
  time: number;
  value: number | { x: number; y: number };
  easing?: 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';
}

export interface Transition {
  id: string;
  type: 'crossfade' | 'slide' | 'wipe' | 'zoom' | 'dip' | 'none';
  duration: number; // segundos
  alignment: 'center' | 'start' | 'end';
}

export interface TimelineTrack {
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

export interface Settings {
  language: 'es' | 'en';
  theme: 'light' | 'dark' | 'system';
  defaultSaveFolder: string;
  autoSave: boolean;
  showTips: boolean;
  autoCheckUpdates: boolean;
  accentColor: string;
  shortcuts?: Record<string, string>;
}

export interface UpdateInfo {
  available: boolean;
  version?: string;
  releaseNotes?: string;
  downloaded: boolean;
  progress?: {
    percent: number;
    bytesPerSecond: number;
    total: number;
    transferred: number;
  };
  status: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'error' | 'none';
  error?: string;
}

// Estado por defecto
const defaultSettings: Settings = {
  language: 'es',
  theme: 'system',
  defaultSaveFolder: '',
  autoSave: true,
  showTips: true,
  autoCheckUpdates: true,
  accentColor: '#0ea5e9',
};

// Persistencia con debounce: sin esto, cada edición serializa TODOS los
// proyectos e historiales (data URLs de MB) a localStorage en cada cambio
// y la UI se tironea (p. ej. al trabajar con texto/dibujo en fotos grandes).
const deferredStorage = (() => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: [string, string] | null = null;
  return {
    getItem: (name: string) => localStorage.getItem(name),
    setItem: (name: string, value: string) => {
      pending = [name, value];
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        if (pending) {
          try {
            localStorage.setItem(pending[0], pending[1]);
          } catch {
            /* cuota llena: se conserva el estado en memoria */
          }
          pending = null;
        }
      }, 250);
    },
    removeItem: (name: string) => localStorage.removeItem(name),
  };
})();

// Store principal
interface AppState {
  // Proyectos
  photoProjects: PhotoProject[];
  videoProjects: VideoProject[];
  currentPhotoProject: PhotoProject | null;
  currentVideoProject: VideoProject | null;
  
  // UI
  activeView: 'home' | 'photo' | 'video' | 'settings';
  sidebarOpen: boolean;
  toolbarOpen: boolean;
  
  // Configuración
  settings: Settings;
  
  // Actualizaciones
  updateInfo: UpdateInfo;
  
  // Acciones - Proyectos foto
  setPhotoProjects: (projects: PhotoProject[]) => void;
  addPhotoProject: (project: PhotoProject) => void;
  updatePhotoProject: (id: string, updates: Partial<PhotoProject>) => void;
  deletePhotoProject: (id: string) => void;
  setCurrentPhotoProject: (project: PhotoProject | null) => void;
  addPhotoHistory: (projectId: string, state: PhotoHistoryState) => void;
  undoPhoto: (projectId: string) => void;
  redoPhoto: (projectId: string) => void;
  
  // Acciones - Proyectos video
  setVideoProjects: (projects: VideoProject[]) => void;
  addVideoProject: (project: VideoProject) => void;
  updateVideoProject: (id: string, updates: Partial<VideoProject>) => void;
  deleteVideoProject: (id: string) => void;
  setCurrentVideoProject: (project: VideoProject | null) => void;
  
  // Acciones - UI
  setActiveView: (view: 'home' | 'photo' | 'video' | 'settings') => void;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  toggleToolbar: () => void;
  
  // Acciones - Configuración
  updateSettings: (settings: Partial<Settings>) => void;
  resetSettings: () => void;
  
  // Acciones - Actualizaciones
  setUpdateInfo: (info: Partial<UpdateInfo>) => void;
  resetUpdateInfo: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Estado inicial
      photoProjects: [],
      videoProjects: [],
      currentPhotoProject: null,
      currentVideoProject: null,
      activeView: 'home',
      sidebarOpen: true,
      toolbarOpen: true,
      settings: defaultSettings,
      updateInfo: {
        available: false,
        downloaded: false,
        status: 'idle',
      },
      
      // Foto
      setPhotoProjects: (projects) => set({ photoProjects: projects }),
      addPhotoProject: (project) => set((state) => ({ 
        photoProjects: [project, ...state.photoProjects] 
      })),
      updatePhotoProject: (id, updates) => set((state) => ({
        photoProjects: state.photoProjects.map((p) => 
          p.id === id ? { ...p, ...updates, updatedAt: Date.now() } : p
        ),
        currentPhotoProject: state.currentPhotoProject?.id === id 
          ? { ...state.currentPhotoProject, ...updates, updatedAt: Date.now() }
          : state.currentPhotoProject,
      })),
      deletePhotoProject: (id) => set((state) => ({
        photoProjects: state.photoProjects.filter((p) => p.id !== id),
        currentPhotoProject: state.currentPhotoProject?.id === id ? null : state.currentPhotoProject,
      })),
      setCurrentPhotoProject: (project) => set({ currentPhotoProject: project }),
      addPhotoHistory: (projectId, historyState) => set((state) => ({
        photoProjects: state.photoProjects.map((p) => {
          if (p.id !== projectId) return p;
          const newHistory = p.history.slice(0, p.historyIndex + 1);
          newHistory.push(historyState);
          return {
            ...p,
            history: newHistory.slice(-20), // Máximo 20 estados
            historyIndex: newHistory.length - 1,
            imageData: historyState.imageData,
            width: historyState.width,
            height: historyState.height,
            updatedAt: Date.now(),
          };
        }),
        currentPhotoProject: state.currentPhotoProject?.id === projectId
          ? {
              ...state.currentPhotoProject,
              history: [...state.currentPhotoProject.history.slice(0, state.currentPhotoProject.historyIndex + 1), historyState].slice(-20),
              historyIndex: state.currentPhotoProject.historyIndex + 1,
              imageData: historyState.imageData,
              width: historyState.width,
              height: historyState.height,
              updatedAt: Date.now(),
            }
          : state.currentPhotoProject,
      })),
      undoPhoto: (projectId) => set((state) => {
        const project = state.photoProjects.find(p => p.id === projectId);
        if (!project || project.historyIndex <= 0) return state;
        
        const newIndex = project.historyIndex - 1;
        const historyState = project.history[newIndex];
        
        return {
          photoProjects: state.photoProjects.map((p) => 
            p.id === projectId 
              ? { ...p, historyIndex: newIndex, imageData: historyState.imageData, width: historyState.width, height: historyState.height, updatedAt: Date.now() }
              : p
          ),
          currentPhotoProject: state.currentPhotoProject?.id === projectId
            ? { ...state.currentPhotoProject, historyIndex: newIndex, imageData: historyState.imageData, width: historyState.width, height: historyState.height, updatedAt: Date.now() }
            : state.currentPhotoProject,
        };
      }),
      redoPhoto: (projectId) => set((state) => {
        const project = state.photoProjects.find(p => p.id === projectId);
        if (!project || project.historyIndex >= project.history.length - 1) return state;
        
        const newIndex = project.historyIndex + 1;
        const historyState = project.history[newIndex];
        
        return {
          photoProjects: state.photoProjects.map((p) => 
            p.id === projectId 
              ? { ...p, historyIndex: newIndex, imageData: historyState.imageData, width: historyState.width, height: historyState.height, updatedAt: Date.now() }
              : p
          ),
          currentPhotoProject: state.currentPhotoProject?.id === projectId
            ? { ...state.currentPhotoProject, historyIndex: newIndex, imageData: historyState.imageData, width: historyState.width, height: historyState.height, updatedAt: Date.now() }
            : state.currentPhotoProject,
        };
      }),
      
      // Video
      setVideoProjects: (projects) => set({ videoProjects: projects }),
      addVideoProject: (project) => set((state) => ({ 
        videoProjects: [project, ...state.videoProjects] 
      })),
      updateVideoProject: (id, updates) => set((state) => ({
        videoProjects: state.videoProjects.map((p) => 
          p.id === id ? { ...p, ...updates, updatedAt: Date.now() } : p
        ),
        currentVideoProject: state.currentVideoProject?.id === id 
          ? { ...state.currentVideoProject, ...updates, updatedAt: Date.now() }
          : state.currentVideoProject,
      })),
      deleteVideoProject: (id) => set((state) => ({
        videoProjects: state.videoProjects.filter((p) => p.id !== id),
        currentVideoProject: state.currentVideoProject?.id === id ? null : state.currentVideoProject,
      })),
      setCurrentVideoProject: (project) => set({ currentVideoProject: project }),
      
      // UI
      setActiveView: (view) => set({ activeView: view }),
      toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
      setSidebarOpen: (open) => set({ sidebarOpen: open }),
      toggleToolbar: () => set((state) => ({ toolbarOpen: !state.toolbarOpen })),
      
      // Configuración
      updateSettings: (newSettings) => set((state) => ({
        settings: { ...state.settings, ...newSettings },
      })),
      resetSettings: () => set({ settings: defaultSettings }),
      
      // Actualizaciones
      setUpdateInfo: (info) => set((state) => ({
        updateInfo: { ...state.updateInfo, ...info },
      })),
      resetUpdateInfo: () => set({
        updateInfo: {
          available: false,
          downloaded: false,
          status: 'idle',
        },
      }),
    }),
    {
      name: 'editverse-storage',
      storage: createJSONStorage(() => deferredStorage),
      partialize: (state) => ({
        // Persistencia ligera: cada snapshot PNG pesa MBs y la cuota de
        // localStorage es ~5MB total (si se llena, no se guarda NADA más,
        // ni los proyectos de vídeo). Se persiste solo el estado actual;
        // el historial completo vive en memoria durante la sesión.
        photoProjects: state.photoProjects.slice(0, 10).map((p) => ({
          ...p,
          history: [{ imageData: p.imageData, width: p.width, height: p.height }],
          historyIndex: 0,
        })),
        // Vídeos: si el clip tiene ruta real, no persistir el base64 (no cabe
        // en localStorage); al reabrir el proyecto se recarga desde disco.
        videoProjects: state.videoProjects.slice(0, 20).map((p) => ({
          ...p,
          videoClips: (p.videoClips || []).map((c) => (c.filePath ? { ...c, fileData: '' } : c)),
          audioClips: (p.audioClips || []).map((c) => (c.filePath ? { ...c, fileData: '' } : c)),
        })),
        settings: state.settings,
      }),
    }
  )
);

// Hook para acceder al electronAPI de forma tipada
export const useElectron = () => {
  if (typeof window !== 'undefined' && window.electronAPI) {
    return window.electronAPI;
  }
  return null;
};

// Tipos para window.electronAPI
declare global {
  interface Window {
    electronAPI: {
      getVersion: () => Promise<string>;
      getPath: (name: string) => Promise<string>;
      openFile: (options: any) => Promise<{ canceled: boolean; filePaths: string[] }>;
      saveFile: (options: any) => Promise<{ canceled: boolean; filePath: string }>;
      showMessageBox: (options: any) => Promise<{ response: number }>;
      readFile: (filePath: string) => Promise<{ success: boolean; data?: string; error?: string }>;
      writeFile: (filePath: string, data: string, encoding?: string) => Promise<{ success: boolean; error?: string }>;
      fileExists: (filePath: string) => Promise<boolean>;
      checkForUpdates: (notify: boolean) => Promise<any>;
      downloadUpdate: () => Promise<{ success: boolean; error?: string }>;
      installUpdate: () => Promise<void>;
      exportVideo: (exportData: any, outputPath: string) => Promise<{ success: boolean; error?: string; audioDropped?: boolean }>;
      onVideoExportProgress: (callback: (progress: number) => void) => () => void;
      minimize: () => void;
      maximize: () => void;
      close: () => void;
      isMaximized: () => Promise<boolean>;
      onWindowState?: (callback: () => void) => () => void;
      requestClose?: () => void;
      closeForce?: () => void;
      onRequestClose?: (callback: () => void) => () => void;
      onUpdaterStatus: (callback: (data: any) => void) => () => void;
      onUpdaterProgress: (callback: (data: any) => void) => () => void;
      onMenuAction: (callback: (action: string) => void) => () => void;
    };
    versions: {
      node: () => string;
      chrome: () => string;
      electron: () => string;
      app: () => Promise<string>;
    };
  }
}