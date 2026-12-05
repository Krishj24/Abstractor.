// Cover images are shown at a few hundred px at most (and the landing ring's tiles at ~100px),
// so we never send the original: it is shrunk in the browser before it is uploaded. A phone
// photo or a retina screenshot can be several MB; the shrunk copy is tens of KB.

/** Longest side of the stored cover, in px (cards show ~400px wide; this covers 2x screens). */
const COVER_SIDE = 900
/** Longest side of the ring thumbnail, in px (ring tiles are up to 96px, 120px when hovered). */
const THUMB_SIDE = 256

export type CoverFiles = {
  /** The cover to store: shrunk, or the original when it is already smaller or can't be shrunk. */
  cover: Blob
  thumb: Blob
  /** Natural size of the original, for picking the cover's aspect. */
  width: number
  height: number
}

function decode(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob)
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error("Couldn't read that image."))
    }
    img.src = url
  })
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
}

/** Draw `img` no larger than `side` on its longest side and encode it (WebP, JPEG where WebP isn't available). */
async function scaled(img: HTMLImageElement, side: number, quality: number): Promise<Blob> {
  const ratio = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * ratio))
  const h = Math.max(1, Math.round(img.naturalHeight * ratio))
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("Couldn't prepare that image.")
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(img, 0, 0, w, h)
  const webp = await toBlob(canvas, "image/webp", quality)
  if (webp && webp.type === "image/webp") return webp
  // No WebP encoder (older Safari): JPEG has no transparency, so put the picture on white.
  ctx.globalCompositeOperation = "destination-over"
  ctx.fillStyle = "#fff"
  ctx.fillRect(0, 0, w, h)
  const jpeg = await toBlob(canvas, "image/jpeg", quality)
  if (!jpeg) throw new Error("Couldn't prepare that image.")
  return jpeg
}

/**
 * The cover and thumbnail to upload for an image file. Animated GIFs and SVGs keep their original
 * as the cover (a canvas would flatten them) but still get a still thumbnail.
 */
export async function prepareCover(file: Blob): Promise<CoverFiles> {
  const img = await decode(file)
  const thumb = await scaled(img, THUMB_SIDE, 0.8)
  const keepOriginal = file.type === "image/gif" || file.type === "image/svg+xml"
  let cover: Blob = file
  if (!keepOriginal) {
    const shrunk = await scaled(img, COVER_SIDE, 0.82)
    // An image that was already small and well compressed can come out bigger: keep the original.
    if (shrunk.size < file.size) cover = shrunk
  }
  return { cover, thumb, width: img.naturalWidth, height: img.naturalHeight }
}

/** Send a blob to a Convex upload URL and return its storage id. */
export async function uploadBlob(uploadUrl: string, blob: Blob): Promise<string> {
  const res = await fetch(uploadUrl, { method: "POST", headers: { "Content-Type": blob.type }, body: blob })
  if (!res.ok) throw new Error(`Upload failed: ${res.status}`)
  const { storageId } = (await res.json()) as { storageId: string }
  return storageId
}
