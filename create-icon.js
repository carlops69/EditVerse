const fs = require('fs');
const { createCanvas } = require('canvas');

// Create a professional ICO with multiple sizes (16, 32, 48, 64, 128, 256)
const sizes = [16, 32, 48, 64, 128, 256];
const pngs = [];

sizes.forEach(size => {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  
  // Background: rounded rectangle with gradient
  const radius = size * 0.1875;
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, '#0ea5e9');   // sky-500
  gradient.addColorStop(0.3, '#3b82f6'); // blue-500
  gradient.addColorStop(0.7, '#8b5cf6'); // violet-500
  gradient.addColorStop(1, '#a855f7');   // purple-500
  
  // Draw rounded rect background
  ctx.beginPath();
  ctx.roundRect(0, 0, size, size, radius);
  ctx.fillStyle = gradient;
  ctx.fill();
  
  // Inner glow effect
  const innerGradient = ctx.createRadialGradient(
    size * 0.5, size * 0.3, size * 0.1,
    size * 0.5, size * 0.5, size * 0.6
  );
  innerGradient.addColorStop(0, 'rgba(255,255,255,0.3)');
  innerGradient.addColorStop(1, 'rgba(255,255,255,0)');
  
  ctx.beginPath();
  ctx.roundRect(2, 2, size - 4, size - 4, radius - 2);
  ctx.fillStyle = innerGradient;
  ctx.fill();
  
  // Text "EV" with professional styling
  ctx.fillStyle = '#ffffff';
  const fontSize = size * 0.42;
  ctx.font = `700 ${fontSize}px "Segoe UI", "SF Pro Display", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  
  // Text shadow for depth
  ctx.shadowColor = 'rgba(0,0,0,0.3)';
  ctx.shadowBlur = size * 0.04;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = size * 0.02;
  
  ctx.fillText('EV', size / 2, size / 2 + size * 0.03);
  ctx.shadowColor = 'transparent';
  
  // Subtle highlight on top
  const highlight = ctx.createLinearGradient(0, 0, 0, size * 0.4);
  highlight.addColorStop(0, 'rgba(255,255,255,0.2)');
  highlight.addColorStop(1, 'rgba(255,255,255,0)');
  
  ctx.beginPath();
  ctx.roundRect(2, 2, size - 4, size * 0.35, radius - 2);
  ctx.fillStyle = highlight;
  ctx.fill();
  
  pngs.push(canvas.toBuffer('image/png'));
});

// Write ICO file
// ICO header: 6 bytes
const icoHeader = Buffer.alloc(6);
icoHeader.writeUInt16LE(0, 0);      // Reserved
icoHeader.writeUInt16LE(1, 2);      // Type: 1 = ICO
icoHeader.writeUInt16LE(pngs.length, 4); // Number of images

// ICO directory entries: 16 bytes each
const dirEntries = Buffer.alloc(16 * pngs.length);
let imageDataOffset = 6 + 16 * pngs.length;

pngs.forEach((png, i) => {
  const pngSize = sizes[i];
  dirEntries.writeUInt8(pngSize === 256 ? 0 : pngSize, i * 16);     // Width (0 = 256)
  dirEntries.writeUInt8(pngSize === 256 ? 0 : pngSize, i * 16 + 1); // Height (0 = 256)
  dirEntries.writeUInt8(0, i * 16 + 2); // Color count
  dirEntries.writeUInt8(0, i * 16 + 3); // Reserved
  dirEntries.writeUInt16LE(1, i * 16 + 4);  // Color planes
  dirEntries.writeUInt16LE(32, i * 16 + 6); // Bits per pixel
  dirEntries.writeUInt32LE(png.length, i * 16 + 8); // Size of image data
  dirEntries.writeUInt32LE(imageDataOffset, i * 16 + 12); // Offset
  imageDataOffset += png.length;
});

// Combine all
const ico = Buffer.concat([icoHeader, dirEntries, ...pngs]);
fs.writeFileSync('C:\\Users\\carlo\\OneDrive\\Escritorio\\VISUAL STUDIO\\EditVerse\\assets\\icon.ico', ico);
console.log('✅ Icono ICO profesional creado con múltiples tamaños:', sizes.join(', '));

// Also create a PNG for reference
fs.writeFileSync('C:\\Users\\carlo\\OneDrive\\Escritorio\\VISUAL STUDIO\\EditVerse\\assets\\icon-256.png', pngs[5]);
console.log('✅ PNG 256x256 creado');