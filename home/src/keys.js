// Real keycaps in 3D with contour lines printed across them, drawn with WebGL 2 and no library.
// One hidden canvas draws every <canvas data-keys> that is on screen, so a page can have many.

const VERTEX = `#version 300 es
layout(location=0) in vec4 corner; // which corner, and the way out of its curve
layout(location=1) in vec4 ring;   // inset, height, scale towards the middle, curve
layout(location=2) in vec2 lean;   // normal: out, up
layout(location=3) in vec4 place;  // x, z, half width, half depth
layout(location=4) in vec4 body;   // height, press, radius, legend
layout(location=5) in vec4 paint;  // base colour, and how strong the lines are
layout(location=6) in vec4 extra;  // glow, centred legend, dish, taper
uniform mat4 view;
out vec3 at; out vec3 normal; out vec2 inside; flat out vec4 key; flat out vec4 base; flat out vec4 more; out float up;
void main() {
  vec2 half_ = place.zw - ring.x * extra.w;
  float r = max(.02, body.z - ring.x * .35);
  vec2 flat_ = (corner.xy * (half_ - r) + corner.zw * r) * ring.z;
  float high = ring.y * body.x;
  float dip = ring.w * extra.z * (1. - pow(flat_.x / half_.x, 2.));
  vec3 n = vec3(corner.z * lean.x, lean.y, corner.w * lean.x);
  n.x -= ring.w * extra.z * 2. * flat_.x / (half_.x * half_.x) * -1.;
  at = vec3(place.x + flat_.x, high - dip - body.y, place.y + flat_.y);
  normal = normalize(n); inside = flat_; up = ring.y; key = vec4(place.zw, body.w, body.y); base = paint; more = extra;
  gl_Position = view * vec4(at, 1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 at; in vec3 normal; in vec2 inside; in float up;
flat in vec4 key; flat in vec4 base; flat in vec4 more;
uniform vec3 eye; uniform float time; uniform vec4 taps[10]; uniform vec3 colors[4]; uniform vec4 field; // scale, steps, spread, light ground
uniform sampler2D legends; uniform vec2 grid; uniform float shade;
out vec4 color;
vec2 hash(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453) * 2. - 1.; }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(dot(hash(i), f), dot(hash(i + vec2(1, 0)), f - vec2(1, 0)), u.x), mix(dot(hash(i + vec2(0, 1)), f - vec2(0, 1)), dot(hash(i + 1.), f - 1.), u.x), u.y);
}
vec3 ramp(float t) { t = clamp(t, 0., 1.) * 3.; return t < 1. ? mix(colors[0], colors[1], t) : t < 2. ? mix(colors[1], colors[2], t - 1.) : mix(colors[2], colors[3], t - 2.); }
void main() {
  if (shade > .5) { // the soft shadow on the table
    vec2 q = abs(inside) - key.xy + 1.5; float d = length(max(q, 0.)); color = vec4(0., 0., .02, more.x * pow(1. - smoothstep(0., 1.25, d), 2.2)); return;
  }
  // The land: slow hills, plus one rising under every key that was hit.
  vec2 p = at.xz + vec2(0., (1. - up) * .22);
  float land = noise(p * field.x + vec2(time * .035, time * .022)) + .42 * noise(p * field.x * 2.1 - vec2(time * .03, 0.)), heat = 0.;
  for (int i = 0; i < 10; i++) {
    float age = taps[i].z; if (age < 0.) continue;
    float d = length(p - taps[i].xy), fade = exp(-age * 1.15) * taps[i].w;
    float hill = exp(-d * d / (.9 + age * 5.)) * fade, wave = exp(-pow(d - age * 5.2, 2.) * 1.3) * fade;
    land += hill * .95 + wave * .2; heat += hill * .8 + wave * .62;
  }
  float steps = land * field.y, wide = max(fwidth(steps), 1e-4), line = abs(fract(steps - .5) - .5) / wide;
  float index = mod(floor(steps + .5), 4.) < .5 ? 1. : 0.; // every fourth line is heavier, as on a map
  float ink = (1. - smoothstep(index > .5 ? .95 : .35, index > .5 ? 1.85 : 1.25, line)) * smoothstep(1.2, .45, wide);
  float hue = .5 + (at.x / field.z) * .46 + land * .24 + at.z * .018;
  vec3 tint = ramp(hue), n = normalize(normal), v = normalize(eye - at), l = normalize(vec3(-.42, .86, -.34));
  float top = smoothstep(.85, .99, n.y), lit = .5 + .5 * max(dot(n, l), 0.), gloss = pow(max(dot(n, normalize(l + v)), 0.), 38.), rim = pow(1. - max(dot(n, v), 0.), 3.);
  heat = min(1., heat + more.x);
  vec3 body = base.rgb * mix(.62, 1.1, lit) * mix(.72, 1., smoothstep(.0, .8, up));
  body = mix(body, tint * mix(.55, 1., lit), heat * (field.w > .5 ? .5 : .62));
  vec3 print_ = field.w > .5 ? mix(tint, tint * .55, heat * .6) : mix(tint, vec3(1.), heat * .55);
  float strong = base.a;
  // Legends sit top left, or in the middle on the single keys.
  float word = 0.;
  vec2 uv = more.y > .5 ? inside / (min(key.x, key.y) * 1.72) + .5 : (inside + key.xy - .15) / .78, cell = vec2(mod(max(key.z, 0.), grid.x), floor(max(key.z, 0.) / grid.x));
  vec4 t = textureGrad(legends, (cell + clamp(uv, .004, .996)) / grid, dFdx(uv) / grid, dFdy(uv) / grid);
  if (key.z >= 0. && up > .97 && uv.x > 0. && uv.y > 0. && uv.x < 1. && uv.y < 1.) { word = t.r; strong *= 1. - t.g * .93; }
  body = mix(body, print_, ink * strong);
  body += (field.w > .5 ? .1 : .16) * gloss + rim * .05 * (1. - top);
  vec3 letter = more.y > .5 && field.w < .5 ? vec3(1.) : field.w > .5 ? vec3(.04, .04, .05) : vec3(1.);
  color = vec4(mix(body, letter, word), 1.);
}`;

