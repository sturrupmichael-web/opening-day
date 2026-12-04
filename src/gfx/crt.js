// The display pass: one WebGL2 fragment shader over the finished 270 × 480 frame.
// It draws the animated background behind the game (carousel-light spirals and drifting
// bulb dots that shift from dusk to night over the season, and speed up and turn red on
// the last Showtime), then the worn-CRT look, in this order:
//   1. barrel curve   2. chromatic offset   3. bloom   4. scanlines
//   5. grain + flicker   6. vignette
// strength 0 (Off) draws the background and crisp pixels only. Low (0.5) is curve,
// scanlines, light grain and vignette; colour fringing and bloom are Full only.
//
// If WebGL2 isn't available, createDisplay() returns null and main.js draws the game
// canvas straight to the screen with a plain background.

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  vUv.y = 1.0 - vUv.y;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uGame;
uniform vec2 uSize;      // game canvas size (270, 480)
uniform vec2 uOut;       // output size in device pixels
uniform float uTime;     // seconds
uniform float uStrength; // 0 off, 0.5 low, 1 full
uniform float uNight;    // 0 dusk .. 1 night (season progress)
uniform float uUrgent;   // 0 .. 1, last Showtime
uniform float uPulse;    // 0 .. 1, beat from the music
in vec2 vUv;
out vec4 outColor;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

vec2 barrel(vec2 uv) {
  vec2 c = uv - 0.5;
  float r2 = dot(c, c);
  // Normalised so the middle of each edge stays put; only the corners curve away.
  return 0.5 + c * (1.0 + uStrength * 0.12 * r2) / (1.0 + uStrength * 0.12 * 0.25);
}

// Sharp pixels at any scale: each game pixel is a solid block, and only the one device
// pixel on a block's edge is blended with its neighbour. Plain nearest sampling at a
// non-whole scale (phones) makes 1 px strokes uneven, and full bilinear blurs them.
// The texture is premultiplied, so blending with transparent pixels can't darken edges.
vec4 game(vec2 uv) {
  vec2 p = uv * uSize;
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 s = max(uOut / uSize, vec2(1.0)); // device pixels per game pixel
  vec2 c = i + 0.5 + clamp((f - 0.5) * s, -0.5, 0.5);
  return texture(uGame, c / uSize);
}

