// ── senses/shapeView.ts (v6.8.8.1 Gate D, D1) — draws one 3D copy (a SHARP .ply) with Spark, outside React ──
//
// Spark (`@sparkjsdev/spark`, MIT, pinned in package.json) renders Gaussian splats inside THREE (LocAI already has it).
// Both are imported only when a 3D copy first appears, so the Desk Lab's own start-up does not carry them.
// The file comes from the launcher on this Mac (deskScan.ts shapeBytes): a scratch scan while the Desk Lab runs, or a
// kept object's shape.ply. Nothing is fetched from anywhere else.
//
// SHARP's files use the camera's convention (OpenCV: x right, y down, z forward, metres from the camera). The view puts
// a camera where the desk camera was, with SHARP's own focal length, and shows the window of its picture that the photo
// copy shows (shapeFit.ts `shapeFrame`, the re-check fix for a copy that landed far too small), so at orientation zero
// the 3D copy covers its photo at the photo copy's size. `orient` turns the object about its own centre (the frame's
// pivot): yaw about the vertical, pitch about the horizontal, roll in the picture's plane (order YXZ). It never changes
// the orientation state; it only draws it. A file without SHARP's camera falls back to fitting the object's bounds.
// Frame rate: the render loop counts frames; `fps()` is the last second's count (the Desk Lab records it with the hand
// tracker's rate, so a 3D copy that slows the page is seen).
import type { Orientation } from './replicaStage';
import type { ShapeFrame } from './shapeFit';

type Three = typeof import('three');
type Spark = typeof import('@sparkjsdev/spark');
let libs: Promise<{ THREE: Three; spark: Spark }> | null = null;
const load = () => (libs ??= Promise.all([import('three'), import('@sparkjsdev/spark')]).then(([THREE, spark]) => ({ THREE, spark })));

export interface ShapeViewInfo { gaussians: number; loadMs: number }

export class ShapeView {
  private stopped = false;
  private renderer: import('three').WebGLRenderer | null = null;
  private mesh: { dispose(): void } | null = null;
  private orientGroup: import('three').Group | null = null;
  private camera: import('three').PerspectiveCamera | null = null;
  private frames = 0; private second = 0; private lastFps = 0;
  private pending: Orientation | null = null;
  private fixed = false;
  constructor(private canvas: HTMLCanvasElement, private now: () => number = () => performance.now()) {}

  /** Load the file and start drawing. Resolves with what was drawn, or throws (the photo copy then stays). */
  async show(bytes: ArrayBuffer, orientation: Orientation, frame: ShapeFrame | null = null): Promise<ShapeViewInfo> {
    const t0 = this.now();
    const { THREE, spark } = await load();
    if (this.stopped) throw new Error('stopped');
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, alpha: true, premultipliedAlpha: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const scene = new THREE.Scene(), camera = this.camera = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
    scene.add(new spark.SparkRenderer({ renderer }));
    const mesh = new spark.SplatMesh({ fileBytes: bytes, fileType: 'ply' as never });
    this.mesh = mesh;
    await mesh.initialized;
    if (this.stopped) throw new Error('stopped');
    const flip = new THREE.Group(); flip.quaternion.set(1, 0, 0, 0); flip.add(mesh);   // OpenCV (y down, z forward) to THREE (y up, z back)
    const orient = this.orientGroup = new THREE.Group(); orient.rotation.order = 'YXZ'; orient.add(flip);
    if (frame) {
      // the desk camera's own view: every Gaussian where its pixel was, through the window the photo copy shows
      const [px, py, pz] = frame.pivot;
      mesh.position.set(-px, -py, -pz);
      orient.position.set(px, -py, -pz);   // the pivot, flipped: at orientation zero nothing moves
      camera.fov = 2 * Math.atan(frame.full.height / 2 / frame.full.focal) * 180 / Math.PI;
      camera.aspect = frame.full.width / frame.full.height;
      camera.setViewOffset(frame.full.width, frame.full.height, frame.window.x, frame.window.y, frame.window.w, frame.window.h);
      this.fixed = true;
    } else {
      // no camera in the file: the object's bounding sphere fills about 90% of the view at any orientation
      const box = mesh.getBoundingBox(true), centre = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      mesh.position.set(-centre.x, -centre.y, -centre.z);
      const distance = Math.max(0.05, Math.abs(centre.z) || 0.4);
      orient.position.set(0, 0, -distance);
      const radius = Math.max(size.length() / 2, 1e-3), half = Math.asin(Math.min(0.9, radius / distance));
      camera.fov = Math.min(100, 2 * half * 1.1 * 180 / Math.PI);
    }
    scene.add(orient);
    this.resize();
    this.orient(orientation);
    renderer.setAnimationLoop(() => {
      if (this.stopped) return;
      if (this.pending) this.apply(this.pending);
      renderer.render(scene, camera);
      this.frames++;
      const t = this.now();
      if (t - this.second >= 1000) { this.lastFps = Math.round(this.frames * 1000 / Math.max(1, t - this.second)); this.frames = 0; this.second = t; }
    });
    const gaussians = (mesh as unknown as { packedSplats?: { numSplats?: number }; numSplats?: number }).packedSplats?.numSplats ?? (mesh as unknown as { numSplats?: number }).numSplats ?? -1;
    return { gaussians, loadMs: Math.round(this.now() - t0) };
  }
  /** The canvas's size changed (the copy was moved, stretched or enlarged). */
  resize() {
    const r = this.renderer, c = this.camera, w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!r || !c || !(w > 0 && h > 0)) return;
    r.setSize(w, h, false);
    // with SHARP's camera the window already has the canvas's shape (shapeFit); only the bounds fit follows the canvas
    if (!this.fixed) c.aspect = w / h;
    c.updateProjectionMatrix();
  }
  /** Draw this orientation from the next frame on (it reads the state; it never changes it). */
  orient(o: Orientation) { this.pending = { ...o }; }
  private apply(o: Orientation) {
    const g = this.orientGroup;
    if (!g) return;
    const rad = Math.PI / 180;
    // yaw: turning the object left/right about the vertical; pitch: tipping it toward or away; roll: in the picture's plane
    g.rotation.set(o.pitch * rad, o.yaw * rad, -o.roll * rad);
    this.pending = null;
  }
  fps(): number { return this.lastFps; }
  dispose() {
    this.stopped = true;
    try { this.renderer?.setAnimationLoop(null); } catch { /* gone */ }
    try { this.mesh?.dispose(); } catch { /* gone */ }
    try { this.renderer?.dispose(); } catch { /* gone */ }
    this.renderer = null; this.mesh = null; this.orientGroup = null; this.camera = null;
  }
}

