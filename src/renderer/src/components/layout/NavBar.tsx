import React from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../../store';
import { 
  Home, 
  Image, 
  Video, 
  Settings, 
  ChevronLeft, 
  ChevronRight,
} from 'lucide-react';
import iconUrl from '../../assets/icon.png';

export function NavBar() {
  const { t } = useTranslation();
  const { activeView, setActiveView, sidebarOpen, setSidebarOpen } = useAppStore();

  const navItems = [
    { id: 'home', icon: Home, label: t('nav.home') || 'Inicio', shortcut: '1' },
    { id: 'photo', icon: Image, label: t('nav.photo') || 'Fotos', shortcut: '2' },
    { id: 'video', icon: Video, label: t('nav.video') || 'Vídeos', shortcut: '3' },
    { id: 'settings', icon: Settings, label: t('nav.settings') || 'Configuración', shortcut: '4' },
  ];

  return (
    <motion.header
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      className="h-12 flex items-center justify-between px-4 border-b border-gray-200 dark:border-dark-border bg-white/80 dark:bg-dark-card/80 backdrop-blur-lg z-10"
    >
      {/* Logo y navegación principal */}
      <div className="flex items-center gap-4">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex items-center gap-2 px-1 py-1 rounded-lg cursor-pointer hover:bg-gray-100 dark:hover:bg-dark-hover transition-colors"
          onClick={() => setActiveView('home')}
        >
          <img src={iconUrl} alt="" className="h-7 w-7 rounded-md" />
          <span className="hidden sm:inline font-medium text-gray-900 dark:text-gray-100">EditVerse</span>
        </motion.div>

        {/* Toggle del panel lateral (el panel está a la izquierda, el botón también) */}
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="toolbar-button btn-ghost shrink-0"
          aria-label={sidebarOpen ? t('layout.hideSidebar') || 'Ocultar panel lateral' : t('layout.showSidebar') || 'Mostrar panel lateral'}
        >
          {sidebarOpen ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
          <span className="toolbar-tooltip">{sidebarOpen ? (t('layout.hideSidebar') || 'Ocultar panel') : (t('layout.showSidebar') || 'Mostrar panel')}</span>
        </motion.button>

        <div className="flex items-center gap-1 ml-4 border-l border-gray-200 dark:border-dark-border pl-4">
          {navItems.map((item) => (
            <motion.button
              key={item.id}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setActiveView(item.id as any)}
              className={`toolbar-button flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-200 relative group ${
                activeView === item.id
                  ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
                  : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-dark-hover hover:text-gray-900 dark:hover:text-gray-100'
              }`}
              aria-label={item.label}
              aria-current={activeView === item.id ? 'page' : undefined}
            >
              <item.icon className="w-4 h-4" />
              <span className="hidden md:inline">{item.label}</span>
              <span className="toolbar-tooltip">{item.label} ({item.shortcut})</span>
            </motion.button>
          ))}
        </div>
      </div>

    </motion.header>
  );
}