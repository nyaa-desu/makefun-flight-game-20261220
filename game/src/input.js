// Keyboard and mouse for Little Gull.
//   Arrow keys / A,D .... pitch and roll      W / S ...... throttle up / down
//   Mouse move .......... steer (offset from centre = stick)
//   Mouse wheel ......... throttle            Click / Space ... drop mail
//   C camera · P pause · R restart · M mute · Enter start
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseX = 0; this.mouseY = 0; this.mouseActive = false;
    this.wheel = 0;
    this.pressed = new Set();
    this.dropQueued = false;

    addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (e.code === 'Space') this.dropQueued = true;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.mouseY = ((e.clientY - r.top) / r.height) * 2 - 1;
      this.mouseActive = true;
    });
    canvas.addEventListener('mouseleave', () => { this.mouseActive = false; });
    canvas.addEventListener('mousedown', () => { this.dropQueued = true; this.pressed.add('Click'); });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheel += e.deltaY < 0 ? 1 : -1;
    }, { passive: false });
  }

  /** One-shot key press, consumed. */
  take(code) {
    if (!this.pressed.has(code)) return false;
    this.pressed.delete(code);
    return true;
  }

  /** Continuous flight controls for this frame. */
  flight() {
    const k = this.keys;
    let pitch = 0, roll = 0, throttleDelta = 0;
    if (k.has('ArrowUp')) pitch -= 1;    // stick forward: nose down
    if (k.has('ArrowDown')) pitch += 1;  // stick back: nose up
    if (k.has('ArrowLeft') || k.has('KeyA')) roll -= 1;
    if (k.has('ArrowRight') || k.has('KeyD')) roll += 1;
    if (k.has('KeyW') || k.has('ShiftLeft') || k.has('ShiftRight')) throttleDelta += 1;
    if (k.has('KeyS') || k.has('ControlLeft')) throttleDelta -= 1;
    if (this.wheel !== 0) { throttleDelta += Math.sign(this.wheel) * 2.2; this.wheel = 0; }
    if (pitch === 0 && roll === 0 && this.mouseActive) {
      const dead = 0.09;
      if (Math.abs(this.mouseX) > dead) roll = Math.max(-1, Math.min(1, this.mouseX * 1.5));
      if (Math.abs(this.mouseY) > dead) pitch = Math.max(-1, Math.min(1, -this.mouseY * 1.25));
    }
    const drop = this.dropQueued;
    this.dropQueued = false;
    return { pitch, roll, throttleDelta, drop };
  }
}
