const HUD_TEMPLATE = `
  <div class="converge-dot"></div>
  <div class="flash"></div>
  <div class="boost-flash"></div>
  <div class="top-bar">
    <div class="lap">VUELTA <span data-f="lap">1</span>/3</div>
    <div class="timer" data-f="timer">00:00.0</div>
  </div>
  <div class="speed-wrap">
    <div class="speed"><span data-f="speed">0</span><small> km/h</small></div>
    <div class="energy-bar"><div class="energy-fill" data-f="energy"></div></div>
  </div>
`;

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

export class Hud {
  constructor() {
    this.left = document.getElementById('hud-left');
    this.right = document.getElementById('hud-right');
    this.left.innerHTML = HUD_TEMPLATE;
    this.right.innerHTML = HUD_TEMPLATE;
    this._flashTimer = 0;
    this._boostTimer = 0;
  }

  update(ship, dt) {
    const speedKmh = Math.round(ship.speed * 11);
    const timer = fmtTime(ship.raceTime);
    const lap = Math.min(ship.lap + 1, 3);
    const energyPct = Math.max(0, Math.min(100, ship.energy));

    for (const root of [this.left, this.right]) {
      root.querySelector('[data-f="speed"]').textContent = speedKmh;
      root.querySelector('[data-f="timer"]').textContent = timer;
      root.querySelector('[data-f="lap"]').textContent = lap;
      root.querySelector('[data-f="energy"]').style.width = energyPct + '%';
    }

    if (this._flashTimer > 0) {
      this._flashTimer -= dt;
      if (this._flashTimer <= 0) this._setFlash(false);
    }
    if (this._boostTimer > 0) {
      this._boostTimer -= dt;
      if (this._boostTimer <= 0) this._setBoostFlash(false);
    }
  }

  triggerCrashFlash() {
    this._flashTimer = 0.25;
    this._setFlash(true);
  }

  triggerBoostFlash() {
    this._boostTimer = 0.4;
    this._setBoostFlash(true);
  }

  _setFlash(active) {
    for (const root of [this.left, this.right]) {
      root.querySelector('.flash').classList.toggle('active', active);
    }
  }

  _setBoostFlash(active) {
    for (const root of [this.left, this.right]) {
      root.querySelector('.boost-flash').classList.toggle('active', active);
    }
  }
}

export function showFinish(ship, bestTime) {
  const el = document.getElementById('finish-overlay');
  const stats = document.getElementById('finish-stats');
  const total = fmtTime(ship.raceTime);
  const laps = ship.lapTimes.map((t, i) => {
    const prev = i === 0 ? 0 : ship.lapTimes[i - 1];
    return `Vuelta ${i + 1}: ${fmtTime(t - prev)}`;
  }).join('<br/>');
  const bestLine = bestTime ? `<br/><br/>Mejor tiempo: <b>${fmtTime(bestTime)}</b>` : '';
  stats.innerHTML = `Tiempo total: <b>${total}</b><br/><br/>${laps}${bestLine}`;
  el.classList.remove('hidden');
}

export function hideFinish() {
  document.getElementById('finish-overlay').classList.add('hidden');
}
