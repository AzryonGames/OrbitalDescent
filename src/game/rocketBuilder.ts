import * as THREE from 'three';
import { ProceduralTextures } from './textures';

export interface RocketAssemblies {
  boosterGroup: THREE.Group;
  upperStageGroup: THREE.Group;
  capsuleGroup: THREE.Group;
  landingLegPivots: THREE.Group[];
  gridFinPivots: THREE.Group[];
  boosterFlameGroup: THREE.Group;
  boosterEngineLight: THREE.PointLight;
  boosterNozzleThroats: THREE.Mesh[];
  upperFlameGroup: THREE.Group;
  upperEngineLight: THREE.PointLight;
  upperNozzleThroat: THREE.Mesh;
  heatshieldMesh: THREE.Mesh;
  plasmaSheathMesh: THREE.Mesh;
  parachuteGroup: THREE.Group;
  setLegsDeployed: (deployFactor: number) => void;
  setGridFinSteer: (steer: number, deployedFactor: number) => void;
  setBoosterThrust: (throttle: number, time: number) => void;
  setUpperThrust: (throttle: number, time: number) => void;
  setRcsSteer: (steer: number, active: boolean, time: number) => void;
  setReentryHeat: (intensity: number, time: number) => void;
  setParachuteOpen: (openFactor: number, time: number) => void;
  dispose: () => void;
}

