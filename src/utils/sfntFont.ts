const SFNT_TRUE = 0x00010000;
const SFNT_OTTO = 0x4f54544f; // OTTO
const SFNT_TRUE_TAG = 0x74727565; // true
const CHECKSUM_MAGIC = 0xb1b0afba;

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function readTag(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3],
  );
}

function pad4(length: number): number {
  return (4 - (length % 4)) % 4;
}

function tableChecksum(data: Uint8Array): number {
  const padding = pad4(data.byteLength);
  const padded = new Uint8Array(data.byteLength + padding);
  padded.set(data);
  const view = viewOf(padded);
  let sum = 0;

  for (let offset = 0; offset < padded.byteLength; offset += 4) {
    sum = (sum + view.getUint32(offset)) >>> 0;
  }

  return sum;
}

function isSfntVersion(version: number): boolean {
  return version === SFNT_TRUE || version === SFNT_OTTO || version === SFNT_TRUE_TAG;
}

function parseSfntTables(
  buffer: ArrayBuffer,
): { sfntVersion: number; tables: Map<string, Uint8Array> } | null {
  if (buffer.byteLength < 12) {
    return null;
  }

  const bytes = new Uint8Array(buffer);
  const view = viewOf(bytes);
  const sfntVersion = view.getUint32(0);

  if (!isSfntVersion(sfntVersion)) {
    return null;
  }

  const numTables = view.getUint16(4);
  const headerSize = 12 + 16 * numTables;

  if (numTables === 0 || buffer.byteLength < headerSize) {
    return null;
  }

  const tables = new Map<string, Uint8Array>();

  for (let index = 0; index < numTables; index += 1) {
    const recordOffset = 12 + index * 16;
    const tag = readTag(bytes, recordOffset);
    const offset = view.getUint32(recordOffset + 8);
    const length = view.getUint32(recordOffset + 12);

    if (offset + length > buffer.byteLength) {
      return null;
    }

    tables.set(tag, bytes.slice(offset, offset + length));
  }

  return { sfntVersion, tables };
}

function parseFormat0(data: Uint8Array, offset: number): Map<number, number> {
  const mappings = new Map<number, number>();

  if (offset + 262 > data.byteLength) {
    return mappings;
  }

  for (let code = 0; code < 256; code += 1) {
    const glyphId = data[offset + 6 + code];

    if (glyphId) {
      mappings.set(code, glyphId);
    }
  }

  return mappings;
}

function parseFormat4(data: Uint8Array, offset: number): Map<number, number> {
  const mappings = new Map<number, number>();
  const view = viewOf(data);

  if (offset + 14 > data.byteLength) {
    return mappings;
  }

  const length = view.getUint16(offset + 2);
  const end = Math.min(offset + length, data.byteLength);
  const segCount = view.getUint16(offset + 6) / 2;

  if (!Number.isInteger(segCount) || segCount < 1) {
    return mappings;
  }

  let cursor = offset + 14;
  const endCodes: number[] = [];
  const startCodes: number[] = [];
  const idDeltas: number[] = [];
  const idRangeOffsets: number[] = [];

  for (let index = 0; index < segCount; index += 1) {
    if (cursor + 2 > end) {
      return mappings;
    }
    endCodes.push(view.getUint16(cursor));
    cursor += 2;
  }

  cursor += 2;

  for (let index = 0; index < segCount; index += 1) {
    if (cursor + 2 > end) {
      return mappings;
    }
    startCodes.push(view.getUint16(cursor));
    cursor += 2;
  }

  for (let index = 0; index < segCount; index += 1) {
    if (cursor + 2 > end) {
      return mappings;
    }
    idDeltas.push(view.getInt16(cursor));
    cursor += 2;
  }

  const idRangeOffsetStart = cursor;

  for (let index = 0; index < segCount; index += 1) {
    if (cursor + 2 > end) {
      return mappings;
    }
    idRangeOffsets.push(view.getUint16(cursor));
    cursor += 2;
  }

  for (let segment = 0; segment < segCount; segment += 1) {
    const start = startCodes[segment];
    const rangeEnd = endCodes[segment];
    const delta = idDeltas[segment];
    const rangeOffset = idRangeOffsets[segment];

    for (let code = start; code <= rangeEnd; code += 1) {
      let glyphId = 0;

      if (rangeOffset === 0) {
        glyphId = (code + delta) & 0xffff;
      } else {
        const glyphIndex =
          (idRangeOffsetStart - offset) / 2 +
          segment +
          rangeOffset / 2 +
          (code - start);
        const glyphOffset = offset + glyphIndex * 2;

        if (glyphOffset + 2 <= end) {
          glyphId = view.getUint16(glyphOffset);

          if (glyphId !== 0) {
            glyphId = (glyphId + delta) & 0xffff;
          }
        }
      }

      if (glyphId !== 0 && code !== 0xffff) {
        mappings.set(code, glyphId);
      }
    }
  }

  return mappings;
}

