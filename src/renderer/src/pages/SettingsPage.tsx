import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useAppStore, useElectron } from '../store';
import { useToast } from '../components/ui/ToastContainer';
import { SHORTCUT_DEFS, FIXED_SHORTCUTS, getBoundCode, codeLabel, isReservedCode, eventCode } from '../lib/shortcuts';
import { releaseNotesToText } from '../lib/releaseNotes';
import { 
  Sun, Moon, Monitor, Globe, Bell, CheckCircle, Loader2, 
  Github, Info, AlertCircle, ChevronRight, Palette,
  Folder, RefreshCw, Download, Trash2, Keyboard, RotateCcw, Database,
} from 'lucide-react';
import logoUrl from '../assets/logo.png';

const THEMES = [
  { id: 'light', name: 'Claro', icon: Sun, description: 'Interfaz clara' },
  { id: 'dark', name: 'Oscuro', icon: Moon, description: 'Interfaz oscura' },
  { id: 'system', name: 'Sistema', icon: Monitor, description: 'Seguir preferencia del sistema' },
];

const LANGUAGES = [
  { code: 'es', name: 'Español', nativeName: 'Español', flag: '🇪🇸' },
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇺🇸' },
];

const ACCENT_COLORS = [
  '#0ea5e9', // Sky
  '#3b82f6', // Blue
  '#8b5cf6', // Violet
  '#a855f7', // Purple
  '#d946ef', // Fuchsia
  '#ec4899', // Pink
  '#ef4444', // Red
  '#f97316', // Orange
  '#eab308', // Yellow
  '#22c55e', // Green
  '#14b8a6', // Teal
  '#06b6d4', // Cyan
];

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const { 
    settings, 
    updateSettings, 
    resetSettings,
    updateInfo,
    setUpdateInfo,
    currentPhotoProject,
    currentVideoProject,
    photoProjects,
    videoProjects,
    deletePhotoProject,
    deleteVideoProject,
  } = useAppStore();
  const { showToast, hideToast } = useToast();
  const electronAPI = useElectron();
  const [appVersion, setAppVersion] = useState('1.0.0');
  useEffect(() => {
    electronAPI?.getVersion().then((v) => { if (v) setAppVersion(v); }).catch(() => {});
  }, [electronAPI]);

  // Captura de tecla al reprogramar un atajo
  const [capturingId, setCapturingId] = useState<string | null>(null);
  const [shortcutScope, setShortcutScope] = useState<'photo' | 'video'>('photo');
  useEffect(() => {
    if (!capturingId) return;
    const h = (e: KeyboardEvent) => {
      const code = eventCode(e);
      e.preventDefault();
      e.stopPropagation();
      if (code === 'Escape') { setCapturingId(null); return; }
      if (isReservedCode(code)) return;
      const def = SHORTCUT_DEFS.find((d) => d.id === capturingId);
      if (!def) return;
      const conflict = SHORTCUT_DEFS.find(
        (d) => d.scope === def.scope && d.id !== def.id && getBoundCode(settings.shortcuts, d.id) === code
      );
      if (conflict) {
        showToast({ type: 'error', title: 'Tecla en uso', message: `"${codeLabel(code)}" ya está asignada a "${conflict.label}" en ${def.scope === 'photo' ? 'Fotos' : 'Vídeo'}. Elige otra.` });
        setCapturingId(null);
        return;
      }
      updateSettings({ shortcuts: { ...(settings.shortcuts || {}), [capturingId]: code } });
      setCapturingId(null);
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [capturingId, settings.shortcuts]);
  
  const [activeTab, setActiveTab] = useState<'general' | 'appearance' | 'language' | 'updates' | 'shortcuts' | 'about'>('general');
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [downloadingUpdate, setDownloadingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [saveFolder, setSaveFolder] = useState(settings.defaultSaveFolder);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showClearDataConfirm, setShowClearDataConfirm] = useState(false);

  // Verificar actualizaciones manualmente
  const handleCheckUpdates = async () => {
    if (!electronAPI) return;
    
    setCheckingUpdates(true);
    setUpdateInfo({ status: 'checking' });
    
    try {
      const result = await electronAPI.checkForUpdates(true);
      const latestVersion = result?.updateInfo?.version || result?.version;
      if (result?.error) {
        setUpdateInfo({ status: 'error', error: result.error });
        showToast({ type: 'error', title: t('settings.updates.error'), message: result.error });
      } else if (latestVersion && latestVersion !== appVersion) {
        setUpdateInfo({
          available: true,
          version: latestVersion,
          releaseNotes: result?.updateInfo?.releaseNotes || result?.releaseNotes,
          status: 'available',
        });
        showToast({ type: 'success', title: t('settings.updates.updateAvailable') });
      } else {
        setUpdateInfo({ status: 'none' });
        showToast({ type: 'info', title: t('settings.updates.upToDate') });
      }
    } catch (error) {
      setUpdateInfo({ status: 'error', error: String(error) });
      showToast({ type: 'error', title: t('settings.updates.checking'), message: String(error) });
    } finally {
      setCheckingUpdates(false);
    }
  };

  // Descargar actualización
  const handleDownloadUpdate = async () => {
    if (!electronAPI) return;
    
    setDownloadingUpdate(true);
    setDownloadProgress(0);
    setUpdateInfo({ status: 'downloading' });
    
    try {
      // electron-updater maneja la descarga automáticamente
      // Aquí solo monitoreamos el progreso via eventos
      await electronAPI.downloadUpdate();
    } catch (error) {
      setUpdateInfo({ status: 'error', error: String(error) });
      showToast({ type: 'error', title: t('settings.updates.downloadUpdate'), message: String(error) });
      setDownloadingUpdate(false);
    }
  };

  // Instalar actualización
  const handleInstallUpdate = async () => {
    if (!electronAPI) return;
    
    const confirmed = window.confirm(
      `${t('settings.updates.installing')} ¿Deseas continuar? La app se reiniciará.`
    );
    if (!confirmed) return;
    
    setInstallingUpdate(true);
    try {
      await electronAPI.installUpdate();
    } catch (error) {
      showToast({ type: 'error', title: 'Error instalando', message: String(error) });
      setInstallingUpdate(false);
    }
  };

  const handleClearAllData = () => {
    photoProjects.forEach((p) => deletePhotoProject(p.id));
    videoProjects.forEach((p) => deleteVideoProject(p.id));
    resetSettings();
    setShowClearDataConfirm(false);
    showToast({ type: 'success', title: 'Datos eliminados', message: 'Proyectos y ajustes borrados.' });
  };

  // Seleccionar carpeta de guardado
  const handleSelectFolder = async () => {
    if (!electronAPI) return;
    
    try {
      const result = await electronAPI.openFile({
        title: 'Seleccionar carpeta de guardado',
        properties: ['openDirectory', 'createDirectory'],
      });
      
      if (!result.canceled && result.filePaths.length > 0) {
        const folder = result.filePaths[0];
        setSaveFolder(folder);
        updateSettings({ defaultSaveFolder: folder });
      }
    } catch (error) {
      showToast({ type: 'error', title: 'Error', message: String(error) });
    }
  };

  // Formatear bytes
  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  // Calcular tamaño de almacenamiento
  const storageSize = useMemo(() => {
    let size = 0;
    try {
      const stored = localStorage.getItem('editverse-storage');
      if (stored) size += new Blob([stored]).size;
    } catch {}
    return size;
  }, [photoProjects, videoProjects, settings]);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-200 dark:border-dark-border bg-white/50 dark:bg-dark-card/50 backdrop-blur">
        <motion.h1
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="text-2xl font-bold text-gray-900 dark:text-gray-100"
        >
          {t('settings.title')}
        </motion.h1>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar de navegación */}
        <motion.nav
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="w-64 flex-shrink-0 bg-white dark:bg-dark-card border-r border-gray-200 dark:border-dark-border p-4 overflow-y-auto"
        >
          <ul className="space-y-1" role="tablist">
            {[
              { id: 'general', label: t('settings.tabs.general'), icon: Sun },
              { id: 'appearance', label: t('settings.tabs.appearance'), icon: Palette },
              { id: 'language', label: t('settings.tabs.language'), icon: Globe },
              { id: 'updates', label: t('settings.tabs.updates'), icon: RefreshCw },
              { id: 'shortcuts', label: 'Atajos', icon: Keyboard },
              { id: 'about', label: t('settings.tabs.about'), icon: Info },
            ].map(tab => (
              <li key={tab.id} role="presentation">
                <button
                  onClick={() => { setActiveTab(tab.id as any); setCapturingId(null); }}
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-all duration-200 ${
                    activeTab === tab.id
                      ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 font-medium'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-dark-hover'
                  }`}
                >
                  <tab.icon className="w-5 h-5 flex-shrink-0" />
                  <span>{tab.label}</span>
                </button>
              </li>
            ))}
          </ul>
          
          {/* Versión actual en el sidebar */}
          <div className="mt-8 pt-4 border-t border-gray-200 dark:border-dark-border">
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">
              {t('settings.updates.currentVersion')}
            </p>
            <p className="font-mono text-sm text-gray-900 dark:text-gray-100">
              v{appVersion}
            </p>
          </div>
        </motion.nav>

        {/* Contenido de las pestañas */}
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex-1 overflow-y-auto p-6"
        >
          {/* General */}
          {activeTab === 'general' && (
            <SettingsSection title={t('settings.tabs.general')}>
              <div className="space-y-6">
                <div>
                  <label className="label flex items-center gap-2">
                    <Folder className="w-4 h-4" />
                    {t('settings.general.defaultSaveFolder')}
                  </label>
                  <div className="flex gap-2 mt-2">
                    <div className="flex-1 input bg-gray-50 dark:bg-dark-border text-gray-500 dark:text-gray-400 cursor-default" style={{ padding: '0.5rem 0.75rem' }}>
                      {saveFolder || 'No seleccionada (usar carpeta Descargas)'}
                    </div>
                    <button
                      onClick={handleSelectFolder}
                      className="btn-secondary whitespace-nowrap"
                    >
                      <Folder className="w-4 h-4 mr-1" />
                      {t('settings.general.chooseFolder')}
                    </button>
                  </div>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                    Donde se guardarán los archivos exportados por defecto
                  </p>
                </div>

                <div className="border-t border-gray-200 dark:border-dark-border pt-6">
                  <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-4">
                    {t('settings.general.autoSave')}
                  </h4>
                  <div className="space-y-4">
                    <label className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={settings.autoSave}
                          onChange={(e) => updateSettings({ autoSave: e.target.checked })}
                          className="w-4 h-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                        />
                        <span className="text-gray-700 dark:text-gray-300">Guardar automáticamente los cambios</span>
                      </div>
                    </label>
                    <label className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={settings.showTips}
                          onChange={(e) => updateSettings({ showTips: e.target.checked })}
                          className="w-4 h-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                        />
                        <span className="text-gray-700 dark:text-gray-300">Mostrar consejos y sugerencias</span>
                      </div>
                    </label>
                  </div>
                </div>

                <div className="border-t border-gray-200 dark:border-dark-border pt-6">
                  <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-4">
                    Almacenamiento
                  </h4>
                  <div className="panel p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                          <Database className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                        </div>
                        <div>
                          <p className="font-medium text-gray-900 dark:text-gray-100">Datos locales</p>
                          <p className="text-sm text-gray-500 dark:text-gray-400">
                            {photoProjects.length} fotos, {videoProjects.length} videos
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-lg text-gray-900 dark:text-gray-100">
                        {formatBytes(storageSize)}
                      </span>
                    </div>
                    <div className="mt-4 flex gap-2">
                      <button
                        onClick={() => setShowClearDataConfirm(true)}
                        className="btn-danger text-sm"
                      >
                        <Trash2 className="w-4 h-4 mr-1" />
                        Eliminar todos los datos
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </SettingsSection>
          )}

          {/* Apariencia */}
          {activeTab === 'appearance' && (
            <SettingsSection title={t('settings.tabs.appearance')}>
              <div className="space-y-6">
                <div>
                  <label className="label flex items-center gap-2">
                    <Palette className="w-4 h-4" />
                    {t('settings.appearance.theme')}
                  </label>
                  <div className="grid grid-cols-3 gap-3 mt-2">
                    {THEMES.map(theme => (
                      <button
                        key={theme.id}
                        onClick={() => updateSettings({ theme: theme.id as any })}
                        className={`p-4 rounded-xl border-2 transition-all relative ${
                          settings.theme === theme.id
                            ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                            : 'border-gray-200 dark:border-dark-border hover:border-gray-300 dark:hover:border-gray-600'
                        }`}
                      >
                        <theme.icon className={`w-8 h-8 mx-auto mb-2 ${settings.theme === theme.id ? 'text-primary-600 dark:text-primary-400' : 'text-gray-500'}`} />
                        <p className="font-medium text-gray-900 dark:text-gray-100">{theme.name}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{theme.description}</p>
                        {settings.theme === theme.id && (
                          <CheckCircle className="absolute top-2 right-2 w-5 h-5 text-primary-500" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-gray-200 dark:border-dark-border pt-6">
                  <label className="label flex items-center gap-2">
                    <Palette className="w-4 h-4" />
                    {t('settings.appearance.accentColor')}
                  </label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {ACCENT_COLORS.map(color => (
                      <button
                        key={color}
                        onClick={() => updateSettings({ accentColor: color })}
                        className={`color-swatch ${settings.accentColor === color ? 'active' : ''}`}
                        style={{ backgroundColor: color }}
                        aria-label={`Color ${color}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </SettingsSection>
          )}

          {/* Idioma */}
          {activeTab === 'language' && (
            <SettingsSection title={t('settings.tabs.language')}>
              <div className="space-y-6">
                <div>
                  <label className="label flex items-center gap-2">
                    <Globe className="w-4 h-4" />
                    {t('settings.language.select')}
                  </label>
                  <div className="mt-2 grid max-w-xl gap-2 sm:grid-cols-2">
                    {LANGUAGES.map(lang => (
                      <button
                        key={lang.code}
                        onClick={() => updateSettings({ language: lang.code as any })}
                        aria-pressed={settings.language === lang.code}
                        className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                          settings.language === lang.code
                            ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                            : 'border-gray-200 dark:border-dark-border hover:border-gray-300 dark:hover:border-gray-600'
                        }`}
                      >
                        <span className="text-lg leading-none">{lang.flag}</span>
                        <span className="min-w-0 flex-1 truncate text-sm">
                          <span className="font-medium text-gray-900 dark:text-gray-100">{lang.nativeName}</span>{' '}
                          <span className="text-xs uppercase text-gray-500 dark:text-gray-400">{lang.code}</span>
                        </span>
                        {settings.language === lang.code && (
                          <CheckCircle className="h-4 w-4 shrink-0 text-primary-500" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-gray-200 dark:border-dark-border pt-6">
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    ¿Quieres ayudar a traducir EditVerse a más idiomas? 
                    <a href="https://github.com/carlops69/EditVerse" target="_blank" rel="noopener noreferrer" className="text-primary-600 hover:underline ml-1">
                      Contribuye en GitHub
                    </a>
                  </p>
                </div>
              </div>
            </SettingsSection>
          )}

          {/* Actualizaciones */}
          {activeTab === 'updates' && (
            <SettingsSection title={t('settings.tabs.updates')}>
              <div className="space-y-6">
                <div className="panel p-6">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
                        {updateInfo.status === 'available' ? (
                          <Download className="w-6 h-6 text-primary-600 dark:text-primary-400 animate-bounce" />
                        ) : updateInfo.status === 'downloading' ? (
                          <Loader2 className="w-6 h-6 text-primary-600 dark:text-primary-400 animate-spin" />
                        ) : updateInfo.status === 'downloaded' ? (
                          <CheckCircle className="w-6 h-6 text-green-600 dark:text-green-400" />
                        ) : (
                          <RefreshCw className="w-6 h-6 text-gray-500" />
                        )}
                      </div>
                      <div>
                        <p className="font-medium text-gray-900 dark:text-gray-100">
                          {updateInfo.status === 'available' && t('settings.updates.updateAvailable')}
                          {updateInfo.status === 'downloading' && t('settings.updates.downloading')}
                          {updateInfo.status === 'downloaded' && t('settings.updates.installing')}
                          {updateInfo.status === 'none' && t('settings.updates.upToDate')}
                          {updateInfo.status === 'error' && t('settings.updates.error')}
                          {updateInfo.status === 'checking' && t('settings.updates.checking')}
                          {updateInfo.status === 'idle' && 'Listo para comprobar'}
                        </p>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                          {updateInfo.version ? `Versión ${updateInfo.version} disponible` : t('settings.updates.currentVersion') + ' v' + appVersion}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {updateInfo.status === 'available' && !updateInfo.downloaded && !downloadingUpdate && (
                        <button
                          onClick={handleDownloadUpdate}
                          disabled={checkingUpdates}
                          className="btn-primary"
                        >
                          <Download className="w-4 h-4 mr-1" />
                          {t('settings.updates.downloadUpdate')}
                        </button>
                      )}
                      {updateInfo.status === 'downloading' && (
                        <div className="flex items-center gap-3">
                          <div className="w-32 h-2 bg-gray-200 dark:bg-dark-border rounded-full overflow-hidden">
                            <motion.div
                              animate={{ width: `${downloadProgress}%` }}
                              className="h-full bg-primary-600 rounded-full"
                            />
                          </div>
                          <span className="text-sm text-gray-500 dark:text-gray-400 w-16">
                            {downloadProgress}%
                          </span>
                        </div>
                      )}
                      {updateInfo.status === 'downloaded' && !installingUpdate && (
                        <button
                          onClick={handleInstallUpdate}
                          className="btn-primary bg-green-600 hover:bg-green-700"
                        >
                          <CheckCircle className="w-4 h-4 mr-1" />
                          Instalar ahora
                        </button>
                      )}
                      {updateInfo.status === 'checking' && (
                        <Loader2 className="w-5 h-5 animate-spin text-gray-500" />
                      )}
                      {updateInfo.status !== 'checking' && updateInfo.status !== 'downloading' && (
                        <button
                          onClick={handleCheckUpdates}
                          disabled={checkingUpdates}
                          className="btn-secondary"
                        >
                          <RefreshCw className={`w-4 h-4 mr-1 ${checkingUpdates ? 'animate-spin' : ''}`} />
                          {t('settings.updates.checkUpdates')}
                        </button>
                      )}
                    </div>
                  </div>
                  
                  {updateInfo.releaseNotes && (
                    <div className="mt-4 pt-4 border-t border-gray-200 dark:border-dark-border">
                      <p className="font-medium text-gray-900 dark:text-gray-100 mb-2">
                        {t('settings.updates.releaseNotes')}
                      </p>
                      <div className="prose prose-sm dark:prose-invert max-w-none text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                        {releaseNotesToText(updateInfo.releaseNotes)}
                      </div>
                    </div>
                  )}

                  {updateInfo.error && (
                    <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
                      <p className="text-sm text-red-700 dark:text-red-400 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4" />
                        Error: {updateInfo.error}
                      </p>
                    </div>
                  )}
                </div>

                <div className="border-t border-gray-200 dark:border-dark-border pt-6">
                  <label className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={settings.autoCheckUpdates}
                        onChange={(e) => updateSettings({ autoCheckUpdates: e.target.checked })}
                        className="w-4 h-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <span className="text-gray-700 dark:text-gray-300">{t('settings.updates.autoCheck')}</span>
                    </div>
                  </label>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 ml-7">
                    Comprobar automáticamente al iniciar la aplicación
                  </p>
                </div>
              </div>
            </SettingsSection>
          )}

          {/* Atajos de teclado */}
          {activeTab === 'shortcuts' && (
            <SettingsSection title="Atajos de teclado">
              <div className="max-w-3xl space-y-4">
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Cada apartado va por separado: los de Fotos solo funcionan en el editor de fotos y los de
                  Vídeo en el de vídeo. Pulsa «Cambiar» y luego la tecla nueva; si ya está en uso en ese
                  apartado, se avisa y no se aplica.
                </p>

                <div className="inline-flex gap-1 rounded-lg border border-gray-200 p-1 dark:border-dark-border" role="tablist" aria-label="Ámbito de los atajos">
                  {([['photo', 'Fotos'], ['video', 'Vídeo']] as const).map(([scope, label]) => (
                    <button
                      key={scope}
                      role="tab"
                      aria-selected={shortcutScope === scope}
                      onClick={() => { setShortcutScope(scope); setCapturingId(null); }}
                      className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
                        shortcutScope === scope
                          ? 'bg-primary-600 text-white'
                          : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-dark-hover'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="rounded-xl border border-gray-200 p-4 dark:border-dark-border">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h4 className="font-medium text-gray-900 dark:text-gray-100">
                      {shortcutScope === 'photo' ? 'Atajos de Fotos' : 'Atajos de Vídeo'}
                    </h4>
                    <button
                      disabled={!SHORTCUT_DEFS.filter((d) => d.scope === shortcutScope).some((d) => getBoundCode(settings.shortcuts, d.id) !== d.def)}
                      onClick={() => {
                        const next = { ...(settings.shortcuts || {}) };
                        SHORTCUT_DEFS.filter((d) => d.scope === shortcutScope).forEach((d) => { delete next[d.id]; });
                        updateSettings({ shortcuts: next });
                        setCapturingId(null);
                      }}
                      className="btn-secondary text-xs disabled:opacity-40"
                    >
                      Restaurar esta sección
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {SHORTCUT_DEFS.filter((d) => d.scope === shortcutScope).map((def) => {
                      const bound = getBoundCode(settings.shortcuts, def.id);
                      const custom = bound !== def.def;
                      const capturing = capturingId === def.id;
                      return (
                        <div key={def.id} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-gray-50 dark:hover:bg-dark-hover">
                          <span className="flex-1 text-sm text-gray-700 dark:text-gray-200">{def.label}</span>
                          <kbd
                            className={`rounded-md border px-2 py-0.5 font-mono text-xs ${
                              capturing
                                ? 'border-primary-500 bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-200'
                                : 'border-gray-300 bg-gray-100 text-gray-700 dark:border-dark-border dark:bg-dark-hover dark:text-gray-200'
                            }`}
                          >
                            {capturing ? 'Pulsa una tecla… (Esc cancela)' : codeLabel(bound)}
                          </kbd>
                          <button onClick={() => setCapturingId(capturing ? null : def.id)} className="btn-secondary px-2 py-1 text-xs">
                            {capturing ? 'Cancelar' : 'Cambiar'}
                          </button>
                          {custom && (
                            <button
                              title="Restablecer esta tecla"
                              aria-label={`Restablecer ${def.label}`}
                              onClick={() => {
                                const next = { ...(settings.shortcuts || {}) };
                                delete next[def.id];
                                updateSettings({ shortcuts: next });
                              }}
                              className="rounded p-1 text-gray-400 hover:text-primary-600"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h5 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Combinaciones fijas de {shortcutScope === 'photo' ? 'Fotos' : 'Vídeo'}
                  </h5>
                  <div className="space-y-1.5">
                    {FIXED_SHORTCUTS.filter((f) => f.scope === shortcutScope).map((f) => (
                      <div key={f.label} className="flex items-center gap-3 px-3 py-1.5">
                        <span className="flex-1 text-sm text-gray-500 dark:text-gray-400">{f.label}</span>
                        <span className="font-mono text-xs text-gray-500 dark:text-gray-400">{f.keys}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h5 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-400">Combinaciones fijas de ambos</h5>
                  <div className="space-y-1.5">
                    {FIXED_SHORTCUTS.filter((f) => f.scope === 'general').map((f) => (
                      <div key={f.label} className="flex items-center gap-3 px-3 py-1.5">
                        <span className="flex-1 text-sm text-gray-500 dark:text-gray-400">{f.label}</span>
                        <span className="font-mono text-xs text-gray-500 dark:text-gray-400">{f.keys}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </SettingsSection>
          )}

          {/* Acerca de */}
          {activeTab === 'about' && (
            <SettingsSection title={t('settings.tabs.about')}>
              <div className="space-y-6 max-w-2xl">
                <div className="text-center py-8">
                  <img src={logoUrl} alt="EditVerse" className="mx-auto mb-6 w-48 max-w-full rounded-2xl shadow-xl" />
                  <h2 className="sr-only">EditVerse</h2>
                  <p className="text-sm font-medium text-primary-600 dark:text-primary-400 mb-4">Creado por CATH69</p>
                  <p className="text-gray-600 dark:text-gray-400 mb-4">
                    {t('settings.about.description')}
                  </p>
                  <div className="flex items-center justify-center gap-4">
                    <span className="badge badge-primary">v{appVersion}</span>
                    <span className="badge badge-success">{t('settings.about.free')}</span>
                    <span className="badge badge-warning">{t('settings.about.openSource')}</span>
                  </div>
                </div>

                <div className="panel p-6">
                  <h3 className="font-semibold text-gray-900 dark:text-gray-100 mb-4 flex items-center gap-2">
                    <Github className="w-5 h-5" />
                    {t('settings.about.links')}
                  </h3>
                  <div className="space-y-3">
                    <a
                      href="https://github.com/carlops69/EditVerse"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-100 dark:hover:bg-dark-hover transition-colors"
                    >
                      <Github className="w-5 h-5 text-gray-500" />
                      <span className="text-gray-700 dark:text-gray-300">Repositorio en GitHub</span>
                      <ChevronRight className="w-4 h-4 text-gray-400 ml-auto" />
                    </a>
                    <a
                      href="https://github.com/carlops69/EditVerse/issues"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-100 dark:hover:bg-dark-hover transition-colors"
                    >
                      <AlertCircle className="w-5 h-5 text-gray-500" />
                      <span className="text-gray-700 dark:text-gray-300">Reportar un problema</span>
                      <ChevronRight className="w-4 h-4 text-gray-400 ml-auto" />
                    </a>
                    <a
                      href="https://github.com/carlops69/EditVerse/releases"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-100 dark:hover:bg-dark-hover transition-colors"
                    >
                      <Download className="w-5 h-5 text-gray-500" />
                      <span className="text-gray-700 dark:text-gray-300">Descargar última versión</span>
                      <ChevronRight className="w-4 h-4 text-gray-400 ml-auto" />
                    </a>
                  </div>
                </div>

                <div className="panel p-6">
                  <h3 className="font-semibold text-gray-900 dark:text-gray-100 mb-4 flex items-center gap-2">
                    <Info className="w-5 h-5" />
                    {t('settings.about.creditsTitle')}
                  </h3>
                  <p className="text-gray-600 dark:text-gray-400 mb-4">
                    {t('settings.about.credits')}
                  </p>
                  <div className="space-y-2 text-sm text-gray-500 dark:text-gray-400">
                    <p>Electron v29+</p>
                    <p>React 18 + Vite</p>
                    <p>Tailwind CSS + Framer Motion</p>
                    <p>FFmpeg nativo (ffmpeg-static)</p>
                    <p>Canvas API (navegador)</p>
                    <p>Zustand (estado)</p>
                    <p>i18next (i18n)</p>
                    <p>Lucide React (iconos)</p>
                  </div>
                </div>

                <div className="panel p-6">
                  <h3 className="font-semibold text-gray-900 dark:text-gray-100 mb-4 flex items-center gap-2">
                    <Info className="w-5 h-5" />
                    Licencia
                  </h3>
                  <p className="text-gray-600 dark:text-gray-400">
                    EditVerse está licenciado bajo la licencia MIT. Puedes usar, modificar y distribuir libremente.
                  </p>
                  <a
                    href="https://github.com/carlops69/EditVerse/blob/main/LICENSE"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary-600 hover:underline mt-2 inline-block"
                  >
                    Ver licencia completa
                  </a>
                </div>
              </div>
            </SettingsSection>
          )}
        </motion.div>
      </div>

      {showClearDataConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="panel w-full max-w-md p-6">
            <h3 className="mb-2 flex items-center gap-2 text-lg font-semibold text-gray-900 dark:text-gray-100">
              <Trash2 className="h-5 w-5 text-red-500" />
              Eliminar todos los datos
            </h3>
            <p className="mb-6 text-sm text-gray-600 dark:text-gray-400">
              Se borrarán todos tus proyectos de foto y vídeo y se restablecerán los ajustes. Esta acción no se puede deshacer.
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowClearDataConfirm(false)} className="btn-secondary text-sm">
                Cancelar
              </button>
              <button onClick={handleClearAllData} className="btn-danger text-sm">
                Sí, eliminar todo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Componentes auxiliares
function SettingsSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <motion.h2
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-6 pb-3 border-b border-gray-200 dark:border-dark-border"
      >
        {title}
      </motion.h2>
      {children}
    </div>
  );
}

