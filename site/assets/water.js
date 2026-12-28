// The pond. The painting on the left lies under still water. The shadows of
// three koi wander slowly over the bottom; lily pads and leaves drift on the
// surface; light from above wavers across the painting; now and then a
// dragonfly visits, touching the water or resting on a pad. At night,
// fireflies. Over Hiroshige's sudden shower it rains, and over his snowy
// shrine it snows.
//
// Click the water to drop a stone: the painting bends beneath the ripples,
// leaves and pads are pushed aside, and a dragonfly nearby takes off. The
// koi keep to themselves. Nothing happens on hover, and nothing outside the
// painting is touched.
//
// With reduced motion the pond stays still; without WebGL the surface still
// lives and the painting wobbles when touched.
//
// The wave simulation and the way the painting is bent follow jQuery Ripples
// by sirxemic (MIT, https://github.com/sirxemic/jquery.ripples): the same
// height-field update with gentle damping, run on a fixed clock over square
// cells a few pixels wide, and a bend that comes from the surface's normal, so
// it is bounded however steep a wave is. Without that bound the painting
// shivers.
(() => {
  // the drawings of pads, leaves and the dragonfly sit beside this script
  const here = (document.currentScript && document.currentScript.src) || location.href;
  const asset = (name) => new URL(`pond/${name}`, here).href;
  const art = document.querySelector('.art');
  // phones get the pages alone: no pond
  if (!art || matchMedia('(max-width: 959px)').matches) return;
  const stage = art.querySelector('.art-stage');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;
  const isDark = () => root.getAttribute('data-theme') === 'dark' ||
    (!root.getAttribute('data-theme') && matchMedia('(prefers-color-scheme: dark)').matches);
  let weather = { bridge: 'rain', benzaiten: 'snow' }[art.dataset.art] || '';
  const rand = (a, b) => a + Math.random() * (b - a);
  const W = () => art.clientWidth, H = () => art.clientHeight;
  const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  const surface = document.createElement('div');
  surface.className = 'surface';
  surface.setAttribute('aria-hidden', 'true');
  art.appendChild(surface);
  const make = (cls, html, size) => {
    const el = document.createElement('div');
    el.className = cls;
    if (size) el.style.width = el.style.height = `${size}px`;
    el.innerHTML = html;
    surface.appendChild(el);
    return el;
  };

  /* ---------------- lily pads, one in flower, and fallen leaves ---------------- */
  const img = (name) => `<img src="${asset(name)}" alt="" draggable="false">`;
  const pads = [['pad-1.svg', 118], ['pad-2.svg', 88], ['pad-3.svg', 68]].map(([file, size], i) => {
    const el = make('pad', img(file), size);
    // start near the edges of the panel, not over the middle of the painting
    const side = i % 2 ? rand(0.74, 0.9) : rand(0.08, 0.26);
    return { el, size, x: side * W(), y: rand(0.15, 0.85) * H(), vx: 0, vy: 0, r: rand(0, 360), vr: rand(-3, 3), bob: 0, phase: rand(0, 6.28), mass: 3 + size / 30 };
  });
  // the pond keeps the real season (?season=spring|summer|autumn|winter to preview another):
  // cherry petals in spring, willow and more dragonflies in summer, every leaf in autumn,
  // a few dry leaves and a light flurry in winter
  const season = (new URLSearchParams(location.search).get('season')) ||
    ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][new Date().getMonth()];
  root.dataset.season = season;
  const fall = {
    spring: [['leaf-cherry.svg', 34], ['leaf-cherry.svg', 30], ['leaf-cherry.svg', 38], ['leaf-cherry.svg', 28], ['leaf-willow.svg', 60]],
    summer: [['leaf-willow.svg', 66], ['leaf-willow.svg', 54], ['leaf-cherry.svg', 40]],
    autumn: [['leaf-beech.svg', 62], ['leaf-cherry.svg', 58], ['leaf-willow.svg', 66], ['leaf-ginkgo.svg', 48], ['leaf-beech.svg', 50], ['leaf-ginkgo.svg', 40]],
    winter: [['leaf-beech.svg', 56], ['leaf-ginkgo.svg', 44]],
  }[season] || [['leaf-beech.svg', 62], ['leaf-cherry.svg', 58], ['leaf-willow.svg', 66], ['leaf-ginkgo.svg', 48]];
  const leaves = fall.map(([file, size]) => {
    const el = make('leaf', img(file), size);
    return { el, size, x: rand(0, 1) * W(), y: rand(0, 1) * H(), vx: 0, vy: 0, r: rand(0, 360), vr: rand(-3, 3), bob: 0, phase: rand(0, 6.28), mass: 1 };
  });
  const floaters = [...pads, ...leaves];
  const place = (f) => {
    const b = Math.sin(f.phase) * 0.035 * (1 + f.bob * 3) / Math.sqrt(f.mass);
    f.el.style.transform = `translate(${(f.x - f.size / 2).toFixed(1)}px, ${(f.y - f.size / 2).toFixed(1)}px) rotate(${f.r.toFixed(1)}deg) scale(${(1 + b).toFixed(3)})`;
  };
  floaters.forEach(place);
  if (still) return;

  const current = { x: 4.5, y: 2 };  // a slow drift, pixels per second
  // text set on the water: pads and leaves drift around it, not under it
  const words = [...art.querySelectorAll('.folio-title, .folio-dek, .folio .meta-line, .folio-down')];
  let isles = [], islesAt = -1e9;
  const islands = (t) => {
    if (t - islesAt > 800) {
      islesAt = t;
      const a = art.getBoundingClientRect();
      isles = words.map((e) => { const r = e.getBoundingClientRect(); return [r.left - a.left, r.top - a.top, r.right - a.left, r.bottom - a.top]; });
    }
    return isles;
  };
  const stepFloaters = (dt, t) => {
    const w = W(), h = H();
    const isl = words.length ? islands(t) : [];
    floaters.forEach((f, i) => {
      isl.forEach(([l, tp, rt, b]) => {
        const m = f.size * 0.5;
        if (f.x > l - m && f.x < rt + m && f.y > tp - m && f.y < b + m) {
          // out the nearest side, gently
          const dl = f.x - (l - m), dr = rt + m - f.x, du = f.y - (tp - m), dd = b + m - f.y, k = 180 * dt;
          const mn = Math.min(dl, dr, du, dd);
          if (mn === dr) f.vx += k; else if (mn === dl) f.vx -= k; else if (mn === dd) f.vy += k; else f.vy -= k;
        }
      });
      const k = 1 / f.mass;
      const wander = Math.sin(t / 3100 + i * 1.7) * 3;
      f.vx += ((current.x + wander) * k - f.vx) * 0.004;
      f.vy += ((current.y + Math.cos(t / 2700 + i) * 2) * k - f.vy) * 0.004;
      f.x += f.vx * dt; f.y += f.vy * dt;
      f.r += f.vr * dt;
      f.vr += ((Math.sin(t / 4000 + i) * 5 * k) - f.vr) * 0.01;
      f.bob *= 0.985;
      f.phase += dt * (1.6 + f.bob * 6);
      const m = f.size;
      if (f.x > w + m) f.x = -m; if (f.x < -m) f.x = w + m;
      if (f.y > h + m) f.y = -m; if (f.y < -m) f.y = h + m;
      place(f);
    });
  };
  const pushFloaters = (x, y, force = 1) => [...floaters, ...lanterns].forEach((f) => {
    const dx = f.x - x, dy = f.y - y, d = Math.hypot(dx, dy) || 1;
    const k = force * 220 / (1 + d / 70) / f.mass;
    f.vx += dx / d * k; f.vy += dy / d * k;
    f.vr += (Math.random() - .5) * 120 * force / (1 + d / 80) / f.mass;
    f.bob = Math.min(1, f.bob + force * 1.2 / (1 + d / 90));
  });

  /* ---------------- fallback: the painting wobbles through an SVG filter ---------------- */
  const svgNS = 'http://www.w3.org/2000/svg';
  const fx = document.createElementNS(svgNS, 'svg');
  fx.setAttribute('width', '0'); fx.setAttribute('height', '0'); fx.setAttribute('aria-hidden', 'true');
  fx.style.position = 'absolute';
  fx.innerHTML = '<filter id="wobble" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.008 0.022" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter>';
  document.body.appendChild(fx);
  const disp = fx.querySelector('feDisplacementMap');
  let wobbleT0 = -1e9;
  const wobbleAt = (t) => {
    const img = stage && stage.querySelector('img');
    if (!img) return;
    const k = (t - wobbleT0) / 1800;
    if (k < 0 || k >= 1) { if (img.style.filter) { img.style.filter = ''; disp.setAttribute('scale', '0'); } return; }
    img.style.filter = 'url(#wobble) var(--img-filter) var(--shadow)';
    disp.setAttribute('scale', (24 * Math.sin(Math.PI * Math.min(1, k * 1.6)) * (1 - k)).toFixed(2));
  };

  /* ---------------- the water (WebGL2 height field) ---------------- */
  const KOI = 3;
  const canvas = document.createElement('canvas');
  canvas.className = 'pond';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false });
  const water = gl && gl.getExtension('EXT_color_buffer_float') ? makeWater() : null;

  function makeWater() {
    const vs = `#version 300 es
      in vec2 p; out vec2 uv;
      void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
    const dropFs = `#version 300 es
      precision highp float; in vec2 uv; out vec4 o;
      uniform sampler2D tex; uniform vec2 center; uniform float radius; uniform float strength; uniform float aspect;
      void main() {
        vec4 info = texture(tex, uv);
        float d = max(0.0, 1.0 - length((center - uv) * vec2(aspect, 1.0)) / radius);
        d = 0.5 - cos(d * 3.14159265) * 0.5;
        info.r -= d * strength;
        o = info;
      }`;
    const stepFs = `#version 300 es
      precision highp float; in vec2 uv; out vec4 o;
      uniform sampler2D tex; uniform vec2 delta; uniform float aspect;
      void main() {
        vec4 info = texture(tex, uv);
        vec2 dx = vec2(delta.x, 0.0), dy = vec2(0.0, delta.y);
        float avg = (texture(tex, uv - dx).r + texture(tex, uv + dx).r + texture(tex, uv - dy).r + texture(tex, uv + dy).r) * 0.25;
        info.g += (avg - info.r) * 2.0;
        info.g *= 0.9975;   // run at 120 Hz: the same fade per second as 0.995 at 60
        info.r += info.g;
        // open water: waves fade into the edges instead of bouncing back
        float edge = min(min(uv.x, 1.0 - uv.x) * aspect, min(uv.y, 1.0 - uv.y));
        float damp = mix(0.86, 1.0, smoothstep(0.0, 0.07, edge));
        info.g *= damp; info.r *= damp;
        o = info;
      }`;
    const drawFs = `#version 300 es
      precision highp float; in vec2 uv; out vec4 o;
      uniform sampler2D water; uniform sampler2D img; uniform vec4 rect; uniform vec2 delta;
      uniform float bright; uniform float hasImg; uniform vec3 wall; uniform float perturb; uniform float aspect; uniform float time; uniform float night;
      uniform vec4 fish[${KOI}];     // x, y, heading, size

      // a koi's shadow on the bottom, in its own coordinates: x runs from the head (+1) to the tail (-1.4)
      float koi(vec2 p, vec4 f, float ph) {
        vec2 q = (p - f.xy) * vec2(aspect, 1.0);
        float c = cos(-f.z), s = sin(-f.z);
        q = vec2(c * q.x - s * q.y, s * q.x + c * q.y) / f.w;
        if (dot(q, q) > 3.4) return 0.0;
        q.y += sin(q.x * 2.4 - time * 5.0 + ph) * 0.10 * smoothstep(0.4, -1.3, q.x);
        float taper = mix(0.30, 0.07, smoothstep(0.45, -1.0, q.x)) * sqrt(max(0.0, 1.0 - pow(max(0.0, q.x - 0.35) / 0.75, 2.0)));
        float along = smoothstep(1.12, 0.95, q.x) * smoothstep(-1.15, -0.85, q.x);
        float body = along * (1.0 - smoothstep(taper * 0.35, taper * 1.45, abs(q.y)));
        float tx = -q.x - 0.95;
        float spread = 0.05 + tx * 0.75;
        float tail = smoothstep(-0.05, 0.05, tx) * smoothstep(0.5, 0.36, tx) * (1.0 - smoothstep(spread * 0.35, spread * 1.4, abs(q.y)))
                   * (1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.07, abs(q.y))) * smoothstep(0.15, 0.4, tx));
        vec2 fv = vec2(q.x - 0.35, abs(q.y) - 0.24);
        float fins = 1.0 - smoothstep(0.06, 0.16, length(fv * vec2(1.4, 2.4)));
        return clamp(max(max(body, tail * 0.8), fins * 0.55), 0.0, 1.0);
      }
      // light from above, wavering across the bottom of the pond
      float caustic(vec2 p, float t) {
        p *= vec2(aspect, 1.0) * 9.0;
        vec2 q = p + vec2(sin(p.y * 0.9 + t * 0.7), cos(p.x * 0.8 - t * 0.6)) * 0.9;
        q += vec2(sin(q.y * 1.7 - t * 0.5), cos(q.x * 1.5 + t * 0.4)) * 0.5;
        float v = sin(q.x) * sin(q.y);
        return pow(1.0 - abs(v), 7.0);
      }
      void main() {
        // the surface normal from central differences; its tilt (at most 1) bends the view
        float hx = (texture(water, uv + vec2(delta.x, 0.0)).r - texture(water, uv - vec2(delta.x, 0.0)).r) * 0.5;
        float hy = (texture(water, uv + vec2(0.0, delta.y)).r - texture(water, uv - vec2(0.0, delta.y)).r) * 0.5;
        vec2 tilt = vec2(hx, hy) / sqrt(hx * hx + hy * hy + delta.y * delta.y);
        vec2 ruv = uv + tilt * perturb * vec2(1.0 / aspect, 1.0);
        float spec = pow(max(0.0, dot(tilt, normalize(vec2(-0.6, 1.0)))), 4.0) * 0.45;
        float cl = caustic(ruv, time * 0.6) * 0.65 + caustic(ruv * 1.37 + 3.1, time * 0.75) * 0.35;
        float shadow = 0.0;
        for (int i = 0; i < ${KOI}; i++) shadow = max(shadow, koi(ruv + vec2(0.006, -0.010), fish[i], float(i) * 2.1));
        shadow *= 0.34;

        vec2 iuv = (ruv - rect.xy) / rect.zw;
        bool over = hasImg > 0.5 && uv.x >= rect.x && uv.x <= rect.x + rect.z && uv.y >= rect.y && uv.y <= rect.y + rect.w;
        bool seen = hasImg > 0.5 && iuv.x >= 0.0 && iuv.x <= 1.0 && iuv.y >= 0.0 && iuv.y <= 1.0;
        if (over && !seen) {
          // the ray bends off the painting: the wall shows through, not a smear of its edge
          float light = spec * 0.6 + cl * mix(0.045, 0.02, night) * (1.0 - shadow * 2.0);
          o = vec4(wall * (1.0 - shadow * 0.55) + vec3(light), 1.0);
        } else if (seen) {
          vec3 c = texture(img, iuv).rgb * bright;
          c *= 1.0 + cl * mix(0.07, 0.035, night) * (1.0 - shadow * 2.0);
          c *= 1.0 - length(tilt) * 0.12;
          c *= 1.0 - shadow;
          o = vec4(c + vec3(spec * 0.6), 1.0);
        } else {
          float light = spec * 0.6 + cl * mix(0.045, 0.02, night) * (1.0 - shadow * 2.0);
          float a = clamp(light + shadow * 0.55, 0.0, 0.8);
          o = vec4(vec3(light), a);
        }
      }`;
    const compile = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const program = (fs) => {
      const p = gl.createProgram();
      gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, 'p');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ''); u[name] = gl.getUniformLocation(p, name); }
      return { p, u };
    };
    let P;
    try { P = { drop: program(dropFs), step: program(stepFs), draw: program(drawFs) }; } catch (_) { return null; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    let SW = 200, SH = 250, A, B;
    const target = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, SW, SH, 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      return { t, f };
    };
    const grid = () => {
      const cell = 4;
      SW = Math.max(64, Math.min(420, Math.round(art.clientWidth / cell)));
      SH = Math.max(64, Math.min(420, Math.round(art.clientHeight / cell)));
      A = target(); B = target();
    };
    grid();
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) return null;
    art.insertBefore(canvas, surface);

    const size = () => {
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(art.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(art.clientHeight * dpr));
    };
    size();

    const imgTex = gl.createTexture();
    let imgEl = null, imgSrc = '', hasImg = 0, tainted = false;
    const loadImage = () => {
      const el = stage && (stage.querySelector('img.on') || stage.querySelector('img'));
      if (!el || !el.complete || !el.naturalWidth) return;
      imgEl = el;
      const src = el.currentSrc || el.src;
      if (src === imgSrc) return;
      imgSrc = src;
      gl.bindTexture(gl.TEXTURE_2D, imgTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el); } catch (_) { tainted = true; hasImg = 0; return; }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      hasImg = 1;
    };
    const imageRect = () => {
      if (!imgEl) return [0, 0, 0, 0];
      const a = art.getBoundingClientRect(), r = imgEl.getBoundingClientRect();
      const s = Math.min(r.width / imgEl.naturalWidth, r.height / imgEl.naturalHeight);
      const w = imgEl.naturalWidth * s, h = imgEl.naturalHeight * s;
      const left = r.left - a.left + (r.width - w) / 2, top = r.top - a.top + (r.height - h) / 2;
      return [left / a.width, 1 - (top + h) / a.height, w / a.width, h / a.height];
    };
    const pass = (prog, out, setup) => {
      gl.useProgram(prog.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.f : null);
      gl.viewport(0, 0, out ? SW : canvas.width, out ? SH : canvas.height);
      setup(prog.u);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const swap = () => { const t = A; A = B; B = t; };
    const drop = (ux, uy, strength, radiusPx) => {
      const h = Math.max(1, art.clientHeight), radius = Math.max(radiusPx, 3 * h / SH) / h;
      pass(P.drop, B, (u) => {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.t);
        gl.uniform1i(u.tex, 0);
        gl.uniform2f(u.center, ux, uy);
        gl.uniform1f(u.radius, radius);
        gl.uniform1f(u.strength, strength);
        gl.uniform1f(u.aspect, art.clientWidth / Math.max(1, art.clientHeight));
      });
      swap();
    };
    // the wall's colour, for where the water bends light off the painting
    let wallRGB = [0.9, 0.9, 0.9], wallAt = -1e9;
    const wallColor = (t) => {
      if (t - wallAt < 500) return wallRGB;
      wallAt = t;
      const c = getComputedStyle(art).backgroundColor;
      const n = (c.match(/[\d.]+/g) || []).map(Number);
      if (c.startsWith('color(') && n.length >= 3) wallRGB = n.slice(0, 3);
      else if (n.length >= 3) wallRGB = n.slice(0, 3).map((v) => v / 255);
      return wallRGB;
    };
    const fishData = new Float32Array(KOI * 4);
    let acc = 0, lastStep = -1;
    const step = (koi, t) => {
      // a fixed clock, 120 updates a second: ripples travel twice as fast as at 60
      acc += lastStep < 0 ? 1 / 120 : Math.min(0.1, (t - lastStep) / 1000);
      lastStep = t;
      for (let i = 0; i < 6 && acc >= 1 / 120; i++, acc -= 1 / 120) {
        pass(P.step, B, (u) => {
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.t);
          gl.uniform1i(u.tex, 0); gl.uniform2f(u.delta, 1 / SW, 1 / SH);
          gl.uniform1f(u.aspect, art.clientWidth / Math.max(1, art.clientHeight));
        });
        swap();
      }
      if (!hasImg && !tainted) loadImage();
      const [rx, ry, rw, rh] = imageRect();
      koi.forEach((f, i) => fishData.set([f.x, f.y, f.a, f.size], i * 4));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      pass(P.draw, null, (u) => {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.t);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, imgTex);
        gl.uniform1i(u.water, 0); gl.uniform1i(u.img, 1);
        gl.uniform4f(u.rect, rx, ry, rw, rh);
        gl.uniform2f(u.delta, 1 / SW, 1 / SH);
        gl.uniform1f(u.bright, isDark() ? 0.88 : 1.0);
        gl.uniform3fv(u.wall, wallColor(t));
        gl.uniform1f(u.perturb, 0.016);
        gl.uniform1f(u.night, isDark() ? 1 : 0);
        gl.uniform1f(u.hasImg, hasImg && rw > 0 ? 1 : 0);
        gl.uniform1f(u.aspect, art.clientWidth / Math.max(1, art.clientHeight));
        gl.uniform1f(u.time, t / 1000);
        gl.uniform4fv(u.fish, fishData);
      });
    };
    let resizeTimer;
    addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { size(); grid(); }, 150); });
    return { drop, step, loadImage, isTainted: () => tainted };
  }

  /* ---------------- the koi: shadows that keep to themselves ---------------- */
  // positions are fractions of the panel, y measured upwards (as in the shader)
  const koi = [
    { x: 0.38, y: 0.5, a: 0.4, size: 0.072, speed: 0.024 },
    { x: 0.66, y: 0.3, a: 2.7, size: 0.056, speed: 0.027 },
    { x: 0.5, y: 0.78, a: -1.3, size: 0.046, speed: 0.021 },
  ].map((f, i) => ({ ...f, ph: i * 2.1, turn: 0, wake: 0 }));
  const stepKoi = (dt, t) => {
    const aspect = W() / Math.max(1, H());
    koi.forEach((f) => {
      f.turn += (Math.sin(t / 2300 + f.ph) * 0.6 + Math.sin(t / 970 + f.ph * 1.3) * 0.35 - f.turn) * 0.02;
      let steer = f.turn * 0.5;
      // back towards the middle near the edges
      const cx = 0.5 - f.x, cy = 0.5 - f.y;
      const edge = Math.max(Math.abs(cx) - 0.33, Math.abs(cy) - 0.37, 0);
      steer += wrapAngle(Math.atan2(cy, cx * aspect) - f.a) * edge * 8;
      // and give each other room
      koi.forEach((o) => {
        if (o === f) return;
        const dx = (f.x - o.x) * aspect, dy = f.y - o.y, d = Math.hypot(dx, dy);
        if (d < 0.14) steer += wrapAngle(Math.atan2(dy, dx) - f.a) * (0.14 - d) * 10;
      });
      f.a = wrapAngle(f.a + steer * dt);
      f.x = Math.min(0.98, Math.max(0.02, f.x + Math.cos(f.a) * f.speed * dt / aspect));
      f.y = Math.min(0.98, Math.max(0.02, f.y + Math.sin(f.a) * f.speed * dt));
    });
  };

  /* ---------------- a dragonfly, now and then ---------------- */
  const fly = make('dragonfly', `<img class="w" src="${asset('dragonfly-wings.svg')}" alt="" draggable="false"><img src="${asset('dragonfly-body.svg')}" alt="" draggable="false">`, 76);
  const df = { state: 'away', next: performance.now() + (season === 'summer' ? rand(3000, 6000) : rand(7000, 12000)), x: -60, y: -60, h: 0, tx: 0, ty: 0, until: 0, plan: [], pad: null, stop: '', dipped: false, t0: 0 };
  const placeFly = () => { fly.style.transform = `translate(${(df.x - 38).toFixed(1)}px, ${(df.y - 38).toFixed(1)}px) rotate(${df.h.toFixed(3)}rad)`; };
  const offEdge = () => {
    const w = W(), h = H(), side = Math.floor(rand(0, 4));
    return side === 0 ? [-50, rand(0, h)] : side === 1 ? [w + 50, rand(0, h)] : side === 2 ? [rand(0, w), -50] : [rand(0, w), h + 50];
  };
  const leave = () => { [df.tx, df.ty] = offEdge(); df.state = 'leaving'; df.pad = null; fly.classList.remove('landed'); };
  const nextStop = () => {
    const stop = df.plan.shift();
    if (!stop) return leave();
    df.state = 'flying'; df.stop = stop; df.dipped = false;
    fly.classList.remove('landed');
    if (stop === 'pad') df.pad = pads[Math.floor(rand(0, pads.length))];
    else { df.pad = null; df.tx = rand(0.15, 0.85) * W(); df.ty = rand(0.15, 0.85) * H(); }
  };
  const stepFly = (dt, t) => {
    if (df.state === 'away') {
      if (t < df.next) return;
      [df.x, df.y] = offEdge();
      df.plan = Math.random() < 0.6 ? ['hover', 'pad', 'hover'] : ['hover', 'hover', 'pad'];
      fly.classList.add('here');
      nextStop();
    }
    if (df.pad) { df.tx = df.pad.x + df.pad.size * 0.12; df.ty = df.pad.y - df.pad.size * 0.05; }
    const dx = df.tx - df.x, dy = df.ty - df.y, d = Math.hypot(dx, dy);
    if (df.state === 'flying' || df.state === 'leaving') {
      // dragonflies turn sharply and fly straight
      df.h += Math.max(-7 * dt, Math.min(7 * dt, wrapAngle(Math.atan2(dy, dx) - df.h)));
      const v = Math.min(df.state === 'leaving' ? 420 : 300, d * 2.6 + 30);
      df.x += Math.cos(df.h) * v * dt; df.y += Math.sin(df.h) * v * dt;
      if (df.state === 'leaving' && (df.x < -60 || df.y < -60 || df.x > W() + 60 || df.y > H() + 60)) {
        df.state = 'away'; df.next = t + (season === 'summer' ? rand(9000, 18000) : rand(22000, 40000)); fly.classList.remove('here');
      } else if (df.state === 'flying' && d < 6) {
        if (df.stop === 'pad') { df.state = 'resting'; df.until = t + rand(3500, 6500); fly.classList.add('landed'); }
        else { df.state = 'hovering'; df.until = t + rand(1500, 2600); df.t0 = t; }
      }
    } else if (df.state === 'hovering') {
      df.x += Math.sin(t / 90) * 0.25; df.y += Math.cos(t / 130) * 0.25;
      if (!df.dipped && t - df.t0 > 700) {
        // it touches the water with the tip of its tail
        df.dipped = true;
        const tipX = df.x - Math.cos(df.h) * 30, tipY = df.y - Math.sin(df.h) * 30;
        water && water.drop(tipX / W(), 1 - tipY / H(), 0.007, 12);
        pushFloaters(tipX, tipY, 0.15);
      }
      if (t > df.until) nextStop();
    } else if (df.state === 'resting') {
      df.x += (df.tx - df.x) * 0.2; df.y += (df.ty - df.y) * 0.2;
      df.h += wrapAngle(df.pad.r * Math.PI / 180 - df.h) * 0.02;
      if (t > df.until) nextStop();
    }
    placeFly();
  };
  /* now and then it leaves the pond to visit the menu (site.js asks) */
  const sky = document.createElement('div');
  sky.className = 'sky';
  sky.setAttribute('aria-hidden', 'true');
  document.body.appendChild(sky);
  let trip = null;
  document.addEventListener('dragonfly-visit', (e) => {
    if (trip || !visible || away()) return;
    const a = art.getBoundingClientRect();
    const here = df.state !== 'away';
    trip = {
      x: here ? a.left + df.x : a.right - 30, y: here ? a.top + df.y : a.top + a.height * 0.45, h: here ? df.h : 0,
      tx: e.detail.target.x, ty: e.detail.target.y, phase: 'out', until: 0, detail: e.detail,
    };
    df.state = 'visiting'; df.pad = null;
    fly.classList.remove('landed'); fly.classList.add('here');
    sky.appendChild(fly);
    start();
  });
  const stepTrip = (dt, t) => {
    const v = trip, dx = v.tx - v.x, dy = v.ty - v.y, d = Math.hypot(dx, dy);
    if (v.phase === 'hover') {
      v.x += Math.sin(t / 90) * 0.3; v.y += Math.cos(t / 130) * 0.3;
      v.h += wrapAngle(Math.sin(t / 700) * 0.4 - v.h) * 0.03;
      if (t > v.until) {
        const a = art.getBoundingClientRect();
        v.phase = 'back'; v.tx = a.left + a.width * rand(0.3, 0.7); v.ty = a.top + a.height * rand(0.25, 0.65);
        v.detail.depart && v.detail.depart();
      }
    } else {
      v.h += Math.max(-6 * dt, Math.min(6 * dt, wrapAngle(Math.atan2(dy, dx) - v.h)));
      const speed = Math.min(340, d * 2.4 + 40);
      v.x += Math.cos(v.h) * speed * dt; v.y += Math.sin(v.h) * speed * dt;
      if (d < 7 && v.phase === 'out') { v.phase = 'hover'; v.until = t + 3600; v.detail.arrive && v.detail.arrive(); }
      else if (d < 9 && v.phase === 'back') {
        // home: back into the pond, where it hovers a moment and touches the water
        const a = art.getBoundingClientRect();
        surface.appendChild(fly);
        df.x = v.x - a.left; df.y = v.y - a.top; df.h = v.h;
        df.state = 'hovering'; df.until = t + 1600; df.t0 = t; df.dipped = false; df.plan = Math.random() < 0.5 ? ['pad'] : [];
        const done = v.detail.done;
        trip = null;
        done && done();
        return;
      }
    }
    fly.style.transform = `translate(${(v.x - 38).toFixed(1)}px, ${(v.y - 38).toFixed(1)}px) rotate(${v.h.toFixed(3)}rad)`;
  };

  const startle = (x, y) => {
    if (df.state === 'away' || df.state === 'leaving' || df.state === 'visiting') return;
    const nearPad = df.state === 'resting' && df.pad && Math.hypot(df.pad.x - x, df.pad.y - y) < df.pad.size;
    if (nearPad || Math.hypot(df.x - x, df.y - y) < 120) leave();
  };

  /* ---------------- fireflies, when it is dark ---------------- */
  const glows = Array.from({ length: 7 }, () => ({ el: make('firefly', ''), x: rand(0, 1) * W(), y: rand(0, 1) * H(), vx: 0, vy: 0, ph: rand(0, 6.28), sp: rand(0.6, 1.2) }));
  const stepFireflies = (dt, t) => {
    const dark = isDark();
    surface.classList.toggle('night', dark);
    if (!dark) return;
    const w = W(), h = H();
    glows.forEach((f) => {
      f.vx += (rand(-1, 1) * 30 - f.vx * 0.6) * dt; f.vy += (rand(-1, 1) * 30 - f.vy * 0.6) * dt;
      f.x = (f.x + f.vx * dt + w) % w; f.y = (f.y + f.vy * dt + h) % h;
      f.el.style.transform = `translate(${f.x.toFixed(1)}px, ${f.y.toFixed(1)}px)`;
      f.el.style.opacity = (Math.max(0, Math.sin(t / 1000 * f.sp + f.ph)) ** 3).toFixed(3);
    });
  };

  /* ---------------- weather from the painting ---------------- */
  let nextDrop = 0;
  const flakes = Array.from({ length: 16 }, () => ({ el: make('flake', ''), born: -1e9, life: 1, x: 0, y: 0, drift: 0 }));
  const flakeCount = () => weather === 'snow' ? 16 : (!weather && season === 'winter' ? 5 : 0);
  document.addEventListener('pond-weather', (e) => { weather = e.detail || ''; });
  const stepWeather = (dt, t) => {
    if (weather === 'rain' && water) {
      // a passing shower: heavier, then lighter
      const rate = 7 + 5 * Math.sin(t / 7000);
      if (nextDrop < t - 200) nextDrop = t - 200;
      while (t > nextDrop) {
        nextDrop += 1000 / rate * rand(0.4, 1.6);
        water.drop(rand(0, 1), rand(0, 1), rand(0.0018, 0.0035), rand(12, 16));
      }
    }
    const nFlakes = flakeCount();
    flakes.forEach((f, i) => {
      if (i >= nFlakes) { if (f.el.style.opacity !== '0') f.el.style.opacity = '0'; f.born = -1e9; return; }
      const age = (t - f.born) / f.life;
      if (age >= 1) {
        if (f.born > 0 && water) water.drop(f.x / W(), 1 - f.y / H(), 0.0016, 12);
        f.born = t + rand(0, 2500); f.life = rand(2600, 5200);
        f.x = rand(0, 1) * W(); f.y = rand(0, 1) * H(); f.drift = rand(-8, 8);
        f.el.style.width = f.el.style.height = `${rand(3, 6).toFixed(1)}px`;
        f.el.style.opacity = '0';
        return;
      }
      if (age < 0) return;
      // falling towards the water: it comes closer, settles, and melts
      f.x += f.drift * dt;
      f.el.style.transform = `translate(${f.x.toFixed(1)}px, ${f.y.toFixed(1)}px) scale(${(1.6 - age * 0.7).toFixed(3)})`;
      f.el.style.opacity = (Math.min(1, age * 4) * (1 - age ** 4) * 0.95).toFixed(3);
    });
  };

  /* ---------------- paper lanterns, after dark ----------------
     At night a small button under the painting sets a paper lantern afloat
     (as at tōrō nagashi): it enters from the near edge, drifts slowly across
     with the current, and its light flickers on the water and the painting.
     Stones push lanterns as they push the pads. With the lights on they fade. */
  const lanterns = [];
  // an unlit lantern waits at the water's edge; touching it lights it and lets it go
  const dockHost = art.querySelector('.folio-art') || art;
  const dock = document.createElement('button');
  dock.type = 'button';
  dock.className = 'lantern-dock';
  dock.setAttribute('aria-label', 'Set a paper lantern afloat');
  dock.innerHTML = '<span class="dock-lantern" aria-hidden="true"><span class="box"></span><span class="flame"></span></span><span class="dock-label" aria-hidden="true">Set a lantern afloat</span>';
  dockHost.appendChild(dock);
  let docking = false;
  const floatLantern = () => {
    if (!isDark() || docking) return;
    docking = true;
    dock.classList.add('lit');
    // the candle catches, then the lantern slips onto the water from where it sat
    setTimeout(() => {
      const a = art.getBoundingClientRect(), d = dock.querySelector('.dock-lantern').getBoundingClientRect();
      if (lanterns.length >= 8) lanterns[0].fading = true;
      const el = make('lantern', '<span class="glow"></span><span class="box"></span><span class="flame"></span>', 34);
      const l = { el, size: 34, x: d.left + d.width / 2 - a.left, y: d.top + d.height / 2 - a.top, vx: rand(-6, 6), vy: -rand(26, 32), r: 0, vr: rand(-4, 4),
        bob: 1, phase: rand(0, 6.28), mass: 2.2, f: 1, fp: rand(0, 100), born: performance.now(), fading: false, gone: 0 };
      lanterns.push(l);
      water && water.drop(l.x / W(), 1 - l.y / H(), 0.02, 18);
      dock.classList.remove('lit'); dock.classList.add('empty');
      start();
      setTimeout(() => { dock.classList.remove('empty'); docking = false; }, 2600);
    }, 650);
  };
  dock.addEventListener('click', floatLantern);
  const stepLanterns = (dt, t) => {
    const dark = isDark();
    art.classList.toggle('is-night', dark);
    const w = W(), h = H();
    for (let i = lanterns.length - 1; i >= 0; i--) {
      const l = lanterns[i];
      if (!dark || t - l.born > 150000 || l.y < -60) l.fading = true;
      l.gone = l.fading ? Math.min(1, l.gone + dt / 2.5) : 0;
      if (l.gone >= 1) { l.el.remove(); lanterns.splice(i, 1); continue; }
      // the current, and a slow wish to drift away from the near edge
      l.vx += ((current.x * 0.25 + Math.sin(t / 5200 + l.fp) * 3) - l.vx) * 0.006;
      l.vy += ((-16 + Math.cos(t / 4300 + l.fp) * 3) - l.vy) * 0.006;
      if (l.x < 30) l.vx += 6 * dt; if (l.x > w - 30) l.vx -= 6 * dt;
      // away from the bank, a little faster at first
      l.x += l.vx * dt; l.y += l.vy * dt;
      l.vr += ((Math.sin(t / 3800 + l.fp) * 3) - l.vr) * 0.01; l.r += l.vr * dt;
      l.bob *= 0.985; l.phase += dt * (1.3 + l.bob * 6);
      // a candle's flicker: slow wander plus a little quick noise
      l.f = 0.82 + 0.1 * Math.sin(t / 430 + l.fp) + 0.05 * Math.sin(t / 97 + l.fp * 3) + 0.03 * Math.random();
      l.el.style.opacity = (1 - l.gone).toFixed(3);
      l.el.style.setProperty('--f', l.f.toFixed(3));
      place(l);
    }
  };

  /* ---------------- the loop: runs while the pond is on screen ---------------- */
  let visible = true, raf = 0, last = performance.now();
  const away = () => root.classList.contains('pond-away');
  const loop = (t) => {
    if (away()) { raf = 0; return; }
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    stepFloaters(dt, t);
    if (trip) stepTrip(dt, t); else stepFly(dt, t);
    stepFireflies(dt, t);
    stepLanterns(dt, t);
    stepWeather(dt, t);
    if (water) { stepKoi(dt, t); water.step(koi, t); }
    wobbleAt(t);
    raf = (visible || trip) && !document.hidden ? requestAnimationFrame(loop) : 0;
  };
  const start = () => { if (!raf && (visible || trip) && !document.hidden && !away()) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); }).observe(art);
  }
  document.addEventListener('visibilitychange', start);
  document.addEventListener('pondchange', () => {
    // put away mid-visit: the dragonfly simply goes home
    if (trip && away()) {
      const done = trip.detail.done;
      trip = null; surface.appendChild(fly); fly.classList.remove('here');
      df.state = 'away'; df.next = performance.now() + rand(20000, 35000);
      done && done();
    }
    start();
  });
  // upload the painting once the page is idle, so the first click is instant
  (window.requestIdleCallback || ((f) => setTimeout(f, 300)))(() => water && water.loadImage());
  start();

  /* ---------------- a click is a stone ---------------- */
  art.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('a, button')) return;
    const r = art.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top, t = performance.now();
    pushFloaters(x, y);
    startle(x, y);
    if (water) {
      water.loadImage();
      water.drop(x / r.width, 1 - y / r.height, 0.05, 24);
      if (water.isTainted()) wobbleT0 = t;
    } else {
      wobbleT0 = t;
    }
    hint && hint.classList.remove('show');
    try { sessionStorage.setItem('pond', '1'); } catch (_) {}
    start();
  });

  /* ---------------- a quiet hint, once per visit ---------------- */
  let hint = null;
  try {
    if (!sessionStorage.getItem('pond') && !away()) {
      hint = document.createElement('p');
      hint.className = 'pond-hint';
      hint.textContent = 'Touch the water.';
      art.appendChild(hint);
      setTimeout(() => hint && hint.classList.add('show'), 2600);
      setTimeout(() => hint && hint.classList.remove('show'), 9000);
    }
  } catch (_) {}
})();