function parseFormat6(data: Uint8Array, offset: number): Map<number, number> {
  const mappings = new Map<number, number>();
  const view = viewOf(data);

  if (offset + 10 > data.byteLength) {
    return mappings;
  }

  const firstCode = view.getUint16(offset + 6);
  const entryCount = view.getUint16(offset + 8);
  let cursor = offset + 10;

  for (let index = 0; index < entryCount; index += 1) {
    if (cursor + 2 > data.byteLength) {
      break;
    }

    const glyphId = view.getUint16(cursor);
    cursor += 2;

    if (glyphId) {
      mappings.set(firstCode + index, glyphId);
    }
  }

  return mappings;
}

function parseFormat12(data: Uint8Array, offset: number): Map<number, number> {
  const mappings = new Map<number, number>();
  const view = viewOf(data);

  if (offset + 16 > data.byteLength) {
    return mappings;
  }

  const nGroups = view.getUint32(offset + 12);
  let cursor = offset + 16;

  for (let index = 0; index < nGroups; index += 1) {
    if (cursor + 12 > data.byteLength) {
      break;
    }

    const startCharCode = view.getUint32(cursor);
    const endCharCode = view.getUint32(cursor + 4);
    const startGlyphId = view.getUint32(cursor + 8);
    cursor += 12;

    for (let code = startCharCode; code <= endCharCode; code += 1) {
      const glyphId = startGlyphId + (code - startCharCode);

      if (glyphId && code <= 0xffff) {
        mappings.set(code, glyphId);
      }
    }
  }

  return mappings;
}

function parseCmapMappings(cmap: Uint8Array): Map<number, number> {
  const view = viewOf(cmap);

  if (cmap.byteLength < 4) {
    return new Map();
  }

  const numTables = view.getUint16(2);
  const unicodeMappings = new Map<number, number>();
  const otherMappings = new Map<number, number>();

  for (let index = 0; index < numTables; index += 1) {
    const recordOffset = 4 + index * 8;

    if (recordOffset + 8 > cmap.byteLength) {
      break;
    }

    const platformId = view.getUint16(recordOffset);
    const encodingId = view.getUint16(recordOffset + 2);
    const subtableOffset = view.getUint32(recordOffset + 4);

    if (subtableOffset + 2 > cmap.byteLength) {
      continue;
    }

    const format = view.getUint16(subtableOffset);
    let parsed: Map<number, number>;

    if (format === 4) {
      parsed = parseFormat4(cmap, subtableOffset);
    } else if (format === 6) {
      parsed = parseFormat6(cmap, subtableOffset);
    } else if (format === 12) {
      parsed = parseFormat12(cmap, subtableOffset);
    } else if (format === 0) {
      parsed = parseFormat0(cmap, subtableOffset);
    } else {
      continue;
    }

    const isUnicode =
      platformId === 0 ||
      (platformId === 3 && (encodingId === 1 || encodingId === 10));
    const target = isUnicode ? unicodeMappings : otherMappings;

    parsed.forEach((glyphId, code) => {
      if (!target.has(code)) {
        target.set(code, glyphId);
      }
    });
  }

  return unicodeMappings.size > 0 ? unicodeMappings : otherMappings;
}

