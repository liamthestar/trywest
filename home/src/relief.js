/* The moving ground. Every <canvas data-relief="waves|map|block"> on the page is drawn by one WebGL context and copied in,
   so the page can have many of them. Only the ones on screen are drawn. */
const PALETTES = {
  mono: ["#050505", "#2b2b2b", "#555555", "#808080", "#ababab", "#d6d6d6", "#ffffff"],
  free: ["#00543c", "#00a35c", "#7ddb3c", "#ffe600", "#ff9d00", "#ff4a1c", "#ffffff"],
  mini: ["#7a0038", "#e0115f", "#ff3d7f", "#ff8a3d", "#ffc93c", "#fff3b0", "#ffffff"],
  daily: ["#0031b8", "#0077ff", "#00b39b", "#35d06b", "#d6f032", "#ff7a00", "#ff2e4d"],
  pro: ["#c2002f", "#ff3b1f", "#ff8a00", "#ffd400", "#e9ff70", "#19c37d", "#004fd9"],
  max: ["#0027c9", "#0094e0", "#00b86b", "#b4ec2b", "#ffdd00", "#ff6a00", "#ff1f5a"],
  dawn: ["#00665e", "#12a67c", "#f7d046", "#ff9a3d", "#ff5470", "#ff9ecb", "#ffffff"],
  listing: ["#0031b8", "#0077ff", "#39b6ff", "#ffffff", "#ffd400", "#ff8a00", "#ff3b1f"],
};
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