const hex = value => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16) / 255);
const still = matchMedia("(prefers-reduced-motion: reduce)");

/** A 65% board. Code, legend, width. An empty code is a key nobody can press from a real keyboard. */
const ROWS = [
  "Escape:esc Digit1:1 Digit2:2 Digit3:3 Digit4:4 Digit5:5 Digit6:6 Digit7:7 Digit8:8 Digit9:9 Digit0:0 Minus:- Equal:= Backspace:delete:2 Delete:del",
  "Tab:tab:1.5 KeyQ:Q KeyW:W KeyE:E KeyR:R KeyT:T KeyY:Y KeyU:U KeyI:I KeyO:O KeyP:P BracketLeft:[ BracketRight:] Backslash:\\:1.5 PageUp:pgup",
  "CapsLock:caps:1.75 KeyA:A KeyS:S KeyD:D KeyF:F KeyG:G KeyH:H KeyJ:J KeyK:K KeyL:L Semicolon:; Quote:' Enter:enter:2.25 PageDown:pgdn",
  "ShiftLeft:shift:2.25 KeyZ:Z KeyX:X KeyC:C KeyV:V KeyB:B KeyN:N KeyM:M Comma:, Period:. Slash:/ ShiftRight:shift:1.75 ArrowUp:↑ End:end",
  "ControlLeft:ctrl:1.25 AltLeft:alt:1.25 MetaLeft:cmd:1.25 Space::6.25 MetaRight:cmd AltRight:alt Fn:fn ArrowLeft:← ArrowDown:↓ ArrowRight:→",
];
const ACCENT = { Escape: 0, Enter: 0, ArrowUp: 1, ArrowLeft: 1, ArrowDown: 1, ArrowRight: 1, Backspace: 2 };
const COLORS = { pink: "#ff3d9a", blue: "#2f86ff", green: "#1fd66b" };
const SETS = {
  black: { base: "#15151a", lines: ["#ff3d9a", "#ff5cc0", "#2f86ff", "#1fd66b"], accents: ["#c41468", "#1257c9", "#0b8a42"], plate: "#08080b", light: 0 },
  white: { base: "#f6f6f8", lines: ["#ff2e92", "#e24bd0", "#2176ff", "#0fb856"], accents: ["#ffb3d8", "#aecdff", "#a5edc2"], plate: "#d9dade", light: 1 },
};

function boardKeys(set) {
  const keys = [];
  ROWS.forEach((row, z) => {
    let x = -8;
    for (const item of row.split(" ")) {
      const [code, name, size] = item.split(":"), w = Number(size || 1);
      const accent = ACCENT[code];
      keys.push({ code, name, x: x + w / 2, z: z - 2, w: w / 2 - .035, d: .465, h: .62 - z * .012, r: .13, base: accent === undefined ? set.base : set.accents[accent], lines: accent === undefined ? .95 : .8, dish: .035, taper: 1 });
      x += w;
    }
  });
  return keys;
}

