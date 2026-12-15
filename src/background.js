import * as THREE from 'three'

const CAMERA_Z = 5
const FLECK_COUNT = 140
const FLECK_SKEW = Math.log(0.5) / Math.log(1 / 3)
const HALF_FOV_TAN = Math.tan(THREE.MathUtils.degToRad(22.5))
const SIZE_UNIT = 1 / (4.5 * HALF_FOV_TAN)

const FLECK_PALETTE = ['#ff6600', '#e03020', '#c0c4cc', '#ffffff', '#808690', '#ff7a1a', '#d8dbe2', '#f4f5f7']

function unwrapRing(geometry, thetaSegments, phiSegments) {
  const uv = geometry.getAttribute('uv')
  let index = 0
  for (let j = 0; j <= phiSegments; j++) {
    for (let i = 0; i <= thetaSegments; i++) {
      uv.setXY(index, i / thetaSegments, j / phiSegments)
      index++
    }
  }
  uv.needsUpdate = true
}

function makeRingParticleTexture() {
  const width = 2048
  const height = 80
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  let seed = 0x6d2b79f5
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  for (let i = 0; i < 32000; i++) {
    const u = rand()
    const v = rand()
    const edge = Math.min(v, 1 - v) / 0.2
    if (rand() > Math.min(1, edge)) continue
    const chunk = rand() < 0.04
    const radius = chunk ? 1.3 + rand() * 1.5 : 0.28 + rand() * 0.7
    const alpha = (chunk ? 0.88 : 0.62) + rand() * 0.12
    const tone = rand()
    const r = 255
    const g = Math.floor(164 + tone * 40)
    const b = Math.floor(86 + tone * 40)
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`
    const y = v * height
    const draw = (x) => {
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, Math.PI * 2)
      ctx.fill()
    }
    const x = u * width
    draw(x)
    if (x < radius) draw(x + width)
    if (x > width - radius) draw(x - width)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function startBackground() {
  const fleckCanvas = document.createElement('canvas')
  fleckCanvas.id = 'flecks'
  const fleckCtx = fleckCanvas.getContext('2d')
  document.body.prepend(fleckCanvas)

  const canvas = document.createElement('canvas')
  canvas.id = 'bg'
  document.body.prepend(canvas)

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
  camera.position.z = CAMERA_Z

  const shellGeometry = new THREE.IcosahedronGeometry(1.42, 1)
  const shellMaterial = new THREE.MeshStandardMaterial({
    color: 0xe8eaed,
    roughness: 0.42,
    metalness: 0.06,
    flatShading: true,
  })
  const shell = new THREE.Mesh(shellGeometry, shellMaterial)

  const hero = new THREE.Group()
  hero.add(shell)

  const ringTexture = makeRingParticleTexture()
  ringTexture.anisotropy = renderer.capabilities.getMaxAnisotropy()
  const ringMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: ringTexture,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  })
  const ringBands = [
    { inner: 1.62, outer: 2.08, speed: 0.2, phase: 0, spin: 0.11 },
    { inner: 2.28, outer: 2.95, speed: 0.12, phase: 2.1, spin: 0.08 },
  ].map((band) => {
    const thetaSegments = 128
    const phiSegments = 6
    const geometry = new THREE.RingGeometry(band.inner, band.outer, thetaSegments, phiSegments)
    unwrapRing(geometry, thetaSegments, phiSegments)
    const mesh = new THREE.Mesh(geometry, ringMaterial)
    const group = new THREE.Group()
    group.add(mesh)
    hero.add(group)
    return { ...band, geometry, group, mesh }
  })
  scene.add(hero)

  const shadowCanvas = document.createElement('canvas')
  shadowCanvas.width = 128
  shadowCanvas.height = 128
  const ctx = shadowCanvas.getContext('2d')
  const gradient = ctx.createRadialGradient(64, 64, 10, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(26, 30, 40, 0.22)')
  gradient.addColorStop(1, 'rgba(26, 30, 40, 0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const shadowTexture = new THREE.CanvasTexture(shadowCanvas)
  const shadowGeometry = new THREE.PlaneGeometry(4.8, 4.8)
  const shadowMaterial = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    depthWrite: false,
  })
  const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial)
  shadow.position.z = -0.4
  scene.add(shadow)

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd5d9e0, 0.85))

  const key = new THREE.DirectionalLight(0xfffaf6, 2.2)
  key.position.set(-4.5, 6, 5)
  scene.add(key)

  const fill = new THREE.DirectionalLight(0xeef2f6, 0.55)
  fill.position.set(4, 1, 5)
  scene.add(fill)

  const flecks = []
  for (let i = 0; i < FLECK_COUNT; i++) {
    flecks.push({
      nx: Math.random() * 2 - 1,
      ny: Math.random() * 2 - 1,
      sx: 0.05 + Math.random() * 0.16,
      sy: 0.018 + Math.random() * 0.05,
      speed: 0.012 + Math.random() * 0.028,
      spin: (Math.random() - 0.5) * 0.2,
      phase: Math.random() * Math.PI * 2,
      color: FLECK_PALETTE[i % FLECK_PALETTE.length],
    })
  }

  const vFov = THREE.MathUtils.degToRad(camera.fov)
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let fleckDpr = 1

  function placeHero() {
    const halfHeight = Math.tan(vFov / 2) * CAMERA_Z
    const halfWidth = halfHeight * camera.aspect
    const x = halfWidth - 0.95
    const y = -halfHeight + 0.85
    hero.position.set(x, y, 0)
    shadow.position.set(x, y, -0.4)
  }

  function resize() {
    const { innerWidth, innerHeight } = window
    camera.aspect = innerWidth / Math.max(innerHeight, 1)
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth, innerHeight)
    placeHero()

    fleckDpr = Math.min(window.devicePixelRatio || 1, 2)
    fleckCanvas.width = Math.floor(innerWidth * fleckDpr)
    fleckCanvas.height = Math.floor(innerHeight * fleckDpr)
  }

  resize()
  window.addEventListener('resize', resize)

  const timer = new THREE.Timer()

  function drawFlecks(t) {
    const width = window.innerWidth
    const height = window.innerHeight
    const dpr = fleckDpr
    fleckCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
    fleckCtx.clearRect(0, 0, width, height)

    const px = height * SIZE_UNIT
    for (let i = 0; i < FLECK_COUNT; i++) {
      const fleck = flecks[i]
      const drift = (fleck.ny + 1 + t * fleck.speed) % 2
      const ny = drift > 1 ? drift - 2 : drift
      const progress = (ny + 1) / 2
      const skewed = progress ** FLECK_SKEW
      const opacity = 0.2 * Math.sin(0.5 * skewed * Math.PI * 2)
      if (opacity < 0.004) continue

      const screenX = width * 0.5 * (1 + fleck.nx * 0.92)
      const screenY = height * 0.5 * (1 - ny)
      const angle = fleck.phase + t * fleck.spin
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      fleckCtx.setTransform(
        dpr * cos,
        dpr * sin,
        -dpr * sin,
        dpr * cos,
        dpr * screenX,
        dpr * screenY,
      )
      fleckCtx.globalAlpha = opacity
      fleckCtx.fillStyle = fleck.color
      const rectWidth = fleck.sx * px
      const rectHeight = fleck.sy * px
      fleckCtx.fillRect(-rectWidth / 2, -rectHeight / 2, rectWidth, rectHeight)
    }
  }

  function tick(timestamp) {
    timer.update(timestamp)
    const t = reduceMotion ? 0 : timer.getElapsed()
    shell.rotation.y = t * 0.16
    for (const band of ringBands) {
      band.group.rotation.z = 0.35
      // Keep the disk at least ~30° off edge-on so the bands stay an ellipse.
      band.group.rotation.x = 0.92 + Math.sin(t * band.speed + band.phase) * 0.1
      band.mesh.rotation.z = t * band.spin
    }
    drawFlecks(t)
    renderer.render(scene, camera)
  }

  renderer.setAnimationLoop(tick)

  return () => {
    renderer.setAnimationLoop(null)
    window.removeEventListener('resize', resize)
    shellGeometry.dispose()
    shellMaterial.dispose()
    ringMaterial.dispose()
    ringTexture.dispose()
    for (const band of ringBands) band.geometry.dispose()
    shadowGeometry.dispose()
    shadowMaterial.dispose()
    shadowTexture.dispose()
    renderer.dispose()
    canvas.remove()
    fleckCanvas.remove()
  }
}
