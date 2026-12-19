/**
 * Zero-Dependency ISO/IEC 18004 QR Code Generator (Byte Mode, Level L, Versions 1-10)
 * Generates crisp camera-scannable SVG QR codes for UPI intents & HTTPS links up to 271 bytes.
 */

const VERSION_SPECS = [
  null,
  { version: 1, size: 21, g1Blocks: 1, g1Data: 19, g2Blocks: 0, g2Data: 0, ecPerBlock: 7, align: [], capacity: 17 },
  { version: 2, size: 25, g1Blocks: 1, g1Data: 34, g2Blocks: 0, g2Data: 0, ecPerBlock: 10, align: [6, 18], capacity: 32 },
  { version: 3, size: 29, g1Blocks: 1, g1Data: 55, g2Blocks: 0, g2Data: 0, ecPerBlock: 15, align: [6, 22], capacity: 53 },
  { version: 4, size: 33, g1Blocks: 1, g1Data: 80, g2Blocks: 0, g2Data: 0, ecPerBlock: 20, align: [6, 26], capacity: 78 },
  { version: 5, size: 37, g1Blocks: 1, g1Data: 108, g2Blocks: 0, g2Data: 0, ecPerBlock: 26, align: [6, 30], capacity: 106 },
  { version: 6, size: 41, g1Blocks: 2, g1Data: 68, g2Blocks: 0, g2Data: 0, ecPerBlock: 18, align: [6, 34], capacity: 134 },
  { version: 7, size: 45, g1Blocks: 2, g1Data: 78, g2Blocks: 0, g2Data: 0, ecPerBlock: 20, align: [6, 22, 38], capacity: 154 },
  { version: 8, size: 49, g1Blocks: 2, g1Data: 97, g2Blocks: 0, g2Data: 0, ecPerBlock: 24, align: [6, 24, 42], capacity: 192 },
  { version: 9, size: 53, g1Blocks: 2, g1Data: 116, g2Blocks: 0, g2Data: 0, ecPerBlock: 30, align: [6, 26, 46], capacity: 230 },
  { version: 10, size: 57, g1Blocks: 2, g1Data: 68, g2Blocks: 2, g2Data: 69, ecPerBlock: 18, align: [6, 28, 50], capacity: 271 }
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let v = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = v;
    GF_EXP[i + 255] = v;
    GF_LOG[v] = i;
    v <<= 1;
    if (v & 0x100) v ^= 0x11d;
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildRsGenerator(ecLen) {
  let poly = [1];
  for (let i = 0; i < ecLen; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeEcBytes(dataBytes, ecLen) {
  const gen = buildRsGenerator(ecLen);
  const work = new Array(dataBytes.length + ecLen).fill(0);
  for (let i = 0; i < dataBytes.length; i += 1) work[i] = dataBytes[i];

  for (let i = 0; i < dataBytes.length; i += 1) {
    const coef = work[i];
    if (coef === 0) continue;
    for (let j = 0; j < gen.length; j += 1) {
      work[i + j] ^= gfMul(gen[j], coef);
    }
  }
  return work.slice(dataBytes.length);
}

function encodeBytes(str) {
  if (typeof TextEncoder !== 'undefined') {
    return Array.from(new TextEncoder().encode(String(str || '')));
  }
  const arr = [];
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) arr.push(s.charCodeAt(i) & 0xff);
  return arr;
}

function selectVersion(byteLen) {
  for (let v = 1; v < VERSION_SPECS.length; v += 1) {
    if (byteLen <= VERSION_SPECS[v].capacity) return VERSION_SPECS[v];
  }
  throw new Error(`QR payload exceeds Version 10-L capacity (${byteLen} > 271 bytes)`);
}

function buildCodewords(bytes, spec) {
  const totalData = spec.g1Blocks * spec.g1Data + spec.g2Blocks * spec.g2Data;
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  // ISO/IEC 18004: Byte mode character count indicator is 8 bits for V1-V9, 16 bits for V10+
  pushBits(bytes.length, spec.version >= 10 ? 16 : 8);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = totalData * 8;
  pushBits(0, Math.min(4, maxBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const pads = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxBits) {
    pushBits(pads[padIdx % 2], 8);
    padIdx += 1;
  }

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j += 1) val = (val << 1) | bits[i + j];
    dataBytes.push(val);
  }

  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let b = 0; b < spec.g1Blocks; b += 1) {
    const block = dataBytes.slice(offset, offset + spec.g1Data);
    offset += spec.g1Data;
    dataBlocks.push(block);
    ecBlocks.push(computeEcBytes(block, spec.ecPerBlock));
  }
  for (let b = 0; b < spec.g2Blocks; b += 1) {
    const block = dataBytes.slice(offset, offset + spec.g2Data);
    offset += spec.g2Data;
    dataBlocks.push(block);
    ecBlocks.push(computeEcBytes(block, spec.ecPerBlock));
  }

  const maxBlockData = Math.max(spec.g1Data, spec.g2Data);
  const interleaved = [];
  for (let i = 0; i < maxBlockData; i += 1) {
    for (let b = 0; b < dataBlocks.length; b += 1) {
      if (i < dataBlocks[b].length) interleaved.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (let b = 0; b < ecBlocks.length; b += 1) interleaved.push(ecBlocks[b][i]);
  }
  return interleaved;
}

function createMatrix(size) {
  return Array.from({ length: size }, () => new Int8Array(size).fill(-1));
}

function drawFinder(grid, reserved, row, col) {
  const size = grid.length;
  for (let dy = -1; dy <= 7; dy += 1) {
    for (let dx = -1; dx <= 7; dx += 1) {
      const r = row + dy;
      const c = col + dx;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const inOuter = dy >= 0 && dy <= 6 && dx >= 0 && dx <= 6;
      const isEdge = dy === 0 || dy === 6 || dx === 0 || dx === 6;
      const isCenter = dy >= 2 && dy <= 4 && dx >= 2 && dx <= 4;
      grid[r][c] = inOuter && (isEdge || isCenter) ? 1 : 0;
      reserved[r][c] = 1;
    }
  }
}

function drawAlignment(grid, reserved, rCenter, cCenter) {
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const r = rCenter + dy;
      const c = cCenter + dx;
      const isEdge = Math.abs(dy) === 2 || Math.abs(dx) === 2;
      const isCenter = dy === 0 && dx === 0;
      grid[r][c] = isEdge || isCenter ? 1 : 0;
      reserved[r][c] = 1;
    }
  }
}

