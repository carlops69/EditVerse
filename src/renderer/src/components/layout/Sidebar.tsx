import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useAppStore, useElectron } from '../../store';
import {
  createPhotoProjectFromDataUrl,
  createVideoClipFromDataUrl,
  createVideoProject,
  dataUrlFromBase64,
  loadVideoMeta,
  mimeFromExtension,
} from '../../lib/mediaImport';
import { useToast } from '../ui/ToastContainer';
import { 
  ChevronLeft, 
  ChevronRight, 
  Image, 
  Video, 
  Clock, 
  Folder,
  Trash2,
  Edit,
  MoreVertical,
} from 'lucide-react';
import { format } from 'date-fns';

export function Sidebar() {
  const { t } = useTranslation();
  const { 
    sidebarOpen, 
    activeView, 
    photoProjects, 
    videoProjects, 
    currentPhotoProject,
    currentVideoProject,
    setCurrentPhotoProject,
    setCurrentVideoProject,
    deletePhotoProject,
    deleteVideoProject,
    setActiveView,
  } = useAppStore();

  const projects = activeView === 'photo' ? photoProjects : videoProjects;
  const currentProject = activeView === 'photo' ? currentPhotoProject : currentVideoProject;
  const setCurrentProject = activeView === 'photo' ? setCurrentPhotoProject : setCurrentVideoProject;
  const deleteProject = activeView === 'photo' ? deletePhotoProject : deleteVideoProject;
  const { addPhotoProject, addVideoProject } = useAppStore();
  const electronAPI = useElectron();
  const { showToast } = useToast();

  // "Nuevo" crea un proyecto importando un archivo real (antes solo iba a Home)
  const handleNewProject = async () => {
    if (!electronAPI) {
      showToast({ type: 'error', title: 'Sin acceso a archivos', message: 'Abre la app de escritorio para crear proyectos desde un archivo.' });
      return;
    }
    try {
      if (activeView === 'photo') {
        const result = await electronAPI.openFile({
          filters: [{ name: 'Imágenes', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'] }],
        });
        if (result.canceled || !result.filePaths?.[0]) return;
        const filePath = result.filePaths[0];
        const read = await electronAPI.readFile(filePath);
        if (!read.success || !read.data) throw new Error(read.error || 'No se pudo leer el archivo');
        const name = filePath.split(/[\\/]/).pop() || 'foto';
        const dataUrl = dataUrlFromBase64(read.data, mimeFromExtension(name, 'image/png'));
        const project = await createPhotoProjectFromDataUrl(dataUrl, name, filePath);
        addPhotoProject(project);
        setCurrentPhotoProject(project);
      } else if (activeView === 'video') {
        const result = await electronAPI.openFile({
          filters: [{ name: 'Vídeos', extensions: ['mp4', 'mov', 'webm', 'mkv', 'm4v'] }],
        });
        if (result.canceled || !result.filePaths?.[0]) return;
        const filePath = result.filePaths[0];
        const read = await electronAPI.readFile(filePath);
        if (!read.success || !read.data) throw new Error(read.error || 'No se pudo leer el archivo');
        const name = filePath.split(/[\\/]/).pop() || 'video.mp4';
        const dataUrl = dataUrlFromBase64(read.data, mimeFromExtension(name, 'video/mp4'));
        const meta = await loadVideoMeta(dataUrl);
        const clip = createVideoClipFromDataUrl(dataUrl, name, meta, { track: 0, startTime: 0, filePath });
        const project = createVideoProject(name, [clip], []);
        addVideoProject(project);
        setCurrentVideoProject(project);
      }
    } catch (error) {
      showToast({ type: 'error', title: 'No se pudo crear el proyecto', message: String(error) });
    }
  };

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyN') {
        e.preventDefault();
        handleNewProject();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeView, electronAPI, addPhotoProject, addVideoProject, setCurrentPhotoProject, setCurrentVideoProject, showToast]);

  if (!sidebarOpen || (activeView !== 'photo' && activeView !== 'video')) {
    // En Inicio y Configuración no hay panel lateral
    return null;
  }

  return (
    <aside
      className="w-72 flex-shrink-0 bg-white dark:bg-dark-card border-r border-gray-200 dark:border-dark-border overflow-hidden flex flex-col"
      style={{ width: 280 }}
    >
      {/* Header del sidebar */}
      <div className="p-4 border-b border-gray-200 dark:border-dark-border">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-gray-900 dark:text-gray-100">
            {activeView === 'photo' ? t('photoEditor.title') : t('videoEditor.title')}
          </h3>
          <span className="badge badge-primary">{projects.length}</span>
        </div>
      </div>

      {/* Lista de proyectos */}
      <div className="flex-1 overflow-y-auto p-3">
        {projects.length === 0 ? (
          <div className="text-center py-12 text-gray-500 dark:text-gray-400">
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="mx-auto mb-3 w-16 h-16 rounded-full bg-gray-100 dark:bg-dark-border flex items-center justify-center"
            >
              {activeView === 'photo' ? <Image className="w-8 h-8 text-gray-400" /> : <Video className="w-8 h-8 text-gray-400" />}
            </motion.div>
            <p className="font-medium">{activeView === 'photo' ? 'No hay fotos' : 'No hay videos'}</p>
            <p className="text-sm mt-1">Arrastra un archivo o haz clic en "Nuevo proyecto"</p>
          </div>
        ) : (
          <ul className="space-y-2" role="listbox" aria-label="Proyectos">
            {projects.map((project, index) => (
              <ProjectItem
                key={project.id}
                project={project}
                index={index}
                isActive={currentProject?.id === project.id}
                onSelect={() => setCurrentProject(project)}
                onDelete={() => deleteProject(project.id)}
                viewType={activeView}
              />
            ))}
          </ul>
        )}
      </div>

      {/* Footer con atajo para nuevo proyecto */}
      <div className="p-3 border-t border-gray-200 dark:border-dark-border">
        <button
          onClick={handleNewProject}
          className="w-full btn-secondary justify-center gap-2"
        >
          <span className="w-5 h-5 rounded-full bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
            <span className="w-3 h-3 rounded-full bg-primary-600" />
          </span>
          <span>{activeView === 'photo' ? 'Nueva foto' : 'Nuevo video'}</span>
          {/* Sin "Ctrl+N": Electron reserva ese atajo y no llega al renderer */}
        </button>
      </div>
    </aside>
  );
}

