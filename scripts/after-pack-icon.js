// afterPack (electron-builder): incrusta el icono y la versión en el .exe.
//
// Por qué no `signAndEditExecutable: true`: electron-builder descarga
// winCodeSign para eso y en este PC la extracción falla (symlinks sin
// privilegio: «Cannot create symbolic link»). Este hook hace lo mismo con
// el rcedit versionado en tools/ (binario oficial de Electron, MIT), sin
// descargar nada. Se ejecuta tras empaquetar y antes del instalador NSIS,
// así el .exe del instalador ya lleva el icono de EditVerse.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

function findRcedit() {
  const candidates = [
    process.env.RCEDIT_PATH,
    path.join(__dirname, '..', 'tools', 'rcedit-x64.exe'),
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  // Respaldo: caché de electron-builder (extracciones previas de winCodeSign)
  const cacheDir = path.join(
    process.env.LOCALAPPDATA || '',
    'electron-builder', 'Cache', 'winCodeSign'
  );
  try {
    const hits = fs.readdirSync(cacheDir)
      .map((d) => path.join(cacheDir, d, 'rcedit-x64.exe'))
      .filter((p) => fs.existsSync(p))
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    if (hits.length) return hits[0];
  } catch { /* sin caché: se avisa abajo */ }
  return null;
}

module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;

  const exeName = `${context.packager.appInfo.productFilename}.exe`;
  const exePath = path.join(context.appOutDir, exeName);
  const iconPath = path.join(__dirname, '..', 'assets', 'icon.ico');
  if (!fs.existsSync(exePath)) {
    console.warn(`[after-pack-icon] no existe ${exePath}; se omite`);
    return;
  }

  const rcedit = findRcedit();
  if (!rcedit) {
    console.warn('[after-pack-icon] sin rcedit (ni tools/ ni caché): el .exe quedará con el icono de Electron');
    return;
  }

  const version = context.packager.appInfo.version;
  const args = [
    exePath,
    '--set-icon', iconPath,
    '--set-version-string', 'ProductName', 'EditVerse',
    '--set-version-string', 'FileDescription', 'EditVerse - Editor de fotos y videos',
    '--set-version-string', 'CompanyName', 'CATH69',
    '--set-version-string', 'LegalCopyright', 'Copyright © 2026 CATH69',
    '--set-file-version', version,
    '--set-product-version', version,
  ];
  console.log(`[after-pack-icon] ${rcedit} -> ${exeName} (v${version})`);
  execFileSync(rcedit, args, { stdio: 'inherit' });
};