/** What each kind of picture holds and where it's looked at from. */
function scene(node) {
  const d = node.dataset, set = SETS[d.set ?? "black"];
  if (d.keys === "board") return { set, keys: boardKeys(set), plate: { x: 0, z: 0, w: 8.35, d: 2.85, h: .2, r: .45 }, span: () => Math.max(Number(d.near ?? 9), Math.min(17.6, node.clientWidth / 58)), pitch: Number(d.pitch ?? .86), yaw: Number(d.yaw ?? 0), aim: [0, 0, Number(d.aim ?? .1)], field: [.3, 13, 9], cell: 96, turn: .035 };
  const own = { ...set, lines: d.lines.split(" ") }, tall = Number(d.tall ?? .9), wide = Number(d.wide ?? 1);
  return { set: own, keys: [{ code: "", name: d.name, x: 0, z: 0, w: wide, d: 1, h: tall, r: .3, base: d.base, lines: 1, dish: .09, taper: 2.1, middle: 1 }], plate: null, span: () => (2.75 + Math.max(0, tall - .9) * .75) * Math.max(1, wide * .86) * Math.max(1, (node.clientWidth / node.clientHeight) * .8), pitch: Number(d.pitch ?? .72), yaw: Number(d.yaw ?? -.5), aim: [0, tall * .5, 0], field: [Number(d.rough ?? .85), Number(d.steps ?? 13), 2.4], cell: 420, turn: .13, sway: 1 };
}

/** One keycap: a ring of points at each height, closed on top. */
function cap() {
  const around = 7, points = [], faces = [];
  const rings = [[0, 0, 1, 0, 1, .1], [.02, .1, 1, 0, 1, .12], [.085, .8, 1, 0, 1, .2], [.1, .9, 1, 0, .92, .4], [.118, .965, 1, .4, .6, .8], [.145, 1, 1, .9, .2, .98], [.15, 1, .9, 1, 0, 1], [.15, 1, .66, 1, 0, 1], [.15, 1, .36, 1, 0, 1], [.15, 1, 0, 1, 0, 1]];
  const turns = [];
  for (const [sx, sz, from] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= around; i++) { const a = (from + i / around) * Math.PI / 2; turns.push([sx, sz, Math.cos(a), Math.sin(a)]); }
  for (const [inset, y, scale, curve, out, rise] of rings) for (const t of turns) points.push(...t, inset, y, scale, curve, out, rise);
  const n = turns.length;
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; faces.push(a, a + n, b, b, a + n, b + n); }
  return { points: new Float32Array(points), faces: new Uint16Array(faces) };
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

class Keys {
  #gl; #canvas = document.createElement("canvas"); #program; #at = {}; #mesh; #data; #views = new Map(); #seen = new Set(); #frame = 0; #sharp = Math.min(devicePixelRatio || 1, 2); #slow = 0; #last = 0; #clock = 20;
  paused = still.matches;

