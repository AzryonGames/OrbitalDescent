import * as THREE from 'three';

export interface ProceduralTextures {
  boosterAlbedo: THREE.CanvasTexture;
  upperAlbedo: THREE.CanvasTexture;
  capsuleAlbedo: THREE.CanvasTexture;
  landingPadMap: THREE.CanvasTexture;
  terrainMap: THREE.CanvasTexture;
  nebulaMap: THREE.CanvasTexture;
  earthMap: THREE.CanvasTexture;
  earthCloudsMap: THREE.CanvasTexture;
  particleSoftMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const boosterAlbedo = createBoosterTexture(maxAnisotropy);
  const upperAlbedo = createUpperStageTexture(maxAnisotropy);
  const capsuleAlbedo = createCapsuleTexture(maxAnisotropy);
  const landingPadMap = createLandingPadTexture(maxAnisotropy);
  const terrainMap = createTerrainTexture(maxAnisotropy);
  const nebulaMap = createNebulaSkyTexture(maxAnisotropy);
  const earthMap = createEarthTexture(maxAnisotropy);
  const earthCloudsMap = createEarthCloudsTexture(maxAnisotropy);
  const particleSoftMap = createSoftParticleTexture();

  return {
    boosterAlbedo,
    upperAlbedo,
    capsuleAlbedo,
    landingPadMap,
    terrainMap,
    nebulaMap,
    earthMap,
    earthCloudsMap,
    particleSoftMap,
    dispose: () => {
      boosterAlbedo.dispose();
      upperAlbedo.dispose();
      capsuleAlbedo.dispose();
      landingPadMap.dispose();
      terrainMap.dispose();
      nebulaMap.dispose();
      earthMap.dispose();
      earthCloudsMap.dispose();
      particleSoftMap.dispose();
    },
  };
}

function createBoosterTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Ceramic titanium-white fuselage with subtle metallic gradient
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#D4D2CC');
  grad.addColorStop(0.25, '#E9E7E1');
  grad.addColorStop(0.5, '#DCDAD3');
  grad.addColorStop(0.75, '#EAE8E2');
  grad.addColorStop(1, '#D4D2CC');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 1024);

  // Horizontal structural ring seams
  ctx.strokeStyle = 'rgba(37, 46, 54, 0.36)';
  ctx.lineWidth = 2;
  for (let y = 64; y < 1024; y += 96) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Vertical panel seams
  ctx.strokeStyle = 'rgba(37, 46, 54, 0.22)';
  ctx.lineWidth = 1.5;
  for (let x = 64; x < 512; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1024);
    ctx.stroke();
  }

  // Dark graphite lower engine-soot & thermal band
  const sootGrad = ctx.createLinearGradient(0, 760, 0, 1024);
  sootGrad.addColorStop(0, 'rgba(17, 22, 28, 0)');
  sootGrad.addColorStop(0.55, 'rgba(17, 22, 28, 0.55)');
  sootGrad.addColorStop(1, 'rgba(10, 12, 16, 0.92)');
  ctx.fillStyle = sootGrad;
  ctx.fillRect(0, 760, 512, 264);

  // ORBITAL DESCENT livery band & markings
  ctx.fillStyle = '#11161C';
  ctx.fillRect(0, 180, 512, 54);
  ctx.fillStyle = '#C58F5C';
  ctx.fillRect(0, 234, 512, 8);

  // Vertical stencil on front/back faces
  ctx.save();
  ctx.translate(128, 520);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#1D242B';
  ctx.font = 'bold 31px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ORBITAL DESCENT', 0, 10);
  ctx.restore();

  ctx.save();
  ctx.translate(384, 520);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#1D242B';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('OD-01 BOOSTER', 0, 10);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createUpperStageTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#DCDAD3';
  ctx.fillRect(0, 0, 512, 512);

  // Dark upper intertank ring
  ctx.fillStyle = '#141A21';
  ctx.fillRect(0, 360, 512, 152);

  // Amber separation stripe
  ctx.fillStyle = '#C58F5C';
  ctx.fillRect(0, 348, 512, 10);

  // Panel lines
  ctx.strokeStyle = 'rgba(37, 46, 54, 0.3)';
  ctx.lineWidth = 2;
  for (let y = 64; y < 340; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  ctx.fillStyle = '#252E36';
  ctx.font = 'bold 23px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('OD-02 · ORBITAL STAGE', 256, 210);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createCapsuleTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#E9E7E1';
  ctx.fillRect(0, 0, 512, 512);

  // Thermal protection dark tiles on lower rim
  ctx.fillStyle = '#181E25';
  ctx.fillRect(0, 410, 512, 102);

  // Subtle tile grid
  ctx.strokeStyle = 'rgba(102, 113, 124, 0.25)';
  ctx.lineWidth = 1.5;
  for (let y = 80; y < 410; y += 44) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Amber mission accent stripe
  ctx.fillStyle = '#C58F5C';
  ctx.fillRect(0, 396, 512, 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createLandingPadTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;

  // Fast ImageData speckle pass instead of 6,500 individual fillRect calls
  const img = ctx.createImageData(768, 768);
  const data = img.data;
  let seed = 31337;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const jitter = (seed >>> 28) & 0x0f;
    data[i] = 28 + jitter;
    data[i + 1] = 35 + jitter;
    data[i + 2] = 43 + jitter;
    data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const s = 768 / 1024;
  ctx.save();
  ctx.scale(s, s);
  const cx = 512;
  const cy = 512;

  // Outer perimeter ring
  ctx.strokeStyle = '#9BA7B4';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(cx, cy, 456, 0, Math.PI * 2);
  ctx.stroke();

  // Amber caution ring
  ctx.strokeStyle = '#D99B5E';
  ctx.lineWidth = 12;
  ctx.setLineDash([44, 22]);
  ctx.beginPath();
  ctx.arc(cx, cy, 336, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Inner bullseye ring
  ctx.strokeStyle = '#E9E7E1';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(cx, cy, 152, 0, Math.PI * 2);
  ctx.stroke();

  // Crosshairs
  ctx.strokeStyle = 'rgba(233, 231, 225, 0.72)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx - 440, cy);
  ctx.lineTo(cx - 175, cy);
  ctx.moveTo(cx + 175, cy);
  ctx.lineTo(cx + 440, cy);
  ctx.moveTo(cx, cy - 440);
  ctx.lineTo(cx, cy - 175);
  ctx.moveTo(cx, cy + 175);
  ctx.lineTo(cx, cy + 440);
  ctx.stroke();

  // Center emblem OD
  ctx.fillStyle = '#D99B5E';
  ctx.font = 'bold 84px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OD', cx, cy + 4);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createTerrainTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Fast ImageData coastal basalt & sandy soil synthesis (replaces 420 radial gradients)
  const img = ctx.createImageData(512, 512);
  const data = img.data;
  let seed = 9173;
  for (let y = 0; y < 512; y++) {
    const wy = y * 0.036;
    for (let x = 0; x < 512; x++) {
      const wx = x * 0.036;
      const ridge =
        Math.sin(wx + Math.cos(wy * 0.8)) * 0.5 +
        Math.cos(wx * 2.1 - wy * 1.7) * 0.3 +
        Math.sin((wx + wy) * 3.4) * 0.2;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const grain = ((seed >>> 27) & 0x1f) - 16;
      const base = Math.max(20, Math.min(68, Math.round(34 + ridge * 10 + grain * 0.38)));
      const idx = (y * 512 + x) * 4;
      data[idx] = base;
      data[idx + 1] = base + 8;
      data[idx + 2] = base + 15;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle aerospace range survey grid lines for unmistakable altitude & ground-speed perception
  ctx.strokeStyle = 'rgba(130, 145, 135, 0.16)';
  ctx.lineWidth = 1.5;
  for (let p = 0; p < 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(42, 42);
  tex.needsUpdate = true;
  return tex;
}

function createNebulaSkyTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Deep cosmic slate-black base
  ctx.fillStyle = '#04060A';
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle diagonal galactic band
  const bandGrad = ctx.createLinearGradient(0, 120, 1024, 390);
  bandGrad.addColorStop(0, 'rgba(18, 32, 54, 0.0)');
  bandGrad.addColorStop(0.3, 'rgba(24, 42, 68, 0.35)');
  bandGrad.addColorStop(0.55, 'rgba(42, 34, 44, 0.32)');
  bandGrad.addColorStop(0.8, 'rgba(20, 38, 60, 0.28)');
  bandGrad.addColorStop(1, 'rgba(12, 20, 34, 0.0)');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(0, 0, 1024, 512);

  let seed = 5511;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Soft nebula clouds (deep steel blue + muted amber cosmic dust)
  for (let i = 0; i < 36; i++) {
    const x = rand() * 1024;
    const y = 90 + rand() * 330;
    const rad = 55 + rand() * 115;
    const isWarm = rand() < 0.28;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
    if (isWarm) {
      g.addColorStop(0, 'rgba(197, 143, 92, 0.11)');
      g.addColorStop(1, 'rgba(197, 143, 92, 0)');
    } else {
      g.addColorStop(0, 'rgba(68, 108, 156, 0.14)');
      g.addColorStop(1, 'rgba(68, 108, 156, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant unresolved star clusters (batched by 3 opacity buckets to avoid 700 string allocations)
  const starBuckets = ['rgba(233, 231, 225, 0.28)', 'rgba(233, 231, 225, 0.52)', 'rgba(233, 231, 225, 0.80)'];
  for (let b = 0; b < 3; b++) {
    ctx.fillStyle = starBuckets[b];
    for (let i = 0; i < 200; i++) {
      ctx.fillRect(rand() * 1024, rand() * 512, 1.3, 1.3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createEarthTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const oceanGrad = ctx.createLinearGradient(0, 0, 0, 512);
  oceanGrad.addColorStop(0, '#142C44');
  oceanGrad.addColorStop(0.5, '#0B2139');
  oceanGrad.addColorStop(1, '#142C44');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, 1024, 512);

  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let c = 0; c < 46; c++) {
    const cx = rand() * 1024;
    const cy = 65 + rand() * 382;
    const rx = 30 + rand() * 92;
    const ry = 18 + rand() * 54;

    const landGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(rx, ry));
    landGrad.addColorStop(0, '#4B6450');
    landGrad.addColorStop(0.55, '#314739');
    landGrad.addColorStop(0.85, '#1F363B');
    landGrad.addColorStop(1, 'rgba(11, 33, 57, 0)');

    ctx.fillStyle = landGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // City lights along continental belts
  ctx.fillStyle = 'rgba(235, 185, 120, 0.52)';
  for (let i = 0; i < 480; i++) {
    const lx = rand() * 1024;
    const ly = 85 + rand() * 342;
    ctx.fillRect(lx, ly, 1.6, 1.6);
  }

  // Polar ice caps
  const northCap = ctx.createLinearGradient(0, 0, 0, 56);
  northCap.addColorStop(0, '#D4DCE2');
  northCap.addColorStop(1, 'rgba(212, 220, 226, 0)');
  ctx.fillStyle = northCap;
  ctx.fillRect(0, 0, 1024, 56);

  const southCap = ctx.createLinearGradient(0, 456, 0, 512);
  southCap.addColorStop(0, 'rgba(212, 220, 226, 0)');
  southCap.addColorStop(1, '#D4DCE2');
  ctx.fillStyle = southCap;
  ctx.fillRect(0, 456, 1024, 56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createEarthCloudsTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 1024, 512);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 110; i++) {
    const x = rand() * 1024;
    const y = 30 + rand() * 452;
    const w = 44 + rand() * 124;
    const h = 10 + rand() * 28;
    const g = ctx.createRadialGradient(x, y, 2, x, y, w * 0.6);
    g.addColorStop(0, 'rgba(233, 231, 225, 0.38)');
    g.addColorStop(1, 'rgba(233, 231, 225, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(255, 240, 220, 0.65)');
  grad.addColorStop(0.7, 'rgba(200, 195, 190, 0.18)');
  grad.addColorStop(1, 'rgba(200, 195, 190, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
