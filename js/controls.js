export class Controls {
  constructor(target) {
    this.state = { steerX: 0, steerY: 0, boosting: false };
    this._touchBoosting = false;

    this._dragId = null;
    this._startX = 0;
    this._startY = 0;
    this._rawX = 0;
    this._rawY = 0;
    this._keys = new Set();

    this._radius = Math.min(window.innerWidth, window.innerHeight) * 0.28;

    target.addEventListener('touchstart', (e) => this._onTouchStart(e), { passive: false });
    target.addEventListener('touchmove', (e) => this._onTouchMove(e), { passive: false });
    target.addEventListener('touchend', (e) => this._onTouchEnd(e), { passive: false });
    target.addEventListener('touchcancel', (e) => this._onTouchEnd(e), { passive: false });

    target.addEventListener('mousedown', (e) => this._onMouseDown(e));
    window.addEventListener('mousemove', (e) => this._onMouseMove(e));
    window.addEventListener('mouseup', (e) => this._onMouseUp(e));

    window.addEventListener('keydown', (e) => this._keys.add(e.code));
    window.addEventListener('keyup', (e) => this._keys.delete(e.code));

    window.addEventListener('resize', () => {
      this._radius = Math.min(window.innerWidth, window.innerHeight) * 0.28;
    });
  }

  _beginDrag(id, x, y) {
    this._dragId = id;
    this._startX = x;
    this._startY = y;
    this._rawX = x;
    this._rawY = y;
  }

  _moveDrag(x, y) {
    this._rawX = x;
    this._rawY = y;
  }

  _onTouchStart(e) {
    e.preventDefault();
    for (const touch of e.changedTouches) {
      if (this._dragId === null) {
        this._beginDrag(touch.identifier, touch.clientX, touch.clientY);
      } else {
        // second finger = boost
        this._touchBoosting = true;
      }
    }
  }

  _onTouchMove(e) {
    e.preventDefault();
    for (const touch of e.changedTouches) {
      if (touch.identifier === this._dragId) {
        this._moveDrag(touch.clientX, touch.clientY);
      }
    }
  }

  _onTouchEnd(e) {
    e.preventDefault();
    for (const touch of e.changedTouches) {
      if (touch.identifier === this._dragId) {
        this._dragId = null;
      }
    }
    if (e.touches.length < 2) this._touchBoosting = false;
    if (e.touches.length === 0) {
      this._rawX = this._startX;
      this._rawY = this._startY;
    } else if (this._dragId === null) {
      // promote remaining touch to drag control
      const t = e.touches[0];
      this._beginDrag(t.identifier, t.clientX, t.clientY);
    }
  }

  _onMouseDown(e) {
    this._mouseDown = true;
    this._beginDrag('mouse', e.clientX, e.clientY);
  }
  _onMouseMove(e) {
    if (this._mouseDown) this._moveDrag(e.clientX, e.clientY);
  }
  _onMouseUp() {
    this._mouseDown = false;
    this._dragId = null;
    this._rawX = this._startX;
    this._rawY = this._startY;
  }

  update() {
    let sx = 0, sy = 0;
    if (this._dragId !== null) {
      const dx = this._rawX - this._startX;
      const dy = this._rawY - this._startY;
      sx = clamp(dx / this._radius, -1, 1);
      sy = clamp(-dy / this._radius, -1, 1);
    }

    // Keyboard override (desktop testing)
    if (this._keys.has('ArrowLeft') || this._keys.has('KeyA')) sx = -1;
    if (this._keys.has('ArrowRight') || this._keys.has('KeyD')) sx = 1;
    if (this._keys.has('ArrowUp') || this._keys.has('KeyW')) sy = 1;
    if (this._keys.has('ArrowDown') || this._keys.has('KeyS')) sy = -1;
    const kbBoost = this._keys.has('Space') || this._keys.has('ShiftLeft');
    this.state.boosting = this._touchBoosting || kbBoost;

    this.state.steerX = sx;
    this.state.steerY = sy;
    return this.state;
  }
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