function reserveFormatAndVersion(grid, reserved, version) {
  const size = grid.length;
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      reserved[8][i] = 1;
      reserved[i][8] = 1;
    }
  }
  for (let i = 0; i < 8; i += 1) reserved[8][size - 1 - i] = 1;
  for (let i = 0; i < 7; i += 1) reserved[size - 1 - i][8] = 1;

  // Dark module always set at (4*version + 9, 8)
  grid[4 * version + 9][8] = 1;
  reserved[4 * version + 9][8] = 1;

  if (version >= 7) {
    let bits = version << 12;
    let rem = bits;
    for (let i = 17; i >= 12; i -= 1) {
      if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12);
    }
    const verBits = bits | rem;
    for (let i = 0; i < 18; i += 1) {
      const bit = (verBits >>> i) & 1;
      const a = Math.floor(i / 3);
      const b = (i % 3) + size - 11;
      grid[a][b] = bit;
      reserved[a][b] = 1;
      grid[b][a] = bit;
      reserved[b][a] = 1;
    }
  }
}

function writeFormatInfo(grid, mask) {
  const size = grid.length;
  const data = (0b01 << 3) | mask; // Level L = 01
  let rem = data << 10;
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  }
  const formatBits = ((data << 10) | rem) ^ 0x5412;

  for (let i = 0; i < 15; i += 1) {
    const bit = (formatBits >>> i) & 1;
    if (i < 6) grid[i][8] = bit;
    else if (i < 8) grid[i + 1][8] = bit;
    else grid[size - 15 + i][8] = bit;

    if (i < 8) grid[8][size - 1 - i] = bit;
    else if (i < 9) grid[8][15 - i] = bit;
    else grid[8][14 - i] = bit;
  }
}