export function buildOrbitalDescentRocket(textures: ProceduralTextures, isSoftwareGl: boolean): RocketAssemblies {
  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const hullCeramicMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.boosterAlbedo,
      color: 0xffffff,
      roughness: 0.4,
      metalness: 0.16,
    }),
  );

  const carbonGraphiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x12171d,
      roughness: 0.68,
      metalness: 0.24,
    }),
  );

  const brushedTitaniumMat = trackMat(
    isSoftwareGl
      ? new THREE.MeshStandardMaterial({
          color: 0x9aa3ad,
          roughness: 0.22,
          metalness: 0.92,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x9aa3ad,
          roughness: 0.22,
          metalness: 0.92,
          clearcoat: 0.2,
        }),
  );

  const gunmetalHardwareMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a333c,
      roughness: 0.36,
      metalness: 0.85,
    }),
  );

  const amberAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc58f5c,
      roughness: 0.34,
      metalness: 0.55,
    }),
  );

  const navStrobeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf4c48a,
    }),
  );

  const viewportGlassMat = trackMat(
    isSoftwareGl
      ? new THREE.MeshStandardMaterial({
          color: 0x0b1520,
          roughness: 0.12,
          metalness: 0.35,
          opacity: 0.85,
          transparent: true,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x0b1520,
          roughness: 0.08,
          metalness: 0.15,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          opacity: 0.95,
          transparent: true,
        }),
  );

  // =========================================================================
  // 1. FIRST-STAGE BOOSTER (y = 0 at ground plane, top at y = 14.0)
  // =========================================================================
  const boosterGroup = new THREE.Group();
  boosterGroup.name = 'FirstStageBooster';

  const boosterTankGeo = trackGeo(new THREE.CylinderGeometry(1.04, 1.06, 10.9, 32, 1));
  const boosterTank = new THREE.Mesh(boosterTankGeo, hullCeramicMat);
  boosterTank.position.y = 6.8;
  boosterTank.castShadow = true;
  boosterTank.receiveShadow = true;
  boosterGroup.add(boosterTank);

  // Longitudinal propellant raceway spine
  const racewayGeo = trackGeo(new THREE.BoxGeometry(0.16, 10.4, 0.14));
  const raceway = new THREE.Mesh(racewayGeo, gunmetalHardwareMat);
  raceway.position.set(0, 6.8, 1.04);
  raceway.castShadow = true;
  boosterGroup.add(raceway);

  // Interstage collar (y = 12.25 to 14.05)
  const interstageGeo = trackGeo(new THREE.CylinderGeometry(1.05, 1.05, 1.8, 32, 1));
  const interstage = new THREE.Mesh(interstageGeo, carbonGraphiteMat);
  interstage.position.y = 13.15;
  interstage.castShadow = true;
  interstage.receiveShadow = true;
  boosterGroup.add(interstage);

  // Interstage separation flange ring + nav beacons
  const flangeGeo = trackGeo(new THREE.TorusGeometry(1.05, 0.055, 12, 32));
  const flange = new THREE.Mesh(flangeGeo, brushedTitaniumMat);
  flange.rotation.x = Math.PI / 2;
  flange.position.y = 14.03;
  boosterGroup.add(flange);

  const strobeGeo = trackGeo(new THREE.SphereGeometry(0.06, 8, 8));
  [-1.08, 1.08].forEach((sx) => {
    const strobe = new THREE.Mesh(strobeGeo, navStrobeMat);
    strobe.position.set(sx, 12.3, 0);
    boosterGroup.add(strobe);
  });

  // Aft octaweb thrust structure
  const skirtGeo = trackGeo(new THREE.CylinderGeometry(1.06, 1.16, 0.72, 24));
  const skirt = new THREE.Mesh(skirtGeo, carbonGraphiteMat);
  skirt.position.y = 1.0;
  skirt.castShadow = true;
  boosterGroup.add(skirt);

  // 5 Engine Nozzles (1 center + 4 outer ring)
  const nozzlePoints = [
    new THREE.Vector2(0.08, 0.45),
    new THREE.Vector2(0.12, 0.34),
    new THREE.Vector2(0.22, 0.16),
    new THREE.Vector2(0.27, 0.0),
  ];
  const boosterBellGeo = trackGeo(new THREE.LatheGeometry(nozzlePoints, 20));
  const throatGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a1410,
      emissive: 0xff8a30,
      emissiveIntensity: 0,
      roughness: 0.4,
      metalness: 0.5,
      side: THREE.DoubleSide,
    }),
  );

  const boosterNozzleThroats: THREE.Mesh[] = [];
  const nozzleOffsets: [number, number][] = [
    [0, 0],
    [0.54, 0],
    [-0.54, 0],
    [0, 0.54],
    [0, -0.54],
  ];

  const throatConeGeo = trackGeo(new THREE.ConeGeometry(0.22, 0.36, 16, 1, true));
  nozzleOffsets.forEach(([nx, nz]) => {
    const bell = new THREE.Mesh(boosterBellGeo, brushedTitaniumMat);
    bell.position.set(nx, 0.25, nz);
    bell.castShadow = true;
    boosterGroup.add(bell);

    const throat = new THREE.Mesh(throatConeGeo, throatGlowMat);
    throat.position.set(nx, 0.42, nz);
    boosterGroup.add(throat);
    boosterNozzleThroats.push(throat);
  });

  // 4 Articulated Landing Legs
  const landingLegPivots: THREE.Group[] = [];
  const legOuterGeo = trackGeo(new THREE.BoxGeometry(0.24, 3.1, 0.16));
  const legPadGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.12, 0.4));
  const legStrutGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 8));

  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const mount = new THREE.Group();
    mount.rotation.y = angle;
    mount.position.set(Math.sin(angle) * 1.1, 0.85, Math.cos(angle) * 1.1);

    const pivot = new THREE.Group();
    mount.add(pivot);

    const legBlade = new THREE.Mesh(legOuterGeo, carbonGraphiteMat);
    legBlade.position.set(0, 1.55, 0);
    legBlade.castShadow = true;
    pivot.add(legBlade);

    const footPad = new THREE.Mesh(legPadGeo, brushedTitaniumMat);
    footPad.position.set(0, 3.1, 0.06);
    pivot.add(footPad);

    const piston = new THREE.Mesh(legStrutGeo, brushedTitaniumMat);
    piston.position.set(0, 1.35, -0.1);
    pivot.add(piston);

    boosterGroup.add(mount);
    landingLegPivots.push(pivot);
  }

  // 4 Grid Fins mounted on interstage
  const gridFinPivots: THREE.Group[] = [];
  const finFrameGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.85, 0.07));
  const finRimGeo = trackGeo(new THREE.BoxGeometry(0.66, 0.08, 0.1));

  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const finMount = new THREE.Group();
    finMount.position.set(Math.sin(angle) * 1.07, 12.85, Math.cos(angle) * 1.07);
    finMount.rotation.y = angle;

    const finPivot = new THREE.Group();
    const finMesh = new THREE.Mesh(finFrameGeo, brushedTitaniumMat);
    finMesh.position.set(0, 0.42, 0.06);
    finMesh.castShadow = true;
    finPivot.add(finMesh);

    const finCap = new THREE.Mesh(finRimGeo, amberAccentMat);
    finCap.position.set(0, 0.84, 0.06);
    finPivot.add(finCap);

    finMount.add(finPivot);
    boosterGroup.add(finMount);
    gridFinPivots.push(finPivot);
  }

  // Booster RCS Cold-Gas Plumes (left/right side jets at interstage)
  const rcsJetMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xd9e6f2,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const rcsJetGeo = trackGeo(new THREE.ConeGeometry(0.18, 1.6, 10));
  const boosterRcsLeft = new THREE.Mesh(rcsJetGeo, rcsJetMat);
  boosterRcsLeft.rotation.z = -Math.PI / 2;
  boosterRcsLeft.position.set(-1.85, 13.4, 0);
  boosterRcsLeft.visible = false;
  boosterGroup.add(boosterRcsLeft);

  const boosterRcsRight = new THREE.Mesh(rcsJetGeo, rcsJetMat);
  boosterRcsRight.rotation.z = Math.PI / 2;
  boosterRcsRight.position.set(1.85, 13.4, 0);
  boosterRcsRight.visible = false;
  boosterGroup.add(boosterRcsRight);

  // Booster Exhaust Plume Group with Mach Shock Diamonds
  const boosterFlameGroup = new THREE.Group();
  boosterFlameGroup.position.set(0, 0.22, 0);
  boosterFlameGroup.visible = false;

  const coreFlameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe4bd,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const outerFlameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe68432,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const diamondMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfff5e4,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const coreConeGeo = trackGeo(new THREE.ConeGeometry(0.55, 5.4, 16));
  coreConeGeo.translate(0, -2.7, 0);
  boosterFlameGroup.add(new THREE.Mesh(coreConeGeo, coreFlameMat));

  const outerConeGeo = trackGeo(new THREE.ConeGeometry(0.98, 8.8, 18, 1, true));
  outerConeGeo.translate(0, -4.4, 0);
  boosterFlameGroup.add(new THREE.Mesh(outerConeGeo, outerFlameMat));

  const diamondGeo = trackGeo(new THREE.OctahedronGeometry(0.28, 0));
  diamondGeo.scale(0.85, 1.9, 0.85);
  [-1.2, -2.6, -4.0].forEach((dy, idx) => {
    const diamond = new THREE.Mesh(diamondGeo, diamondMat);
    diamond.position.y = dy;
    diamond.scale.setScalar(1 - idx * 0.18);
    boosterFlameGroup.add(diamond);
  });

  const boosterEngineLight = new THREE.PointLight(0xff9b42, 0, 62, 1.5);
  boosterEngineLight.position.set(0, -1.8, 0);
  boosterFlameGroup.add(boosterEngineLight);
  boosterGroup.add(boosterFlameGroup);

  // =========================================================================
  // 2. SECOND-STAGE ROCKET (Local origin at interstage y = 0, total height ~5.2)
  // =========================================================================
  const upperStageGroup = new THREE.Group();
  upperStageGroup.name = 'UpperStage';

  const upperTankMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.upperAlbedo,
      color: 0xffffff,
      roughness: 0.38,
      metalness: 0.18,
    }),
  );

  const vacPoints = [
    new THREE.Vector2(0.14, 0.4),
    new THREE.Vector2(0.24, 0.15),
    new THREE.Vector2(0.52, -0.45),
    new THREE.Vector2(0.68, -1.05),
  ];
  const vacBellGeo = trackGeo(new THREE.LatheGeometry(vacPoints, 28));
  const vacBell = new THREE.Mesh(vacBellGeo, brushedTitaniumMat);
  vacBell.castShadow = true;
  upperStageGroup.add(vacBell);

  const vacThroatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1512,
      emissive: 0xff7b28,
      emissiveIntensity: 0,
      roughness: 0.45,
      side: THREE.DoubleSide,
    }),
  );
  const vacThroatGeo = trackGeo(new THREE.ConeGeometry(0.58, 1.0, 22, 1, true));
  const upperNozzleThroat = new THREE.Mesh(vacThroatGeo, vacThroatMat);
  upperNozzleThroat.position.y = -0.5;
  upperStageGroup.add(upperNozzleThroat);

  const upperTankGeo = trackGeo(new THREE.CylinderGeometry(1.01, 1.03, 4.1, 32));
  const upperTank = new THREE.Mesh(upperTankGeo, upperTankMat);
  upperTank.position.y = 2.45;
  upperTank.castShadow = true;
  upperTank.receiveShadow = true;
  upperStageGroup.add(upperTank);

  const adapterGeo = trackGeo(new THREE.CylinderGeometry(0.96, 1.01, 0.38, 32));
  const adapter = new THREE.Mesh(adapterGeo, gunmetalHardwareMat);
  adapter.position.y = 4.68;
  upperStageGroup.add(adapter);

  const upperFlameGroup = new THREE.Group();
  upperFlameGroup.position.set(0, -1.02, 0);
  upperFlameGroup.visible = false;

  const vacCoreGeo = trackGeo(new THREE.ConeGeometry(0.62, 4.6, 18));
  vacCoreGeo.translate(0, -2.3, 0);
  const vacCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe6c7,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  upperFlameGroup.add(new THREE.Mesh(vacCoreGeo, vacCoreMat));

  const vacOuterGeo = trackGeo(new THREE.ConeGeometry(1.38, 7.4, 22, 1, true));
  vacOuterGeo.translate(0, -3.7, 0);
  const vacOuterMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xc58f5c,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  upperFlameGroup.add(new THREE.Mesh(vacOuterGeo, vacOuterMat));

  // Share boosterEngineLight cleanly when upper stage burns to reduce active scene PointLights
  const upperEngineLight = boosterEngineLight;
  upperStageGroup.add(upperFlameGroup);

  // =========================================================================
  // 3. CREW CAPSULE (Local origin at heatshield bottom y = 0, height ~4.0)
  // =========================================================================
  const capsuleGroup = new THREE.Group();
  capsuleGroup.name = 'CrewCapsule';

  const capsuleHullMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.capsuleAlbedo,
      color: 0xffffff,
      roughness: 0.36,
      metalness: 0.16,
    }),
  );

  const shieldPoints = [
    new THREE.Vector2(0.0, -0.14),
    new THREE.Vector2(0.45, -0.1),
    new THREE.Vector2(0.84, 0.04),
    new THREE.Vector2(1.01, 0.22),
  ];
  const shieldGeo = trackGeo(new THREE.LatheGeometry(shieldPoints, 32));
  const heatshieldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16191e,
      emissive: 0xff5e14,
      emissiveIntensity: 0,
      roughness: 0.82,
      metalness: 0.12,
    }),
  );
  const heatshieldMesh = new THREE.Mesh(shieldGeo, heatshieldMat);
  heatshieldMesh.castShadow = true;
  capsuleGroup.add(heatshieldMesh);

  const cabinPoints = [
    new THREE.Vector2(1.01, 0.22),
    new THREE.Vector2(0.99, 0.85),
    new THREE.Vector2(0.84, 1.85),
    new THREE.Vector2(0.62, 2.8),
    new THREE.Vector2(0.46, 3.35),
  ];
  const cabinGeo = trackGeo(new THREE.LatheGeometry(cabinPoints, 32));
  const cabinMesh = new THREE.Mesh(cabinGeo, capsuleHullMat);
  cabinMesh.castShadow = true;
  cabinMesh.receiveShadow = true;
  capsuleGroup.add(cabinMesh);

  const noseCollarGeo = trackGeo(new THREE.CylinderGeometry(0.38, 0.46, 0.34, 24));
  const noseCollar = new THREE.Mesh(noseCollarGeo, brushedTitaniumMat);
  noseCollar.position.y = 3.52;
  capsuleGroup.add(noseCollar);

  const noseTipGeo = trackGeo(new THREE.SphereGeometry(0.38, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2));
  const noseTip = new THREE.Mesh(noseTipGeo, gunmetalHardwareMat);
  noseTip.position.y = 3.68;
  capsuleGroup.add(noseTip);

  const noseBeacon = new THREE.Mesh(strobeGeo, navStrobeMat);
  noseBeacon.position.y = 4.06;
  capsuleGroup.add(noseBeacon);

  const windowGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.24, 0.08));
  [-0.36, 0, 0.36].forEach((_wx, idx) => {
    const win = new THREE.Mesh(windowGeo, viewportGlassMat);
    const angle = (idx - 1) * 0.45;
    win.position.set(Math.sin(angle) * 0.78, 2.08, Math.cos(angle) * 0.78);
    win.rotation.y = angle;
    win.rotation.x = -0.22;
    capsuleGroup.add(win);
  });

  const rcsPodGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.22, 0.16));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const pod = new THREE.Mesh(rcsPodGeo, gunmetalHardwareMat);
    pod.position.set(Math.sin(a) * 0.92, 0.95, Math.cos(a) * 0.92);
    pod.rotation.y = a;
    capsuleGroup.add(pod);
  }

  // Capsule RCS Steer Jets
  const capsuleRcsLeft = new THREE.Mesh(rcsJetGeo, rcsJetMat);
  capsuleRcsLeft.rotation.z = -Math.PI / 2;
  capsuleRcsLeft.position.set(-1.55, 1.35, 0);
  capsuleRcsLeft.visible = false;
  capsuleGroup.add(capsuleRcsLeft);

  const capsuleRcsRight = new THREE.Mesh(rcsJetGeo, rcsJetMat);
  capsuleRcsRight.rotation.z = Math.PI / 2;
  capsuleRcsRight.position.set(1.55, 1.35, 0);
  capsuleRcsRight.visible = false;
  capsuleGroup.add(capsuleRcsRight);

  // Re-entry Plasma Sheath Shader
  const plasmaGeo = trackGeo(new THREE.SphereGeometry(1.42, 32, 24, 0, Math.PI * 2, Math.PI * 0.36, Math.PI * 0.64));
  const plasmaMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        uniform float uTime;
        uniform float uIntensity;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float ripple = sin(pos.y * 8.0 - uTime * 22.0) * 0.04 * uIntensity;
          pos.xz *= 1.0 + ripple;
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          vViewPos = mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        uniform float uTime;
        uniform float uIntensity;
        void main() {
          vec3 viewDir = normalize(-vViewPos);
          float fresnel = pow(1.0 - abs(dot(viewDir, vNormal)), 1.6);
          float streak = 0.65 + 0.35 * sin(vUv.x * 28.0 + uTime * 16.0) * sin(vUv.y * 18.0 - uTime * 26.0);
          vec3 hotCore = vec3(1.0, 0.85, 0.55);
          vec3 plasmaOrange = vec3(0.95, 0.36, 0.08);
          vec3 col = mix(plasmaOrange, hotCore, clamp(fresnel * 0.9 + 0.25, 0.0, 1.0));
          float alpha = uIntensity * (0.28 + fresnel * 0.72) * streak * smoothstep(0.0, 0.35, vUv.y);
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const plasmaSheathMesh = new THREE.Mesh(plasmaGeo, plasmaMat);
  plasmaSheathMesh.position.y = 0.35;
  plasmaSheathMesh.visible = false;
  capsuleGroup.add(plasmaSheathMesh);

  // =========================================================================
  // 4. 3-CANOPY MAIN PARACHUTE SYSTEM
  // =========================================================================
  const parachuteGroup = new THREE.Group();
  parachuteGroup.position.set(0, 3.7, 0);
  parachuteGroup.visible = false;
  parachuteGroup.scale.setScalar(0.01);

  const canopyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9d4ca,
      roughness: 0.75,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
  );
  const canopyStripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc58f5c,
      roughness: 0.75,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
  );
  const cordMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x9aa4ae,
      transparent: true,
      opacity: 0.78,
    }),
  );

  const canopyDomeGeo = trackGeo(new THREE.SphereGeometry(2.35, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.48));
  const canopyBandGeo = trackGeo(new THREE.SphereGeometry(2.37, 20, 6, 0, Math.PI * 2, Math.PI * 0.28, Math.PI * 0.14));

  for (let c = 0; c < 3; c++) {
    const a = (c * Math.PI * 2) / 3;
    const chX = Math.sin(a) * 2.4;
    const chZ = Math.cos(a) * 2.4;
    const chY = 8.4;

    const canopyCluster = new THREE.Group();
    canopyCluster.position.set(chX, chY, chZ);
    canopyCluster.rotation.z = -Math.sin(a) * 0.24;
    canopyCluster.rotation.x = Math.cos(a) * 0.24;

    const dome = new THREE.Mesh(canopyDomeGeo, canopyMat);
    dome.castShadow = true;
    canopyCluster.add(dome);

    const band = new THREE.Mesh(canopyBandGeo, canopyStripeMat);
    canopyCluster.add(band);

    parachuteGroup.add(canopyCluster);

    const linePts: number[] = [];
    for (let r = 0; r < 4; r++) {
      const ra = (r * Math.PI) / 2;
      const rimX = chX + Math.sin(ra) * 2.15;
      const rimZ = chZ + Math.cos(ra) * 2.15;
      linePts.push(0, 0, 0, rimX, chY + 0.15, rimZ);
    }
    const lineGeo = trackGeo(new THREE.BufferGeometry());
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
    parachuteGroup.add(new THREE.LineSegments(lineGeo, cordMat));
  }

  capsuleGroup.add(parachuteGroup);

  // =========================================================================
  // ANIMATION HELPERS
  // =========================================================================
  const setLegsDeployed = (deployFactor: number) => {
    const t = THREE.MathUtils.clamp(deployFactor, 0, 1);
    const angle = THREE.MathUtils.lerp(0, (118 * Math.PI) / 180, t);
    for (const pivot of landingLegPivots) {
      pivot.rotation.x = angle;
    }
  };

  const setGridFinSteer = (steer: number, deployedFactor: number) => {
    const d = THREE.MathUtils.clamp(deployedFactor, 0, 1);
    const foldAngle = THREE.MathUtils.lerp(0, Math.PI * 0.48, d);
    gridFinPivots.forEach((pivot, idx) => {
      pivot.rotation.x = foldAngle;
      const sign = idx % 2 === 0 ? 1 : -1;
      pivot.rotation.z = steer * 0.35 * sign * d;
    });
  };

  const setBoosterThrust = (throttle: number, time: number) => {
    const active = throttle > 0.02;
    boosterFlameGroup.visible = active;
    throatGlowMat.emissiveIntensity = active ? 1.2 + throttle * 2.2 : 0;
    if (active) {
      if (boosterEngineLight.parent !== boosterFlameGroup) {
        boosterFlameGroup.add(boosterEngineLight);
        boosterEngineLight.position.set(0, -1.8, 0);
      }
      const flicker = 0.92 + Math.sin(time * 48) * 0.08 + Math.cos(time * 73) * 0.05;
      const lenScale = (0.35 + throttle * 0.95) * flicker;
      const radScale = 0.72 + throttle * 0.42;
      boosterFlameGroup.scale.set(radScale, lenScale, radScale);
      boosterEngineLight.intensity = 18 + throttle * 54 * flicker;
    } else if (boosterEngineLight.parent === boosterFlameGroup) {
      boosterEngineLight.intensity = 0;
    }
  };

  const setUpperThrust = (throttle: number, time: number) => {
    const active = throttle > 0.02;
    upperFlameGroup.visible = active;
    vacThroatMat.emissiveIntensity = active ? 1.4 + throttle * 2.4 : 0;
    if (active) {
      if (upperEngineLight.parent !== upperFlameGroup) {
        upperFlameGroup.add(upperEngineLight);
        upperEngineLight.position.set(0, -1.5, 0);
      }
      const pulse = 0.95 + Math.sin(time * 36) * 0.05;
      upperFlameGroup.scale.set(0.85 + throttle * 0.35, (0.4 + throttle * 0.9) * pulse, 0.85 + throttle * 0.35);
      upperEngineLight.intensity = 14 + throttle * 32;
    } else if (upperEngineLight.parent === upperFlameGroup) {
      upperEngineLight.intensity = 0;
    }
  };

  const setRcsSteer = (steer: number, active: boolean, time: number) => {
    const pulse = 0.8 + Math.sin(time * 38) * 0.2;
    const leftOn = active && steer > 0.18;
    const rightOn = active && steer < -0.18;
    boosterRcsLeft.visible = leftOn;
    boosterRcsRight.visible = rightOn;
    capsuleRcsLeft.visible = leftOn;
    capsuleRcsRight.visible = rightOn;
    if (leftOn) {
      boosterRcsLeft.scale.setScalar(pulse);
      capsuleRcsLeft.scale.setScalar(pulse);
    }
    if (rightOn) {
      boosterRcsRight.scale.setScalar(pulse);
      capsuleRcsRight.scale.setScalar(pulse);
    }
  };

  const setReentryHeat = (intensity: number, time: number) => {
    const clamped = THREE.MathUtils.clamp(intensity, 0, 1);
    heatshieldMat.emissiveIntensity = clamped * 2.6;
    plasmaSheathMesh.visible = clamped > 0.04;
    if (plasmaSheathMesh.visible) {
      plasmaMat.uniforms.uTime.value = time;
      plasmaMat.uniforms.uIntensity.value = clamped;
    }
  };

  const setParachuteOpen = (openFactor: number, time: number) => {
    const t = THREE.MathUtils.clamp(openFactor, 0, 1);
    parachuteGroup.visible = t > 0.01;
    if (parachuteGroup.visible) {
      const widthScale = THREE.MathUtils.smoothstep(t, 0, 0.85) * (1 + Math.sin(time * 3.5) * 0.025);
      const heightScale = THREE.MathUtils.smoothstep(t, 0, 0.65);
      parachuteGroup.scale.set(Math.max(0.05, widthScale), Math.max(0.05, heightScale), Math.max(0.05, widthScale));
      parachuteGroup.rotation.z = Math.sin(time * 1.4) * 0.035;
      parachuteGroup.rotation.x = Math.cos(time * 1.1) * 0.025;
    }
  };

  setLegsDeployed(0);
  setGridFinSteer(0, 0);

  return {
    boosterGroup,
    upperStageGroup,
    capsuleGroup,
    landingLegPivots,
    gridFinPivots,
    boosterFlameGroup,
    boosterEngineLight,
    boosterNozzleThroats,
    upperFlameGroup,
    upperEngineLight,
    upperNozzleThroat,
    heatshieldMesh,
    plasmaSheathMesh,
    parachuteGroup,
    setLegsDeployed,
    setGridFinSteer,
    setBoosterThrust,
    setUpperThrust,
    setRcsSteer,
    setReentryHeat,
    setParachuteOpen,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
