# EditVerse

> **Editor profesional de fotos y videos, gratuito y de código abierto**

EditVerse es una aplicación de escritorio multiplataforma construida con Electron, React y tecnologías web modernas que te permite editar fotos y videos de forma profesional, completamente gratis y sin que tus archivos salgan de tu computadora.

## ✨ Características

### 📸 Editor de Fotos
- **Recorte avanzado**: Libre, proporciones fijas (1:1, 4:5, 16:9, 9:16)
- **Rotación y volteo**: 90° izquierda/derecha, volteo horizontal/vertical
- **Filtros artísticos**: 7 filtros predefinidos (Blanco y negro, Sepia, Vintage, Cálido, Frío, Dramático)
- **Ajustes precisos**: Brillo, contraste, saturación, tono, desenfoque, nitidez, viñeta
- **Texto personalizable**: Múltiples fuentes, tamaños, colores, alineación
- **Dibujo a mano alzada**: Pincel y borrador con control de tamaño, opacidad y color
- **Stickers/Imágenes**: Agrega imágenes sobre tu foto con transformación
- **Historial ilimitado**: Deshacer/Rehacer (Ctrl+Z / Ctrl+Y)
- **Exportación**: PNG, JPEG, WebP con control de calidad

### 🎬 Editor de Videos
- **Línea de tiempo multi-pista**: Arrastra y suelta clips
- **Recorte preciso**: Puntos de entrada y salida por clip
- **División de clips**: Corta un clip en dos en cualquier punto
- **Cambio de velocidad**: 0.25x a 4x (cámara lenta y timelapse)
- **Audio**: Volumen por clip, silenciar, agregar música de fondo
- **Transformaciones**: Rotación, volteo horizontal/vertical
- **Previsualización en tiempo real**: Controles de reproducción, busca frame a frame
- **Exportación con FFmpeg**: MP4, WebM, MOV, GIF - procesamiento local

### ⚙️ Configuración Completa
- **Idiomas**: Español e Inglés (fácil de extender)
- **Temas**: Claro, Oscuro, Sistema
- **Color de acento personalizable**: 12 colores predefinidos
- **Carpeta de guardado por defecto**
- **Actualizaciones automáticas**: Comprobación al inicio, notificaciones, instalación con un clic
- **Atajos de teclado**: Edición eficiente sin ratón

### 🔒 Privacidad y Seguridad
- **100% Local**: Tus archivos nunca se suben a ningún servidor
- **Sin telemetría**: No recopilamos datos de uso
- **Código abierto**: Auditable en GitHub
- **Sin cuentas**: Funciona sin registro

## 🚀 Instalación

