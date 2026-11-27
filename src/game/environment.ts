import * as THREE from 'three';
import { ProceduralTextures } from './textures';
import { GraphicsQuality } from './types';

export interface SpaceEnvironment {
  groundGroup: THREE.Group;
  towerSwingArmTop: THREE.Group;
  towerSwingArmMid: THREE.Group;
  lzBeaconRing: THREE.Mesh;
  lzGuideBeam: THREE.Mesh;
  rzBeaconRing: THREE.Mesh;
  rzGuideBeam: THREE.Mesh;
  cloudGroup: THREE.Group;
  nebulaDome: THREE.Mesh;
  starPointsFar: THREE.Points;
  starPointsNear: THREE.Points;
  earthGroup: THREE.Group;
  earthCloudsMesh: THREE.Mesh;
  moonMesh: THREE.Mesh;
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  padWarmLight: THREE.PointLight;
  updateEnvironment: (
    time: number,
    dt: number,
    altitudeM: number,
    visualY: number,
    activeX: number,
    armRetract: number,
    showLzBeam: boolean,
    showRzBeam: boolean,
  ) => void;
  setQuality: (quality: GraphicsQuality) => void;
  dispose: () => void;
}

const _skyGround = new THREE.Color(0x0c131d);
const _skyHighAtmo = new THREE.Color(0x102035);
const _skySpace = new THREE.Color(0x030406);
const _tmpSky = new THREE.Color();

