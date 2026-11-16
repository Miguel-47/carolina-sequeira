// Ink neurons on paper (after Ramón y Cajal). Neurons grow and wire together as the story scrolls;
// at the end the camera pulls back and the whole network turns out to fill the outline of a brain.
// main.js sets Scene.target (fractional section index) and Scene.pointer; Scene.count() = synapses formed.
window.Scene = (() => {
  const cv = document.getElementById('scene');
  const ctx = cv.getContext('2d');
  const ov = document.getElementById('signals'), ox = ov.getContext('2d');
  const gh = document.getElementById('ghost'), gx = gh.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const INK = '35,27,20', ACC = '163,84,58';
  const PAPER = [243, 237, 226], INK_C = [35, 27, 20], ACC_C = [163, 84, 58];   // match --paper, --ink, --accent in style.css
  let seed = 135746;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

  // ---- brain silhouette, side view, frontal lobe on the left (world units, ~1000 wide)
  const OUTLINE = [[-460, -20], [-450, -110], [-400, -200], [-320, -270], [-220, -320], [-100, -345], [30, -348], [150, -328],
    [260, -288], [350, -222], [420, -140], [455, -50], [458, 40], [432, 120], [412, 168], [430, 228], [402, 288], [330, 322],
    [250, 314], [205, 296], [196, 350], [190, 420], [142, 420], [134, 330], [112, 262], [40, 244], [-60, 238], [-160, 218],
    [-240, 184], [-282, 140], [-292, 96], [-330, 80], [-392, 68], [-440, 40]];
  const inBrain = (x, y) => {                      // ray casting against the outline
    let ins = false;
    for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
      const [xi, yi] = OUTLINE[i], [xj, yj] = OUTLINE[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
    }
    return ins;
  };
  // smooth closed curve through the outline (Catmull-Rom), plus two landmark sulci; drawn in at the very end
  function spline(P, closed) {
    const out = [], n = P.length, g = (i) => P[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const [p0, p1, p2, p3] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
      for (let s = 0; s < 8; s++) {
        const t = s / 8, t2 = t * t, t3 = t2 * t;
        for (let k = 0; k < 2; k++) out.push(0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3));
      }
    }
    if (closed) out.push(out[0], out[1]); else out.push(...P[n - 1]);
    return out;
  }
  const LINES = [
    spline(OUTLINE, true),
    spline([[-270, 112], [-170, 70], [-60, 40], [40, 4], [130, -46]], false),     // lateral fissure
    spline([[52, -346], [40, -270], [10, -190], [-10, -110], [-30, -40]], false),  // central sulcus
  ];

  // ---- neurons
  const N0 = [-330, -60];
  const pts = [N0];
  for (let k = 0; k < 6000 && pts.length < 110; k++) {
    const x = -470 + rnd() * 940, y = -360 + rnd() * 780;
    if (!inBrain(x, y)) continue;
    if (pts.every(([px, py]) => (px - x) ** 2 + (py - y) ** 2 > 64 * 64)) pts.push([x, y]);
  }
  const WD = [2.5, 1.45, .85];                     // stroke width per branch depth: a stepped taper, like a pen
  function makeNeuron([x, y]) {
    const n = { x, y, r: 4.5 + rnd() * 3.5, br: [], blob: [], fire: 0, last: -9, links: [] };
    for (let i = 0; i < 9; i++) n.blob.push(0.78 + rnd() * 0.44);
    const prim = 4 + ((rnd() * 3) | 0), a0 = rnd() * 6.283;
    for (let i = 0; i < prim; i++) grow(n, x, y, a0 + (i * 6.283) / prim + (rnd() - 0.5) * 0.7, 22 + rnd() * 20, 0, 0);
    return n;
  }
  const T = [[0, .45], [.45, .75], [.75, 1]];
  function grow(n, x, y, a, len, d) {
    const p = [x, y], steps = Math.max(3, Math.round(len / 5));
    for (let s = 1; s <= steps; s++) { a += (rnd() - 0.5) * 0.42; x += Math.cos(a) * len / steps; y += Math.sin(a) * len / steps; p.push(x, y); }
    n.br.push({ p, d, t0: T[d][0], t1: T[d][1] });
    if (d < 2) {
      const k = rnd() < 0.82 ? 2 : 1;
      for (let j = 0; j < k; j++) grow(n, x, y, a + (j ? -1 : 1) * (0.3 + rnd() * 0.5), len * (0.55 + rnd() * 0.3), d + 1);
    }
  }
  const neurons = pts.map(makeNeuron);
  // growth order spreads outward from the first neuron, with a little noise so the front is organic
  const order = neurons.map((n, i) => ({ i, d: Math.hypot(n.x - N0[0], n.y - N0[1]) + (i ? rnd() * 110 : -1e9) }))
    .sort((a, b) => a.d - b.d).map((o) => o.i);
  const SPAN = 7.7;                                // births spread over sections 0.1 .. 7.8
  order.forEach((idx, r) => { neurons[idx].birth = r === 0 ? -0.5 : 0.1 + (r / order.length) * SPAN; neurons[idx].rank = r; });

  // ---- connections (axons ending in a bouton): each neuron reaches for 2 older neighbours, sometimes one farther away
  const conns = [];
  const has = (a, b) => conns.some((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a));
  function connect(a, b) {
    if (a === b || has(a, b)) return;
    const A = neurons[a], B = neurons[b], dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy);
    const bend = (rnd() - 0.5) * 0.7 * L, cx = (A.x + B.x) / 2 - (dy / L) * bend, cy = (A.y + B.y) / 2 + (dx / L) * bend;
    const p = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20, u = 1 - t;
      p.push(u * u * A.x + 2 * u * t * cx + t * t * B.x, u * u * A.y + 2 * u * t * cy + t * t * B.y);
    }
    const c = { a, b, p, len: L * 1.1, birth: Math.max(A.birth, B.birth) + 0.45, prog: 0 };
    conns.push(c); A.links.push(c); B.links.push(c);
  }
  order.forEach((idx, r) => {
    if (!r) return;
    const n = neurons[idx];
    const older = order.slice(0, r).map((j) => ({ j, d: Math.hypot(neurons[j].x - n.x, neurons[j].y - n.y) })).sort((a, b) => a.d - b.d);
    older.slice(0, 2).forEach((o) => connect(idx, o.j));
    const far = older.filter((o) => o.d > 110 && o.d < 280);
    if (far.length && rnd() < 0.35) connect(idx, far[(rnd() * far.length) | 0].j);
  });

  // ---- glia / dust: tiny dots that make the brain outline legible once zoomed out
  const dots = [];
  for (let k = 0; dots.length < 760 && k < 20000; k++) {
    const x = -470 + rnd() * 940, y = -360 + rnd() * 780;
    if (inBrain(x, y)) dots.push({ x, y, r: 0.6 + rnd() * 1.1, birth: 0.1 + clamp(Math.hypot(x - N0[0], y - N0[1]) / 820) * SPAN + rnd() * 0.5 });
  }

  // ---- camera keyframes, one per section: zoom and how far the focus has travelled from the first neuron to the brain centre
  const Z = [3.0, 2.35, 2.0, 1.7, 1.45, 1.28, 1.15, 1.05, 1.0, 0.9];
  const F = [0, .1, .2, .33, .48, .6, .72, .83, .93, 1];
  // scene opacity per section: it steps back behind the tagline and the long lists
  const A = [1, 1, .22, .9, .7, .8, .7, .55, .9, 1];
  const END = [-10, 40];

  // ---- state
  let W = 0, H = 0, dpr = 1, phone = false;
  const api = { target: 0, pointer: null, count: () => formed };
  let shown = 0, formed = 0, t0 = performance.now(), last = t0, pulses = [], nextAmbient = 1.5, dirty = true;
  let mq = 1, netDpr = 0, drawnKey = '', settleAt = 0, ovDirty = false, drawMs = 4, moveDt = 0.016;

  function resize() {
    W = innerWidth; H = innerHeight; phone = W <= 820;
    dpr = window.__glScale || Math.min(devicePixelRatio || 1, phone ? 1.75 : 2);
    ov.width = Math.round(W * dpr); ov.height = Math.round(H * dpr);
    netDpr = 0; ovDirty = true; dirty = true;
  }
  addEventListener('resize', resize);
  resize();
  mq = Math.min(dpr, 1);

  function view(pos) {
    let i = Math.min(Math.floor(pos), Z.length - 2), f = smooth(0.12, 0.88, pos - i);
    if (pos >= Z.length - 1) { i = Z.length - 2; f = 1; }
    if (pos <= 0) { i = 0; f = 0; }
    const z = lerp(Z[i], Z[i + 1], f), k = lerp(F[i], F[i + 1], f);
    const fit = phone ? Math.min(W * 0.96 / 1000, H * 0.9 / 820) : Math.min(W * 0.55 / 1000, H * 0.82 / 820);
    const sc = fit * z * (phone ? 1.12 : 1);
    const ox = phone ? W * 0.5 : W * 0.69, oy = phone ? H * 0.36 : H * 0.53;
    const cx = lerp(N0[0], END[0], k), cy = lerp(N0[1], END[1], k);
    const al = lerp(A[i], A[i + 1], f) * (phone ? (pos < 0.6 ? 0.85 : 0.42) : 1);
    return { sc, al, tx: ox - cx * sc, ty: oy - cy * sc };
  }

  function fire(i, depth, from) {
    const n = neurons[i];
    n.fire = 1;
    if (depth <= 0) return;
    n.links.forEach((c) => {
      if (c.prog < 1 || c === from || pulses.length > 140) return;
      if (from && rnd() > 0.7) return;
      pulses.push({ c, rev: c.b === i, t: 0, depth: depth - 1 });
    });
  }
  const at = (p, t) => {                           // point at fraction t along a polyline stored flat
    const m = p.length / 2 - 1, f = clamp(t) * m, i = Math.min(m - 1, Math.floor(f)), k = f - i;
    return [lerp(p[i * 2], p[i * 2 + 2], k), lerp(p[i * 2 + 1], p[i * 2 + 3], k)];
  };

  function somaPath(c, n, cx, cy, s) {             // irregular ink blob
    c.beginPath();
    for (let i = 0; i <= 9; i++) {
      const a = (i / 9) * 6.283, r = s * n.blob[i % 9];
      const a2 = ((i - 0.5) / 9) * 6.283, r2 = s * (n.blob[i % 9] + n.blob[(i + 8) % 9]) / 2 * 1.04;
      if (!i) c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      else c.quadraticCurveTo(cx + Math.cos(a2) * r2, cy + Math.sin(a2) * r2, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
  }
  // opaque colour: ink (or clay when firing) mixed toward the paper by the scene fade, so nothing shows through a soma
  const solid = (ga, f) => `rgb(${[0, 1, 2].map((k) => Math.round(PAPER[k] + (INK_C[k] + (ACC_C[k] - INK_C[k]) * f - PAPER[k]) * ga)).join(',')})`;

  // The network layer is the expensive one: it is repainted only when the view or growth changes, at a lower
  // resolution while moving (tuned to how long it takes on this device), then once sharp when it settles.
  // Signals and firing neurons live on a light overlay canvas that repaints every frame.
  function drawNetwork(v, gp, fade, res) {
    if (res !== netDpr) { netDpr = res; cv.width = Math.round(W * res); cv.height = Math.round(H * res); }
    const { sc, al, tx, ty } = v;
    const X = (x) => x * sc + tx, Y = (y) => y * sc + ty;
    const vis = (n, m) => X(n.x) > -m * sc && X(n.x) < W + m * sc && Y(n.y) > -m * sc && Y(n.y) < H + m * sc;
    ctx.setTransform(res, 0, 0, res, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = fade * al;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';

    // the brain's outline inks itself in once every neuron has grown
    const ol = smooth(8.15, 8.95, shown);
    if (ol > 0) {
      ctx.strokeStyle = `rgba(${INK},.6)`;
      LINES.forEach((p, li) => {
        const t = li ? clamp(ol * 1.6 - 0.6) : ol; if (t <= 0) return;
        ctx.lineWidth = li ? 1.1 : 1.7;
        const m = p.length / 2 - 1, end = Math.floor(t * m);
        ctx.beginPath(); ctx.moveTo(X(p[0]), Y(p[1]));
        for (let i = 1; i <= end; i++) ctx.lineTo(X(p[i * 2]), Y(p[i * 2 + 1]));
        if (end < m) { const [x, y] = at(p, t); ctx.lineTo(X(x), Y(y)); }
        ctx.stroke();
      });
    }

    // glia
    ctx.fillStyle = `rgba(${INK},.30)`;
    ctx.beginPath();
    const ds = Math.sqrt(sc) * 0.75;
    dots.forEach((d) => {
      const a = clamp((gp - d.birth) / 0.6); if (a <= 0) return;
      const x = X(d.x), y = Y(d.y); if (x < -4 || x > W + 4 || y < -4 || y > H + 4) return;
      const r = d.r * ds * a; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.283);
    });
    ctx.fill();

    // axons
    ctx.strokeStyle = `rgba(${INK},.34)`;
    ctx.lineWidth = Math.max(0.5, 0.8 * sc * 0.55);
    ctx.beginPath();
    conns.forEach((c) => {
      if (c.prog <= 0) return;
      const m = c.p.length / 2 - 1, f = c.prog * m, end = Math.floor(f);
      ctx.moveTo(X(c.p[0]), Y(c.p[1]));
      for (let i = 1; i <= end; i++) ctx.lineTo(X(c.p[i * 2]), Y(c.p[i * 2 + 1]));
      if (end < m) { const [x, y] = at(c.p, c.prog); ctx.lineTo(X(x), Y(y)); }
    });
    ctx.stroke();

    // dendrites, batched by depth
    for (let d = 0; d < 3; d++) {
      ctx.strokeStyle = `rgba(${INK},${[.72, .6, .5][d]})`;
      ctx.lineWidth = Math.max(0.45, WD[d] * sc * 0.55);
      ctx.beginPath();
      neurons.forEach((n) => {
        if (n.g <= 0 || !vis(n, 110)) return;
        n.br.forEach((b) => {
          if (b.d !== d) return;
          const lp = clamp((n.g - b.t0) / (b.t1 - b.t0)); if (lp <= 0) return;
          const m = b.p.length / 2 - 1, f = lp * m, end = Math.floor(f);
          ctx.moveTo(X(b.p[0]), Y(b.p[1]));
          for (let i = 1; i <= end; i++) ctx.lineTo(X(b.p[i * 2]), Y(b.p[i * 2 + 1]));
          if (end < m) { const [x, y] = at(b.p, lp); ctx.lineTo(X(x), Y(y)); }
        });
      });
      ctx.stroke();
    }

    // boutons (where a synapse has formed)
    ctx.fillStyle = `rgba(${ACC},.85)`;
    ctx.beginPath();
    const br = Math.max(1.2, 1.7 * Math.sqrt(sc));
    conns.forEach((c) => {
      if (c.prog < 1) return;
      const [x, y] = at(c.p, 0.93), sx = X(x), sy = Y(y);
      if (sx < -5 || sx > W + 5 || sy < -5 || sy > H + 5) return;
      ctx.moveTo(sx + br, sy); ctx.arc(sx, sy, br, 0, 6.283);
    });
    ctx.fill();

    // somas
    const ga = ctx.globalAlpha;
    ctx.globalAlpha = 1; ctx.fillStyle = solid(ga, 0);
    neurons.forEach((n) => {
      if (n.g <= 0 || !vis(n, 20)) return;
      somaPath(ctx, n, X(n.x), Y(n.y), Math.min(1, n.g * 3) * n.r * sc); ctx.fill();
    });
  }

  function drawOverlay(v, fade, dt) {
    const { sc, al, tx, ty } = v;
    const X = (x) => x * sc + tx, Y = (y) => y * sc + ty;
    const busy = pulses.length || neurons.some((n) => n.fire > 0);
    if (!busy && !ovDirty) return;
    ovDirty = !!busy;
    ox.setTransform(dpr, 0, 0, dpr, 0, 0);
    ox.clearRect(0, 0, W, H);
    const ga = fade * al;
    // firing neurons: clay soma and an expanding ring
    neurons.forEach((n) => {
      if (n.fire <= 0 || n.g <= 0) return;
      const s = Math.min(1, n.g * 3) * n.r * sc, cx = X(n.x), cy = Y(n.y);
      ox.globalAlpha = 1; ox.fillStyle = solid(ga, n.fire);
      somaPath(ox, n, cx, cy, s * 1.02); ox.fill();
      ox.globalAlpha = ga; ox.beginPath(); ox.arc(cx, cy, s * (1.4 + (1 - n.fire) * 5), 0, 6.283);
      ox.strokeStyle = `rgba(${ACC},${(n.fire * 0.55).toFixed(3)})`; ox.lineWidth = 1.2; ox.stroke();
    });
    // signals travelling along axons
    ox.globalAlpha = ga;
    pulses = pulses.filter((p) => {
      p.t += (dt * 340) / p.c.len;
      if (p.t >= 1) { fire(p.rev ? p.c.a : p.c.b, p.depth, p.c); return false; }
      for (let k = 0; k < 6; k++) {
        const t = p.t - k * 0.022; if (t < 0) break;
        const [x, y] = at(p.c.p, p.rev ? 1 - t : t);
        ox.beginPath(); ox.arc(X(x), Y(y), Math.max(1.4, 2.6 * Math.sqrt(sc)) * (1 - k * 0.13), 0, 6.283);
        ox.fillStyle = `rgba(${ACC},${(0.9 - k * 0.15).toFixed(2)})`; ox.fill();
      }
      return true;
    });
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const el = (now - t0) / 1000;

    if (!still && Math.abs(api.target - shown) > 1.2) {
      // A far jump (nav click): animating through every section in between means a heavy repaint per frame.
      // Instead keep a snapshot of the current drawing on top, draw the destination once, and fade the snapshot.
      gh.width = cv.width; gh.height = cv.height; gx.drawImage(cv, 0, 0);
      gh.style.transition = 'none'; gh.style.opacity = '1';
      requestAnimationFrame(() => requestAnimationFrame(() => { gh.style.transition = 'opacity .9s cubic-bezier(.22,1,.36,1)'; gh.style.opacity = '0'; }));
      shown = api.target; pulses = []; ovDirty = true;
    }
    shown = still ? api.target : lerp(shown, api.target, 1 - Math.exp(-dt * 3.2));
    if (Math.abs(api.target - shown) < 5e-4) shown = api.target;
    const intro = still ? 1 : -0.5 + Math.min(1, el / 3.6) * 1.5;
    const gp = Math.max(shown, intro);
    const fade = still ? 1 : smooth(0, 2.6, el);
    const v = view(shown);

    // growth state
    neurons.forEach((n) => { n.g = clamp((gp - n.birth) / 0.9); n.fire = Math.max(0, n.fire - dt * 0.9); });
    formed = 0;
    conns.forEach((c) => { c.prog = clamp((gp - c.birth) / 0.6); if (c.prog >= 1) formed++; });

    // pointer stimulates the nearest grown neuron (a little like TMS)
    const P = api.pointer;
    if (!still && P && now - P.t < 1800) {
      const wx = (P.x - v.tx) / v.sc, wy = (P.y - v.ty) / v.sc, lim = 46 / v.sc;
      let best = -1, bd = lim * lim;
      neurons.forEach((n, i) => { const d = (n.x - wx) ** 2 + (n.y - wy) ** 2; if (n.g > 0.6 && d < bd) { bd = d; best = i; } });
      if (best >= 0 && el - neurons[best].last > 1.6) { neurons[best].last = el; fire(best, 3); api.onfire && api.onfire(); }
    }
    // ambient: now and then a formed synapse carries a signal
    if (!still && el > nextAmbient) {
      nextAmbient = el + 0.6 + rnd() * 1.1;
      const ready = conns.filter((c) => c.prog >= 1);
      if (ready.length) { const c = ready[(rnd() * ready.length) | 0]; pulses.push({ c, rev: rnd() < 0.5, t: 0, depth: 1 }); }
    }

    const key = `${shown.toFixed(4)}|${gp.toFixed(4)}|${fade.toFixed(3)}|${W}x${H}`;
    if (key !== drawnKey || dirty) {
      drawnKey = key; dirty = false; settleAt = now + 160;
      const res = window.__glScale || Math.max(0.5, Math.round(mq * 4) / 4);   // quarter steps: each change reallocates the canvas
      const t = performance.now(); drawNetwork(v, gp, fade, res);
      drawMs = lerp(drawMs, performance.now() - t, 0.3);
      // real frame time includes rasterising, which happens after this call returns
      moveDt = lerp(moveDt, dt, 0.2);
      if (!window.__glScale) mq = moveDt > 0.024 ? Math.max(0.5, mq - 0.08) : moveDt < 0.018 ? Math.min(dpr, mq + 0.04) : mq;
    } else if (settleAt && now > settleAt) {
      settleAt = 0;
      if (netDpr !== dpr) drawNetwork(v, gp, fade, dpr);   // one sharp repaint once still
    }
    drawOverlay(v, fade, dt);
  }
  requestAnimationFrame(frame);
  return api;
})();
