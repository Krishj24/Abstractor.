import * as React from "react"
import * as THREE from "three"
import { archiveTone, monoTone } from "@/lib/archive-palette"

// A band of artifact covers curving toward you at both edges, drifting slowly sideways.
// Our own WebGL: tiles sit on a parabola in front of the camera, face the middle, fade and
// blur toward the edges and smear while moving. Drag it, let go and it carries on.

export type TunnelTile = {
  key: string
  title: string
  hues: [number, number]
  imageUrl: string | null
}

/** Distance between tile centres along the band, in world units (tile width is 1). */
const PITCH = 0.66
/** Tile width in world units. */
const SIZE = 0.62
/** Idle drift in world units per second. Negative: right to left. */
const DRIFT = -0.65
/** Camera distance to the middle of the band, and how far the edges swing toward you. */
const DEPTH = 8.5
const CURVE = 0.2
const FOV = 32
/** Beyond this distance from the middle a tile has faded out completely. */
const FADE_START = 5.4
const FADE_END = 6.6
const MIN_TILES = 26

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

// Rounded square with a horizontal smear (motion) and a softening blur (edges).
const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec2 uCrop;
uniform float uAlpha;
uniform float uSmear;
uniform float uSoft;
varying vec2 vUv;
float sdRound(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  vec2 p = vUv - 0.5;
  float d = sdRound(p, vec2(0.5), 0.06);
  float aa = max(fwidth(d), 0.0005);
  float mask = 1.0 - smoothstep(-aa, aa, d);
  vec2 uv = (vUv - 0.5) * uCrop + 0.5;
  vec4 c = vec4(0.0);
  for (int i = 0; i < 9; i++) {
    float t = float(i) / 8.0 - 0.5;
    vec2 off = vec2(t * uSmear, sin(t * 12.566) * uSoft);
    c += texture2D(uMap, uv + off);
  }
  c /= 9.0;
  gl_FragColor = vec4(c.rgb, mask * uAlpha);
  #include <colorspace_fragment>
}`

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0) / 4294967295
}

/** Stand-in art while the picture loads, or when there isn't one: the same two-hue gradient as the cover. */
function gradientTexture(hues: [number, number]) {
  const [h1, h2] = hues
  const mono = h1 === h2 && h1 === 0
  const from = mono ? monoTone : archiveTone(h1)
  const to = mono ? monoTone : archiveTone(h2)
  const c = document.createElement("canvas")
  c.width = c.height = 128
  const g = c.getContext("2d")!
  const grad = g.createLinearGradient(0, 0, 128, 128)
  grad.addColorStop(0, from.mid)
  grad.addColorStop(1, to.deep)
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const glow = g.createRadialGradient(80, 48, 0, 80, 48, 40)
  glow.addColorStop(0, from.light + "e6")
  glow.addColorStop(1, "transparent")
  g.fillStyle = glow
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

type Item = {
  tile: TunnelTile
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  height: number
  lift: number
  texture: THREE.Texture
}

export function Tunnel({
  tiles,
  onOpen,
  className,
}: {
  tiles: TunnelTile[]
  onOpen: (tile: TunnelTile) => void
  className?: string
}) {
  const wrapRef = React.useRef<HTMLDivElement>(null)
  const labelRef = React.useRef<HTMLDivElement>(null)
  const openRef = React.useRef(onOpen)
  React.useEffect(() => {
    openRef.current = onOpen
  })

  // Repeat a small gallery so the band stays full.
  const list = React.useMemo(() => {
    if (tiles.length === 0) return []
    return Array.from({ length: Math.max(MIN_TILES, tiles.length) }, (_, i) => tiles[i % tiles.length])
  }, [tiles])

  React.useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap || list.length === 0) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setClearColor(0x000000, 0)
    const canvas = renderer.domElement
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;touch-action:pan-y;cursor:grab"
    wrap.appendChild(canvas)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60)
    camera.position.set(0, 0, 0)

    const geo = new THREE.PlaneGeometry(1, 1)
    const loader = new THREE.TextureLoader()
    loader.setCrossOrigin("anonymous")
    const items: Item[] = list.map((tile, i) => {
      const texture = gradientTexture(tile.hues)
      const height = [1, 1.28, 0.92, 1.12][Math.floor(hash(tile.key + i) * 4)]
      const material = new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uMap: { value: texture },
          uCrop: { value: new THREE.Vector2(1, 1) },
          uAlpha: { value: 1 },
          uSmear: { value: 0 },
          uSoft: { value: 0 },
        },
      })
      const mesh = new THREE.Mesh(geo, material)
      mesh.scale.set(1, height, 1)
      scene.add(mesh)
      const item: Item = { tile, mesh, height, lift: 0, texture }
      if (tile.imageUrl) {
        loader.load(
          tile.imageUrl,
          (img) => {
            if (disposed) return img.dispose()
            img.colorSpace = THREE.SRGBColorSpace
            img.anisotropy = 4
            // Cover-fit the picture into the tile's own shape.
            const ia = img.image.width / img.image.height
            const ta = 1 / height
            material.uniforms.uCrop.value.set(ia > ta ? ta / ia : 1, ia > ta ? 1 : ia / ta)
            material.uniforms.uMap.value = img
            item.texture.dispose()
            item.texture = img
          },
          undefined,
          () => {
            /* keep the gradient */
          },
        )
      }
      return item
    })
    let disposed = false

    // World units per CSS pixel at the middle of the band.
    let unitsPerPx = 0.01
    const resize = () => {
      const w = wrap.clientWidth
      const h = wrap.clientHeight
      renderer.setSize(w, h, false)
      camera.aspect = w / Math.max(1, h)
      // Narrow screens look at the band from further back so a few tiles still show.
      camera.fov = w < 640 ? 44 : FOV
      camera.updateProjectionMatrix()
      unitsPerPx = (2 * DEPTH * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, h)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)

    // Motion state.
    const span = list.length * PITCH
    let offset = 0
    let vel = reduce ? 0 : DRIFT
    let dragging = false
    let moved = 0
    let lastX = 0
    let lastT = 0
    let hover: Item | null = null
    const ray = new THREE.Raycaster()
    const ptr = new THREE.Vector2()
    let ptrIn = false
    let px = 0
    let py = 0

    const pick = () => {
      if (!ptrIn || dragging) return null
      ray.setFromCamera(ptr, camera)
      const hit = ray.intersectObjects(items.map((i) => i.mesh), false)[0]
      return hit ? items.find((i) => i.mesh === hit.object) ?? null : null
    }
    const setPointer = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect()
      px = e.clientX - r.left
      py = e.clientY - r.top
      ptr.set((px / r.width) * 2 - 1, -(py / r.height) * 2 + 1)
    }
    const onDown = (e: PointerEvent) => {
      dragging = true
      moved = 0
      lastX = e.clientX
      lastT = performance.now()
      canvas.setPointerCapture(e.pointerId)
      canvas.style.cursor = "grabbing"
    }
    const onMove = (e: PointerEvent) => {
      setPointer(e)
      ptrIn = true
      if (!dragging) return
      const now = performance.now()
      const dx = e.clientX - lastX
      moved += Math.abs(dx)
      offset += dx * unitsPerPx
      const dt = Math.max(1, now - lastT) / 1000
      // Smoothed so a flick carries on at the speed the finger left at.
      vel += ((dx * unitsPerPx) / dt - vel) * 0.35
      lastX = e.clientX
      lastT = now
    }
    const onUp = (e: PointerEvent) => {
      if (!dragging) return
      dragging = false
      canvas.releasePointerCapture(e.pointerId)
      canvas.style.cursor = hover ? "pointer" : "grab"
      if (moved < 6) {
        setPointer(e)
        ptrIn = true
        const it = pick()
        if (it) openRef.current(it.tile)
      }
    }
    const onLeave = () => {
      ptrIn = false
    }
    canvas.addEventListener("pointerdown", onDown)
    canvas.addEventListener("pointermove", onMove)
    canvas.addEventListener("pointerup", onUp)
    canvas.addEventListener("pointercancel", onUp)
    canvas.addEventListener("pointerleave", onLeave)

    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now

      hover = pick()
      if (!dragging) {
        // Settle back to the idle drift; stand still while a tile is under the pointer.
        const target = reduce || hover ? 0 : DRIFT
        vel += (target - vel) * (1 - Math.exp(-dt * (hover ? 5 : 1.4)))
        offset += vel * dt
      }
      canvas.style.cursor = dragging ? "grabbing" : hover ? "pointer" : "grab"

      const smearBase = reduce ? 0 : Math.min(0.08, Math.abs(vel) * 0.03)
      items.forEach((it, i) => {
        const s = (((i * PITCH + offset + span / 2) % span) + span) % span - span / 2
        const a = Math.abs(s)
        const z = -DEPTH + CURVE * s * s
        const yaw = -Math.atan(2 * CURVE * s)
        it.lift += ((it === hover ? 1 : 0) - it.lift) * (1 - Math.exp(-dt * 12))
        it.mesh.position.set(s, it.lift * 0.1, z)
        it.mesh.rotation.y = yaw
        const grow = 1 + it.lift * 0.08
        // Toward the edges the tiles also stretch taller, the way the band swells at its ends.
        const swell = smooth(0.8, 4.6, a)
        it.mesh.scale.set(SIZE * grow * (1 + swell * 0.45), SIZE * it.height * grow * (1 + swell * 1.2), 1)
        const u = it.mesh.material.uniforms
        const edge = smooth(1.6, FADE_END, a)
        u.uAlpha.value = 1 - smooth(FADE_START, FADE_END, a)
        u.uSmear.value = smearBase * (0.5 + edge * 1.5) + edge * 0.05
        u.uSoft.value = edge * 0.02
        it.mesh.visible = u.uAlpha.value > 0.003
      })

      const label = labelRef.current
      if (label) {
        if (hover && !dragging) {
          label.textContent = hover.tile.title
          label.style.opacity = "1"
          label.style.transform = `translate(${px}px, ${py - 18}px) translate(-50%, -100%)`
        } else label.style.opacity = "0"
      }
      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.removeEventListener("pointerdown", onDown)
      canvas.removeEventListener("pointermove", onMove)
      canvas.removeEventListener("pointerup", onUp)
      canvas.removeEventListener("pointercancel", onUp)
      canvas.removeEventListener("pointerleave", onLeave)
      items.forEach((it) => {
        it.texture.dispose()
        it.mesh.material.dispose()
      })
      geo.dispose()
      renderer.dispose()
      canvas.remove()
    }
  }, [list])

  return (
    <div ref={wrapRef} className={className} role="group" aria-label="Artifacts, drag to explore">
      <div
        ref={labelRef}
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 z-10 rounded-2xl bg-background/85 px-3.5 py-1.5 text-sm font-medium whitespace-nowrap opacity-0 shadow-lg ring-1 ring-border backdrop-blur transition-opacity duration-200"
      />
      {/* Keyboard and screen-reader way in: the canvas itself isn't focusable. */}
      <ul className="sr-only">
        {tiles.map((t) => (
          <li key={t.key}>
            <button type="button" onClick={() => onOpen(t)}>
              {t.title}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
