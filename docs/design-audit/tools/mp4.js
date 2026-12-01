const u8 = (...values) => Buffer.from(values);
const u16 = (value) => {
  const b = Buffer.alloc(2);
  b.writeUInt16BE(value);
  return b;
};
const u32 = (value) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(value >>> 0);
  return b;
};
const text = (value) => Buffer.from(value, 'latin1');
const zero = (length) => Buffer.alloc(length);
const box = (type, ...parts) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([u32(body.length + 8), text(type), body]);
};
const full = (type, version, flags, ...parts) => box(type, u8(version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255), ...parts);
const matrix = Buffer.concat([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32));
const PRIMARIES = { bt709: 1, bt470bg: 5, smpte170m: 6 };
const TRANSFER = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 };
const MATRIX = { bt709: 1, bt470bg: 5, smpte170m: 6 };

module.exports = function mp4({ width, height, fps, description, colorSpace, samples }) {
  const scale = fps * 1000;
  const duration = samples.length * 1000;
  const offsets = samples.map((sample, i) => Math.round((sample.timestamp * scale) / 1e6) - i * 1000);
  const keys = samples.flatMap((sample, i) => (sample.key ? [i + 1] : []));
  const colour = box(
    'colr',
    text('nclx'),
    u16(PRIMARIES[colorSpace?.primaries] ?? 1),
    u16(TRANSFER[colorSpace?.transfer] ?? 1),
    u16(MATRIX[colorSpace?.matrix] ?? 1),
    u8(colorSpace?.fullRange ? 128 : 0),
  );
  const entry = box(
    'avc1',
    zero(6),
    u16(1),
    zero(16),
    u16(width),
    u16(height),
    u32(0x480000),
    u32(0x480000),
    zero(4),
    u16(1),
    zero(32),
    u16(24),
    u16(0xffff),
    box('avcC', description),
    colour,
  );
  const table = (offset) =>
    box(
      'stbl',
      full('stsd', 0, 0, u32(1), entry),
      full('stts', 0, 0, u32(1), u32(samples.length), u32(1000)),
      ...(offsets.some((o) => o !== 0) ? [full('ctts', 1, 0, u32(samples.length), ...offsets.flatMap((o) => [u32(1), u32(o)]))] : []),
      full('stss', 0, 0, u32(keys.length), ...keys.map(u32)),
      full('stsc', 0, 0, u32(1), u32(1), u32(samples.length), u32(1)),
      full('stsz', 0, 0, u32(0), u32(samples.length), ...samples.map((s) => u32(s.data.length))),
      full('stco', 0, 0, u32(1), u32(offset)),
    );
  const movie = (offset) =>
    box(
      'moov',
      full('mvhd', 0, 0, u32(0), u32(0), u32(scale), u32(duration), u32(0x10000), u16(0x100), zero(10), matrix, zero(24), u32(2)),
      box(
        'trak',
        full('tkhd', 0, 3, u32(0), u32(0), u32(1), u32(0), u32(duration), zero(8), u16(0), u16(0), u16(0), u16(0), matrix, u32(width * 0x10000), u32(height * 0x10000)),
        box(
          'mdia',
          full('mdhd', 0, 0, u32(0), u32(0), u32(scale), u32(duration), u16(0x55c4), u16(0)),
          full('hdlr', 0, 0, u32(0), text('vide'), zero(12), text('VideoHandler\0')),
          box('minf', full('vmhd', 0, 1, zero(8)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), table(offset)),
        ),
      ),
    );
  const type = box('ftyp', text('isom'), u32(0x200), text('isomiso2avc1mp41'));
  const start = type.length + movie(0).length + 8;
  return Buffer.concat([type, movie(start), box('mdat', ...samples.map((s) => s.data))]);
};