function encodeFormat4(mappings: Map<number, number>): Uint8Array {
  const codes = [...mappings.keys()]
    .filter((code) => code <= 0xffff)
    .sort((left, right) => left - right);

  type Segment = { start: number; end: number; glyphIds: number[] };
  const segments: Segment[] = [];

  for (const code of codes) {
    const glyphId = mappings.get(code);

    if (!glyphId) {
      continue;
    }

    const last = segments[segments.length - 1];

    if (last && last.end + 1 === code) {
      last.end = code;
      last.glyphIds.push(glyphId);
    } else {
      segments.push({ start: code, end: code, glyphIds: [glyphId] });
    }
  }

  if (segments.length === 0 || segments[segments.length - 1].end !== 0xffff) {
    segments.push({ start: 0xffff, end: 0xffff, glyphIds: [0] });
  }

  const startCodes: number[] = [];
  const endCodes: number[] = [];
  const idDeltas: number[] = [];
  const idRangeOffsets: number[] = [];
  const glyphIdArray: number[] = [];

  for (const segment of segments) {
    const consecutive = segment.glyphIds.every(
      (glyphId, index) =>
        glyphId === ((segment.glyphIds[0] + index) & 0xffff),
    );

    startCodes.push(segment.start);
    endCodes.push(segment.end);

    if (consecutive) {
      idDeltas.push((segment.glyphIds[0] - segment.start) & 0xffff);
      idRangeOffsets.push(0);
    } else {
      idDeltas.push(0);
      idRangeOffsets.push(1);
      glyphIdArray.push(...segment.glyphIds);
    }
  }

  let glyphOffset = 0;

  for (let index = 0; index < segments.length; index += 1) {
    if (idRangeOffsets[index] === 0) {
      continue;
    }

    idRangeOffsets[index] = 2 * (segments.length - index + glyphOffset);
    glyphOffset += segments[index].glyphIds.length;
  }

  const segCount = segments.length;
  const segCountX2 = segCount * 2;
  const entrySelector = Math.floor(Math.log2(segCount));
  const searchRange = 2 * 2 ** entrySelector;
  const rangeShift = segCountX2 - searchRange;
  const length = 16 + 8 * segCount + 2 * glyphIdArray.length;
  const bytes = new Uint8Array(length);
  const view = viewOf(bytes);
  let offset = 0;

  const writeU16 = (value: number) => {
    view.setUint16(offset, value & 0xffff);
    offset += 2;
  };

  writeU16(4);
  writeU16(length);
  writeU16(0);
  writeU16(segCountX2);
  writeU16(searchRange);
  writeU16(entrySelector);
  writeU16(rangeShift);
  endCodes.forEach(writeU16);
  writeU16(0);
  startCodes.forEach(writeU16);
  idDeltas.forEach(writeU16);
  idRangeOffsets.forEach(writeU16);
  glyphIdArray.forEach(writeU16);

  return bytes;
}

function encodeCmapTable(mappings: Map<number, number>): Uint8Array {
  const format4 = encodeFormat4(mappings);
  const bytes = new Uint8Array(12 + format4.byteLength);
  const view = viewOf(bytes);

  view.setUint16(0, 0);
  view.setUint16(2, 1);
  view.setUint16(4, 3);
  view.setUint16(6, 1);
  view.setUint32(8, 12);
  bytes.set(format4, 12);

  return bytes;
}

function patchOs2CharRange(
  os2: Uint8Array,
  firstChar: number,
  lastChar: number,
): Uint8Array {
  if (os2.byteLength < 48) {
    return os2;
  }

  const next = os2.slice();
  const view = viewOf(next);
  view.setUint16(44, firstChar);
  view.setUint16(46, lastChar);
  return next;
}