  constructor() {
    const gl = this.#gl = this.#canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
    if (!gl) return;
    const program = this.#program = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) { const part = gl.createShader(kind); gl.shaderSource(part, code); gl.compileShader(part); if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(part)); gl.attachShader(program, part); }
    gl.linkProgram(program); gl.useProgram(program);
    for (const name of ["view", "eye", "time", "taps", "colors", "field", "legends", "grid", "shade"]) this.#at[name] = gl.getUniformLocation(program, name);
    const mesh = this.#mesh = cap();
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, mesh.points, gl.STATIC_DRAW);
    [[0, 4, 0], [1, 4, 16], [2, 2, 32]].forEach(([i, size, from]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 40, from); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.faces, gl.STATIC_DRAW);
    this.#data = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.#data);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(3 + i); gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(3 + i, 1); }
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
    const watch = new IntersectionObserver(list => { for (const { target, isIntersecting } of list) { if (isIntersecting) this.#seen.add(target); else this.#seen.delete(target); } this.wake(); }, { rootMargin: "80px" });
    const size = new ResizeObserver(() => this.wake());
    for (const node of document.querySelectorAll("canvas[data-keys]")) {
      const view = { ...scene(node), node, out: node.getContext("2d"), taps: [], lean: [0, 0], to: [0, 0] };
      view.legends = this.#print(view); this.#views.set(node, view); watch.observe(node); size.observe(node);
    }
  }

  get works() { return Boolean(this.#gl); }

  /** The words on the caps, in one picture. Red is the word, green the clear space round it. */
  #print(view) {
    const gl = this.#gl, across = Math.ceil(Math.sqrt(view.keys.length)), down = Math.ceil(view.keys.length / across), cell = view.cell, sheet = document.createElement("canvas");
    sheet.width = across * cell; sheet.height = down * cell;
    const pen = sheet.getContext("2d"); pen.fillStyle = "#000"; pen.fillRect(0, 0, sheet.width, sheet.height); pen.globalCompositeOperation = "lighter"; pen.lineJoin = "round";
    view.keys.forEach((key, i) => {
      if (!key.name) return;
      const one = key.name.length === 1, size = key.middle ? cell * (key.name.length > 3 ? .33 : .44) : cell * (one ? .46 : .3);
      pen.save(); pen.beginPath(); pen.rect((i % across) * cell, Math.floor(i / across) * cell, cell, cell); pen.clip();
      pen.font = `${key.middle ? 700 : 600} ${size}px "National Park", sans-serif`; pen.textAlign = key.middle ? "center" : "left"; pen.textBaseline = "middle";
      const x = (i % across) * cell + (key.middle ? cell / 2 : cell * .1), y = Math.floor(i / across) * cell + (key.middle ? cell * .52 : cell * (one ? .33 : .25));
      pen.strokeStyle = "#0f0"; pen.lineWidth = key.middle ? cell * .06 : cell * .2; pen.strokeText(key.name, x, y); pen.fillStyle = "#f00"; pen.fillText(key.name, x, y); pen.restore();
    });
    const texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texture); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { texture, across, down };
  }

  #camera(view, wide, high) {
    const fov = .46, span = view.span(), far = span / 2 / (Math.tan(fov / 2) * (wide / high));
    const pitch = view.pitch + view.lean[1] * view.turn, yaw = view.yaw + view.lean[0] * view.turn * 1.6 + (view.sway ? Math.sin(this.#clock * .55 + span) * .16 : 0);
    const back = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], eye = view.aim.map((v, i) => v + back[i] * far);
    const right = [Math.cos(yaw), 0, -Math.sin(yaw)], top = cross(back, right), f = 1 / Math.tan(fov / 2), near = .5, end = far + 30, ratio = wide / high;
    const a = (end + near) / (near - end), b = 2 * end * near / (near - end), sx = f / ratio, m = [];
    for (let i = 0; i < 3; i++) m.push(right[i] * sx, top[i] * f, back[i] * a, -back[i]);
    m.push(-dot(right, eye) * sx, -dot(top, eye) * f, -dot(back, eye) * a + b, dot(back, eye));
    return { eye, m, right, top, back, f, sx };
  }

  /** The key under a point on the page. */
  find(node, event) {
    const view = this.#views.get(node); if (!view) return null;
    const box = node.getBoundingClientRect(), c = this.#camera(view, box.width, box.height), x = ((event.clientX - box.left) / box.width * 2 - 1) / c.sx, y = (1 - (event.clientY - box.top) / box.height * 2) / c.f;
    const way = [0, 1, 2].map(i => c.right[i] * x + c.top[i] * y - c.back[i]), t = (view.keys[0].h - c.eye[1]) / way[1], px = c.eye[0] + way[0] * t, pz = c.eye[2] + way[2] * t;
    return view.keys.find(key => Math.abs(px - key.x) < key.w + .03 && Math.abs(pz - key.z) < key.d + .03) ?? null;
  }

  lean(node, x, y) { const view = this.#views.get(node); if (view) { view.to = [x, y]; this.wake(); } }

  hit(node, code, power = 1) {
    const view = this.#views.get(node), key = view?.keys.find(one => one.code === code); if (!key) return;
    key.hit = this.#clock; key.held = true; view.taps.push({ x: key.x, z: key.z, at: this.#clock, power }); if (view.taps.length > 10) view.taps.shift();
    setTimeout(() => { key.held = false; this.wake(); }, 110); this.wake();
  }

  hold(node, down) { const view = this.#views.get(node); if (!view) return; if (down) this.hit(node, "", 1.15); view.keys[0].stay = down; this.wake(); }

  pause(on) { this.paused = on; this.wake(); }
  wake() { if (!this.#frame && this.#gl) this.#frame = requestAnimationFrame(now => this.#draw(now)); }

  #draw(now) {
    this.#frame = 0;
    const took = Math.min(60, now - this.#last || 16); this.#last = now;
    let busy = false;
    for (const view of this.#views.values()) if (view.taps.length || view.keys.some(key => key.down > .002 || key.held)) busy = true;
    if (!this.paused || busy) this.#clock += took / 1000;
    // A computer that can't keep up gets a softer picture instead of a slower one.
    this.#slow = took > 30 ? this.#slow + 1 : Math.max(0, this.#slow - .5);
    if (this.#slow > 24 && this.#sharp > .8) { this.#sharp = Math.max(.75, this.#sharp * .78); this.#slow = 0; }
    for (const node of this.#seen) this.#paint(this.#views.get(node), took);
    if (this.#seen.size && (!this.paused || busy)) this.wake();
  }

  #paint(view, took) {
    const gl = this.#gl, { node, set } = view, wide = Math.round(node.clientWidth * this.#sharp), high = Math.round(node.clientHeight * this.#sharp); if (!wide || !high) return;
    if (this.#canvas.width < wide) this.#canvas.width = wide; if (this.#canvas.height < high) this.#canvas.height = high;
    if (node.width !== wide || node.height !== high) { node.width = wide; node.height = high; }
    const ease = 1 - Math.exp(-took / 140); view.lean = view.lean.map((v, i) => v + (view.to[i] - v) * ease);
    view.taps = view.taps.filter(tap => this.#clock - tap.at < 4.5);
    const all = [], add = (k, press, glow, legend) => all.push(k.x, k.z, k.w, k.d, k.h, press, k.r, legend, ...hex(k.base), k.lines, glow, k.middle ?? 0, k.dish ?? 0, k.taper ?? 1);
    const ground = view.plate ?? { ...view.keys[0], w: view.keys[0].w, d: 1 };
    add({ x: ground.x, z: ground.z + .1, w: ground.w + 1.5, d: ground.d + 1.5, h: .001, r: 1.2, base: "#000000", lines: 0, taper: 0 }, .02, view.plate ? .26 : .22, -1);
    if (view.plate) add({ ...view.plate, base: set.plate, lines: 0, taper: .6 }, 0, 0, -1);
    view.keys.forEach((key, i) => {
      const aim = key.stay || key.held ? 1 : 0; key.down = (key.down ?? 0) + (aim - (key.down ?? 0)) * (1 - Math.exp(-took / (aim ? 22 : 70)));
      add({ ...key, h: key.h + (view.plate ? .16 : 0) }, key.down * (view.plate ? .17 : key.h * .3), key.down * .5, i);
    });
    const camera = this.#camera(view, wide, high);
    gl.viewport(0, 0, wide, high); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, wide, high); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(this.#at.view, false, camera.m); gl.uniform3fv(this.#at.eye, camera.eye); gl.uniform1f(this.#at.time, this.#clock);
    const taps = new Float32Array(40).fill(-1); view.taps.forEach((tap, i) => taps.set([tap.x, tap.z, this.#clock - tap.at, tap.power], i * 4)); gl.uniform4fv(this.#at.taps, taps);
    gl.uniform3fv(this.#at.colors, set.lines.flatMap(hex)); gl.uniform4f(this.#at.field, ...view.field, set.light);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, view.legends.texture); gl.uniform1i(this.#at.legends, 0); gl.uniform2f(this.#at.grid, view.legends.across, view.legends.down);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(all), gl.DYNAMIC_DRAW);
    const count = this.#mesh.faces.length, draw = (from, n) => { for (let i = 0; i < 4; i++) gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, 64, from * 64 + i * 16); gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0, n); };
    gl.uniform1f(this.#at.shade, 1); gl.depthMask(false); draw(0, 1);
    gl.uniform1f(this.#at.shade, 0); gl.depthMask(true); draw(1, all.length / 16 - 1);
    view.out.clearRect(0, 0, wide, high); view.out.drawImage(this.#canvas, 0, this.#canvas.height - high, wide, high, 0, 0, wide, high);
  }
}

/** Waits for the typeface, because the legends are printed once. */
export async function openKeys() {
  await Promise.race([document.fonts.load('600 40px "National Park"'), new Promise(done => setTimeout(done, 2500))]).catch(() => {});
  try { const keys = new Keys(); if (keys.works) return keys; } catch (error) { console.warn("The keys can't be drawn here.", error); }
  document.documentElement.classList.add("flat");
  return null;
}
export { COLORS };
