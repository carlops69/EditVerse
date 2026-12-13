import React, { useEffect, useCallback } from 'react';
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
        </div>
      </LoaderProvider>
    </ToastProvider>
  );
}

export default App;