function assembleSfnt(
  sfntVersion: number,
  tables: Map<string, Uint8Array>,
): ArrayBuffer {
  const tags = [...tables.keys()].sort();
  const numTables = tags.length;
  const maxPower = 2 ** Math.floor(Math.log2(numTables));
  const searchRange = maxPower * 16;
  const entrySelector = Math.log2(maxPower);
  const rangeShift = numTables * 16 - searchRange;
  const headerSize = 12 + 16 * numTables;
  const prepared = new Map<string, Uint8Array>();

  for (const tag of tags) {
    const table = tables.get(tag);

    if (!table) {
      continue;
    }

    if (tag === 'head' && table.byteLength >= 12) {
      const head = table.slice();
      viewOf(head).setUint32(8, 0);
      prepared.set(tag, head);
    } else {
      prepared.set(tag, table);
    }
  }

  const records = tags.map((tag) => {
    const data = prepared.get(tag) ?? new Uint8Array();
    return {
      tag,
      data,
      checksum: tableChecksum(data),
      length: data.byteLength,
      offset: 0,
    };
  });

  let offset = headerSize;

  for (const record of records) {
    record.offset = offset;
    offset += record.length + pad4(record.length);
  }

  const output = new Uint8Array(offset);
  const view = viewOf(output);

  view.setUint32(0, sfntVersion);
  view.setUint16(4, numTables);
  view.setUint16(6, searchRange);
  view.setUint16(8, entrySelector);
  view.setUint16(10, rangeShift);

  records.forEach((record, index) => {
    const recordOffset = 12 + index * 16;
    output[recordOffset] = record.tag.charCodeAt(0);
    output[recordOffset + 1] = record.tag.charCodeAt(1);
    output[recordOffset + 2] = record.tag.charCodeAt(2);
    output[recordOffset + 3] = record.tag.charCodeAt(3);
    view.setUint32(recordOffset + 4, record.checksum);
    view.setUint32(recordOffset + 8, record.offset);
    view.setUint32(recordOffset + 12, record.length);
    output.set(record.data, record.offset);
  });

  let fontSum = 0;

  for (let cursor = 0; cursor + 4 <= output.byteLength; cursor += 4) {
    fontSum = (fontSum + view.getUint32(cursor)) >>> 0;
  }

  const headRecord = records.find((record) => record.tag === 'head');

  if (headRecord && headRecord.data.byteLength >= 12) {
    view.setUint32(headRecord.offset + 8, (CHECKSUM_MAGIC - fontSum) >>> 0);
  }

  return output.buffer;
}

export function rewriteSfntFont(buffer: ArrayBuffer): ArrayBuffer | null {
  const parsed = parseSfntTables(buffer);

  if (!parsed) {
    return null;
  }

  const cmap = parsed.tables.get('cmap');
  const head = parsed.tables.get('head');

  if (!cmap || !head) {
    return null;
  }

  const mappings = parseCmapMappings(cmap);

  if (mappings.size === 0) {
    return null;
  }

  const maxp = parsed.tables.get('maxp');
  const numGlyphs =
    maxp && maxp.byteLength >= 6 ? viewOf(maxp).getUint16(4) : 0xffff;
  const validMappings = new Map<number, number>();

  mappings.forEach((glyphId, code) => {
    if (glyphId > 0 && glyphId < numGlyphs) {
      validMappings.set(code, glyphId);
    }
  });

  if (validMappings.size === 0) {
    return null;
  }

  parsed.tables.set('cmap', encodeCmapTable(validMappings));
  parsed.tables.delete('PCLT');
  parsed.tables.delete('DSIG');

  const os2 = parsed.tables.get('OS/2');
  const codes = [...validMappings.keys()].sort((left, right) => left - right);

  if (os2 && codes.length > 0) {
    parsed.tables.set(
      'OS/2',
      patchOs2CharRange(os2, codes[0], codes[codes.length - 1]),
    );
  }

  return assembleSfnt(parsed.sfntVersion, parsed.tables);
}

export async function canLoadFontFace(source: ArrayBuffer): Promise<boolean> {
  if (typeof FontFace === 'undefined') {
    return false;
  }

  try {
    const face = new FontFace(
      `__booklight_probe_${Math.random().toString(36).slice(2)}`,
      source.slice(0),
    );
    await face.load();
    return face.status === 'loaded';
  } catch {
    return false;
  }
}

export async function prepareBookFontBlob(
  file: Blob,
  fileName: string,
): Promise<Blob> {
  const source = await file.arrayBuffer();

  if (await canLoadFontFace(source)) {
    return file;
  }

  const rewritten = rewriteSfntFont(source);

  if (!rewritten || !(await canLoadFontFace(rewritten))) {
    return file;
  }

  return new Blob([rewritten], {
    type: file.type || (fileName.toLowerCase().endsWith('.otf') ? 'font/otf' : 'font/ttf'),
  });
}

export async function prepareBookFontFile(file: File): Promise<File> {
  const prepared = await prepareBookFontBlob(file, file.name);

  if (prepared === file) {
    return file;
  }

  return new File([prepared], file.name, {
    type: prepared.type || file.type,
    lastModified: file.lastModified,
  });
}
