import * as THREE from 'three';

// Renders the scene twice per frame, once per eye, into the left/right
// halves of the canvas using scissor viewports. Free-viewing this side by
// side pair with the "cross-eye" (bizquear) technique requires the RIGHT eye
// image on the LEFT half and the LEFT eye image on the RIGHT half, so that
// each eye's crossed line of sight lands on its own image and the pair
// converges into one fused, depth-rich image.
export class StereoRig {
  constructor(renderer, { fov = 62, near = 0.1, far = 400 } = {}) {
    this.renderer = renderer;
    this.leftCam = new THREE.PerspectiveCamera(fov, 1, near, far);
    this.rightCam = new THREE.PerspectiveCamera(fov, 1, near, far);

    this.eyeSeparation = 0.7; // world units between the two virtual eyes
    this.convergenceDistance = 13; // distance ahead where parallax is zero
    this.swapEyes = false;

    this._gap = 2; // px gutter between halves
  }

  setEyeSeparationLevel(level1to10) {
    // Map 1..10 slider to a comfortable range of world-unit separations.
    this.eyeSeparation = THREE.MathUtils.lerp(0.15, 1.6, (level1to10 - 1) / 9);
  }

  /**
   * Positions both eye cameras from a base position/quaternion (e.g. a chase
   * camera rig) using symmetric toe-in convergence at `convergenceDistance`.
   */
  updateFromBase(basePosition, baseQuaternion) {
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(baseQuaternion);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(baseQuaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(baseQuaternion);

    const half = this.eyeSeparation / 2;
    const convergePoint = basePosition.clone().add(forward.clone().multiplyScalar(this.convergenceDistance));

    const leftPos = basePosition.clone().sub(right.clone().multiplyScalar(half));
    const rightPos = basePosition.clone().add(right.clone().multiplyScalar(half));

    this.leftCam.position.copy(leftPos);
    this.rightCam.position.copy(rightPos);
    this.leftCam.up.copy(up);
    this.rightCam.up.copy(up);
    this.leftCam.lookAt(convergePoint);
    this.rightCam.lookAt(convergePoint);
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    const halfW = Math.floor((width - this._gap) / 2);
    this.halfWidth = halfW;
    this.aspect = halfW / height;
    this.leftCam.aspect = this.aspect;
    this.rightCam.aspect = this.aspect;
    this.leftCam.updateProjectionMatrix();
    this.rightCam.updateProjectionMatrix();
  }

  render(scene) {
    const { renderer, width, height, halfWidth: hw } = this;
    renderer.setScissorTest(true);

    const camForLeftHalf = this.swapEyes ? this.leftCam : this.rightCam;
    const camForRightHalf = this.swapEyes ? this.rightCam : this.leftCam;

    renderer.setViewport(0, 0, hw, height);
    renderer.setScissor(0, 0, hw, height);
    renderer.render(scene, camForLeftHalf);

    const rightX = width - hw;
    renderer.setViewport(rightX, 0, hw, height);
    renderer.setScissor(rightX, 0, hw, height);
    renderer.render(scene, camForRightHalf);

    renderer.setScissorTest(false);
  }
}
