// Dressing room: a small 3D view of your character wearing its gear, used in the Bag (Equipment)
// and the shop (to try things on before buying). It turns slowly; drag to turn it yourself.
import * as THREE from 'three';
import { fillPiece } from './game.js';
import { buildGear, buildOutfit, buildCar, CAR_LIFT } from './gear3d.js';
import { R } from './shapes.js';

export class DressingRoom {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'dresscv';
    this.canvas.setAttribute('aria-label', 'Your character wearing its gear. Drag to turn it.');
    this.renderer = null;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    this.camera.position.set(0, 1.2, 5.4);
    this.camera.lookAt(0, 0.05, 0);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#8fb3c4', 1.4));
    const sun = new THREE.DirectionalLight('#ffffff', 2.2);
    sun.position.set(2.5, 4, 3);
    this.scene.add(sun);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 0.16, 40), new THREE.MeshStandardMaterial({ color: '#e8e2d0', roughness: 0.9 }));
    base.position.y = -0.68;
    this.scene.add(base);
    this.turn = new THREE.Group();
    this.piece = new THREE.Group();
    this.turn.add(this.piece);
    this.scene.add(this.turn);
    this.turn.rotation.y = Math.PI + 0.5; // the face looks at you, a little to the side
    this.spin = 0.35; this.drag = null; this.raf = 0; this.sig = '';
    this.canvas.addEventListener('pointerdown', (e) => { this.drag = { x: e.clientX, r: this.turn.rotation.y }; this.canvas.setPointerCapture(e.pointerId); this.spin = 0; });
    this.canvas.addEventListener('pointermove', (e) => { if (this.drag) this.turn.rotation.y = this.drag.r + (e.clientX - this.drag.x) * 0.012; });
    const up = () => { this.drag = null; this.spin = 0.35; };
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', up);
  }

  // what to show: the player's look, character and equipment (slot -> item id)
  // (and its outfit, and a car round it when you look at cars)
  dress(profile, shape, equip, wear = {}, car = null) {
    const sig = JSON.stringify([profile, shape, equip, wear, car]);
    if (sig === this.sig) return;
    this.sig = sig;
    fillPiece(this.piece, profile, shape);
    const geo = this.piece.children[0].geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    this.piece.add(buildGear(wear?.hat ? { ...equip, head: null } : equip, shape, geo.boundingBox), buildOutfit(wear, shape, geo.boundingBox));
    if (car) { const c = buildCar(car); c.position.y = -R - CAR_LIFT; this.piece.add(c); }
    this.piece.scale.setScalar(car ? 0.6 : 1);
    this.baseY = car ? -0.68 + (R + CAR_LIFT) * 0.6 : 0;
  }

  // put the view inside an element and start drawing
  show(host) {
    if (this.canvas.parentElement !== host) host.prepend(this.canvas);
    if (!this.renderer) {
      try {
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true });
        this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      } catch { this.canvas.hidden = true; return; } // no WebGL left for a second view: skip the preview
    }
    if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame((t) => this.frame(t)); }
  }
  hide() { cancelAnimationFrame(this.raf); this.raf = 0; }

  frame(t) {
    this.raf = requestAnimationFrame((n) => this.frame(n));
    if (!this.canvas.isConnected || this.canvas.offsetParent === null) return;
    const dt = Math.min(0.05, (t - this.last) / 1000); this.last = t;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    if (this.canvas.width !== Math.round(w * this.renderer.getPixelRatio())) { this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    this.turn.rotation.y += this.spin * dt;
    this.piece.position.y = (this.baseY || 0) + Math.sin(t / 600) * 0.04;
    this.renderer.render(this.scene, this.camera);
  }
}
