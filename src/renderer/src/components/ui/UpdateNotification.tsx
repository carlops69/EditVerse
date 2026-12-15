import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Download, X, Info, AlertCircle, CheckCircle, Loader2 } from 'lucide-react';
import { useElectron } from '../../store';
import { releaseNotesToText } from '../../lib/releaseNotes';

interface UpdateNotificationProps {
  updateInfo: {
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
  };
  onDismiss: () => void;
  onInstall: () => void;
}

export function UpdateNotification({ updateInfo, onDismiss, onInstall }: UpdateNotificationProps) {
  const { t } = useTranslation();
  const electronAPI = useElectron();
  const startDownload = () => {
    electronAPI?.downloadUpdate?.().catch(() => {});
  };
  const [showDetails, setShowDetails] = useState(false);
  const [showToast, setShowToast] = useState(false);

  // Mostrar toast cuando hay actualización disponible
  useEffect(() => {
    if (updateInfo.status === 'available' && !updateInfo.downloaded) {
      setShowToast(true);
      const timer = setTimeout(() => setShowToast(false), 8000);
      return () => clearTimeout(timer);
    }
  }, [updateInfo.status, updateInfo.downloaded]);

  // Formatear bytes
  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  // Formatear velocidad
  const formatSpeed = (bytesPerSecond: number) => {
    return formatBytes(bytesPerSecond) + '/s';
  };

  // Formatear tiempo restante
  const formatTimeRemaining = (progress?: UpdateNotificationProps['updateInfo']['progress']) => {
    if (!progress || progress.bytesPerSecond === 0) return 'Calculando...';
    const remaining = progress.total - progress.transferred;
    const seconds = remaining / progress.bytesPerSecond;
    if (seconds < 60) return `${Math.round(seconds)}s`;
    if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
    return `${Math.round(seconds / 3600)}h`;
  };

  if (updateInfo.status === 'idle' || updateInfo.status === 'none') {
    return null;
  }

  return (
    <>
      {/* Notificación principal (banner superior) */}
      <AnimatePresence>
        {(updateInfo.status === 'available' || updateInfo.status === 'downloading' || updateInfo.status === 'downloaded') && (
          <motion.div
            initial={{ opacity: 0, y: -100 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -100 }}
            onClick={updateInfo.status === 'downloaded' ? onInstall : undefined}
            className={`fixed top-0 left-0 right-0 z-40 bg-primary-600 text-white px-4 py-3 shadow-lg ${updateInfo.status === 'downloaded' ? 'cursor-pointer' : ''}`}
            title={updateInfo.status === 'downloaded' ? 'Instalar ahora' : undefined}
            role="status"
            aria-live="polite"
          >
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-1">
                <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                  {updateInfo.status === 'downloading' ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : updateInfo.status === 'downloaded' ? (
                    <CheckCircle className="w-5 h-5" />
                  ) : (
                    <Info className="w-5 h-5" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium">
                    {updateInfo.status === 'available' && t('settings.updates.updateAvailable')}
                    {updateInfo.status === 'downloading' && t('settings.updates.downloading')}
                    {updateInfo.status === 'downloaded' && t('settings.updates.installing')}
                  </p>
                  <p className="text-sm text-white/80 truncate">
                    {updateInfo.status === 'available' 
                      ? `${t('settings.updates.currentVersion')} ${updateInfo.version} ${t('settings.updates.available')}` 
                      : updateInfo.status === 'downloading'
                      ? `Descargando... ${updateInfo.progress?.percent?.toFixed(1) || 0}%`
                      : t('settings.updates.readyToInstall')
                    }
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                {updateInfo.status === 'available' && (
                  <>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setShowDetails(true)}
                      className="btn-secondary text-sm px-3 py-1.5"
                    >
                      {t('settings.updates.releaseNotes')}
                    </motion.button>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={startDownload}
                      className="btn-primary text-sm px-3 py-1.5"
                    >
                      <Download className="w-4 h-4 mr-1" />
                      {t('settings.updates.downloadUpdate')}
                    </motion.button>
                  </>
                )}

                {updateInfo.status === 'downloaded' && (
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={onInstall}
                    className="btn-primary text-sm px-4 py-2 bg-green-600 hover:bg-green-700"
                  >
                    <CheckCircle className="w-4 h-4 mr-1" />
                    Instalar ahora
                  </motion.button>
                )}

                {updateInfo.status === 'downloading' && (
                  <div className="w-32 h-2 bg-white/20 rounded-full overflow-hidden">
                    <motion.div
                      animate={{ width: `${updateInfo.progress?.percent || 0}%` }}
                      className="h-full bg-white rounded-full transition-all duration-300"
                    />
                  </div>
                )}

                <motion.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={(e) => { e.stopPropagation(); onDismiss(); }}
                  className="p-1 rounded hover:bg-white/20 transition-colors"
                  aria-label="Descartar"
                >
                  <X className="w-4 h-4" />
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal de detalles de la versión */}
      <AnimatePresence>
        {showDetails && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowDetails(false)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="update-details-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white dark:bg-dark-card rounded-2xl shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-dark-border">
                <h2 id="update-details-title" className="text-xl font-semibold text-gray-900 dark:text-gray-100">
                  {t('settings.updates.releaseNotes')}
                </h2>
                <button
                  onClick={() => setShowDetails(false)}
                  className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-dark-hover text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                  aria-label="Cerrar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-4 overflow-y-auto max-h-[60vh]">
                <div className="mb-4">
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">{t('settings.updates.version')}</p>
                  <p className="font-mono text-lg text-gray-900 dark:text-gray-100">{updateInfo.version}</p>
                </div>
                
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">{t('settings.updates.releaseNotes')}</p>
                  <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap text-gray-700 dark:text-gray-300">
                    {releaseNotesToText(updateInfo.releaseNotes) || 'No hay notas de versión disponibles.'}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 p-4 border-t border-gray-200 dark:border-dark-border">
                <button
                  onClick={() => setShowDetails(false)}
                  className="btn-secondary"
                >
                  {t('close')}
                </button>
                {updateInfo.status === 'available' && (
                  <button
                    onClick={() => {
                      setShowDetails(false);
                      startDownload();
                    }}
                    className="btn-primary"
                  >
                    <Download className="w-4 h-4 mr-1" />
                    {t('settings.updates.downloadUpdate')}
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast notification */}
      <AnimatePresence>
        {showToast && updateInfo.status === 'available' && !updateInfo.downloaded && (
          <motion.div
            initial={{ opacity: 0, x: 100 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 100 }}
            className="fixed bottom-4 right-4 z-50 panel shadow-lg border-primary-200 dark:border-primary-800 max-w-sm"
            role="status"
            aria-live="polite"
          >
            <div className="p-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center flex-shrink-0">
                  <Info className="w-5 h-5 text-primary-600 dark:text-primary-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900 dark:text-gray-100">
                    {t('settings.updates.updateAvailable')}
                  </p>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                    {t('settings.updates.currentVersion')} {updateInfo.version} {t('settings.updates.available')}
                  </p>
                </div>
                <button
                  onClick={() => setShowToast(false)}
                  className="p-1 rounded hover:bg-gray-100 dark:hover:bg-dark-hover text-gray-400 transition-colors"
                  aria-label="Descartar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              
              <div className="flex gap-2 mt-4 pt-4 border-t border-gray-200 dark:border-dark-border">
                <button
                  onClick={() => {
                    setShowDetails(true);
                    setShowToast(false);
                  }}
                  className="btn-secondary flex-1 text-sm"
                >
                  {t('settings.updates.releaseNotes')}
                </button>
                <button
                  onClick={() => {
                    setShowToast(false);
                    startDownload();
                  }}
                  className="btn-primary flex-1 text-sm"
                >
                  <Download className="w-4 h-4 mr-1" />
                  {t('settings.updates.downloadUpdate')}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}