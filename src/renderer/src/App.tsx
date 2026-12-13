import React, { useEffect, useCallback, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useAppStore, useElectron } from './store';
import { HomePage } from './pages/HomePage';
import { PhotoEditorPage } from './pages/PhotoEditorPage';
import { VideoEditorPage } from './pages/VideoEditorPage';
import { SettingsPage } from './pages/SettingsPage';
import { ToastProvider } from './components/ui/ToastContainer';
import { UpdateNotification } from './components/ui/UpdateNotification';
import { Sidebar } from './components/layout/Sidebar';
import { NavBar } from './components/layout/NavBar';
import { TitleBar } from './components/layout/TitleBar';
import { LoaderProvider } from './components/ui/Loader';

// Convierte el color de acento (#rrggbb) en la escala primary que usa
// Tailwind vía variables CSS (--color-primary-50..900 en globals.css).
function accentShade(hex: string, shade: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  const base = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  if (Number.isNaN(n) || shade === 500) return base.join(' ');
  if (shade < 500) {
    const t = ((500 - shade) / 500) * 0.92;
    return base.map((c) => Math.round(c + (255 - c) * t)).join(' ');
  }
  const t = ((shade - 500) / 400) * 0.75;
  return base.map((c) => Math.round(c * (1 - t))).join(' ');
}

