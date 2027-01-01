const { app, BrowserWindow, ipcMain, dialog, shell, Menu, nativeTheme } = require('electron');
const { autoUpdater } = require('electron-updater');
const log = require('electron-log');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

// Configurar logging
log.transports.file.level = 'info';
autoUpdater.logger = log;
autoUpdater.crossOriginHeaders = () => [];

// Directorio de datos de usuario único para evitar conflictos de caché
const getUserDataDir = () => {
  const baseDir = app.getPath('userData');
  const uniqueSuffix = crypto.createHash('md5').update(baseDir).digest('hex').substring(0, 8);
  return path.join(baseDir, `EditVerse-${uniqueSuffix}`);
};

// Aplicar user-data-dir ANTES de ready
if (!app.isPackaged) {
  const customUserDataDir = getUserDataDir();
  app.setPath('userData', customUserDataDir);
  log.info('Custom userData dir:', customUserDataDir);
}

// Mantener referencia global de la ventana
let mainWindow = null;
let isQuitting = false;
let updateDownloaded = false;

// Configuración de la app
const APP_CONFIG = {
  name: 'EditVerse',
  version: app.getVersion(),
  githubRepo: 'carlops69/EditVerse',
};

// Crear la ventana principal
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1200,
    minHeight: 700,
    title: 'EditVerse',
    frame: false, // Titlebar propia en el renderer (una sola barra superior)
    icon: app.isPackaged
      ? path.join(process.resourcesPath, 'assets', 'icon.ico')
      : path.join(__dirname, 'assets', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
    show: true,
    // titleBarStyle: 'hidden',
    // titleBarOverlay: {
    //   color: '#0f172a',
    //   symbolColor: '#ffffff',
    //   height: 40,
    // },
    backgroundColor: '#0f172a',
  });

  // Cargar la app
  const isDev = !app.isPackaged;
  const rendererUrl = isDev
    ? 'http://localhost:5173'
    : `file://${path.join(__dirname, 'dist-renderer/index.html')}`;

  console.log('Loading URL:', rendererUrl);
  
  mainWindow.loadURL(rendererUrl);

  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    console.error('Failed to load:', errorCode, errorDescription, validatedURL);
  });

  mainWindow.webContents.on('did-finish-load', () => {
    console.log('Page loaded successfully');
  });

  // Herramientas de desarrollo solo en desarrollo
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    console.log(`[renderer:${level}] ${message} (${sourceId}:${line})`);
  });

  // Mostrar ventana cuando esté lista
  mainWindow.once('ready-to-show', () => {
    console.log('ready-to-show fired');
    mainWindow.show();
    
    // Verificar actualizaciones al iniciar (solo en producción)
    if (app.isPackaged) {
      setTimeout(() => {
        autoUpdater.checkForUpdatesAndNotify();
      }, 3000);
    }
  });

  // Cierre con confirmación: si el renderer tiene cambios sin guardar,
  // pregunta (Guardar / No guardar / Cancelar) en vez de cerrar u ocultar.
  mainWindow.on('close', (e) => {
    if (!isQuitting && mainWindow) {
      e.preventDefault();
      mainWindow.webContents.send('app:request-close');
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Avisa a la titlebar propia para cambiar el icono maximizar/restaurar
  mainWindow.on('maximize', () => mainWindow?.webContents.send('window:state'));
  mainWindow.on('unmaximize', () => mainWindow?.webContents.send('window:state'));

  // Manejar enlaces externos
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Sin menú nativo: la barra superior es propia (TitleBar) y las acciones
  // viven en las topbars de cada editor. F12/devtools se mantiene aparte.
  Menu.setApplicationMenu(null);
}

// Verificar actualizaciones
async function checkForUpdates(_showNoUpdateDialog = false) {
  // Sin diálogos nativos de Windows: el aviso lo pone el renderer con el
  // diseño de la app (toast de "última versión" / banner de actualización).
  try {
    const result = await autoUpdater.checkForUpdates();
    if (!result) return null;
    // Devolver SOLO datos planos: el resultado de electron-updater incluye el
    // cancellationToken (objeto con funciones) y por IPC eso explota con
    // «An object could not be cloned» al pulsar «Buscar actualizaciones».
    const info = result.updateInfo || {};
    return {
      updateInfo: {
        version: info.version,
        releaseNotes: info.releaseNotes,
        releaseDate: info.releaseDate,
        files: (info.files || []).map((f) => ({ url: f.url, sha512: f.sha512, size: f.size })),
      },
    };
  } catch (error) {
    log.error('Error checking for updates:', error);
    return { error: error.message };
  }
}

// IPC Handlers
ipcMain.handle('app:get-version', () => {
  return app.getVersion();
});

ipcMain.handle('app:get-path', (event, name) => {
  return app.getPath(name);
});

ipcMain.handle('dialog:open-file', async (event, options) => {
  const result = await dialog.showOpenDialog(mainWindow, options);
  return result;
});

ipcMain.handle('dialog:save-file', async (event, options) => {
  const result = await dialog.showSaveDialog(mainWindow, options);
  return result;
});

ipcMain.handle('dialog:message-box', async (event, options) => {
  const result = await dialog.showMessageBox(mainWindow, options);
  return result;
});

const isTrustedSender = (event) => {
  try {
    const url = event.senderFrame?.url || event.sender.getURL();
    return url.startsWith('http://localhost:5173') || (url.startsWith('file://') && url.includes('dist-renderer'));
  } catch {
    return false;
  }
};

const isSystemPath = (p) => {
  const r = path.resolve(String(p)).toLowerCase();
  const roots = [
    path.resolve(process.env.SystemRoot || 'C:\\Windows').toLowerCase(),
    'c:\\program files',
    'c:\\program files (x86)',
  ];
  return roots.some((root) => r === root || r.startsWith(root + path.sep));
};

ipcMain.handle('fs:read-file', async (event, filePath) => {
  if (!isTrustedSender(event)) return { success: false, error: 'Origen no confiable' };
  try {
    const data = await fs.promises.readFile(filePath);
    return { success: true, data: data.toString('base64') };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('fs:write-file', async (event, filePath, data, encoding = 'base64') => {
  if (!isTrustedSender(event)) return { success: false, error: 'Origen no confiable' };
  if (isSystemPath(filePath)) return { success: false, error: 'Ruta del sistema no permitida' };
  try {
    const buffer = Buffer.from(data, encoding);
    await fs.promises.writeFile(filePath, buffer);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('fs:exists', async (event, filePath) => {
  if (!isTrustedSender(event)) return false;
  try {
    await fs.promises.access(filePath);
    return true;
  } catch {
    return false;
  }
});

// Exportar video usando fluent-ffmpeg en el proceso principal
ipcMain.handle('video:export', async (event, exportData, outputPath) => {
  // Contrato único: renderer manda { clips, audioClips, transitions, preset }
  // y la ruta de salida. Antes el main recibía ese objeto donde esperaba el
  // array de clips y rompía; el preset y el audio se ignoraban.
  const clips = exportData?.clips || [];
  const audioClips = exportData?.audioClips || [];
  const preset = exportData?.preset || {};
  const tracks = exportData?.tracks || [];
  const textElements = exportData?.textElements || [];
  const transitionsIn = exportData?.transitions || [];
  console.log('[video:export] clips:', clips.length, 'audioClips:', audioClips.length, 'preset:', preset.name || '-', 'out:', outputPath);
  if ((!clips.length && !audioClips.length) || !outputPath) {
    return { success: false, error: 'No hay clips para exportar o falta la ruta de salida' };
  }
  const ffmpeg = require('fluent-ffmpeg');
  const ffmpegStatic = require('ffmpeg-static');
  ffmpeg.setFfmpegPath(ffmpegStatic);

  const tempDir = require('os').tmpdir();
  const createdTemps = [];
  const resolveInput = (clip, i, kind) => {
    if (clip.filePath && fs.existsSync(clip.filePath)) return clip.filePath;
    const raw = clip.fileData || '';
    const b64 = raw.includes(',') ? raw.split(',')[1] : raw;
    const ext = kind === 'video' ? 'mp4' : 'mp3';
    const p = path.join(tempDir, `editverse-${kind}-${Date.now()}-${i}.${ext}`);
    fs.writeFileSync(p, Buffer.from(b64, 'base64'));
    createdTemps.push(p);
    return p;
  };

  const videoInputs = clips.map((c, i) => resolveInput(c, i, 'video'));
  const audioInputs = audioClips.map((c, i) => resolveInput(c, 100 + i, 'audio'));

  const W = preset.customWidth || preset.width || 1280;
  const H = preset.customHeight || preset.height || 720;
  const FPS = preset.fps || 30;
  const codecMap = {
    h264: ['-c:v', 'libx264'],
    hevc: ['-c:v', 'libx265', '-tag:v', 'hvc1'],
    vp9: ['-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '5'],
  };
  const vcodec = codecMap[preset.codec] || codecMap.h264;
  const extOut = path.extname(outputPath).toLowerCase();
  const acodec = extOut === '.webm' ? ['-c:a', 'libopus'] : ['-c:a', 'aac'];

  // Solo audio: vídeo negro generado como base para poder contener la salida
  const audioEnd = Math.max(1, ...audioClips.map((c) => c.endTime || c.duration || 0));
  const exportClips = clips.length
    ? clips
    : [{ inPoint: 0, outPoint: audioEnd, duration: audioEnd, speed: 1, rotation: 0, flipH: false, flipV: false, muted: true, volume: 0 }];
  if (!clips.length) {
    const blackPath = path.join(tempDir, `editverse-black-${Date.now()}.mp4`);
    await new Promise((resolve, reject) => {
      require('child_process').execFile(
        ffmpegStatic,
        ['-y', '-f', 'lavfi', '-i', `color=c=black:s=${W}x${H}:r=${FPS}:d=${audioEnd}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', blackPath],
        (err) => (err ? reject(err) : resolve(true))
      );
    });
    createdTemps.push(blackPath);
    videoInputs.unshift(blackPath);
  }

  const isGif = preset.codec === 'gif';
  let textDropped = false;
  let usedTransition = false;
  const videoTracks = tracks.filter((t) => t.type === 'video');
  const audioTracks = tracks.filter((t) => t.type === 'audio');
  const effVolVideo = (clip) => {
    const tr = videoTracks[clip.track || 0];
    return clip.muted || tr?.muted ? 0 : (clip.volume ?? 1) * (tr?.volume ?? 1);
  };
  const effVolAudio = (clip) => {
    const tr = audioTracks[clip.track || 0];
    return clip.muted || tr?.muted ? 0 : (clip.volume ?? 1) * (tr?.volume ?? 1);
  };
  const gradeFilters = (clip) => {
    const cg = clip.colorGrade;
    if (!cg) return '';
    const parts = [];
    if (cg.brightness || cg.contrast || cg.saturation) {
      parts.push(`eq=brightness=${(cg.brightness || 0) / 100}:contrast=${1 + (cg.contrast || 0) / 100}:saturation=${1 + (cg.saturation || 0) / 100}`);
    }
    if (cg.temperature || cg.tint) {
      parts.push(`colorbalance=rs=${((cg.temperature || 0) * 0.008) + ((cg.tint || 0) * -0.004)}:gs=${(cg.tint || 0) * -0.008}:bs=${((cg.temperature || 0) * -0.008) + ((cg.tint || 0) * -0.004)}`);
    }
    if (cg.vibrance) parts.push(`format=gbrp,vibrance=${1 + cg.vibrance / 100}`);
    if (cg.sharpen) parts.push(`unsharp=5:5:${(cg.sharpen / 50).toFixed(2)}`);
    return parts.length ? ',' + parts.join(',') : '';
  };

  // Expresión ffmpeg (if anidados) que interpola linealmente los keyframes de
  // una propiedad. T = variable de tiempo de la expresión (t o in/FPS).
  const kfExpr = (kfs, prop, getter, T) => {
    const list = (kfs || []).filter((k) => k.property === prop).slice().sort((a, b) => a.time - b.time);
    if (!list.length) return null;
    const v = list.map((k) => ({ t: Number(k.time) || 0, val: Number(getter(k.value)) || 0 }));
    if (v.length === 1) return String(v[0].val);
    let expr = String(v[v.length - 1].val);
    for (let i = v.length - 2; i >= 0; i--) {
      const a = v[i], b = v[i + 1];
      const span = b.t - a.t || 1e-6;
      const lerp = `${a.val}+(${b.val}-${a.val})*((${T}-${a.t})/${span})`;
      expr = `if(lt(${T},${b.t}),${lerp},${expr})`;
    }
    return `if(lt(${T},${v[0].t}),${v[0].val},${expr})`;
  };

  const buildFilters = (withAudio) => {
    const parts = [];
    const vlabels = [];
    exportClips.forEach((clip, i) => {
      const s = clip.inPoint ?? clip.startTime ?? 0;
      const e = clip.outPoint ?? clip.endTime ?? 0;
      let f = `[${i}:v]`;
      f += e > s ? `trim=start=${s}:end=${e},setpts=PTS-STARTPTS` : 'setpts=PTS-STARTPTS';
      if (clip.speed && clip.speed !== 1) f += `,setpts=${1 / clip.speed}*PTS`;
      const kfs = clip.keyframes || [];
      const kfRot = kfExpr(kfs, 'rotation', (v) => v, 't');
      const kfScale = kfExpr(kfs, 'scale', (v) => v, `(in/${FPS})`);
      const kfX = kfExpr(kfs, 'position', (v) => (v && typeof v === 'object' ? v.x : 0), `(in/${FPS})`);
      const kfY = kfExpr(kfs, 'position', (v) => (v && typeof v === 'object' ? v.y : 0), `(in/${FPS})`);
      const tr = [];
      if (kfRot) tr.push(`rotate=a='(${kfRot})*PI/180'`);
      else if (clip.rotation) tr.push(`rotate=${clip.rotation * Math.PI / 180}`);
      if (clip.flipH) tr.push('hflip');
      if (clip.flipV) tr.push('vflip');
      if (tr.length) f += ',' + tr.join(',');
      f += gradeFilters(clip);
      const scX = clip.transform?.scaleX || 1;
      const scY = clip.transform?.scaleY || 1;
      const offX = Math.round(clip.transform?.x || 0);
      const offY = Math.round(clip.transform?.y || 0);
      const isLayer = (clip.track || 0) > 0;
      if (scX !== 1 || scY !== 1 || offX || offY) {
        if (isLayer) {
          // Capa: el relleno del pad tiene que ser transparente (si no, tapa la base)
          f += `,fps=${FPS},scale='trunc(iw*${scX}/2)*2':'trunc(ih*${scY}/2)*2',format=yuva420p,pad=${W}:${H}:(ow-iw)/2+${offX}:(oh-ih)/2+${offY}:color=black@0,setsar=1`;
        } else {
          f += `,fps=${FPS},scale='trunc(iw*${scX}/2)*2':'trunc(ih*${scY}/2)*2',pad=${W}:${H}:(ow-iw)/2+${offX}:(oh-ih)/2+${offY},setsar=1,format=yuv420p`;
        }
      } else if (isLayer) {
        f += `,fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuva420p`;
      } else {
        f += `,fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p`;
      }
      // Keyframes de escala/posición: zoompan con expresiones por fotograma
      // (la escala del keyframe multiplica y la posición desplaza el centro).
      if (kfScale || kfX || kfY) {
        f += `,zoompan=z='${kfScale || '1'}':x='iw/2-(iw/zoom/2)+(${kfX || '0'})':y='ih/2-(ih/zoom/2)+(${kfY || '0'})':d=1:s=${W}x${H}:fps=${FPS}`;
      }
      // Capas superiores (V2+): se componen con overlay sobre la pista base.
      // Van con alfa (opacidad del clip) y desplazadas a su startTime.
      if (isLayer) {
        // Croma (pantalla verde): colorkey antes de componer la capa.
        const ck = clip.chromaKey;
        if (ck && ck.enabled) {
          const col = String(ck.color || '#00ff00').replace('#', '0x');
          const sim = Math.max(0.01, Math.min(1, Number(ck.similarity ?? 0.1)));
          const blend = Math.max(0, Math.min(1, Number(ck.blend ?? 0.1)));
          f += `,colorkey=${col}:${sim}:${blend}`;
        }
        f += `,colorchannelmixer=aa=${clip.opacity ?? 1},setpts=PTS+${(clip.startTime || 0)}/TB`;
        f += `[l${i}]`;
        parts.push(f);
      } else {
        f += `[v${i}]`;
        parts.push(f);
        vlabels.push(`[v${i}]`);
      }
    });
    // Transiciones: si el clip tiene una transición (con el clip anterior),
    // se encadena con xfade en vez de concat. offset = punto de la línea de
    // tiempo (acumulada) donde arranca la mezcla, según la alineación.
    const durOf = (clip) => {
      const s = clip.inPoint ?? clip.startTime ?? 0;
      const e = clip.outPoint ?? clip.endTime ?? s;
      return Math.max(0.05, Math.max(0, e - s) / (clip.speed || 1));
    };
    const XFADE = { crossfade: 'fade', dip: 'fadeblack', wipe: 'wipeleft', slide: 'slideleft', zoom: 'zoomin' };
    const trByClip = new Map(transitionsIn.map(([id, t]) => [id, t]));
    // Duración de la mezcla en cada frontera i (entre clip i-1 e i). La usan
    // tanto el vídeo (xfade) como el audio (acrossfade) para no desfasarse.
    const trDur = new Array(exportClips.length).fill(0);
    let vTotal = 0;
    // Cadena base: solo los clips de la pista 0 (los de arriba van con overlay).
    const baseIdx = [];
    const layerIdx = [];
    exportClips.forEach((c, i) => (((c.track || 0) > 0 ? layerIdx : baseIdx).push(i)));
    const chainIdx = layerIdx.length ? baseIdx : exportClips.map((_, i) => i);
    if (chainIdx.length === 1) {
      vTotal = durOf(exportClips[chainIdx[0]]);
      parts.push(`[v${chainIdx[0]}]null[vc]`);
    } else if (chainIdx.length > 1) {
      let vCur = `v${chainIdx[0]}`;
      let vLen = durOf(exportClips[chainIdx[0]]);
      for (let k = 1; k < chainIdx.length; k++) {
        const i = chainIdx[k];
        const clip = exportClips[i];
        const t = trByClip.get(clip.id);
        const kind = t && t.type && t.type !== 'none' ? XFADE[t.type] : null;
        const d = kind ? Math.min(t.duration || 0, vLen * 0.9, durOf(clip) * 0.9) : 0;
        if (kind && d > 0.05) {
          // La mezcla ocupa la cola del clip anterior y la cabeza del nuevo
          // (xfade necesita fotogramas de ambos durante toda la transición,
          // así que no puede empezar cuando el primero ya se acabó).
          const offset = Math.max(0, vLen - d);
          const lab = `xt${i}`;
          parts.push(`[${vCur}][v${i}]xfade=transition=${kind}:duration=${d.toFixed(3)}:offset=${offset.toFixed(3)}[${lab}]`);
          vLen = offset + durOf(clip);
          vCur = lab;
          usedTransition = true;
          trDur[i] = d;
        } else {
          const lab = `cc${i}`;
          parts.push(`[${vCur}][v${i}]concat=n=2:v=1:a=0[${lab}]`);
          vLen += durOf(clip);
          vCur = lab;
        }
      }
      vTotal = vLen;
      parts.push(`[${vCur}]null[vc]`);
    }
    // Capas superiores (V2+): overlay encima de la base, cada una en su tramo.
    let curLabel = 'vc';
    layerIdx.forEach((i) => {
      const clip = exportClips[i];
      const st = Math.max(0, clip.startTime || 0);
      const en = st + durOf(clip);
      const lab = `ov${i}`;
      parts.push(`[${curLabel}][l${i}]overlay=0:0:enable='between(t,${st.toFixed(3)},${en.toFixed(3)})'[${lab}]`);
      curLabel = lab;
    });
    const fontFile = ['C:/Windows/Fonts/arial.ttf', 'C:/Windows/Fonts/segoeui.ttf', 'C:/Windows/Fonts/verdana.ttf', 'C:/Windows/Fonts/tahoma.ttf'].find((f) => fs.existsSync(f));
    if (fontFile && textElements.some((el) => el.text)) {
      textElements.filter((el) => el.text).forEach((el, ti) => {
        // Escape para drawtext (probado con la ffmpeg de la app): entre comillas,
        // el apóstrofo ASCII se sustituye por ’ (mismo glifo) y ":" se escapa con
        // barra invertida. Con expansion=none el "%" y las llaves se dibujan
        // literales (antes ":" cortaba el texto y "%" hacía que no se dibujara nada).
        const esc = String(el.text).replace(/\\/g, '\\\\').replace(/'/g, '’').replace(/:/g, '\\:');
        const col = String(el.color || '#ffffff').replace('#', '0x');
        // x/y en la preview son el CENTRO del texto (% del monitor): al
        // exportar hay que centrar igual (w*p - text_w/2), no anclar la
        // esquina. ?? conserva el 0 del borde (con || caía al 50/85 por defecto).
        parts.push(`[${curLabel}]drawtext=fontfile='${fontFile}':text='${esc}':fontcolor=${col}:fontsize=${Math.round(((el.size || 28) * H) / 720)}:x='w*${(el.x ?? 50) / 100}-text_w/2':y='h*${(el.y ?? 85) / 100}-text_h/2':alpha=${el.opacity ?? 1}:enable='between(t,${el.start || 0},${el.end || 0})':expansion=none[vt${ti}]`);
        curLabel = `vt${ti}`;
      });
    } else if (textElements.some((el) => el.text)) {
      textDropped = true;
    }
    if (isGif) {
      parts.push(`[${curLabel}]split[ga][gb];[ga]palettegen[p];[gb][p]paletteuse=dither=sierra2_4a[outv]`);
    } else {
      parts.push(`[${curLabel}]null[outv]`);
    }

    const alabels = [];
    const clipALabels = []; // audio de los clips de vídeo, en secuencia (concat), no mezclados
    if (withAudio && !isGif) {
      exportClips.forEach((clip, i) => {
        const s = clip.inPoint ?? 0;
        const e = clip.outPoint ?? clip.duration ?? 0;
        let f = `[${i}:a]`;
        if (e > s) f += `atrim=start=${s}:end=${e},`;
        f += `asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo`;
        // Misma velocidad que el vídeo (setpts=1/speed): si no, el audio del
        // clip dura distinto y todo lo que viene detrás se desfasa.
        const sp = clip.speed || 1;
        if (sp !== 1) {
          let rest = sp;
          while (rest > 2) { f += ',atempo=2'; rest /= 2; }
          while (rest < 0.5) { f += ',atempo=0.5'; rest *= 2; }
          f += `,atempo=${rest.toFixed(4)}`;
        }
        f += `,volume=${effVolVideo(clip)}[a${i}]`;
        parts.push(f);
        clipALabels.push(`[a${i}]`);
      });
      audioClips.forEach((clip, j) => {
        const idx = exportClips.length + j;
        const s = clip.inPoint ?? 0;
        const e = clip.outPoint ?? clip.duration ?? 0;
        let f = `[${idx}:a]`;
        if (e > s) f += `atrim=start=${s}:end=${e},`;
        const delay = Math.round((clip.startTime || 0) * 1000);
        f += `asetpts=PTS-STARTPTS`;
        if (clip.fadeIn > 0) f += `,afade=t=in:st=0:d=${clip.fadeIn}`;
        if (clip.fadeOut > 0) f += `,afade=t=out:st=${Math.max(0, (e - s) - clip.fadeOut)}:d=${clip.fadeOut}`;
        f += `,aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,adelay=${delay}|${delay},volume=${effVolAudio(clip)}[aa${j}]`;
        parts.push(f);
        alabels.push(`[aa${j}]`);
      });
      // El audio de los clips de vídeo va seguido (concat), no mezclado: dos
      // clips seguidos son 8 s de audio, no 4. Encima se mezclan las pistas
      // de audio sueltas (A1, A2…).
      const mixLabels = [];
      const baseAIdx = chainIdx;
      if (baseAIdx.length === 1) {
        parts.push(`[a${baseAIdx[0]}]anull[va]`);
        mixLabels.push('[va]');
      } else if (baseAIdx.length > 1) {
        // Encadenar el audio igual que el vídeo: con acrossfade (misma d que
        // el xfade) donde hay transición y concat donde no, para que el audio
        // no se desfase respecto al vídeo encogido.
        let aCur = `a${baseAIdx[0]}`;
        for (let k = 1; k < baseAIdx.length; k++) {
          const i = baseAIdx[k];
          const d = trDur[i] || 0;
          if (d > 0.05) {
            const lab = `afx${i}`;
            parts.push(`[${aCur}][a${i}]acrossfade=d=${d.toFixed(3)}:c1=tri:c2=tri[${lab}]`);
            aCur = lab;
          } else {
            const lab = `acc${i}`;
            parts.push(`[${aCur}][a${i}]concat=n=2:v=0:a=1[${lab}]`);
            aCur = lab;
          }
        }
        parts.push(`[${aCur}]anull[va]`);
        mixLabels.push('[va]');
      }
      // Audio de las capas superiores: a su startTime, mezclado encima.
      layerIdx.forEach((i) => {
        const st = Math.max(0, exportClips[i].startTime || 0);
        const lab = `al${i}`;
        parts.push(`[a${i}]adelay=${Math.round(st * 1000)}|${Math.round(st * 1000)}[${lab}]`);
        mixLabels.push(`[${lab}]`);
      });
      // Ducking: si hay pistas de audio sueltas (música) y voz de los clips,
      // la música baja sola cuando entra la voz (sidechaincompress).
      const voiceLabels = mixLabels.slice();
      const musicLabels = alabels.slice();
      if (musicLabels.length > 0 && voiceLabels.length > 0) {
        parts.push(musicLabels.length === 1 ? `${musicLabels[0]}anull[mvoice]` : `${musicLabels.join('')}amix=inputs=${musicLabels.length}:duration=longest:normalize=0[mvoice]`);
        parts.push(voiceLabels.length === 1 ? `${voiceLabels[0]}anull[vvoice0]` : `${voiceLabels.join('')}amix=inputs=${voiceLabels.length}:duration=longest:normalize=0[vvoice0]`);
        // La voz se usa dos veces (sidechain y mezcla final): asplit.
        parts.push('[vvoice0]asplit=2[vvsc][vvmix]');
        parts.push('[mvoice][vvsc]sidechaincompress=threshold=0.05:ratio=8:attack=10:release=200[mduck]');
        parts.push('[vvmix][mduck]amix=inputs=2:duration=longest:normalize=0[outa]');
      } else {
        mixLabels.push(...alabels);
        if (mixLabels.length === 1) parts.push(`${mixLabels[0]}anull[outa]`);
        else if (mixLabels.length > 1) parts.push(`${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=longest:normalize=0[outa]`);
      }
    }
    return { filter: parts.join(';'), hasAudio: alabels.length > 0 || clipALabels.length > 0, usedTransition, vTotal };
  };

  // Duración total estimada del export para el % (con complexFilter,
  // prog.percent suele venir vacío: se calcula desde el timemark).
  const totalExportSec = Math.max(0.1, exportClips.reduce((acc, clip) => {
    const s = clip.inPoint ?? clip.startTime ?? 0;
    const e = clip.outPoint ?? clip.endTime ?? s;
    return acc + Math.max(0, e - s) / (clip.speed || 1);
  }, 0));
  const timemarkSec = (tm) => {
    if (!tm) return 0;
    return String(tm).split(':').reduce((acc, part) => acc * 60 + (parseFloat(part) || 0), 0);
  };

  const runOnce = (withAudio) => new Promise((resolve, reject) => {
    const { filter, hasAudio, usedTransition, vTotal } = buildFilters(withAudio);
    const cmd = ffmpeg();
    videoInputs.forEach((p) => cmd.input(p));
    audioInputs.forEach((p) => cmd.input(p));
    const opts = ['-map', '[outv]'];
    if (isGif) {
      opts.push('-loop', '0');
    } else {
      if (withAudio && hasAudio) opts.push('-map', '[outa]', ...acodec);
      opts.push(...vcodec, '-b:v', `${preset.bitrate || 8000}k`, '-preset', 'veryfast', '-crf', '23', '-movflags', '+faststart');
      // Con transiciones el vídeo dura menos: se corta a su largo exacto.
      // (Nada de -shortest: recortaría el vídeo si el audio fuese más corto.)
      if (usedTransition && vTotal > 0) opts.push('-t', vTotal.toFixed(3));
    }
    cmd
      .complexFilter(filter)
      .outputOptions(opts)
      .output(outputPath)
      .on('start', (c) => console.log('[ffmpeg] start:', c))
      .on('progress', (prog) => {
        const pct = prog.percent != null ? prog.percent : Math.min(100, (timemarkSec(prog.timemark) / totalExportSec) * 100);
        if (Number.isFinite(pct)) event.sender.send('video:export-progress', Math.max(0, Math.min(100, Math.round(pct))));
      })
      .on('end', () => resolve(true))
      .on('error', (err) => reject(err))
      .run();
  });

  try {
    try {
      await runOnce(true);
      return { success: true, textDropped };
    } catch (firstError) {
      // Un clip sin pista de audio rompe el grafo con audio: se reintenta sin
      // audio en vez de perder la exportación entera.
      console.error('[video:export] con audio falló, reintentando sin audio:', firstError.message);
      await runOnce(false);
      return { success: true, audioDropped: true, textDropped };
    }
  } catch (error) {
    console.error('[video:export] Error:', error.message);
    return { success: false, error: error.message };
  } finally {
    createdTemps.forEach((p) => { try { fs.unlinkSync(p); } catch {} });
  }
});

ipcMain.handle('updater:check', async (event, notify = false) => {
  return await checkForUpdates(notify);
});

ipcMain.handle('updater:download', async () => {
  try {
    await autoUpdater.downloadUpdate();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('updater:install', async () => {
  isQuitting = true;
  log.info('[update] install solicitado, descargada en sesión:', updateDownloaded);
  try {
    autoUpdater.quitAndInstall(false, true);
    log.info('[update] quitAndInstall llamado');
  } catch (error) {
    log.error('[update] quitAndInstall falló:', error);
  }
  // Plan B: si quitAndInstall no arrancó el instalador (p. ej. estado perdido
  // tras reiniciar la app), lanzar el instalador ya descargado en la caché.
  setTimeout(() => {
    try {
      const cacheDir = path.join(os.homedir(), 'AppData', 'Local', 'editverse-updater', 'pending');
      const exe = fs.readdirSync(cacheDir).find((f) => f.toLowerCase().endsWith('.exe'));
      if (!exe) { log.error('[update] plan B: sin instalador en caché'); return; }
      log.info('[update] plan B: lanzando', exe);
      const { spawn } = require('child_process');
      spawn(path.join(cacheDir, exe), ['/S'], { detached: true, stdio: 'ignore' }).unref();
      setTimeout(() => app.quit(), 800);
    } catch (e) {
      log.error('[update] plan B falló:', e);
    }
  }, 2000);
  return { success: true };
});

ipcMain.on('window:minimize', () => {
  mainWindow?.minimize();
});

ipcMain.on('window:maximize', () => {
  if (mainWindow?.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow?.maximize();
  }
});

ipcMain.on('window:close', () => {
  // La X propia pide el cierre al renderer (puede preguntar por guardado)
  mainWindow?.webContents.send('app:request-close');
});

ipcMain.on('window:request-close', () => {
  mainWindow?.webContents.send('app:request-close');
});

ipcMain.on('window:close-force', () => {
  isQuitting = true;
  mainWindow?.close();
});

ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() || false);

// Eventos del auto-updater
autoUpdater.on('checking-for-update', () => {
  log.info('Buscando actualizaciones...');
  mainWindow?.webContents.send('updater:status', { status: 'checking' });
});

autoUpdater.on('update-available', (info) => {
  log.info('Actualización disponible:', info.version);
  mainWindow?.webContents.send('updater:status', { 
    status: 'available', 
    version: info.version,
    releaseNotes: info.releaseNotes,
  });
});

autoUpdater.on('update-not-available', () => {
  log.info('No hay actualizaciones disponibles');
  mainWindow?.webContents.send('updater:status', { status: 'none' });
});

autoUpdater.on('download-progress', (progress) => {
  mainWindow?.webContents.send('updater:progress', progress);
});

autoUpdater.on('update-downloaded', (info) => {
  updateDownloaded = true;
  log.info('Actualización descargada:', info.version);
  mainWindow?.webContents.send('updater:status', { 
    status: 'downloaded', 
    version: info.version,
  });
});

autoUpdater.on('error', (error) => {
  log.error('Error en actualización:', error);
  mainWindow?.webContents.send('updater:status', { 
    status: 'error', 
    error: error.message 
  });
});

// Ciclo de vida de la app
app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else if (mainWindow) {
      mainWindow.show();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
});

// Seguridad: prevenir navegación no deseada
app.on('web-contents-created', (event, contents) => {
  contents.on('will-navigate', (event, url) => {
    const allowed = url.startsWith('http://localhost:5173')
      || (url.startsWith('file://') && url.includes('dist-renderer'));
    if (!allowed) {
      event.preventDefault();
    }
  });
});