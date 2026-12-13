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
  Undo2,
  Redo2,
  Save,
  Download,
  Plus,
  FolderOpen,
} from 'lucide-react';

export function Toolbar() {
  const { t } = useTranslation();
  const { 
    activeView, 
    setActiveView, 
    sidebarOpen, 
    setSidebarOpen,
    currentPhotoProject,
    currentVideoProject,
  } = useAppStore();

  const canUndoPhoto = currentPhotoProject && currentPhotoProject.historyIndex > 0;
  const canRedoPhoto = currentPhotoProject && currentPhotoProject.historyIndex < currentPhotoProject.history.length - 1;

  const handleNewProject = () => {
    if (activeView === 'photo') {
      // Se maneja en PhotoEditorPage
      window.dispatchEvent(new CustomEvent('photo:new-project'));
    } else if (activeView === 'video') {
      window.dispatchEvent(new CustomEvent('video:new-project'));
    }
  };

  const handleOpenProject = () => {
    if (activeView === 'photo') {
      window.dispatchEvent(new CustomEvent('photo:open-project'));
    } else if (activeView === 'video') {
      window.dispatchEvent(new CustomEvent('video:open-project'));
    }
  };

  const handleSave = () => {
    if (activeView === 'photo') {
      window.dispatchEvent(new CustomEvent('photo:save'));
    } else if (activeView === 'video') {
      window.dispatchEvent(new CustomEvent('video:save'));
    }
  };

  const handleExport = () => {
    if (activeView === 'photo') {
      window.dispatchEvent(new CustomEvent('photo:export'));
    } else if (activeView === 'video') {
      window.dispatchEvent(new CustomEvent('video:export'));
    }
  };

  const handleUndo = () => {
    if (activeView === 'photo' && currentPhotoProject) {
      window.dispatchEvent(new CustomEvent('photo:undo'));
    }
  };

  const handleRedo = () => {
    if (activeView === 'photo' && currentPhotoProject) {
      window.dispatchEvent(new CustomEvent('photo:redo'));
    }
  };

  const navItems = [
    { id: 'home', icon: Home, label: 'Inicio', shortcut: '1' },
    { id: 'photo', icon: Image, label: 'Fotos', shortcut: '2' },
    { id: 'video', icon: Video, label: 'Videos', shortcut: '3' },
    { id: 'settings', icon: Settings, label: 'Configuración', shortcut: '4' },
  ];

  return (
    <div className="toolbar flex items-center justify-between px-4 py-2 border-b border-gray-200 dark:border-dark-border bg-white/80 dark:bg-dark-card/80 backdrop-blur-lg">
      {/* Logo y navegación principal */}
      <div className="flex items-center gap-4">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-primary-600 text-white cursor-pointer hover:bg-primary-700 transition-colors"
          onClick={() => setActiveView('home')}
        >
          <span className="font-bold text-lg">EV</span>
          <span className="hidden sm:inline font-medium">EditVerse</span>
        </motion.div>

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

      {/* Acciones contextuales */}
      <div className="flex items-center gap-2">
        {(activeView === 'photo' || activeView === 'video') && (
          <div className="flex items-center gap-2">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleNewProject}
              className="toolbar-button btn-ghost"
              aria-label={t('menu.newProject') || 'Nuevo proyecto'}
            >
              <Plus className="w-5 h-5" />
              <span className="toolbar-tooltip">{t('menu.newProject') || 'Nuevo proyecto'}</span>
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleOpenProject}
              className="toolbar-button btn-ghost"
              aria-label={t('menu.openProject') || 'Abrir proyecto'}
            >
              <FolderOpen className="w-5 h-5" />
              <span className="toolbar-tooltip">{t('menu.openProject') || 'Abrir proyecto'}</span>
            </motion.button>

            <div className="toolbar-divider" />

            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleUndo}
              disabled={!canUndoPhoto}
              className="toolbar-button btn-ghost"
              aria-label={t('undo') || 'Deshacer'}
            >
              <Undo2 className="w-5 h-5" />
              <span className="toolbar-tooltip">{t('undo') || 'Deshacer'} (Ctrl+Z)</span>
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleRedo}
              disabled={!canRedoPhoto}
              className="toolbar-button btn-ghost"
              aria-label={t('redo') || 'Rehacer'}
            >
              <Redo2 className="w-5 h-5" />
              <span className="toolbar-tooltip">{t('redo') || 'Rehacer'} (Ctrl+Y)</span>
            </motion.button>

            <div className="toolbar-divider" />

            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleSave}
              className="toolbar-button btn-secondary"
              aria-label={t('save') || 'Guardar'}
            >
              <Save className="w-5 h-5" />
              <span className="hidden md:inline ml-1">{t('save') || 'Guardar'}</span>
              <span className="toolbar-tooltip">{t('save') || 'Guardar'} (Ctrl+S)</span>
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleExport}
              className="toolbar-button btn-primary"
              aria-label={t('menu.export') || 'Exportar'}
              style={{ outline: '2px solid red' }}
            >
              <Download className="w-5 h-5" />
              <span className="hidden md:inline ml-1">{t('menu.export') || 'Exportar'}</span>
              <span className="toolbar-tooltip">{t('menu.export') || 'Exportar'} (Ctrl+E)</span>
            </motion.button>
          </div>
        )}

        {/* Toggle sidebar */}
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="toolbar-button btn-ghost ml-2"
          aria-label={sidebarOpen ? 'Ocultar panel lateral' : 'Mostrar panel lateral'}
        >
          {sidebarOpen ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
          <span className="toolbar-tooltip">{sidebarOpen ? 'Ocultar panel' : 'Mostrar panel'}</span>
        </motion.button>
      </div>
    </div>
  );
}