### Descargar (Recomendado)
1. Ve a [Releases](https://github.com/carlops69/EditVerse/releases)
2. Descarga `EditVerse-Setup-<version>.exe`
3. Ejecuta el instalador y sigue los pasos

### Compilar desde fuente
```bash
# Clonar repositorio
git clone https://github.com/carlops69/EditVerse.git
cd EditVerse

# Instalar dependencias
npm install

# Desarrollo
npm run dev

# Compilar para producción
npm run build:win
```

## 🛠 Tecnologías

| Categoría | Tecnología |
|-----------|------------|
| Framework | Electron 29+ |
| Frontend | React 18 + Vite |
| Estilos | Tailwind CSS + Framer Motion |
| Estado | Zustand |
| i18n | i18next + react-i18next |
| Video | FFmpeg nativo (ffmpeg-static + fluent-ffmpeg) |
| Fotos | Canvas API (navegador) |
| Iconos | Lucide React |
| Actualizaciones | electron-updater + GitHub Releases |
| Empaquetado | electron-builder (NSIS) |

## 📋 Requisitos del Sistema

- **Windows**: 10/11 (64-bit)
- **RAM**: 8 GB mínimo (16 GB recomendado para video 4K o proyectos largos)
- **Espacio**: 500 MB para la app + espacio para tus proyectos
- **GPU**: Cualquier GPU moderna (aceleración por hardware opcional)

## 🎹 Atajos de Teclado

### General
| Acción | Atajo |
|--------|-------|
| Nuevo proyecto | `Ctrl+N` |
| Abrir proyecto | `Ctrl+O` |
| Guardar | `Ctrl+S` |
| Guardar como | `Ctrl+Shift+S` |
| Exportar | `Ctrl+E` |
| Configuración | `Ctrl+,` |

### Editor de Fotos
| Herramienta | Atajo |
|-------------|-------|
| Seleccionar | `V` |
| Recortar | `C` |
| Rotar | `R` |
| Filtros | `F` |
| Ajustes | `A` |
| Texto | `T` |
| Pincel | `B` |
| Stickers | `S` |
| Deshacer | `Ctrl+Z` |
| Rehacer | `Ctrl+Y` / `Ctrl+Shift+Z` |

### Editor de Videos
| Acción | Atajo |
|--------|-------|
| Reproducir/Pausar | `Espacio` |
| Retroceder 1s | `←` |
| Avanzar 1s | `→` |
| Retroceder 10s | `↑` |
| Avanzar 10s | `↓` |
| Ir al inicio | `Home` |
| Ir al final | `End` |

## 🏗 Estructura del Proyecto

```
EditVerse/
├── electron-main.js          # Proceso principal (main)
├── preload.js                # Puente seguro IPC
├── electron-builder.json     # Configuración de build
├── package.json
├── vite.config.js            # Configuración Vite
├── tailwind.config.js        # Configuración Tailwind
├── assets/                   # Recursos (icono, licencia, NSIS)
│   ├── icon.ico
│   ├── icon-512.png
│   ├── icon-256.png
│   ├── license.txt
│   └── installer.nsh
├── originales/               # Imágenes originales del logo/icono (create-icon.py, requiere Pillow)
└── src/
    └── renderer/             # App React (renderer process)
        ├── index.html
        ├── vite.config.js
        └── src/
            ├── main.tsx              # Entry point
            ├── App.tsx               # App principal + routing
            ├── i18n.ts               # Configuración i18n
            ├── styles/
            │   └── globals.css       # Estilos globales + Tailwind
            ├── store/
            │   └── index.ts          # Estado global (Zustand)
            ├── components/
            │   ├── layout/           # MenuBar, Toolbar, Sidebar
            │   └── ui/               # Toast, Loader, UpdateNotification
            └── pages/
                ├── HomePage.tsx      # Pantalla de inicio
                ├── PhotoEditorPage.tsx
                ├── VideoEditorPage.tsx
                └── SettingsPage.tsx
```

## 🔄 Sistema de Actualizaciones

EditVerse usa **electron-updater** con **GitHub Releases** para distribución:

1. **Al iniciar**: Comprueba actualizaciones en segundo plano
2. **Notificación**: Banner superior + toast si hay versión nueva
3. **Descarga**: Progreso visible en Configuración > Actualizaciones
4. **Instalación**: Un clic, reinicio automático
5. **Manual**: Botón "Buscar actualizaciones" en Configuración

### Publicar nueva versión

La configuración de empaquetado vive en `electron-builder.json` (única fuente;
no hay bloque `build` en `package.json`). El token de GitHub **nunca va en el
código**: se toma en tiempo de ejecución (`gh auth token`).

```bash
# 1. Subir la versión en package.json y package-lock.json (solo los campos
#    "version" del paquete raíz: el de arriba y packages[""]) y commitear.

# 2a. Publicación local (la que se usó para v1.0.0 y v1.0.1)
$env:GH_TOKEN = (gh auth token)   # PowerShell; no imprimir ni guardar el token
npm run build                     # vite build (renderer)
npx electron-builder --win --publish always
# Sube EditVerse-Setup-<versión>.exe + latest.yml + .blockmap a una
# GitHub Release pública v<versión> en carlops69/EditVerse.

# 2b. Alternativa CI: crear y empujar el tag v<versión> (ej. v1.0.2)
#     y el workflow .github/workflows/build.yml compila y publica.
#     No mezclar ambos métodos para la misma versión.
```

Al abrirse, la versión instalada comprueba GitHub Releases en segundo plano:
si hay una versión mayor en `latest.yml`, la descarga (puede ser diferencial,
solo los bloques cambiados) y avisa con el banner de la app para instalarla
con un clic. El instalador no lleva firma digital: Windows puede mostrar el
aviso de SmartScreen en la primera instalación ("Más información →
Ejecutar de todas formas").

## 🤝 Contribuir

¡Las contribuciones son bienvenidas!

1. Fork del repositorio
2. Crea una rama: `git checkout -b feature/nueva-funcionalidad`
3. Haz tus cambios y commitea: `git commit -m 'feat: agregar nueva funcionalidad'`
4. Push a la rama: `git push origin feature/nueva-funcionalidad`
5. Abre un Pull Request

### Guías de estilo
- TypeScript estricto
- ESLint + Prettier
- Commits convencionales (feat, fix, docs, refactor, etc.)
- Prueba tus cambios antes de enviar PR

## 📄 Licencia

MIT License - ver [LICENSE](LICENSE) para detalles.

## 🙏 Créditos

- **Electron** - Framework de apps de escritorio
- **React** - Biblioteca de UI
- **FFmpeg nativo** - Procesamiento de video local en el proceso principal
- **Tailwind CSS** - Framework de estilos
- **Framer Motion** - Animaciones
- **Zustand** - Gestión de estado simple
- **Lucide** - Iconos bonitos y consistentes
- **i18next** - Internacionalización

## 📞 Soporte

- **Issues**: [GitHub Issues](https://github.com/carlops69/EditVerse/issues)
- **Discusiones**: [GitHub Discussions](https://github.com/carlops69/EditVerse/discussions)
- **Email**: editverse@example.com

---

**Hecho por CATH69 para la comunidad creativa**

*EditVerse - Tu estudio creativo en el escritorio*