export function buildSpaceEnvironment(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): SpaceEnvironment {
  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  scene.background = _skyGround.clone();
  // Gentle horizon fog so terrain & landing pads stay visible from 12km approach!
  const fog = new THREE.FogExp2(0x0c131d, 0.00022);
  scene.fog = fog;

  // =========================================================================
  // LIGHTING RIG (Warm Key + Cool Sky/Ground Hemisphere + Rim)
  // =========================================================================
  const hemiLight = new THREE.HemisphereLight(0x6c89aa, 0x202a35, isSoftwareGl ? 1.25 : 0.92);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff1dc, isSoftwareGl ? 2.55 : 2.35);
  keyLight.position.set(160, 220, 140);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 20;
  keyLight.shadow.camera.far = 650;
  const shadowSpan = 65;
  keyLight.shadow.camera.left = -shadowSpan;
  keyLight.shadow.camera.right = shadowSpan;
  keyLight.shadow.camera.top = shadowSpan;
  keyLight.shadow.camera.bottom = -shadowSpan;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.03;
  scene.add(keyLight);
  scene.add(keyLight.target);

  const rimLight = new THREE.DirectionalLight(0x8bb0d4, isSoftwareGl ? 1.15 : 0.85);
  rimLight.position.set(-140, 90, -160);
  scene.add(rimLight);

  // =========================================================================
  // DEEP SPACE NEBULA DOME & DUAL PARALLAX STARFIELDS (Always Available)
  // =========================================================================
  const nebulaGeo = trackGeo(new THREE.SphereGeometry(26000, 24, 16));
  const nebulaMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.nebulaMap,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      fog: false,
    }),
  );
  const nebulaDome = new THREE.Mesh(nebulaGeo, nebulaMat);
  nebulaDome.frustumCulled = false;
  scene.add(nebulaDome);

  const buildStarLayer = (count: number, radius: number, size: number) => {
    const geo = trackGeo(new THREE.BufferGeometry());
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      pos[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = radius * Math.cos(phi);
      pos[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

      const temp = Math.random();
      if (temp < 0.22) col.setHex(0xc9d9ee);
      else if (temp < 0.38) col.setHex(0xefd7ba);
      else col.setHex(0xe9e7e1);
      const b = 0.5 + Math.random() * 0.5;
      cols[i * 3] = col.r * b;
      cols[i * 3 + 1] = col.g * b;
      cols[i * 3 + 2] = col.b * b;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));

    const mat = trackMat(
      new THREE.PointsMaterial({
        size,
        sizeAttenuation: true,
        vertexColors: true,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        fog: false,
      }),
    );
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    return { pts, geo, mat, count };
  };

  const farStars = buildStarLayer(2200, 21000, 30);
  const nearStars = buildStarLayer(750, 12500, 24);

  // =========================================================================
  // GROUND COMPLEX (Launchpad PAD-01, Booster LZ-01, Capsule RZ-01, Horizon)
  // =========================================================================
  const groundGroup = new THREE.Group();
  scene.add(groundGroup);

  // Textured coastal terrain extending cleanly to horizon
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(14000, 14000, 44, 44));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const distFromPads = Math.min(
      Math.hypot(vx, vz),
      Math.hypot(vx - 260, vz),
      Math.hypot(vx + 240, vz),
    );
    const blend = THREE.MathUtils.smoothstep(distFromPads, 85, 450);
    const ridge =
      (Math.sin(vx * 0.005) * Math.cos(vz * 0.0042) * 18 +
        Math.sin(vx * 0.013 + vz * 0.01) * 6) *
      blend;
    posAttr.setY(i, -0.35 + Math.max(-0.2, ridge));
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = trackMat(
    isSoftwareGl
      ? new THREE.MeshLambertMaterial({
          map: textures.terrainMap,
          color: 0xffffff,
        })
      : new THREE.MeshStandardMaterial({
          map: textures.terrainMap,
          color: 0xffffff,
          roughness: 0.86,
          metalness: 0.08,
        }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  groundGroup.add(terrainMesh);

  // Coastal ocean strip with subtle reflection
  const oceanGeo = trackGeo(new THREE.PlaneGeometry(14000, 6800));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = trackMat(
    isSoftwareGl
      ? new THREE.MeshLambertMaterial({
          color: 0x0e2033,
        })
      : new THREE.MeshStandardMaterial({
          color: 0x0b1a2a,
          roughness: 0.28,
          metalness: 0.65,
        }),
  );
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(0, -0.48, -4100);
  groundGroup.add(oceanMesh);

  // Horizon sky-ground separation glow band (subtle atmospheric twilight rim)
  const horizonGeo = trackGeo(new THREE.CylinderGeometry(6400, 6400, 260, 64, 1, true));
  const horizonMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x263f59,
      transparent: true,
      opacity: 0.22,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  const horizonBand = new THREE.Mesh(horizonGeo, horizonMat);
  horizonBand.position.y = 110;
  groundGroup.add(horizonBand);

  // Launchpad Deck PAD-01 at (0, 0, 0)
  const padDeckGeo = trackGeo(new THREE.CylinderGeometry(17, 19.5, 0.7, 32));
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x252d36,
      roughness: 0.82,
      metalness: 0.12,
    }),
  );
  const padDeck = new THREE.Mesh(padDeckGeo, concreteMat);
  padDeck.position.set(0, -0.35, 0);
  padDeck.receiveShadow = true;
  groundGroup.add(padDeck);

  const holdRingGeo = trackGeo(new THREE.RingGeometry(1.5, 3.6, 32));
  holdRingGeo.rotateX(-Math.PI / 2);
  const metalPadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x35404b,
      roughness: 0.44,
      metalness: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const holdRing = new THREE.Mesh(holdRingGeo, metalPadMat);
  holdRing.position.set(0, 0.02, 0);
  groundGroup.add(holdRing);

  const clampGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.9, 0.65));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const clamp = new THREE.Mesh(clampGeo, metalPadMat);
    clamp.position.set(Math.sin(a) * 1.6, 0.45, Math.cos(a) * 1.6);
    clamp.rotation.y = a;
    groundGroup.add(clamp);
  }

  // Launch Umbilical Tower (x = -5.6, z = 0)
  const towerGroup = new THREE.Group();
  towerGroup.position.set(-5.6, 0, 0);

  const towerSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x28323d,
      roughness: 0.48,
      metalness: 0.75,
    }),
  );
  const towerLegGeo = trackGeo(new THREE.BoxGeometry(0.42, 25, 0.42));
  [
    [-1.4, -1.4],
    [1.4, -1.4],
    [-1.4, 1.4],
    [1.4, 1.4],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(towerLegGeo, towerSteelMat);
    leg.position.set(lx, 12.5, lz);
    leg.castShadow = true;
    towerGroup.add(leg);
  });

  const braceGeo = trackGeo(new THREE.BoxGeometry(3.0, 0.25, 3.0));
  for (let y = 3; y <= 24; y += 3.5) {
    const brace = new THREE.Mesh(braceGeo, towerSteelMat);
    brace.position.y = y;
    towerGroup.add(brace);
  }

  const beaconMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xc58f5c }));
  const towerBeacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 12, 12)), beaconMat);
  towerBeacon.position.set(0, 26.2, 0);
  towerGroup.add(towerBeacon);

  const armMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b4652,
      roughness: 0.42,
      metalness: 0.75,
    }),
  );
  const armBarGeo = trackGeo(new THREE.BoxGeometry(4.4, 0.42, 0.55));

  const towerSwingArmTop = new THREE.Group();
  towerSwingArmTop.position.set(1.4, 19.6, 0);
  const topArmMesh = new THREE.Mesh(armBarGeo, armMat);
  topArmMesh.position.set(2.2, 0, 0);
  towerSwingArmTop.add(topArmMesh);
  towerGroup.add(towerSwingArmTop);

  const towerSwingArmMid = new THREE.Group();
  towerSwingArmMid.position.set(1.4, 13.8, 0);
  const midArmMesh = new THREE.Mesh(armBarGeo, armMat);
  midArmMesh.position.set(2.2, 0, 0);
  towerSwingArmMid.add(midArmMesh);
  towerGroup.add(towerSwingArmMid);

  groundGroup.add(towerGroup);

  const padWarmLight = new THREE.PointLight(0xd99b5e, 160, 95, 1.35);
  padWarmLight.position.set(12, 14, 14);
  groundGroup.add(padWarmLight);

  // Shared landing/pad zone floodlight dynamically positioned at active pad (PAD-01, LZ-01, or RZ-01)
  // to keep active scene PointLight count minimal across all PBR fragment shaders
  const zoneFloodLight = new THREE.PointLight(0x7ca2c4, 85, 190, 1.15);
  zoneFloodLight.position.set(-16, 18, -14);
  groundGroup.add(zoneFloodLight);

  const mastGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 10, 8));
  const lampMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe4c2 }));
  const lampGeo = trackGeo(new THREE.BoxGeometry(0.9, 0.4, 0.4));
  [
    [13, 13],
    [-13, 13],
    [13, -13],
    [-13, -13],
  ].forEach(([mx, mz]) => {
    const mast = new THREE.Mesh(mastGeo, towerSteelMat);
    mast.position.set(mx, 5, mz);
    groundGroup.add(mast);

    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(mx, 10.1, mz);
    lamp.lookAt(0, 6, 0);
    groundGroup.add(lamp);
  });

  // Helper to build perimeter boundary pylons + approach lights for landing zones
  const addLandingZoneFixtures = (
    parent: THREE.Group,
    padRadius: number,
    safetyRadius: number,
    accentHex: number,
  ) => {
    const pylonMat = trackMat(new THREE.MeshBasicMaterial({ color: accentHex }));
    const pylonGeo = trackGeo(new THREE.CylinderGeometry(0.35, 0.55, 2.6, 8));
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8;
      const pylon = new THREE.Mesh(pylonGeo, pylonMat);
      pylon.position.set(Math.cos(a) * (padRadius + 2.5), 1.3, Math.sin(a) * (padRadius + 2.5));
      parent.add(pylon);
    }

    // Outer safety boundary ring clearly visible from altitude
    const safeRingGeo = trackGeo(new THREE.RingGeometry(safetyRadius - 1.0, safetyRadius + 0.6, 48));
    safeRingGeo.rotateX(-Math.PI / 2);
    const safeRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      }),
    );
    const safeRing = new THREE.Mesh(safeRingGeo, safeRingMat);
    safeRing.position.y = 0.08;
    parent.add(safeRing);
  };

  // =========================================================================
  // BOOSTER LANDING ZONE LZ-01 at (260, 0, 0)
  // =========================================================================
  const lzGroup = new THREE.Group();
  lzGroup.position.set(260, 0, 0);

  const lzBaseGeo = trackGeo(new THREE.CylinderGeometry(32, 36, 0.7, 48));
  const lzBase = new THREE.Mesh(lzBaseGeo, concreteMat);
  lzBase.position.y = -0.35;
  lzBase.receiveShadow = true;
  lzGroup.add(lzBase);

  const lzSurfaceGeo = trackGeo(new THREE.CircleGeometry(30, 48));
  lzSurfaceGeo.rotateX(-Math.PI / 2);
  const lzSurfaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.landingPadMap,
      roughness: 0.72,
      metalness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const lzSurface = new THREE.Mesh(lzSurfaceGeo, lzSurfaceMat);
  lzSurface.position.y = 0.04;
  lzSurface.receiveShadow = true;
  lzGroup.add(lzSurface);

  const lzBeaconRingGeo = trackGeo(new THREE.RingGeometry(30.4, 32.0, 48));
  lzBeaconRingGeo.rotateX(-Math.PI / 2);
  const lzBeaconMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xd99b5e,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    }),
  );
  const lzBeaconRing = new THREE.Mesh(lzBeaconRingGeo, lzBeaconMat);
  lzBeaconRing.position.y = 0.06;
  lzGroup.add(lzBeaconRing);

  const lzGuideGeo = trackGeo(new THREE.CylinderGeometry(4.5, 28, 720, 24, 1, true));
  const lzGuideMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xc58f5c,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const lzGuideBeam = new THREE.Mesh(lzGuideGeo, lzGuideMat);
  lzGuideBeam.position.y = 360;
  lzGuideBeam.visible = false;
  lzGroup.add(lzGuideBeam);

  addLandingZoneFixtures(lzGroup, 30, 48, 0xd99b5e);
  groundGroup.add(lzGroup);

  // =========================================================================
  // CAPSULE RECOVERY ZONE RZ-01 at (-240, 0, 0)
  // =========================================================================
  const rzGroup = new THREE.Group();
  rzGroup.position.set(-240, 0, 0);

  const rzBaseGeo = trackGeo(new THREE.CylinderGeometry(36, 40, 0.7, 48));
  const rzBase = new THREE.Mesh(rzBaseGeo, concreteMat);
  rzBase.position.y = -0.35;
  rzBase.receiveShadow = true;
  rzGroup.add(rzBase);

  const rzSurfaceGeo = trackGeo(new THREE.CircleGeometry(34, 48));
  rzSurfaceGeo.rotateX(-Math.PI / 2);
  const rzSurface = new THREE.Mesh(rzSurfaceGeo, lzSurfaceMat);
  rzSurface.position.y = 0.04;
  rzSurface.receiveShadow = true;
  rzGroup.add(rzSurface);

  const rzBeaconRingGeo = trackGeo(new THREE.RingGeometry(34.4, 36.0, 48));
  rzBeaconRingGeo.rotateX(-Math.PI / 2);
  const rzBeaconMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x8fb39d,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    }),
  );
  const rzBeaconRing = new THREE.Mesh(rzBeaconRingGeo, rzBeaconMat);
  rzBeaconRing.position.y = 0.06;
  rzGroup.add(rzBeaconRing);

  const rzGuideGeo = trackGeo(new THREE.CylinderGeometry(5.5, 32, 760, 24, 1, true));
  const rzGuideMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x829187,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const rzGuideBeam = new THREE.Mesh(rzGuideGeo, rzGuideMat);
  rzGuideBeam.position.y = 380;
  rzGuideBeam.visible = false;
  rzGroup.add(rzGuideBeam);

  addLandingZoneFixtures(rzGroup, 34, 58, 0x8fb39d);
  groundGroup.add(rzGroup);

  // =========================================================================
  // ATMOSPHERIC CLOUDS
  // =========================================================================
  const cloudGroup = new THREE.Group();
  scene.add(cloudGroup);

  const cloudCount = isSoftwareGl ? 36 : 72;
  const cloudGeo = trackGeo(new THREE.PlaneGeometry(140, 72));
  const cloudMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.particleSoftMap,
      color: 0x354454,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
  cloudInst.frustumCulled = false;

  const cloudData: { x: number; y: number; z: number; sx: number; sy: number; speed: number }[] = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < cloudCount; i++) {
    const cx = (Math.random() - 0.5) * 4200;
    const cy = 650 + Math.random() * 1450;
    const cz = (Math.random() - 0.5) * 3200 - 200;
    const sx = 1.2 + Math.random() * 2.2;
    const sy = 0.7 + Math.random() * 1.1;
    cloudData.push({ x: cx, y: cy, z: cz, sx, sy, speed: 4 + Math.random() * 8 });
    dummy.position.set(cx, cy, cz);
    dummy.scale.set(sx, sy, 1);
    dummy.updateMatrix();
    cloudInst.setMatrixAt(i, dummy.matrix);
  }
  cloudInst.instanceMatrix.needsUpdate = true;
  cloudGroup.add(cloudInst);

  // =========================================================================
  // ORBITAL EARTH GLOBE, ATMOSPHERIC BLUE RIM SHADER & DISTANT MOON
  // =========================================================================
  const earthGroup = new THREE.Group();
  earthGroup.visible = false;
  scene.add(earthGroup);

  const earthRadius = 4200;
  const earthSegW = isSoftwareGl ? 40 : 64;
  const earthSegH = isSoftwareGl ? 28 : 48;
  const earthGeo = trackGeo(new THREE.SphereGeometry(earthRadius, earthSegW, earthSegH));
  const earthMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.earthMap,
      roughness: 0.68,
      metalness: 0.08,
      fog: false,
    }),
  );
  const earthMesh = new THREE.Mesh(earthGeo, earthMat);
  earthGroup.add(earthMesh);

  const earthCloudsGeo = trackGeo(new THREE.SphereGeometry(earthRadius + 18, earthSegW, earthSegH));
  const earthCloudsMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.earthCloudsMap,
      transparent: true,
      opacity: 0.78,
      roughness: 0.88,
      depthWrite: false,
      fog: false,
    }),
  );
  const earthCloudsMesh = new THREE.Mesh(earthCloudsGeo, earthCloudsMat);
  earthGroup.add(earthCloudsMesh);

  const atmoGeo = trackGeo(new THREE.SphereGeometry(earthRadius + 145, earthSegW, earthSegH));
  const atmoMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.55, 0.55, 0.6).normalize() },
      },
      vertexShader: `
        varying vec3 vNormalWorld;
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormalWorld = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vNormalWorld;
        varying vec3 vWorldPos;
        uniform vec3 uSunDir;
        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float rim = pow(clamp(1.0 + dot(viewDir, vNormalWorld), 0.0, 1.0), 3.2);
          float daySide = smoothstep(-0.25, 0.45, dot(vNormalWorld, uSunDir));
          vec3 atmosColor = mix(vec3(0.08, 0.18, 0.36), vec3(0.36, 0.66, 0.98), daySide);
          gl_FragColor = vec4(atmosColor, rim * (0.4 + daySide * 0.6));
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
  earthGroup.add(atmoMesh);

  const moonGeo = trackGeo(new THREE.SphereGeometry(240, 32, 24));
  const moonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb2b6bc,
      roughness: 0.92,
      metalness: 0.02,
      fog: false,
    }),
  );
  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  moonMesh.position.set(2800, 1400, -7600);
  moonMesh.visible = false;
  scene.add(moonMesh);

  // =========================================================================
  // PER-FRAME ENVIRONMENT UPDATE
  // =========================================================================
  const updateEnvironment = (
    time: number,
    dt: number,
    altitudeM: number,
    visualY: number,
    activeX: number,
    armRetract: number,
    showLzBeam: boolean,
    showRzBeam: boolean,
  ) => {
    const retractRad = THREE.MathUtils.clamp(armRetract, 0, 1) * 1.15;
    towerSwingArmTop.rotation.y = retractRad;
    towerSwingArmMid.rotation.y = retractRad * 0.9;

    lzGuideBeam.visible = showLzBeam;
    lzGuideMat.opacity = showLzBeam ? 0.08 + Math.sin(time * 2.5) * 0.02 : 0;
    rzGuideBeam.visible = showRzBeam;
    rzGuideMat.opacity = showRzBeam ? 0.08 + Math.sin(time * 2.5) * 0.02 : 0;

    // Sky color & gentle horizon fog transition
    const atmoT = THREE.MathUtils.smoothstep(altitudeM, 2000, 20000);
    const spaceT = THREE.MathUtils.smoothstep(altitudeM, 18000, 62000);
    _tmpSky.copy(_skyGround).lerp(_skyHighAtmo, atmoT).lerp(_skySpace, spaceT);
    (scene.background as THREE.Color).copy(_tmpSky);
    fog.color.copy(_tmpSky);
    fog.density = THREE.MathUtils.lerp(0.00022, 0.0, spaceT);

    // Nebula sky dome + dual parallax starfields (always centered around camera/craft)
    nebulaDome.position.set(activeX, visualY, 0);
    nebulaDome.rotation.y = time * 0.002 + activeX * 0.00005;
    nebulaMat.opacity = THREE.MathUtils.lerp(0.28, 0.95, spaceT);

    farStars.mat.opacity = THREE.MathUtils.lerp(0.55, 0.98, spaceT);
    farStars.pts.position.set(activeX * 0.98, visualY * 0.98, 0);
    farStars.pts.rotation.y = time * 0.0015;

    nearStars.mat.opacity = THREE.MathUtils.lerp(0.25, 0.85, spaceT);
    nearStars.pts.position.set(activeX * 0.9, visualY * 0.9, 0);
    nearStars.pts.rotation.y = time * 0.003;

    // Clouds drift gently & fade cleanly above 14km (skip matrix rebuild while paused)
    const cloudVisible = altitudeM < 18500;
    cloudGroup.visible = cloudVisible;
    if (cloudVisible) {
      cloudMat.opacity = 0.26 * (1 - THREE.MathUtils.smoothstep(altitudeM, 9000, 17500));
      if (dt > 0) {
        const activeClouds = cloudInst.count;
        for (let i = 0; i < activeClouds; i++) {
          const c = cloudData[i];
          c.x += c.speed * dt;
          if (c.x > 2200) c.x = -2200;
          dummy.position.set(c.x, c.y, c.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(c.sx, c.sy, 1);
          dummy.updateMatrix();
          cloudInst.setMatrixAt(i, dummy.matrix);
        }
        cloudInst.instanceMatrix.needsUpdate = true;
      }
    }

    // Ground complex stays visible whenever below 32km (never vanishes during landing approach!)
    groundGroup.visible = altitudeM < 32000;
    horizonMat.opacity = 0.22 * (1 - THREE.MathUtils.smoothstep(altitudeM, 14000, 28000));

    if (showLzBeam) {
      zoneFloodLight.position.set(260, 48, 24);
      zoneFloodLight.color.setHex(0xffe7c8);
      zoneFloodLight.intensity = 280;
    } else if (showRzBeam) {
      zoneFloodLight.position.set(-240, 48, 24);
      zoneFloodLight.color.setHex(0xffe7c8);
      zoneFloodLight.intensity = 280;
    } else {
      zoneFloodLight.position.set(-16, 18, -14);
      zoneFloodLight.color.setHex(0x7ca2c4);
      zoneFloodLight.intensity = 85;
    }

    // Smooth Earth globe entrance/exit without popping!
    const showOrbitEarth = altitudeM > 11000;
    earthGroup.visible = showOrbitEarth;
    moonMesh.visible = altitudeM > 22000;
    if (showOrbitEarth) {
      const orbitAltFactor = THREE.MathUtils.smoothstep(altitudeM, 11000, 175000);
      // Lower smoothly below horizon as altitude drops toward 11km so transition to ground plane is seamless
      const extraApproachDrop = (1 - THREE.MathUtils.smoothstep(altitudeM, 11000, 28000)) * 750;
      const dropBelow = THREE.MathUtils.lerp(earthRadius + 95, earthRadius + 390, orbitAltFactor) + extraApproachDrop;
      earthGroup.position.set(activeX * 0.35, visualY - dropBelow, -350);
      earthMesh.rotation.y = time * 0.006 + activeX * 0.0001;
      earthCloudsMesh.rotation.y = time * 0.0085 + activeX * 0.0001;

      moonMesh.position.set(activeX + 2600, visualY + 1200, -7200);
    }

    keyLight.position.set(activeX + 160, visualY + 220, 140);
    keyLight.target.position.set(activeX, visualY, 0);
    keyLight.target.updateMatrixWorld();
  };

  const setQuality = (quality: GraphicsQuality) => {
    const starScale = quality === 'performance' ? 0.55 : quality === 'balanced' ? 0.8 : 1.0;
    farStars.geo.setDrawRange(0, Math.floor(farStars.count * starScale));
    nearStars.geo.setDrawRange(0, Math.floor(nearStars.count * starScale));
    cloudInst.count =
      quality === 'performance'
        ? Math.min(cloudCount, 18)
        : quality === 'balanced'
          ? Math.min(cloudCount, 36)
          : cloudCount;
  };

  return {
    groundGroup,
    towerSwingArmTop,
    towerSwingArmMid,
    lzBeaconRing,
    lzGuideBeam,
    rzBeaconRing,
    rzGuideBeam,
    cloudGroup,
    nebulaDome,
    starPointsFar: farStars.pts,
    starPointsNear: nearStars.pts,
    earthGroup,
    earthCloudsMesh,
    moonMesh,
    keyLight,
    hemiLight,
    padWarmLight,
    updateEnvironment,
    setQuality,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