function maskCondition(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function computePenalty(grid) {
  const size = grid.length;
  let penalty = 0;

  // Rule 1: 5+ consecutive same color modules
  for (let r = 0; r < size; r += 1) {
    let runColor = grid[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c += 1) {
      if (grid[r][c] === runColor) {
        runLen += 1;
        if (runLen === 5) penalty += 3;
        else if (runLen > 5) penalty += 1;
      } else {
        runColor = grid[r][c];
        runLen = 1;
      }
    }
  }
  for (let c = 0; c < size; c += 1) {
    let runColor = grid[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r += 1) {
      if (grid[r][c] === runColor) {
        runLen += 1;
        if (runLen === 5) penalty += 3;
        else if (runLen > 5) penalty += 1;
      } else {
        runColor = grid[r][c];
        runLen = 1;
      }
    }
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) penalty += 3;
    }
  }

  // Rule 3: Finder-like 1:1:3:1:1 patterns (10111010000 or 00001011101)
  const patA = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const patB = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c <= size - 11; c += 1) {
      let mA = true;
      let mB = true;
      for (let k = 0; k < 11; k += 1) {
        if (grid[r][c + k] !== patA[k]) mA = false;
        if (grid[r][c + k] !== patB[k]) mB = false;
      }
      if (mA || mB) penalty += 40;
    }
  }
  for (let c = 0; c < size; c += 1) {
    for (let r = 0; r <= size - 11; r += 1) {
      let mA = true;
      let mB = true;
      for (let k = 0; k < 11; k += 1) {
        if (grid[r + k][c] !== patA[k]) mA = false;
        if (grid[r + k][c] !== patB[k]) mB = false;
      }
      if (mA || mB) penalty += 40;
    }
  }

  // Rule 4: dark ratio balance
  let dark = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) if (grid[r][c] === 1) dark += 1;
  }
  const pct = (dark * 100) / (size * size);
  const k = Math.floor(Math.abs(pct - 50) / 5);
  penalty += k * 10;
  return penalty;
}

/**
 * Encode text into a 2D QR module matrix (1 = dark module, 0 = light module).
 */
export function encodeQrMatrix(text) {
  const bytes = encodeBytes(text);
  const spec = selectVersion(bytes.length);
  const codewords = buildCodewords(bytes, spec);
  const size = spec.size;

  const base = createMatrix(size);
  const reserved = Array.from({ length: size }, () => new Uint8Array(size));

  drawFinder(base, reserved, 0, 0);
  drawFinder(base, reserved, 0, size - 7);
  drawFinder(base, reserved, size - 7, 0);

  for (let i = 8; i < size - 8; i += 1) {
    const bit = i % 2 === 0 ? 1 : 0;
    if (!reserved[6][i]) { base[6][i] = bit; reserved[6][i] = 1; }
    if (!reserved[i][6]) { base[i][6] = bit; reserved[i][6] = 1; }
  }

  for (const r of spec.align) {
    for (const c of spec.align) {
      if (reserved[r][c]) continue;
      drawAlignment(base, reserved, r, c);
    }
  }

  reserveFormatAndVersion(base, reserved, spec.version);

  // Place data + EC bits in zig-zag order
  const dataGrid = base.map((row) => Int8Array.from(row));
  let byteIdx = 0;
  let bitIdx = 7;
  let upward = true;

  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx += 1) {
        const c = col - dx;
        if (reserved[r][c]) continue;
        let bit = 0;
        if (byteIdx < codewords.length) {
          bit = (codewords[byteIdx] >>> bitIdx) & 1;
          bitIdx -= 1;
          if (bitIdx < 0) {
            bitIdx = 7;
            byteIdx += 1;
          }
        }
        dataGrid[r][c] = bit;
      }
    }
    upward = !upward;
  }

  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestMatrix = null;

  for (let mask = 0; mask < 8; mask += 1) {
    const cand = dataGrid.map((row) => Int8Array.from(row));
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!reserved[r][c] && maskCondition(mask, r, c)) {
          cand[r][c] ^= 1;
        }
      }
    }
    writeFormatInfo(cand, mask);
    const p = computePenalty(cand);
    if (p < bestPenalty) {
      bestPenalty = p;
      bestMask = mask;
      bestMatrix = cand;
    }
  }

  return {
    version: spec.version,
    size,
    mask: bestMask,
    matrix: bestMatrix.map((row) => Array.from(row))
  };
}

/**
 * Render an ISO-18004 QR Code as a crisp SVG with explicit white quiet-zone padding.
 */
export function renderScannableQrSvg(text, options = {}) {
  const quietZone = options.quietZone ?? 4;
  const fgColor = options.fgColor || '#000000';
  const bgColor = options.bgColor || '#ffffff';
  const sizePx = options.sizePx || 160;
  const label = options.label || 'Scannable QR Code';

  const { size, matrix } = encodeQrMatrix(text);
  const fullSize = size + quietZone * 2;
  let rects = '';

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (matrix[r][c] === 1) {
        rects += `<rect x="${c + quietZone}" y="${r + quietZone}" width="1" height="1" fill="${fgColor}"/>`;
      }
    }
  }

  const safeLabel = String(label).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fullSize} ${fullSize}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" role="img" aria-label="${safeLabel}"><rect width="${fullSize}" height="${fullSize}" fill="${bgColor}"/>${rects}</svg>`;
}
