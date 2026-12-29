// A clip of the film as an MP4 file, by the browser's own encoder (WebCodecs, H.264): each frame is drawn and handed over before the next, so none is
// missed however slow the machine is. clip({ canvas, draw(seconds), secs, fps, bitrate, on(share) }) -> Uint8Array
const text = s => [...s].map(c => c.charCodeAt(0)), u32 = v => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255], u16 = v => [(v >>> 8) & 255, v & 255];
const box = (name, ...parts) => { const body = parts.flat(Infinity); return [...u32(body.length + 8), ...text(name), ...body]; }, full = (name, version, flags, ...parts) => box(name, [version, ...u32(flags).slice(1)], ...parts);
const ONE = u32(0x10000), NONE = u32(0), MATRIX = [ONE, NONE, NONE, NONE, ONE, NONE, NONE, NONE, u32(0x40000000)].flat();
function mp4({ width, height, fps, avcc, samples }) {
  const scale = 90000, each = Math.round(scale / fps), long = each * samples.length, size = samples.reduce((a, s) => a + s.data.length, 0), keys = samples.flatMap((s, i) => (s.key ? [i + 1] : []));
  const ftyp = box('ftyp', text('isom'), u32(0x200), text('isomiso2avc1mp41')), at = o => box('stco', u32(0), u32(1), u32(o));
  const entry = box('avc1', Array(6).fill(0), u16(1), Array(16).fill(0), u16(width), u16(height), u32(0x480000), u32(0x480000), u32(0), u16(1), Array(32).fill(0), u16(24), [255, 255], box('avcC', [...avcc]), box('colr', text('nclx'), u16(1), u16(1), u16(1), [0]));
  const moov = o => box('moov', full('mvhd', 0, 0, u32(0), u32(0), u32(scale), u32(long), ONE, u16(0x100), Array(10).fill(0), MATRIX, Array(24).fill(0), u32(2)),
    box('trak', full('tkhd', 0, 3, u32(0), u32(0), u32(1), u32(0), u32(long), Array(8).fill(0), u16(0), u16(0), u16(0), u16(0), MATRIX, u32(width * 65536), u32(height * 65536)),
      box('mdia', full('mdhd', 0, 0, u32(0), u32(0), u32(scale), u32(long), u16(0x55c4), u16(0)), full('hdlr', 0, 0, u32(0), text('vide'), Array(12).fill(0), text('video\0')),
        box('minf', full('vmhd', 0, 1, Array(8).fill(0)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
          box('stbl', full('stsd', 0, 0, u32(1), entry), full('stts', 0, 0, u32(1), u32(samples.length), u32(each)), full('stss', 0, 0, u32(keys.length), keys.map(u32)), full('stsc', 0, 0, u32(1), u32(1), u32(samples.length), u32(1)), full('stsz', 0, 0, u32(0), u32(samples.length), samples.map(s => u32(s.data.length))), at(o))))));
  const head = moov(0).length + ftyp.length + 8, out = new Uint8Array(head + size); out.set(ftyp, 0); out.set(moov(head), ftyp.length); out.set([...u32(size + 8), ...text('mdat')], head - 8); let p = head; for (const s of samples) { out.set(s.data, p); p += s.data.length; } return out;
}
export async function clip({ canvas, draw, secs, fps = 30, bitrate = 14e6, on = () => {} }) {
  const width = canvas.width & ~1, height = canvas.height & ~1, samples = []; let avcc = null, broke = null;
  const encoder = new VideoEncoder({ error: e => { broke = e; }, output: (c, meta) => { if (meta?.decoderConfig?.description) avcc ??= new Uint8Array(meta.decoderConfig.description.slice?.(0) ?? meta.decoderConfig.description); const data = new Uint8Array(c.byteLength); c.copyTo(data); samples.push({ data, key: c.type === 'key' }); } });
  const how = { codec: 'avc1.640033', width, height, bitrate, framerate: fps, avc: { format: 'avc' }, latencyMode: 'quality' }; if (!(await VideoEncoder.isConfigSupported(how)).supported) throw new Error('this browser cannot write H.264'); encoder.configure(how);
  const n = Math.round(secs * fps); for (let i = 0; i < n; i++) { draw(i / fps); const f = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps), visibleRect: { x: 0, y: 0, width, height } }); encoder.encode(f, { keyFrame: i % (fps * 2) === 0 }); f.close(); if (broke) throw broke; while (encoder.encodeQueueSize > 3) await new Promise(r => setTimeout(r, 1)); if (i % 10 === 0) { on(i / n); await new Promise(r => setTimeout(r, 0)); } }
  await encoder.flush(); encoder.close(); return mp4({ width, height, fps, avcc, samples });
}
