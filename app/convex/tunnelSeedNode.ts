import { internal } from "./_generated/api"
import { internalAction } from "./_generated/server"

// TEMPORARY: draws sample cover images and posts them (see tunnelSeed.ts). Delete after use.

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf: Uint8Array) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
const concat = (parts: ArrayLike<number>[]) => {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}
const chunk = (type: string, data: Uint8Array) => {
  const body = concat([Array.from(type, (c) => c.charCodeAt(0)), data])
  return concat([u32(data.length), body, u32(crc32(body))])
}
/** zlib stream made of stored (uncompressed) blocks: big, but needs no compressor. */
const zlibStored = (raw: Uint8Array) => {
  const parts: ArrayLike<number>[] = [[0x78, 0x01]]
  for (let i = 0; i < raw.length; i += 65535) {
    const block = raw.subarray(i, i + 65535)
    const last = i + 65535 >= raw.length ? 1 : 0
    parts.push([last, block.length & 255, block.length >>> 8, ~block.length & 255, (~block.length >>> 8) & 255], block)
  }
  let a = 1
  let b = 0
  for (const x of raw) {
    a = (a + x) % 65521
    b = (b + a) % 65521
  }
  parts.push(u32(((b << 16) | a) >>> 0))
  return concat(parts)
}

function hsl(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)]
}

/** A 256px square: a two-hue diagonal blend with a bright disc, so each one reads differently. */
function png(h1: number, h2: number, seed: number) {
  const size = 256
  const raw = new Uint8Array((size * 3 + 1) * size)
  const cx = 70 + ((seed * 53) % 120)
  const cy = 70 + ((seed * 89) % 120)
  const r = 40 + ((seed * 17) % 40)
  let o = 0
  for (let y = 0; y < size; y++) {
    raw[o++] = 0
    for (let x = 0; x < size; x++) {
      const t = (x + y) / (2 * size)
      const hue = h1 + (h2 - h1) * t
      let [R, G, B] = hsl(hue, 0.65, 0.5 - 0.18 * t)
      const d = Math.hypot(x - cx, y - cy)
      if (d < r) {
        const m = 1 - d / r
        const [lr, lg, lb] = hsl(h2, 0.8, 0.85)
        R = Math.round(R + (lr - R) * m)
        G = Math.round(G + (lg - G) * m)
        B = Math.round(B + (lb - B) * m)
      }
      raw[o++] = R
      raw[o++] = G
      raw[o++] = B
    }
  }
  const ihdr = new Uint8Array([...u32(size), ...u32(size), 8, 2, 0, 0, 0])
  return concat([
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    chunk("IHDR", ihdr),
    chunk("IDAT", zlibStored(raw)),
    chunk("IEND", new Uint8Array(0)),
  ])
}

const SAMPLES = [
  ["Pomodoro Pond", "A timer that ripples.", "daily"],
  ["Regex Garden", "Watch matches bloom as you type.", "dev"],
  ["Sad Snake", "The classic, but it has feelings.", "games"],
  ["Tiny Synth", "Four knobs and a lot of mood.", "toys"],
  ["Budget Weather", "Your spending, as a forecast.", "finance"],
  ["Paper Planes", "Throw one, read what lands.", "fun"],
  ["Prompt Bakery", "Fresh agents, still warm.", "ai"],
  ["Orbit Notes", "Notes that drift towards you.", "office"],
  ["Hex Hotel", "Book a colour for the night.", "art"],
  ["Flow Fields", "Generative lines you can steer.", "art"],
  ["Quiet Chart", "A dashboard that whispers.", "data"],
  ["Cram Cafe", "Flashcards with snacks.", "learn"],
] as const

export const run = internalAction({
  args: {},
  handler: async (ctx): Promise<number> => {
    const items = []
    for (const [i, [title, pitch, category]] of SAMPLES.entries()) {
      const h1 = (i * 31 + 10) % 360
      const h2 = (h1 + 60 + ((i * 47) % 120)) % 360
      const storageId = await ctx.storage.store(new Blob([png(h1, h2, i + 1)], { type: "image/png" }))
      items.push({ title, pitch, category, hues: [h1, h2], storageId })
    }
    return await ctx.runMutation(internal.tunnelSeed.addSamples, { items })
  },
})