const COMMON = `#version 300 es
precision highp float;
uniform vec3 uPal[7]; uniform float uT;
vec3 ramp(float x){ x = clamp(x, 0., 1.) * 6.; int i = int(min(floor(x), 5.)); return mix(uPal[i], uPal[i+1], x - float(i)); }
float ground(vec2 p, float t){
  p += .38 * sin(p.yx * 2.1 + vec2(t * .6, t * .47));
  float v = sin(p.x * 2.3 + t * .5 + sin(p.y * 1.7)) * cos(p.y * 2.6 - t * .4);
  p = mat2(.8, .6, -.6, .8) * p * 1.9 + 3.;
  v += .45 * sin(p.x * 2. + t * .7) * sin(p.y * 2.2 + t * .5);
  return v / 1.45 * .5 + .5;
}`;
const SWELL = `
uniform vec4 uSpot[4];
float swell(vec2 p){
  float y = .62 * sin(p.x * .55 + uT * .55 + sin(p.y * .42 + uT * .2) * 1.3) + .42 * sin(p.y * .95 - uT * .7 + p.x * .35) + .16 * sin(p.x * 1.7 - p.y * 1.1 + uT * .9);
  for (int i = 0; i < 4; i++){ vec2 d = p - uSpot[i].xy; y += uSpot[i].w * exp(-dot(d, d) / 1.1); }
  return y;
}`;
const PROGRAMS = {
  // A sheet of water, cut into black and white bands by height. Near a spot the white bands turn to color.
  waves: [`${COMMON}${SWELL}
in vec2 aAt; uniform mat4 uCam; uniform vec2 uSpan; out vec3 vAt;
void main(){ vec2 p = vec2(aAt.x * uSpan.x * mix(.55, 1.25, aAt.y * .5 + .5), mix(3.2, -uSpan.y, aAt.y * .5 + .5)); vAt = vec3(p.x, swell(p), p.y); gl_Position = uCam * vec4(vAt, 1.); }`,
  `${COMMON}${SWELL}
in vec3 vAt; out vec4 o; uniform float uColor, uFar;
void main(){
  float e = .03; float y = swell(vAt.xz);
  vec3 n = normalize(vec3(y - swell(vAt.xz + vec2(e, 0.)), e, y - swell(vAt.xz + vec2(0., e))));
  float b = y * 7.5 + vAt.z * .55 + vAt.x * .12, w = fwidth(b) * .75, f = abs(fract(b) - .5) * 2.;
  float band = mix(smoothstep(.5 - w, .5 + w, f), .5, smoothstep(.55, 1.3, w));
  float glow = uColor;
  for (int i = 0; i < 4; i++){ vec2 d = vAt.xz - uSpot[i].xy; float r = length(d), R = uSpot[i].z; glow = max(glow, smoothstep(0., .25, R) * (1. - smoothstep(R * .9, R * .9 + .1, r + .1 * R * sin(atan(d.y, d.x) * 5. + uT)))); }
  float lit = .32 + .68 * clamp(dot(n, normalize(vec3(-.5, .75, .35))), 0., 1.);
  float shine = pow(clamp(dot(n, normalize(vec3(-.25, .8, -.55))), 0., 1.), 40.) * .5;
  vec3 hue = ramp(y * .42 + .5);
  vec3 hot = mix(hue * .42, hue, band), cold = mix(vec3(.012), vec3(1.), band);
  vec3 c = mix(cold * lit, hot * (lit * .6 + .5), glow) + shine * mix(band * .5 + .12, .35, glow);
  float fog = smoothstep(uFar * .45, uFar, -vAt.z);
  o = vec4(c * (1. - fog), 1.);
}`],
  // Sheets of colored paper seen from above, each dropping a shadow on the one below.
  map: [`#version 300 es
in vec2 aAt; out vec2 vAt; void main(){ vAt = aAt; gl_Position = vec4(aAt, 0., 1.); }`,
  `${COMMON}
in vec2 vAt; out vec4 o; uniform vec2 uSize; uniform float uLayers, uZoom; uniform vec2 uAim;
float at(vec2 p){ vec2 d = p - uAim; return clamp(ground(p, uT) * .86 + .3 * exp(-dot(d, d) * 3.), 0., .999) * uLayers; }
void main(){
  vec2 p = vAt * uSize / min(uSize.x, uSize.y) * uZoom; float v = at(p), L = floor(v), w = max(fwidth(v), .0001);
  vec3 c = ramp(L / (uLayers - 1.));
  float near = at(p + vec2(-.028, .04) * uZoom), far = at(p + vec2(-.06, .085) * uZoom);
  c *= 1. - .34 * smoothstep(0., .1, near - L - 1.) - .2 * smoothstep(0., .25, far - L - 1.);
  c = mix(ramp((L - 1.) / (uLayers - 1.)), c, L > 0. ? smoothstep(0., w * 1.3, v - L) : 1.);
  c += .1 * (1. - smoothstep(w, w * 3.5, v - L)) * step(.5, L);
  o = vec4(c, 1.);
}`],
  // A model cut from stacked boards. Each board is a few copies of one outline, so it has thickness.
  block: [`${COMMON}
in vec2 aAt; uniform mat4 uCam; uniform float uLayers, uPly, uTall; out vec2 vAt; flat out vec2 vOf;
void main(){ float k = uLayers * uPly - 1. - float(gl_InstanceID); vOf = vec2(floor(k / uPly), mod(k, uPly)); vAt = aAt; gl_Position = uCam * vec4(aAt.x, (k + 1.) / (uLayers * uPly) * uTall, aAt.y, 1.); }`,
  `${COMMON}
in vec2 vAt; flat in vec2 vOf; out vec4 o; uniform float uLayers, uPly, uPeak, uMono, uRise; uniform vec2 uSun;
float at(vec2 p){ vec2 c = vec2(sin(uT * .31), cos(uT * .23)) * .3, d = p - c, e = p + c * 1.6; 
  return clamp((ground(p * 1.05, uT * .8) * mix(.72, .42, uPeak) + uPeak * (.78 * exp(-dot(d, d) * 5.5) + .34 * exp(-dot(e, e) * 8.))) * uRise, 0., .999) * uLayers; }
void main(){
  float v = at(vAt), L = vOf.x, w = max(fwidth(v), .0001), a = L < .5 ? 1. : smoothstep(-w * .6, w * .6, v - L);
  if (a < .02) discard;
  vec3 c = ramp(L / (uLayers - 1.)); float grey = (mod(L, 2.) < .5 ? .06 : .97);
  c = mix(c, vec3(grey), uMono);
  if (vOf.y < uPly - 1.5) c = mix(c * .55, vec3(grey * .5 + .1), uMono);
  else {
    float near = at(vAt + uSun * .05), far = at(vAt + uSun * .12);
    c *= 1. - .36 * smoothstep(0., .12, near - L - 1.) - .2 * smoothstep(0., .3, far - L - 1.);
    c += .14 * (1. - smoothstep(w, w * 3., v - L)) * step(.5, L);
  }
  o = vec4(c, a);
}`],
};

