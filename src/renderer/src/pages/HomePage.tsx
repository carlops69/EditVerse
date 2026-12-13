import React, { useState, useRef, useCallback, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useAppStore, useElectron } from '../store';
import { createPhotoProjectFromFile, createVideoClipFromFile, createVideoProject } from '../lib/mediaImport';
import { useToast } from '../components/ui/ToastContainer';
import { Image, Video, FileImage, FileVideo, Plus, ArrowRight, Sparkles, Zap, Heart, Shield } from 'lucide-react';

export function HomePage() {
  const { t } = useTranslation();
  const { setActiveView, addPhotoProject, setCurrentPhotoProject, addVideoProject, setCurrentVideoProject } = useAppStore();
  const electronAPI = useElectron();
  const [appVersion, setAppVersion] = useState('1.0.0');
  useEffect(() => {
    electronAPI?.getVersion().then((v) => { if (v) setAppVersion(v); }).catch(() => {});
  }, [electronAPI]);
  const { showToast } = useToast();
  const [dragActive, setDragActive] = useState(false);
  const [dragType, setDragType] = useState<'photo' | 'video' | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
      const files = e.dataTransfer.files;
      if (files.length > 0) {
        const file = files[0];
        if (file.type.startsWith('image/')) setDragType('photo');
        else if (file.type.startsWith('video/')) setDragType('video');
      }
    } else if (e.type === 'dragleave') {
      setDragActive(false);
      setDragType(null);
    }
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      const file = files[0];
      if (file.type.startsWith('image/')) {
        await openPhotoEditor(file);
      } else if (file.type.startsWith('video/')) {
        await openVideoEditor(file);
      }
    }
    setDragType(null);
  }, []);

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (file.type.startsWith('image/')) {
        await openPhotoEditor(file);
      } else if (file.type.startsWith('video/')) {
        await openVideoEditor(file);
      }
    }
    e.target.value = '';
  }, []);

  const openPhotoEditor = async (file: File) => {
    try {
      const project = await createPhotoProjectFromFile(file);
      addPhotoProject(project);
      setCurrentPhotoProject(project);
      setActiveView('photo');
    } catch (error) {
      console.error('Error loading image:', error);
      showToast({ type: 'error', title: 'No se pudo abrir la foto', message: String(error) });
    }
  };

  const openVideoEditor = async (file: File) => {
    try {
      const clip = await createVideoClipFromFile(file);
      const project = createVideoProject(file.name, [clip], []);
      addVideoProject(project);
      setCurrentVideoProject(project);
      setActiveView('video');
    } catch (error) {
      console.error('Error loading video:', error);
      showToast({ type: 'error', title: 'No se pudo abrir el vídeo', message: String(error) });
    }
  };

  const features = [
    {
      icon: Sparkles,
      title: 'Editor de Fotos Profesional',
      description: 'Recorta, ajusta colores, aplica filtros, agrega texto y stickers con herramientas avanzadas.',
    },
    {
      icon: Zap,
      title: 'Editor de Videos Potente',
      description: 'Corta, une, cambia velocidad, agrega música y exporta en múltiples formatos con FFmpeg.',
    },
    {
      icon: Shield,
      title: '100% Privado y Local',
      description: 'Tus archivos nunca salen de tu computadora. Todo el procesamiento ocurre localmente.',
    },
    {
      icon: Heart,
      title: 'Gratis y Open Source',
      description: 'Sin suscripciones, sin marcas de agua, sin límites. Código abierto en GitHub.',
    },
  ];

  return (
    <div className="flex-1 flex flex-col overflow-y-auto">
      {/* Hero Section */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex-shrink-0 flex flex-col items-center justify-center px-8 py-16 relative overflow-hidden"
      >
        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary-500/10 rounded-full blur-3xl animate-pulse" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
        </div>

        <div className="relative z-10 max-w-4xl w-full text-center">
          {/* Logo animado */}
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="inline-flex items-center justify-center w-24 h-24 rounded-2xl bg-gradient-to-br from-primary-600 to-blue-600 mb-8 shadow-2xl"
          >
            <span className="text-4xl font-bold text-white">EV</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
            className="text-5xl md:text-7xl font-bold tracking-tight bg-gradient-to-r from-gray-900 via-primary-600 to-blue-600 bg-clip-text text-transparent mb-6"
          >
            {t('home.title')}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.5 }}
            className="text-xl md:text-2xl text-gray-600 dark:text-gray-300 mb-4 font-medium"
          >
            {t('home.subtitle')}
          </motion.p>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 0.5 }}
            className="text-lg text-gray-500 dark:text-gray-400 mb-10 max-w-2xl mx-auto"
          >
            {t('home.tagline')}
          </motion.p>

          {/* Botones principales */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.5 }}
            className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-16"
          >
            <motion.button
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setActiveView('photo')}
              className="btn-primary px-8 py-4 text-lg gap-3 min-w-[220px] shadow-lg"
            >
              <Image className="w-6 h-6" />
              <span>{t('home.startPhoto')}</span>
              <ArrowRight className="w-5 h-5" />
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setActiveView('video')}
              className="btn-secondary px-8 py-4 text-lg gap-3 min-w-[220px] border-2 border-primary-600 text-primary-600 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-900/20"
            >
              <Video className="w-6 h-6" />
              <span>{t('home.startVideo')}</span>
              <ArrowRight className="w-5 h-5" />
            </motion.button>
          </motion.div>

          {/* Zona de arrastrar y soltar */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6, duration: 0.5 }}
            className={`drop-zone relative ${dragActive ? 'active' : ''} ${dragType === 'photo' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : dragType === 'video' ? 'border-purple-500 bg-purple-50 dark:bg-purple-900/20' : ''}`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            aria-label="Arrastrar y soltar archivos"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={handleFileSelect}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              aria-hidden="true"
            />
            
            <motion.div
              animate={{ y: dragActive ? -4 : 0 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col items-center gap-4"
            >
              <motion.div
                animate={{ scale: dragActive ? 1.1 : 1 }}
                className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary-500 to-blue-500 flex items-center justify-center shadow-lg"
              >
                {dragType === 'photo' ? (
                  <FileImage className="w-10 h-10 text-white" />
                ) : dragType === 'video' ? (
                  <FileVideo className="w-10 h-10 text-white" />
                ) : (
                  <Plus className="w-10 h-10 text-white" />
                )}
              </motion.div>
              
              <div className="text-center">
                <p className="text-lg font-medium text-gray-900 dark:text-gray-100">
                  {dragActive 
                    ? dragType === 'photo' 
                      ? 'Suelta para editar la foto' 
                      : dragType === 'video' 
                        ? 'Suelta para editar el video' 
                        : 'Arrastra una foto o video aquí'
                    : 'Arrastra y suelta una foto o video aquí'}
                </p>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  o haz clic para seleccionar un archivo
                </p>
              </div>
              
              <p className="text-xs text-gray-400 dark:text-gray-500 px-4">
                Formatos soportados: JPG, PNG, WebP, MP4, MOV, WebM, MKV, AVI
              </p>
            </motion.div>
          </motion.div>
        </div>
      </motion.section>

      {/* Features Section */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-100px' }}
        className="px-8 py-16 bg-gray-50 dark:bg-dark-card/50 border-y border-gray-200 dark:border-dark-border"
      >
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-bold text-center text-gray-900 dark:text-gray-100 mb-12">
            Características principales
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1 }}
                className="panel p-6 h-full hover:shadow-xl transition-shadow duration-300"
              >
                <div className="w-12 h-12 rounded-xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center mb-4">
                  <feature.icon className="w-6 h-6 text-primary-600 dark:text-primary-400" />
                </div>
                <h3 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-2">
                  {feature.title}
                </h3>
                <p className="text-gray-600 dark:text-gray-400 leading-relaxed">
                  {feature.description}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* Stats / Footer */}
      <footer className="px-8 py-8 border-t border-gray-200 dark:border-dark-border bg-white/50 dark:bg-dark-card/50">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            EditVerse v{appVersion} • Hecho por CATH69 con Electron, React, FFmpeg.wasm y Canvas API
          </p>
          <div className="flex items-center gap-6">
            <a 
              href="https://github.com/carlops69/EditVerse" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-sm text-gray-500 dark:text-gray-400 hover:text-primary-600 dark:hover:text-primary-400 transition-colors flex items-center gap-1"
            >
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z"/></svg>
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}