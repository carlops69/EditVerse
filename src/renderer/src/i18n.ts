import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

const resources = {
  es: {
    translation: {
      // General
      appName: 'EditVerse',
      loading: 'Cargando...',
      error: 'Error',
      success: 'Éxito',
      cancel: 'Cancelar',
      save: 'Guardar',
      close: 'Cerrar',
      confirm: 'Confirmar',
      delete: 'Eliminar',
      edit: 'Editar',
      copy: 'Copiar',
      paste: 'Pegar',
      undo: 'Deshacer',
      redo: 'Rehacer',
      
      // Menú principal
      menu: {
        newProject: 'Nuevo proyecto',
        openProject: 'Abrir proyecto',
        save: 'Guardar',
        saveAs: 'Guardar como',
        export: 'Exportar',
        settings: 'Configuración',
        about: 'Acerca de',
        quit: 'Salir',
      },
      
      // Pantalla de inicio
      home: {
        title: 'EditVerse',
        subtitle: 'Editor profesional de fotos y videos',
        tagline: 'Potente, gratuito y de código abierto',
        startPhoto: 'Editar foto',
        startVideo: 'Editar video',
        recentProjects: 'Proyectos recientes',
        noProjects: 'No hay proyectos recientes',
      },
      
      // Navegación
      nav: {
        home: 'Inicio',
        photo: 'Fotos',
        video: 'Vídeos',
        settings: 'Configuración',
      },
      
      // Layout
      layout: {
        hideSidebar: 'Ocultar panel lateral',
        showSidebar: 'Mostrar panel lateral',
      },
      
      // Editor de fotos
      photoEditor: {
        title: 'Editor de Fotos',
        tools: {
          crop: 'Recortar',
          rotate: 'Rotar',
          flip: 'Voltear',
          filters: 'Filtros',
          adjust: 'Ajustes',
          text: 'Texto',
          draw: 'Dibujar',
          stickers: 'Stickers',
        },
        crop: {
          free: 'Libre',
          square: 'Cuadrado (1:1)',
          portrait: 'Retrato (4:5)',
          landscape: 'Paisaje (16:9)',
          story: 'Historia (9:16)',
        },
        rotate: {
          left: 'Rotar izquierda',
          right: 'Rotar derecha',
          flipH: 'Voltear horizontal',
          flipV: 'Voltear vertical',
        },
        filters: {
          none: 'Sin filtro',
          grayscale: 'Blanco y negro',
          sepia: 'Sepia',
          vintage: 'Vintage',
          warm: 'Cálido',
          cool: 'Frío',
          dramatic: 'Dramático',
        },
        adjust: {
          brightness: 'Brillo',
          contrast: 'Contraste',
          saturation: 'Saturación',
          hue: 'Tono',
          blur: 'Desenfoque',
          sharpen: 'Nitidez',
          vignette: 'Vignette',
        },
        text: {
          add: 'Agregar texto',
          font: 'Fuente',
          size: 'Tamaño',
          color: 'Color',
          align: 'Alinear',
          placeholder: 'Escribe tu texto...',
        },
        draw: {
          brush: 'Pincel',
          eraser: 'Borrador',
          size: 'Tamaño',
          opacity: 'Opacidad',
          color: 'Color',
        },
        export: {
          title: 'Exportar imagen',
          format: 'Formato',
          quality: 'Calidad',
          width: 'Ancho',
          height: 'Alto',
          keepAspect: 'Mantener proporción',
          download: 'Descargar',
        },
      },
      
      // Editor de videos
      videoEditor: {
        title: 'Editor de Videos',
        timeline: 'Línea de tiempo',
        preview: 'Vista previa',
        tools: {
          trim: 'Recortar',
          split: 'Dividir',
          merge: 'Unir',
          speed: 'Velocidad',
          audio: 'Audio',
          rotate: 'Rotar',
          crop: 'Recortar',
        },
        trim: {
          start: 'Inicio',
          end: 'Fin',
          duration: 'Duración',
          setStart: 'Establecer inicio',
          setEnd: 'Establecer fin',
        },
        speed: {
          slow: 'Cámara lenta',
          normal: 'Normal',
          fast: 'Rápido',
          custom: 'Personalizado',
          x025: '0.25x',
          x05: '0.5x',
          x1: '1x',
          x15: '1.5x',
          x2: '2x',
          x4: '4x',
        },
        audio: {
          addMusic: 'Agregar música',
          volume: 'Volumen',
          mute: 'Silenciar',
          fadeIn: 'Fade in',
          fadeOut: 'Fade out',
          originalAudio: 'Audio original',
        },
        export: {
          title: 'Exportar video',
          format: 'Formato',
          resolution: 'Resolución',
          fps: 'FPS',
          quality: 'Calidad',
          preset: 'Preajuste',
          estimating: 'Estimando...',
          estimatedSize: 'Tamaño estimado',
          startExport: 'Iniciar exportación',
          exporting: 'Exportando...',
          progress: 'Progreso',
          timeRemaining: 'Tiempo restante',
          cancel: 'Cancelar',
        },
      },
      
      // Configuración
      settings: {
        title: 'Configuración',
        tabs: {
          general: 'General',
          appearance: 'Apariencia',
          language: 'Idioma',
          updates: 'Actualizaciones',
          about: 'Acerca de',
        },
        general: {
          defaultSaveFolder: 'Carpeta de guardado por defecto',
          chooseFolder: 'Elegir carpeta',
          autoSave: 'Guardar automáticamente',
          showTips: 'Mostrar consejos',
        },
        appearance: {
          theme: 'Tema',
          light: 'Claro',
          dark: 'Oscuro',
          system: 'Sistema',
          accentColor: 'Color de acento',
        },
        language: {
          select: 'Seleccionar idioma',
          current: 'Idioma actual',
        },
        updates: {
          currentVersion: 'Versión actual',
          checkUpdates: 'Buscar actualizaciones',
          checking: 'Buscando...',
          upToDate: 'Tienes la última versión',
          updateAvailable: 'Nueva versión disponible',
          downloadUpdate: 'Descargar actualización',
          installing: 'Instalando...',
          autoCheck: 'Comprobar automáticamente al iniciar',
          releaseNotes: 'Notas de la versión',
          downloading: 'Descargando actualización...',
          error: 'Error al comprobar actualizaciones',
          available: 'disponible',
          readyToInstall: 'Lista para instalar',
          version: 'Versión',
        },
        about: {
          version: 'Versión',
          description: 'EditVerse es un editor de fotos y videos profesional, gratuito y de código abierto.',
          github: 'Ver en GitHub',
          license: 'Licencia MIT',
          credits: 'Desarrollado con ❤️ usando Electron, React, FFmpeg.wasm y Canvas API',
          creditsTitle: 'Créditos',
          links: 'Enlaces',
          free: 'Gratis',
          openSource: 'Código abierto',
        },
      },
      
      // Notificaciones y toast
      toast: {
        saved: 'Guardado correctamente',
        exported: 'Exportado correctamente',
        copied: 'Copiado al portapapeles',
        errorSave: 'Error al guardar',
        errorExport: 'Error al exportar',
        errorLoad: 'Error al cargar',
        updateDownloaded: 'Actualización lista para instalar',
        updateError: 'Error al actualizar',
      },
      
      // Diálogos
      dialog: {
        confirmDelete: '¿Estás seguro de que quieres eliminar esto?',
        confirmDiscard: 'Tienes cambios sin guardar. ¿Salir sin guardar?',
        unsavedChanges: 'Cambios sin guardar',
        discard: 'Descartar',
        keepEditing: 'Seguir editando',
      },
      
      // Accesibilidad
      a11y: {
        closePanel: 'Cerrar panel',
        openPanel: 'Abrir panel',
        nextTool: 'Siguiente herramienta',
        prevTool: 'Herramienta anterior',
        zoomIn: 'Acercar',
        zoomOut: 'Alejar',
        resetZoom: 'Zoom original',
        playPause: 'Reproducir/Pausar',
        muteUnmute: 'Silenciar/Activar sonido',
        minimize: 'Minimizar',
        maximize: 'Maximizar',
        close: 'Cerrar',
      },
    },
  },
  en: {
    translation: {
      // General
      appName: 'EditVerse',
      loading: 'Loading...',
      error: 'Error',
      success: 'Success',
      cancel: 'Cancel',
      save: 'Save',
      close: 'Close',
      confirm: 'Confirm',
      delete: 'Delete',
      edit: 'Edit',
      copy: 'Copy',
      paste: 'Paste',
      undo: 'Undo',
      redo: 'Redo',
      
      // Menu
      menu: {
        newProject: 'New Project',
        openProject: 'Open Project',
        save: 'Save',
        saveAs: 'Save As',
        export: 'Export',
        settings: 'Settings',
        about: 'About',
        quit: 'Quit',
      },
      
      // Home
      home: {
        title: 'EditVerse',
        subtitle: 'Professional Photo & Video Editor',
        tagline: 'Powerful, free, and open source',
        startPhoto: 'Edit Photo',
        startVideo: 'Edit Video',
        recentProjects: 'Recent Projects',
        noProjects: 'No recent projects',
      },
      
      // Navigation
      nav: {
        home: 'Home',
        photo: 'Photos',
        video: 'Videos',
        settings: 'Settings',
      },
      
      // Layout
      layout: {
        hideSidebar: 'Hide sidebar',
        showSidebar: 'Show sidebar',
      },
      
      // Photo Editor
      photoEditor: {
        title: 'Photo Editor',
        tools: {
          crop: 'Crop',
          rotate: 'Rotate',
          flip: 'Flip',
          filters: 'Filters',
          adjust: 'Adjust',
          text: 'Text',
          draw: 'Draw',
          stickers: 'Stickers',
        },
        crop: {
          free: 'Free',
          square: 'Square (1:1)',
          portrait: 'Portrait (4:5)',
          landscape: 'Landscape (16:9)',
          story: 'Story (9:16)',
        },
        rotate: {
          left: 'Rotate Left',
          right: 'Rotate Right',
          flipH: 'Flip Horizontal',
          flipV: 'Flip Vertical',
        },
        filters: {
          none: 'No Filter',
          grayscale: 'Grayscale',
          sepia: 'Sepia',
          vintage: 'Vintage',
          warm: 'Warm',
          cool: 'Cool',
          dramatic: 'Dramatic',
        },
        adjust: {
          brightness: 'Brightness',
          contrast: 'Contrast',
          saturation: 'Saturation',
          hue: 'Hue',
          blur: 'Blur',
          sharpen: 'Sharpen',
          vignette: 'Vignette',
        },
        text: {
          add: 'Add Text',
          font: 'Font',
          size: 'Size',
          color: 'Color',
          align: 'Align',
          placeholder: 'Type your text...',
        },
        draw: {
          brush: 'Brush',
          eraser: 'Eraser',
          size: 'Size',
          opacity: 'Opacity',
          color: 'Color',
        },
        export: {
          title: 'Export Image',
          format: 'Format',
          quality: 'Quality',
          width: 'Width',
          height: 'Height',
          keepAspect: 'Keep Aspect Ratio',
          download: 'Download',
        },
      },
      
      // Video Editor
      videoEditor: {
        title: 'Video Editor',
        timeline: 'Timeline',
        preview: 'Preview',
        tools: {
          trim: 'Trim',
          split: 'Split',
          merge: 'Merge',
          speed: 'Speed',
          audio: 'Audio',
          rotate: 'Rotate',
          crop: 'Crop',
        },
        trim: {
          start: 'Start',
          end: 'End',
          duration: 'Duration',
          setStart: 'Set Start',
          setEnd: 'Set End',
        },
        speed: {
          slow: 'Slow Motion',
          normal: 'Normal',
          fast: 'Fast',
          custom: 'Custom',
          x025: '0.25x',
          x05: '0.5x',
          x1: '1x',
          x15: '1.5x',
          x2: '2x',
          x4: '4x',
        },
        audio: {
          addMusic: 'Add Music',
          volume: 'Volume',
          mute: 'Mute',
          fadeIn: 'Fade In',
          fadeOut: 'Fade Out',
          originalAudio: 'Original Audio',
        },
        export: {
          title: 'Export Video',
          format: 'Format',
          resolution: 'Resolution',
          fps: 'FPS',
          quality: 'Quality',
          preset: 'Preset',
          estimating: 'Estimating...',
          estimatedSize: 'Estimated Size',
          startExport: 'Start Export',
          exporting: 'Exporting...',
          progress: 'Progress',
          timeRemaining: 'Time Remaining',
          cancel: 'Cancel',
        },
      },
      
      // Settings
      settings: {
        title: 'Settings',
        tabs: {
          general: 'General',
          appearance: 'Appearance',
          language: 'Language',
          updates: 'Updates',
          about: 'About',
        },
        general: {
          defaultSaveFolder: 'Default Save Folder',
          chooseFolder: 'Choose Folder',
          autoSave: 'Auto Save',
          showTips: 'Show Tips',
        },
        appearance: {
          theme: 'Theme',
          light: 'Light',
          dark: 'Dark',
          system: 'System',
          accentColor: 'Accent Color',
        },
        language: {
          select: 'Select Language',
          current: 'Current Language',
        },
        updates: {
          currentVersion: 'Current Version',
          checkUpdates: 'Check for Updates',
          checking: 'Checking...',
          upToDate: 'You have the latest version',
          updateAvailable: 'New version available',
          downloadUpdate: 'Download Update',
          installing: 'Installing...',
          autoCheck: 'Auto-check on startup',
          releaseNotes: 'Release Notes',
          downloading: 'Downloading update...',
          error: 'Error checking for updates',
          available: 'available',
          readyToInstall: 'Ready to install',
          version: 'Version',
        },
        about: {
          version: 'Version',
          description: 'EditVerse is a professional, free, and open-source photo and video editor.',
          github: 'View on GitHub',
          license: 'MIT License',
          credits: 'Built with ❤️ using Electron, React, FFmpeg.wasm and Canvas API',
          creditsTitle: 'Credits',
          links: 'Links',
          free: 'Free',
          openSource: 'Open source',
        },
      },
      
      // Toast
      toast: {
        saved: 'Saved successfully',
        exported: 'Exported successfully',
        copied: 'Copied to clipboard',
        errorSave: 'Error saving',
        errorExport: 'Error exporting',
        errorLoad: 'Error loading',
        updateDownloaded: 'Update ready to install',
        updateError: 'Update error',
      },
      
      // Dialogs
      dialog: {
        confirmDelete: 'Are you sure you want to delete this?',
        confirmDiscard: 'You have unsaved changes. Leave without saving?',
        unsavedChanges: 'Unsaved Changes',
        discard: 'Discard',
        keepEditing: 'Keep Editing',
      },
      
      // Accessibility
      a11y: {
        closePanel: 'Close panel',
        openPanel: 'Open panel',
        nextTool: 'Next tool',
        prevTool: 'Previous tool',
        zoomIn: 'Zoom in',
        zoomOut: 'Zoom out',
        resetZoom: 'Reset zoom',
        playPause: 'Play/Pause',
        muteUnmute: 'Mute/Unmute',
        minimize: 'Minimize',
        maximize: 'Maximize',
        close: 'Close',
      },
    },
  },
};

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: 'es',
    fallbackLng: 'es',
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });

export default i18n;