const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
/** A camera at `eye` looking at `to`. */
function camera(eye, to, fov, aspect) {
  const sub = (a, b) => a.map((v, i) => v - b[i]), unit = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const z = unit(sub(eye, to)), x = unit(cross([0, 1, 0], z)), y = cross(z, x), f = 1 / Math.tan(fov / 2), near = .1, far = 60;
  const look = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
  return { m: mul([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0], look), eye, x, y, z, f, aspect };
}

const relief = (() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)"), views = new Map();
  const sheet = document.createElement("canvas");
  const gl = sheet.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance" });
  const api = { views, paused: still.matches, pause(on) { api.paused = on; wake(); }, wake };
  let running = false, clock = 0, last = 0, scale = 1, slow = 0;
  function wake() { if (gl && !running) { running = true; last = 0; requestAnimationFrame(frame); } }
  if (!gl) { document.documentElement.classList.add("flat"); return api; }

  let kit;
  const build = () => {
    kit = {};
    for (const [name, sources] of Object.entries(PROGRAMS)) {
      const program = gl.createProgram();
      sources.forEach((source, i) => { const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(s, i ? source : source.replace("#version 300 es\nin", "#version 300 es\nprecision highp float;\nin")); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(name, gl.getShaderInfoLog(s)); gl.attachShader(program, s); });
      gl.bindAttribLocation(program, 0, "aAt"); gl.linkProgram(program);
      kit[name] = { program, at: new Proxy({}, { get: (known, key) => known[key] ??= gl.getUniformLocation(program, key) }) };
    }
    const fill = (points, index) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW); } return vao; };
    kit.quad = fill([-1, -1, 1, -1, -1, 1, 1, 1]);
    const W = 200, H = 220, points = [], index = [];
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) points.push(i / W * 2 - 1, j / H * 2 - 1);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i, b = a + W + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
    kit.grid = fill(points, index); kit.count = index.length;
  };
  build();
  sheet.addEventListener("webglcontextlost", event => event.preventDefault());
  sheet.addEventListener("webglcontextrestored", () => { build(); wake(); });

  const ease = (from, to, dt, pace = 4) => from + (to - from) * (1 - Math.exp(-dt * pace));
  /** The same water as in the shader, so things can float on it. */
  const swell = (v, x, z) => { let y = .62 * Math.sin(x * .55 + v.t * .55 + Math.sin(z * .42 + v.t * .2) * 1.3) + .42 * Math.sin(z * .95 - v.t * .7 + x * .35) + .16 * Math.sin(x * 1.7 - z * 1.1 + v.t * .9); for (const s of v.spots) y += s[3] * Math.exp(-((x - s[0]) ** 2 + (z - s[1]) ** 2) / 1.1); return y; };

  function draw(v, dt) {
    const size = Math.min(devicePixelRatio || 1, 1.75) * scale, w = Math.max(2, Math.round(v.box.width * size)), h = Math.max(2, Math.round(v.box.height * size));
    if (sheet.width < w) sheet.width = w; if (sheet.height < h) sheet.height = h;
    if (v.canvas.width !== w || v.canvas.height !== h) { v.canvas.width = w; v.canvas.height = h; }
    v.t += dt * v.speed; const k = kit[v.kind], aspect = w / h, snap = dt === 0 ? 99 : dt;
    v.px = ease(v.px, v.over ? v.mx : 0, snap, 5); v.py = ease(v.py, v.over ? v.my : 0, snap, 5); v.hot = ease(v.hot, v.over ? 1 : 0, snap, 4);
    for (const key of ["mono", "peak", "rise", "turn"]) v[key] = ease(v[key], v.goal[key], snap, 2.6);
    v.push += v.kick * dt; v.kick += (-v.push * 90 - v.kick * 7) * Math.min(dt, .03);
    v.pal = v.pal.map((c, i) => ease(c, v.to[i], snap, 3));
    gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(k.program); gl.uniform3fv(k.at["uPal[0]"], v.pal); gl.uniform1f(k.at.uT, v.t);
    if (v.kind === "waves") {
      const far = 17, cam = camera([v.px * .5, 2.75 + v.py * .25, 5.4], [v.px * .2, aspect < 1 ? v.look - .9 : v.look, -2], aspect < 1 ? 1 : .8, aspect); v.cam = cam;
      if (v.over) { // Where the pointer meets the water.
        const a = v.mx * aspect / cam.f, b = v.my / cam.f, d = [0, 1, 2].map(i => cam.x[i] * a + cam.y[i] * b - cam.z[i]);
        if (d[1] < -.05) { const s = Math.min(-cam.eye[1] / d[1], 14); v.spots[0][0] = ease(v.spots[0][0], cam.eye[0] + d[0] * s, snap, 7); v.spots[0][1] = ease(v.spots[0][1], cam.eye[2] + d[2] * s, snap, 7); }
      }
      v.spots[0][2] = ease(v.spots[0][2], v.over ? 1.5 : 0, snap, 3); v.spots[0][3] = v.spots[0][2] * .38;
      for (const [i, s] of v.spots.entries()) if (i) { // West notices something: color comes up, spreads and settles.
        s.age = (s.age ?? (i - 1) * 3.2 + 1.6) + dt; if (s.age > 9.6) { s.age = 0; s[0] = (Math.random() * 2 - .7) * Math.min(3.4, 2.4 * aspect); s[1] = .8 - Math.random() * 5; }
        const up = Math.min(1, s.age / 1.4), down = Math.min(1, Math.max(0, (8.6 - s.age) / 2)), q = (1 - (1 - up) ** 3) * down ** 2 * v.bloom; s[2] = q * (1.15 + s.age * .1); s[3] = q * .8;
      }
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.enable(gl.DEPTH_TEST); gl.bindVertexArray(kit.grid);
      gl.uniformMatrix4fv(k.at.uCam, false, cam.m); gl.uniform2f(k.at.uSpan, Math.max(9, 7 * aspect), far); gl.uniform1f(k.at.uFar, far); gl.uniform1f(k.at.uColor, v.color); gl.uniform4fv(k.at["uSpot[0]"], v.spots.flatMap(s => s.slice(0, 4)));
      gl.drawElements(gl.TRIANGLES, kit.count, gl.UNSIGNED_SHORT, 0);
      if (v.rider) { // Something that rides the wave.
        const x = v.ride[0] * Math.min(1, aspect * .75), z = v.ride[1], y = swell(v, x, z), rel = [x - cam.eye[0], y - cam.eye[1], z - cam.eye[2]], on = a => a[0] * rel[0] + a[1] * rel[1] + a[2] * rel[2], depth = -on(cam.z);
        const lean = Math.atan2(swell(v, x + .3, z) - swell(v, x - .3, z), .6);
        v.rider.style.transform = `translate(${((on(cam.x) * cam.f / aspect / depth * .5 + .5) * v.box.width).toFixed(1)}px, ${((.5 - on(cam.y) * cam.f / depth * .5) * v.box.height).toFixed(1)}px) translate(-50%, -84%) rotate(${(-lean * .8).toFixed(3)}rad)`;
      }
    } else if (v.kind === "map") {
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(kit.quad);
      const short = Math.min(w, h); gl.uniform2f(k.at.uSize, w, h); gl.uniform1f(k.at.uLayers, v.layers); gl.uniform1f(k.at.uZoom, v.zoom);
      gl.uniform2f(k.at.uAim, v.over || v.hot > .02 ? v.px * w / short * v.zoom : 9, v.py * h / short * v.zoom);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else {
      const spin = v.t * .16 + v.turn + v.px * .7, up = .62 + v.py * .22, far = v.far / Math.min(1, aspect * .8);
      const cam = camera([Math.sin(spin) * Math.cos(up) * far, Math.sin(up) * far + .2, Math.cos(spin) * Math.cos(up) * far], [0, v.tall * .36, 0], .5, aspect), ply = Math.max(3, Math.min(14, Math.ceil(v.tall * (1 + v.hot * .22) / v.layers * h * cam.f / 2 / far * .85 / 1.1)));
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.enable(gl.DEPTH_TEST); gl.bindVertexArray(kit.quad);
      gl.uniformMatrix4fv(k.at.uCam, false, cam.m); gl.uniform1f(k.at.uLayers, v.layers); gl.uniform1f(k.at.uPly, ply); gl.uniform1f(k.at.uTall, v.tall * (1 + v.hot * .22 + v.push)); gl.uniform1f(k.at.uPeak, v.peak); gl.uniform1f(k.at.uMono, v.mono); gl.uniform1f(k.at.uRise, v.rise);
      gl.uniform2f(k.at.uSun, Math.sin(spin - .9), Math.cos(spin - .9));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, v.layers * ply);
    }
    v.out.clearRect(0, 0, w, h); v.out.drawImage(sheet, 0, sheet.height - h, w, h, 0, 0, w, h);
  }
  function frame(now) {
    const gap = last ? (now - last) / 1000 : 0, dt = api.paused ? 0 : Math.min(gap, .05); last = now; clock += dt;
    if (!gl.isContextLost()) for (const v of views.values()) if (v.seen && v.box.width) draw(v, dt);
    // On a slow machine, draw fewer pixels rather than fewer frames.
    if (gap && !api.paused && !document.hidden) { slow = slow * .95 + gap * .05; if (slow > .027 && scale > .5) { scale -= .1; slow = .016; } }
    if (api.paused || document.hidden) running = false; else requestAnimationFrame(frame);
  }

  const seen = new IntersectionObserver(all => { for (const one of all) views.get(one.target).seen = one.isIntersecting; wake(); }, { rootMargin: "80px" });
  const sized = new ResizeObserver(all => { for (const one of all) views.get(one.target).box = { width: one.target.clientWidth, height: one.target.clientHeight }; wake(); });
  for (const canvas of document.querySelectorAll("canvas[data-relief]")) {
    const d = canvas.dataset, flatPal = (PALETTES[d.palette] ?? PALETTES.max).flatMap(rgb), n = (key, or) => d[key] === undefined ? or : Number(d[key]);
    const v = { canvas, out: canvas.getContext("2d"), kind: d.relief, box: { width: canvas.clientWidth, height: canvas.clientHeight }, t: n("start", 4), speed: n("speed", 1), px: 0, py: 0, mx: 0, my: 0, hot: 0, push: 0, kick: 0, over: false, seen: false, pal: flatPal, to: flatPal,
      layers: n("layers", 12), tall: n("tall", .8), far: n("far", 5.6), zoom: n("zoom", 1), look: n("look", .1), color: n("color", 0), bloom: n("bloom", 1), mono: n("mono", 0), peak: n("peak", .7), rise: n("rise", 1), turn: n("turn", .5),
      spots: [[0, 0, 0, 0], [1.6, -.4, 0, 0], [-1.2, -2.6, 0, 0], [3, -3.2, 0, 0]], rider: document.getElementById(d.rider ?? ""), ride: [n("rideX", 1.5), n("rideZ", 0)] };
    v.goal = { mono: v.mono, peak: v.peak, rise: v.rise, turn: v.turn };
    if (api.paused && v.kind === "waves") v.spots[1][2] = 1.7, v.spots[1][3] = .8, v.spots[1].age = 2.4;
    v.paint = name => { v.to = PALETTES[name].flatMap(rgb); wake(); };
    v.jump = (force = 3) => { if (!api.paused) v.kick += force; };
    views.set(canvas, v); seen.observe(canvas); sized.observe(canvas);
    const area = canvas.closest("[data-feel]") ?? canvas;
    area.addEventListener("pointermove", event => { if (event.pointerType === "touch" || api.paused) return; const r = canvas.getBoundingClientRect(); v.mx = (event.clientX - r.left) / r.width * 2 - 1; v.my = 1 - (event.clientY - r.top) / r.height * 2; v.over = true; });
    area.addEventListener("pointerleave", () => { v.over = false; });
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
  still.addEventListener("change", () => api.pause(still.matches));
  api.of = id => views.get(document.getElementById(id));
  return api;
})();
