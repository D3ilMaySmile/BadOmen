import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const iconsDir = path.resolve('src-tauri/icons');
fs.mkdirSync(iconsDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIconRgba(size) {
  const buf = Buffer.alloc(size * size * 4);
  const half = size / 2;
  const corner = size * 0.18;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = Math.abs(x + 0.5 - half);
      const dy = Math.abs(y + 0.5 - half);

      // Rounded square mask
      const boxLim = half - corner;
      const qx = Math.max(dx - boxLim, 0);
      const qy = Math.max(dy - boxLim, 0);
      const distRound = Math.hypot(qx, qy) - corner;

      if (distRound > 0.6) {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
        continue;
      }

      // Base pitch-black fill + subtle crimson border
      let r = 8;
      let g = 9;
      let b = 12;
      const a = distRound > -0.6 ? Math.round((0.6 - distRound) * 212) : 255;

      // Crisp crimson outer rim
      if (distRound > -size * 0.055) {
        r = 255;
        g = 30;
        b = 60;
      }

      // Outer diamond emblem (Manhattan distance) in OMEN Crimson
      const diamond = (dx + dy) / size;
      if (diamond >= 0.25 && diamond <= 0.34) {
        const t = (x + y) / (2 * size);
        r = Math.round(255 * (1 - t * 0.2));
        g = Math.round(24 + t * 28);
        b = Math.round(52 + t * 18);
      } else if (diamond < 0.14) {
        // Inner hot tactical white/red core
        r = 255;
        g = 235;
        b = 238;
      }

      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = a;
    }
  }
  return buf;
}

function encodeIco(pngBuffersWithSizes) {
  const count = pngBuffersWithSizes.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = icon
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, png } of pngBuffersWithSizes) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngBuffersWithSizes.map((p) => p.png)]);
}

const sizes = [
  { name: '32x32.png', size: 32 },
  { name: '128x128.png', size: 128 },
  { name: '128x128@2x.png', size: 256 },
  { name: 'icon.png', size: 512 },
];

for (const { name, size } of sizes) {
  const png = encodePng(size, size, renderIconRgba(size));
  fs.writeFileSync(path.join(iconsDir, name), png);
}

const icoSizes = [16, 32, 48, 256].map((size) => ({
  size,
  png: encodePng(size, size, renderIconRgba(size)),
}));
fs.writeFileSync(path.join(iconsDir, 'icon.ico'), encodeIco(icoSizes));

console.log('Generated Tauri icons in src-tauri/icons/');
