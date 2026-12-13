import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useAppStore, useElectron } from '../../store';
import { Maximize, Minimize, X, Menu } from 'lucide-react';

export function MenuBar() {
  const { t } = useTranslation();
  const { activeView } = useAppStore();
  const electronAPI = useElectron();
  const [isMaximized, setIsMaximized] = useState(false);
  const [showAppMenu, setShowAppMenu] = useState(false);

  useEffect(() => {
    if (!electronAPI) return;
    
    const checkMaximized = async () => {
      const maximized = await electronAPI.isMaximized();
      setIsMaximized(maximized);
    };
    checkMaximized();
  }, [electronAPI]);

  const handleMinimize = () => electronAPI?.minimize();
  const handleMaximize = () => {
    electronAPI?.maximize();
    setIsMaximized(!isMaximized);
  };
  const handleClose = () => electronAPI?.close();

  // Solo mostrar en Windows/Linux (en macOS usa el menú nativo)
  // `process` no existe en el renderer con contextIsolation + sandbox
  const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.userAgent);
  if (isMac) {
    return null;
  }

  return (
    <div className="fixed top-0 left-0 right-0 h-8 bg-white dark:bg-dark-card border-b border-gray-200 dark:border-dark-border z-50 flex items-center px-3 select-none">
      {/* Botones de ventana (estilo Windows) */}
      <div className="flex items-center gap-1 ml-auto">
        <motion.button
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleMinimize}
          className="w-8 h-8 rounded flex items-center justify-center text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
          aria-label={t('a11y.minimize') || 'Minimizar'}
        >
          <Minimize className="w-4 h-4" />
        </motion.button>
        <motion.button
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleMaximize}
          className="w-8 h-8 rounded flex items-center justify-center text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
          aria-label={isMaximized ? 'Restaurar' : 'Maximizar'}
        >
          <Maximize className="w-4 h-4" />
        </motion.button>
        <motion.button
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleClose}
          className="w-8 h-8 rounded flex items-center justify-center text-gray-500 hover:text-white hover:bg-red-600 transition-colors"
          aria-label={t('a11y.close') || 'Cerrar'}
        >
          <X className="w-4 h-4" />
        </motion.button>
      </div>
    </div>
  );
}