function App() {
  const { t, i18n } = useTranslation();
  const { 
    activeView, 
    settings, 
    updateInfo, 
    setUpdateInfo, 
    resetUpdateInfo,
    onMenuAction 
  } = useAppStore();
  const electronAPI = useElectron();
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [savingForClose, setSavingForClose] = useState(false);
  const dirtyRef = useRef(false);
  const pendingCloseAtRef = useRef(0);

  // Confirmación al cerrar con cambios sin guardar (Guardar / No guardar / Cancelar)
  useEffect(() => {
    const onDirty = (e: Event) => {
      dirtyRef.current = !!(e as CustomEvent).detail;
      if (dirtyRef.current) pendingCloseAtRef.current = 0;
    };
    const onSaved = () => {
      dirtyRef.current = false;
      setSavingForClose(false);
      if (pendingCloseAtRef.current && Date.now() - pendingCloseAtRef.current < 600000) {
        pendingCloseAtRef.current = 0;
        electronAPI?.closeForce?.();
      }
    };
    window.addEventListener('editverse:dirty', onDirty as EventListener);
    window.addEventListener('editverse:saved', onSaved);
    const unsub = electronAPI?.onRequestClose?.(() => {
      if (dirtyRef.current) setShowCloseConfirm(true);
      else electronAPI.closeForce?.();
    });
    return () => {
      window.removeEventListener('editverse:dirty', onDirty as EventListener);
      window.removeEventListener('editverse:saved', onSaved);
      unsub?.();
    };
  }, [electronAPI]);

  // Si el guardado no confirma en 10 s, se reabre el modal para reintentar
  useEffect(() => {
    if (!savingForClose) return;
    const t = setTimeout(() => {
      setSavingForClose(false);
      pendingCloseAtRef.current = 0;
      setShowCloseConfirm(true);
    }, 10000);
    return () => clearTimeout(t);
  }, [savingForClose]);

  const handleCloseSave = () => {
    setSavingForClose(true);
    if (activeView === 'photo' || activeView === 'video') {
      pendingCloseAtRef.current = Date.now();
      window.dispatchEvent(new CustomEvent(activeView === 'photo' ? 'photo:save' : 'video:save'));
    } else {
      setSavingForClose(false);
      electronAPI?.closeForce?.();
    }
  };

  // Aplicar tema
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark' || (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Aplicar color de acento: recalcula la paleta primary CSS desde el ajuste
  useEffect(() => {
    const root = document.documentElement;
    const hex = settings.accentColor || '#0ea5e9';
    [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].forEach((s) => {
      root.style.setProperty(`--color-primary-${s}`, accentShade(hex, s));
    });
    root.style.setProperty('--color-primary', accentShade(hex, 500));
    root.style.setProperty('--color-primary-hover', accentShade(hex, 600));
  }, [settings.accentColor]);

  // Aplicar idioma
  useEffect(() => {
    i18n.changeLanguage(settings.language);
  }, [settings.language, i18n]);

  // Configurar listeners de Electron
  useEffect(() => {
    if (!electronAPI) return;

    // Actualizaciones
    const unsubscribeStatus = electronAPI.onUpdaterStatus((data) => {
      setUpdateInfo(data);
    });

    const unsubscribeProgress = electronAPI.onUpdaterProgress((data) => {
      setUpdateInfo({ progress: data });
    });

    // Menú
    const unsubscribeMenu = electronAPI.onMenuAction((action) => {
      switch (action) {
        case 'new-project':
          // Se maneja en cada página
          break;
        case 'open-project':
          break;
        case 'save':
          break;
        case 'save-as':
          break;
        case 'export':
          break;
      }
    });

    // Verificar actualizaciones al iniciar si está habilitado
    if (settings.autoCheckUpdates) {
      (async () => {
        try {
          const currentVersion = await electronAPI.getVersion();
          const result = await electronAPI.checkForUpdates(false);
          const latestVersion = result?.updateInfo?.version;
          if (result?.error) {
            setUpdateInfo({ status: 'error', error: result.error });
          } else if (latestVersion && latestVersion !== currentVersion) {
            setUpdateInfo({
              available: true,
              version: latestVersion,
              releaseNotes: result?.updateInfo?.releaseNotes,
              status: 'available',
            });
          } else {
            setUpdateInfo({ status: 'none' });
          }
        } catch {
          setUpdateInfo({ status: 'none' });
        }
      })();
    }

    return () => {
      unsubscribeStatus();
      unsubscribeProgress();
      unsubscribeMenu();
    };
  }, [electronAPI, settings.autoCheckUpdates, setUpdateInfo]);

  // Renderizado condicional de páginas
  const renderPage = useCallback(() => {
    switch (activeView) {
      case 'photo':
        return <PhotoEditorPage />;
      case 'video':
        return <VideoEditorPage />;
      case 'settings':
        return <SettingsPage />;
      case 'home':
      default:
        return <HomePage />;
    }
  }, [activeView]);

  return (
    <ToastProvider>
      <LoaderProvider>
        <div className="flex h-screen w-screen overflow-hidden bg-white dark:bg-dark-bg">
          <div className="flex-1 flex flex-col overflow-hidden">
            <TitleBar />
            {/* NavBar superior */}
            <NavBar />

            {/* Área principal */}
            <div className="flex-1 flex overflow-hidden relative">
              {/* Sidebar */}
              <Sidebar />

              {/* Contenido principal */}
              <main className="flex-1 flex flex-col overflow-hidden relative">
                <AnimatePresence mode="wait">
                  {renderPage()}
                </AnimatePresence>
              </main>
            </div>
          </div>

          {/* Notificaciones del sistema de actualizaciones */}
          <UpdateNotification
            updateInfo={updateInfo}
            onDismiss={() => resetUpdateInfo()}
            onInstall={() => electronAPI?.installUpdate()}
          />

          {/* Confirmación al cerrar sin guardar */}
          <AnimatePresence>
            {showCloseConfirm && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4"
                onClick={() => { if (!savingForClose) setShowCloseConfirm(false); }}
              >
                <motion.div
                  initial={{ scale: 0.95, y: 10 }}
                  animate={{ scale: 1, y: 0 }}
                  exit={{ scale: 0.95, y: 10 }}
                  className="panel w-full max-w-md p-6"
                  onClick={(e) => e.stopPropagation()}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="close-confirm-title"
                >
                  <h2 id="close-confirm-title" className="mb-2 text-lg font-semibold text-gray-900 dark:text-gray-100">
                    ¿Guardar los cambios?
                  </h2>
                  <p className="mb-5 text-sm text-gray-600 dark:text-gray-300">
                    Tienes cambios sin guardar{activeView === 'photo' ? ' en el editor de fotos' : activeView === 'video' ? ' en el editor de vídeos' : ''}. Si cierras sin guardar, se perderán.
                  </p>
                  <div className="flex justify-end gap-2">
                    <button className="btn-secondary disabled:opacity-50" disabled={savingForClose} onClick={() => setShowCloseConfirm(false)}>
                      Cancelar
                    </button>
                    <button
                      className="btn-secondary text-red-600 disabled:opacity-50"
                      disabled={savingForClose}
                      onClick={() => {
                        setShowCloseConfirm(false);
                        pendingCloseAtRef.current = 0;
                        electronAPI?.closeForce?.();
                      }}
                    >
                      No guardar
                    </button>
                    <button className="btn-primary disabled:opacity-50" disabled={savingForClose} onClick={handleCloseSave}>
                      {savingForClose ? 'Guardando…' : 'Guardar'}
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </LoaderProvider>
    </ToastProvider>
  );
}

export default App;