function ProjectItem({ project, index, isActive, onSelect, onDelete, viewType }: { project: any; index: number; isActive: boolean; onSelect: () => void; onDelete: () => void; viewType: 'photo' | 'video' } & React.Attributes) {
  const [showMenu, setShowMenu] = React.useState(false);
  const { t } = useTranslation();

  return (
    <motion.li
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.05 }}
      className="relative"
    >
      <div className="relative">
        <div
          onClick={onSelect}
          onContextMenu={(e) => {
            e.preventDefault();
            setShowMenu(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelect();
            }
          }}
          tabIndex={0}
          className={`w-full px-3 py-2.5 rounded-lg text-left transition-all duration-200 flex items-center gap-3 group cursor-pointer ${
            isActive
              ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
              : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-dark-hover'
          }`}
          aria-selected={isActive}
          role="option"
        >
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
            viewType === 'photo' 
              ? 'bg-blue-100 dark:bg-blue-900/30' 
              : 'bg-purple-100 dark:bg-purple-900/30'
          }`}>
            {viewType === 'photo' ? (
              <Image className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            ) : (
              <Video className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            )}
          </div>
          
          <div className="flex-1 min-w-0">
            <p className="font-medium truncate">{project.name}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
              {viewType === 'photo'
                ? `${(project as any).width}×${(project as any).height}`
                : `${(((project as any).videoClips?.length ?? (project as any).clips?.length ?? 0))} clip${(((project as any).videoClips?.length ?? (project as any).clips?.length ?? 0)) === 1 ? '' : 's'}`}
              {' • '}
              {format(project.updatedAt, 'dd/MM/yyyy HH:mm')}
            </p>
          </div>

          <div className="opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowMenu(true);
              }}
              className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-dark-hover text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
              aria-label="Más opciones"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Menú contextual */}
        <AnimatePresence>
          {showMenu && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 4 }}
              className="absolute right-2 top-full z-20 mt-1 panel min-w-[160px] shadow-lg py-1"
              role="menu"
            >
              <button
                onClick={() => {
                  onSelect();
                  setShowMenu(false);
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-dark-hover"
                role="menuitem"
              >
                <Edit className="w-4 h-4" />
                {t('edit') || 'Editar'}
              </button>
              <button
                onClick={() => {
                  onDelete();
                  setShowMenu(false);
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                role="menuitem"
              >
                <Trash2 className="w-4 h-4" />
                {t('delete') || 'Eliminar'}
              </button>
              <button
                onClick={() => setShowMenu(false)}
                className="w-full px-3 py-2 text-left flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-dark-hover"
                role="menuitem"
              >
                <ChevronRight className="w-4 h-4" />
                {t('cancel') || 'Cancelar'}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.li>
  );
}