// The animated field, drawn on the game's own pixel grid so it stays chunky.
vec3 background(vec2 uv) {
  vec2 px = floor(uv * uSize);
  vec2 q = (px + 0.5) / uSize;
  vec3 duskTop = vec3(0.106, 0.082, 0.251);
  vec3 duskLow = vec3(0.227, 0.141, 0.388);
  vec3 nightTop = vec3(0.043, 0.031, 0.125);
  vec3 nightLow = vec3(0.106, 0.082, 0.251);
  vec3 top = mix(duskTop, nightTop, uNight);
  vec3 low = mix(duskLow, nightLow, uNight);
  // Dithered vertical gradient (4 x 4 Bayer).
  int bx = int(mod(px.x, 4.0));
  int by = int(mod(px.y, 4.0));
  int bayer[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  float th = (float(bayer[by * 4 + bx]) + 0.5) / 16.0;
  float t = q.y * 5.0;
  float k = floor(t) + step(th, fract(t));
  vec3 col = mix(top, low, clamp(k / 5.0, 0.0, 1.0));
  col = mix(col, vec3(0.30, 0.06, 0.12) + col * 0.4, uUrgent * 0.7);

  float speed = 1.0 + uUrgent * 2.5;
  // Carousel-light spirals around a point below the centre.
  vec2 c = (q - vec2(0.5, 0.62)) * vec2(uSize.x / uSize.y, 1.0);
  float r = length(c);
  float a = atan(c.y, c.x);
  float arm = sin(a * 5.0 + r * 26.0 - uTime * 0.5 * speed);
  float bulbs = step(0.92, arm) * step(0.5, fract(r * 40.0 - uTime * 0.3 * speed));
  vec3 bulbCol = mix(vec3(0.95, 0.70, 0.24), vec3(1.0, 0.31, 0.55), step(0.5, fract(a * 0.8)));
  bulbCol = mix(bulbCol, vec3(1.0, 0.25, 0.2), uUrgent);
  col += bulbCol * bulbs * (0.10 + 0.06 * uPulse) * smoothstep(0.75, 0.1, r);
  // Drifting bulb dots.
  vec2 cell = floor((px + vec2(uTime * 6.0 * speed, -uTime * 3.0)) / 18.0);
  float h = hash(cell);
  vec2 inCell = mod(px + vec2(uTime * 6.0 * speed, -uTime * 3.0), 18.0);
  float dot1 = step(h, 0.18) * step(abs(inCell.x - 9.0), 0.5) * step(abs(inCell.y - 9.0), 0.5);
  float tw = 0.5 + 0.5 * sin(uTime * 2.0 + h * 40.0);
  col += mix(vec3(0.95, 0.70, 0.24), vec3(1.0, 0.31, 0.55), step(0.09, h)) * dot1 * (0.25 + 0.35 * tw);
  return col;
}

vec3 scene(vec2 uv) {
  vec4 g = game(uv);
  return background(uv) * (1.0 - g.a) + g.rgb;
}

void main() {
  vec2 uv = barrel(vUv);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) {
    outColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  vec2 texel = 1.0 / uSize;
  vec2 fromCentre = uv - 0.5;

  // Effects that soften edges only come in above Low, so text stays crisp by default.
  float hi = clamp(uStrength * 2.0 - 1.0, 0.0, 1.0); // 0 at Low, 1 at Full

  // Chromatic offset: red and blue up to about 1.5 device pixels apart at the edges.
  vec2 ca = fromCentre * 3.0 / uOut * hi;
  vec3 col;
  col.r = scene(uv + ca).r;
  col.g = scene(uv).g;
  col.b = scene(uv - ca).b;

  // Bloom: very bright pixels nearby glow softly.
  vec3 glow = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float an = float(i) * 0.785398;
    vec3 s = game(uv + vec2(cos(an), sin(an)) * texel * 1.5).rgb;
    float l = dot(s, vec3(0.299, 0.587, 0.114));
    glow += s * smoothstep(0.8, 1.0, l);
  }
  col += glow / 8.0 * 0.3 * hi;

  // Scanlines: the lower half of each game pixel row dimmed 12–18%.
  float row = fract(uv.y * uSize.y);
  col *= 1.0 - step(0.5, row) * (0.12 * uStrength);

  // Grain and flicker.
  float n = hash(floor(vUv * uOut) + floor(uTime * 24.0)) - 0.5;
  col += n * 0.04 * uStrength * uStrength;
  col *= 1.0 + 0.012 * sin(uTime * 50.0) * uStrength;

  // Vignette at the corners.
  float v = smoothstep(0.85, 0.35, length(fromCentre * vec2(1.0, 0.9)) * 1.25);
  col *= mix(1.0, v, 0.7 * uStrength);

  outColor = vec4(col, 1.0);
}`;

/** The same barrel curve as the shader: screen uv (0–1) → game uv. For input mapping. */
export function barrel([u, v], strength) {
  const cx = u - 0.5;
  const cy = v - 0.5;
  const k = (1 + strength * 0.12 * (cx * cx + cy * cy)) / (1 + strength * 0.12 * 0.25);
  return [0.5 + cx * k, 0.5 + cy * k];
}

/** The inverse: game uv → screen uv (a few fixed-point steps). For placing taps in tests. */
export function unbarrel([u, v], strength) {
  let s = [u, v];
  for (let i = 0; i < 8; i++) {
    const [bu, bv] = barrel(s, strength);
    s = [s[0] + (u - bu), s[1] + (v - bv)];
  }
  return s;
}

export const CRT_LEVELS = { off: 0, low: 0.5, full: 1 };

/**
 * Sets up WebGL2 on `canvas` (the on-screen canvas). Returns { draw(source, uniforms) }
 * or null if WebGL2 isn't available.
 */
export function createDisplay(canvas) {
  let gl = null;
  try {
    gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
  } catch {
    gl = null;
  }
  if (!gl) return null;

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch {
    return null;
  }
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  // Linear, but game() picks coordinates so only block edges are blended.
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  const u = Object.fromEntries(['uGame', 'uSize', 'uOut', 'uTime', 'uStrength', 'uNight', 'uUrgent', 'uPulse'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.uniform1i(u.uGame, 0);

  return {
    gl,
    draw(source, { time = 0, strength = 0, night = 0, urgent = 0, pulse = 0 } = {}) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.uniform2f(u.uSize, source.width, source.height);
      gl.uniform2f(u.uOut, canvas.width, canvas.height);
      gl.uniform1f(u.uTime, time);
      gl.uniform1f(u.uStrength, strength);
      gl.uniform1f(u.uNight, night);
      gl.uniform1f(u.uUrgent, urgent);
      gl.uniform1f(u.uPulse, pulse);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    },
  };
}
