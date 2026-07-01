import * as THREE from 'three';

export const TUBE_RADIUS = 7;
export const PLAYER_MAX_OFFSET = TUBE_RADIUS - 1.7;

// Control points for a closed circuit: banked S-curves and elevation changes,
// deliberately avoiding vertical loops (tangent parallel to world-up) which
// makes the Frenet frame computation unstable.
const CONTROL_POINTS = [
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(38, 6, -18),
  new THREE.Vector3(66, 14, -58),
  new THREE.Vector3(58, 10, -104),
  new THREE.Vector3(18, -6, -136),
  new THREE.Vector3(-28, 4, -148),
  new THREE.Vector3(-68, 20, -118),
  new THREE.Vector3(-88, 26, -66),
  new THREE.Vector3(-66, 14, -18),
  new THREE.Vector3(-38, -8, 14),
  new THREE.Vector3(-8, -14, 26),
  new THREE.Vector3(22, -8, 12),
];

const FRAME_SAMPLES = 1200;

function buildGridTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0a0630';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(120, 220, 255, 0.55)';
  ctx.lineWidth = 3;
  const step = size / 8;
  for (let i = 0; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(size, i * step);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function orthonormalFrameAt(curve, frames, segments, t) {
  const idx = ((t % 1) + 1) % 1 * segments;
  const i0 = Math.floor(idx) % (segments + 1);
  const i1 = (i0 + 1) % (segments + 1);
  const frac = idx - Math.floor(idx);

  const tangent = curve.getTangentAt((t % 1 + 1) % 1).normalize();

  const normal = frames.normals[i0].clone().lerp(frames.normals[i1], frac);
  normal.sub(tangent.clone().multiplyScalar(normal.dot(tangent))).normalize();
  if (normal.lengthSq() < 1e-6) {
    normal.copy(frames.normals[i0]);
  }

  const binormal = tangent.clone().cross(normal).normalize();

  return { tangent, normal, binormal };
}

export function buildTrack(scene) {
  const curve = new THREE.CatmullRomCurve3(CONTROL_POINTS, true, 'catmullrom', 0.5);
  const length = curve.getLength();
  const frames = curve.computeFrenetFrames(FRAME_SAMPLES, true);

  const getFrameAt = (t) => orthonormalFrameAt(curve, frames, FRAME_SAMPLES, t);
  const getPointAt = (t) => curve.getPointAt(((t % 1) + 1) % 1);

  // --- Tunnel mesh (seen from inside) ---
  const tubeGeo = new THREE.TubeGeometry(curve, 500, TUBE_RADIUS, 16, true);
  const gridTex = buildGridTexture();
  gridTex.repeat.set(24, 5);
  const tubeMat = new THREE.MeshStandardMaterial({
    map: gridTex,
    side: THREE.BackSide,
    emissive: new THREE.Color(0x0b0640),
    emissiveIntensity: 0.4,
    roughness: 0.85,
    metalness: 0.1,
  });
  const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
  scene.add(tubeMesh);

  // --- Speed struts every fixed arc-length interval ---
  const strutMat = new THREE.MeshBasicMaterial({ color: 0x6ee7ff, transparent: true, opacity: 0.65 });
  const strutSpacing = 9;
  const strutCount = Math.floor(length / strutSpacing);
  for (let i = 0; i < strutCount; i++) {
    const t = (i * strutSpacing) / length;
    const f = getFrameAt(t);
    const p = getPointAt(t);
    const ringGeo = new THREE.TorusGeometry(TUBE_RADIUS - 0.15, 0.06, 6, 24);
    const ring = new THREE.Mesh(ringGeo, strutMat);
    ring.position.copy(p);
    const m = new THREE.Matrix4().makeBasis(f.binormal, f.normal, f.tangent);
    ring.quaternion.setFromRotationMatrix(m);
    scene.add(ring);
  }

  // --- Start / finish arch ---
  const finishMat = new THREE.MeshBasicMaterial({ color: 0xffe45c });
  {
    const f = getFrameAt(0);
    const p = getPointAt(0);
    const archGeo = new THREE.TorusGeometry(TUBE_RADIUS - 0.1, 0.35, 8, 28);
    const arch = new THREE.Mesh(archGeo, finishMat);
    arch.position.copy(p);
    const m = new THREE.Matrix4().makeBasis(f.binormal, f.normal, f.tangent);
    arch.quaternion.setFromRotationMatrix(m);
    scene.add(arch);
  }

  // --- Boost pads ---
  const boostTs = [0.06, 0.2, 0.36, 0.52, 0.68, 0.84];
  const boostMat = new THREE.MeshBasicMaterial({ color: 0x4bffef, transparent: true, opacity: 0.85 });
  const boostPads = boostTs.map((t, i) => {
    const f = getFrameAt(t);
    const p = getPointAt(t);
    const offsetU = ((i % 2) - 0.5) * 2.2;
    const pos = p.clone().add(f.normal.clone().multiplyScalar(offsetU));
    const ringGeo = new THREE.TorusGeometry(1.8, 0.18, 8, 20);
    const ring = new THREE.Mesh(ringGeo, boostMat);
    ring.position.copy(pos);
    const m = new THREE.Matrix4().makeBasis(f.binormal, f.normal, f.tangent);
    ring.quaternion.setFromRotationMatrix(m);
    scene.add(ring);
    return { t, offsetU, offsetV: 0, radius: 2.2, mesh: ring };
  });

  // --- Obstacles ---
  const obstacleTs = [0.13, 0.28, 0.45, 0.61, 0.76, 0.9];
  const obstacleMat = new THREE.MeshStandardMaterial({ color: 0xff3355, emissive: 0x550011, roughness: 0.4 });
  const obstacles = obstacleTs.map((t, i) => {
    const f = getFrameAt(t);
    const p = getPointAt(t);
    const angle = (i / obstacleTs.length) * Math.PI * 2;
    const offsetU = Math.cos(angle) * 3.2;
    const offsetV = Math.sin(angle) * 3.2;
    const pos = p.clone()
      .add(f.normal.clone().multiplyScalar(offsetU))
      .add(f.binormal.clone().multiplyScalar(offsetV));
    const geo = new THREE.OctahedronGeometry(1.3, 0);
    const mesh = new THREE.Mesh(geo, obstacleMat);
    mesh.position.copy(pos);
    scene.add(mesh);
    return { t, offsetU, offsetV, radius: 1.6, mesh };
  });

  return {
    curve, length, getFrameAt, getPointAt,
    tubeMesh, boostPads, obstacles,
  };
}
