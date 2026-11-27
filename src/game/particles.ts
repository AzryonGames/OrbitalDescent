import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  age: number;
  maxAge: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  sizeStart: number;
  sizeEnd: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class ParticleSystem {
  public readonly mesh: THREE.InstancedMesh;
  private readonly slots: ParticleSlot[];
  private readonly capacity: number;
  private cursor = 0;

  constructor(texture: THREE.Texture, capacity = 320) {
    this.capacity = capacity;
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.slots = [];
    for (let i = 0; i < capacity; i++) {
      this.slots.push({
        active: false,
        age: 0,
        maxAge: 1,
        px: 0,
        py: -9999,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        sizeStart: 1,
        sizeEnd: 2,
        r: 1,
        g: 1,
        b: 1,
        alpha: 0,
      });
      _dummy.position.set(0, -9999, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      this.mesh.setColorAt(i, _color.setRGB(1, 1, 1));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public spawn(
    px: number,
    py: number,
    pz: number,
    vx: number,
    vy: number,
    vz: number,
    sizeStart: number,
    sizeEnd: number,
    maxAge: number,
    hexColor: number,
  ): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.capacity;

    slot.active = true;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.px = px;
    slot.py = py;
    slot.pz = pz;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.sizeStart = sizeStart;
    slot.sizeEnd = sizeEnd;

    _color.setHex(hexColor);
    slot.r = _color.r;
    slot.g = _color.g;
    slot.b = _color.b;
    slot.alpha = 1;
  }

  public update(dt: number, cameraQuaternion: THREE.Quaternion): void {
    let anyDirty = false;
    for (let i = 0; i < this.capacity; i++) {
      const s = this.slots[i];
      if (!s.active) continue;

      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        _dummy.position.set(0, -9999, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        anyDirty = true;
        continue;
      }

      const t = s.age / s.maxAge;
      s.px += s.vx * dt;
      s.py += s.vy * dt;
      s.pz += s.vz * dt;
      s.vx *= 1 - Math.min(0.8, dt * 1.4);
      s.vz *= 1 - Math.min(0.8, dt * 1.4);

      const fade = Math.sin(Math.min(1, t) * Math.PI);
      const scale = THREE.MathUtils.lerp(s.sizeStart, s.sizeEnd, t) * (0.4 + 0.6 * fade);

      _dummy.position.set(s.px, s.py, s.pz);
      _dummy.quaternion.copy(cameraQuaternion);
      _dummy.scale.setScalar(Math.max(0.01, scale));
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);

      // Tint cools/fades as particle ages
      const dim = 1 - t * 0.55;
      _color.setRGB(s.r * dim, s.g * dim, s.b * dim);
      this.mesh.setColorAt(i, _color);
      anyDirty = true;
    }

    if (anyDirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public clear(): void {
    for (let i = 0; i < this.capacity; i++) {
      this.slots[i].active = false;
      _dummy.position.set(0, -9999, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
