import * as THREE from 'three';
import { TUBE_RADIUS, PLAYER_MAX_OFFSET } from './track.js';

const SHIP_RADIUS = 0.9;
const BASE_MAX_SPEED = 34;
const BOOST_PAD_SPEED = 20;
const MANUAL_BOOST_MULT = 1.55;
const ACCEL = 16;
const STEER_LERP = 5.5;
const CRASH_DURATION = 0.55;

function buildShipMesh() {
  const group = new THREE.Group();

  const bodyGeo = new THREE.ConeGeometry(0.55, 2.4, 8);
  bodyGeo.rotateX(Math.PI / 2);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xdfefff, emissive: 0x113355, metalness: 0.6, roughness: 0.3 });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  group.add(body);

  const wingGeo = new THREE.BoxGeometry(2.6, 0.08, 0.7);
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xff5cf0, emissive: 0x550033, metalness: 0.4, roughness: 0.4 });
  const wing = new THREE.Mesh(wingGeo, wingMat);
  wing.position.z = 0.3;
  group.add(wing);

  const finGeo = new THREE.BoxGeometry(0.08, 0.6, 0.9);
  const fin = new THREE.Mesh(finGeo, wingMat);
  fin.position.set(0, 0.35, 0.5);
  group.add(fin);

  const glowGeo = new THREE.SphereGeometry(0.22, 8, 8);
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x6ee7ff });
  const glowL = new THREE.Mesh(glowGeo, glowMat);
  glowL.position.set(-0.9, 0, 0.9);
  const glowR = glowL.clone();
  glowR.position.x = 0.9;
  group.add(glowL, glowR);

  return group;
}

export class Ship {
  constructor(scene, track) {
    this.track = track;
    this.mesh = buildShipMesh();
    scene.add(this.mesh);

    this.t = 0;
    this.offsetU = 0;
    this.offsetV = 0;
    this.targetU = 0;
    this.targetV = 0;
    this.speed = BASE_MAX_SPEED * 0.4;
    this.boostTimer = 0;
    this.crashTimer = 0;
    this.energy = 100;
    this.lap = 0;
    this.finished = false;
    this.lapTimes = [];
    this.raceTime = 0;
    this._lastEvents = { boost: false, crash: false, lap: false, finish: false };

    this.quaternion = new THREE.Quaternion();
  }

  get maxOffset() { return PLAYER_MAX_OFFSET; }

  update(dt, input) {
    const events = { boost: false, crash: false, lap: false, finish: false };
    if (this.finished) { this._lastEvents = events; return events; }

    this.raceTime += dt;

    const crashed = this.crashTimer > 0;
    if (crashed) this.crashTimer = Math.max(0, this.crashTimer - dt);

    const control = crashed ? 0.25 : 1;
    this.targetU = input.steerX * this.maxOffset * control;
    this.targetV = input.steerY * this.maxOffset * control;

    const lerpF = 1 - Math.exp(-STEER_LERP * dt);
    this.offsetU += (this.targetU - this.offsetU) * lerpF;
    this.offsetV += (this.targetV - this.offsetV) * lerpF;

    // Manual boost (energy-limited)
    let boosting = false;
    if (input.boosting && this.energy > 4 && !crashed) {
      boosting = true;
      this.energy = Math.max(0, this.energy - 42 * dt);
    } else {
      this.energy = Math.min(100, this.energy + 16 * dt);
    }

    // Speed dynamics
    let targetSpeed = BASE_MAX_SPEED * (boosting ? MANUAL_BOOST_MULT : 1);
    if (crashed) targetSpeed *= 0.3;
    if (this.boostTimer > 0) {
      this.boostTimer -= dt;
      targetSpeed += BOOST_PAD_SPEED * Math.min(1, this.boostTimer / 0.4);
    }
    const accelF = 1 - Math.exp(-ACCEL * dt / Math.max(4, targetSpeed / 6));
    this.speed += (targetSpeed - this.speed) * Math.min(1, accelF + dt * 0.6);

    // Boost pad pickup
    for (const pad of this.track.boostPads) {
      const dt_ = wrapDelta(this.t, pad.t) * this.track.length;
      if (Math.abs(dt_) < 3.2) {
        const du = this.offsetU - pad.offsetU;
        const dv = this.offsetV - pad.offsetV;
        if (du * du + dv * dv < pad.radius * pad.radius) {
          if (this.boostTimer <= 0) events.boost = true;
          this.boostTimer = 0.6;
        }
      }
    }

    // Obstacle collision
    if (!crashed) {
      for (const ob of this.track.obstacles) {
        const dt_ = wrapDelta(this.t, ob.t) * this.track.length;
        if (Math.abs(dt_) < 2.4) {
          const du = this.offsetU - ob.offsetU;
          const dv = this.offsetV - ob.offsetV;
          const dist2 = du * du + dv * dv;
          const r = ob.radius + SHIP_RADIUS;
          if (dist2 < r * r) {
            events.crash = true;
            this.crashTimer = CRASH_DURATION;
            this.speed *= 0.35;
            const dist = Math.sqrt(dist2) || 0.01;
            this.offsetU += (du / dist) * 0.6;
            this.offsetV += (dv / dist) * 0.6;
          }
        }
      }
    }

    // Wall collision
    const wallLimit = TUBE_RADIUS - SHIP_RADIUS - 0.2;
    const mag = Math.hypot(this.offsetU, this.offsetV);
    if (mag > wallLimit) {
      const scale = wallLimit / mag;
      this.offsetU *= scale;
      this.offsetV *= scale;
      this.speed *= 0.92;
    }

    // Advance along track
    const prevT = this.t;
    this.t = (this.t + (this.speed * dt) / this.track.length) % 1;
    if (this.t < 0) this.t += 1;

    if (prevT > 0.85 && this.t < 0.15) {
      this.lap += 1;
      this.lapTimes.push(this.raceTime);
      events.lap = true;
      if (this.lap >= 3) {
        this.finished = true;
        events.finish = true;
      }
    }

    this._updateTransform();
    this._lastEvents = events;
    return events;
  }

  _updateTransform() {
    const frame = this.track.getFrameAt(this.t);
    const base = this.track.getPointAt(this.t);
    const pos = base.clone()
      .add(frame.normal.clone().multiplyScalar(this.offsetU))
      .add(frame.binormal.clone().multiplyScalar(this.offsetV));
    this.mesh.position.copy(pos);
    this.worldPosition = pos;
    this.frame = frame;

    const m = new THREE.Matrix4().makeBasis(frame.normal, frame.binormal, frame.tangent);
    const targetQ = new THREE.Quaternion().setFromRotationMatrix(m);

    // Extra roll based on steering for visual banking feedback
    const roll = THREE.MathUtils.clamp(-(this.targetU - this.offsetU) * 0.12, -0.6, 0.6);
    const rollQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll);
    targetQ.multiply(rollQ);

    this.quaternion.slerp(targetQ, 0.25);
    this.mesh.quaternion.copy(this.quaternion);
  }
}

function wrapDelta(a, b) {
  let d = a - b;
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return d;
}