/** v6.8.8.1 D1, measuring only: a SHARP-layout .ply of `n` Gaussians made here (a soft blob 0.4 m out, the droid's
 *  size), so the frame rate can be measured at the 40 MB limit's count (about 700,000) without a scan that large.
 *  Never stored. The same layout as LocAI Shape writes (ShapeMath.swift): 14 floats a Gaussian, then its small elements. */
export const MEASURE_GAUSSIANS = 700_000;
export function syntheticPly(n = MEASURE_GAUSSIANS, seed = 1): ArrayBuffer {
  const props = ['x', 'y', 'z', 'f_dc_0', 'f_dc_1', 'f_dc_2', 'opacity', 'scale_0', 'scale_1', 'scale_2', 'rot_0', 'rot_1', 'rot_2', 'rot_3'];
  const header = `ply\nformat binary_little_endian 1.0\nelement vertex ${n}\n${props.map(p => `property float ${p}\n`).join('')}`
    + 'element extrinsic 16\nproperty float extrinsic\nelement intrinsic 9\nproperty float intrinsic\nelement image_size 2\nproperty uint image_size\nelement frame 2\nproperty int frame\n'
    + 'element disparity 2\nproperty float disparity\nelement color_space 1\nproperty uchar color_space\nelement version 3\nproperty uchar version\nend_header\n';
  const head = new TextEncoder().encode(header), tail = 16 * 4 + 9 * 4 + 2 * 4 + 2 * 4 + 2 * 4 + 1 + 3;
  const buf = new ArrayBuffer(head.length + n * 56 + tail), bytes = new Uint8Array(buf), v = new DataView(buf);
  bytes.set(head, 0);
  let s = seed >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  let o = head.length;
  const f = (x: number) => { v.setFloat32(o, x, true); o += 4; };
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.11, h = (rnd() - 0.5) * 0.28;
    f(Math.cos(a) * r); f(h); f(0.4 + Math.sin(a) * r * 0.9);
    f(0.6 + rnd() * 0.4); f(0.3 * rnd()); f(-0.4 * rnd()); f(2.5); f(-6); f(-6); f(-6); f(1); f(0); f(0); f(0);
  }
  for (let i = 0; i < 16; i++) f(i % 5 === 0 ? 1 : 0);
  for (const x of [815, 0, 376, 0, 815, 451, 0, 0, 1]) f(x);
  v.setUint32(o, 753, true); o += 4; v.setUint32(o, 903, true); o += 4; v.setInt32(o, 1, true); o += 4; v.setInt32(o, 1, true); o += 4;
  f(0.1); f(10); v.setUint8(o++, 1); v.setUint8(o++, 1); v.setUint8(o++, 5); v.setUint8(o++, 0);
  return buf;
}
