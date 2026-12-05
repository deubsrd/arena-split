/* Arena Split — gráficos: qualidade por aparelho, texturas com relevo geradas no navegador,
   céu com luz do sol de verdade (modelo de Preetham) e imagens dos efeitos.
   As texturas são feitas por código (sem baixar nada) e ficam iguais em todo aparelho. */
window.GFX = (() => {
  'use strict';
  const UA = navigator.userAgent;
  const isTV = /SMART-TV|SmartTV|Tizen|Web0S|webOS|NetCast|BRAVIA|HbbTV|AFT|CrKey|Android TV/i.test(UA);
  const isTouch = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && navigator.maxTouchPoints > 0);

  /* ---------- qualidade ---------- */
  const LEVELS = ['baixa', 'media', 'alta'];
  let saved = null; try { saved = localStorage.getItem('as-q'); } catch (e) { }
  const autoLevel = isTV ? 'baixa' : isTouch ? 'media' : 'alta';
  const level = LEVELS.includes(saved) ? saved : autoLevel;
  const Q = {
    level, autoLevel, auto: !LEVELS.includes(saved),
    pbr: level !== 'baixa',              // materiais com brilho e reflexo do céu
    shadows: level === 'alta',           // sombra do sol em tempo real
    tex: level === 'baixa' ? 256 : 512,  // tamanho das texturas
    decals: level === 'baixa' ? 24 : level === 'media' ? 48 : 90,
    puffs: level === 'baixa' ? 28 : 56,
    shells: level === 'baixa' ? 0 : 24,
    light: level !== 'baixa',            // clarão do tiro ilumina em volta
    trees: level === 'baixa' ? 70 : level === 'media' ? 140 : 220
  };
  function setLevel(l) { try { if (l === 'auto') localStorage.removeItem('as-q'); else localStorage.setItem('as-q', l); } catch (e) { } }

  /* ---------- ruído que emenda nas bordas (para repetir a textura sem costura) ---------- */
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function vnoise(w, h, cx, cy, r, out, amp) {
    const L = new Float32Array(cx * cy); for (let i = 0; i < L.length; i++) L[i] = r();
    const sx = cx / w, sy = cy / h;
    for (let y = 0; y < h; y++) {
      const fy = y * sy, iy = fy | 0, ty = fy - iy, uy = ty * ty * (3 - 2 * ty), r0 = (iy % cy) * cx, r1 = ((iy + 1) % cy) * cx, row = y * w;
      for (let x = 0; x < w; x++) {
        const fx = x * sx, ix = fx | 0, tx = fx - ix, ux = tx * tx * (3 - 2 * tx), c0 = ix % cx, c1 = (ix + 1) % cx;
        const a = L[r0 + c0], b = L[r0 + c1], top = a + (b - a) * ux, c = L[r1 + c0], d = L[r1 + c1];
        out[row + x] += (top + (c + (d - c) * ux - top) * uy) * amp;
      }
    }
  }
  // fbm: soma de oitavas. cx/cy = células na primeira oitava
  function fbm(w, h, cx, cy, oct, seed, gain = .5) {
    const r = rng(seed), out = new Float32Array(w * h); let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) { vnoise(w, h, Math.max(1, Math.round(cx)), Math.max(1, Math.round(cy)), r, out, amp); tot += amp; amp *= gain; cx *= 2; cy *= 2; }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  }
  const sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;

  /* ---------- imagem → textura ---------- */
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function toTex(c, srgb) {
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = level === 'alta' ? 4 : level === 'media' ? 2 : 1; if (srgb) t.encoding = THREE.sRGBEncoding;
    return t;
  }
  // relevo → normal map (verde para cima, como o three.js espera)
  function normalFrom(H, w, h, k) {
    const c = canvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data, s = k * w / 256;
    for (let y = 0; y < h; y++) {
      const yu = ((y - 1 + h) % h) * w, yd = ((y + 1) % h) * w, row = y * w;
      for (let x = 0; x < w; x++) {
        const xl = (x - 1 + w) % w, xr = (x + 1) % w;
        const nx = -(H[row + xr] - H[row + xl]) * s, ny = (H[yd + x] - H[yu + x]) * s, l = Math.sqrt(nx * nx + ny * ny + 1), i = (row + x) * 4;
        d[i] = (nx / l * .5 + .5) * 255; d[i + 1] = (ny / l * .5 + .5) * 255; d[i + 2] = (1 / l * .5 + .5) * 255; d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return toTex(c, false);
  }
  // cria albedo + relevo. fn(x, y, i) devolve [r, g, b] (0..255) e pode mexer em H
  function make(w, h, H, color, k, after) {
    const c = canvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const v = color(x, y, i); d[i * 4] = v[0]; d[i * 4 + 1] = v[1]; d[i * 4 + 2] = v[2]; d[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    if (after) after(g, w, h);
    return { map: toTex(c, true), normalMap: normalFrom(H, w, h, k) };
  }
  const RGB = (c, k = 1) => [c[0] * k, c[1] * k, c[2] * k];
  const lerpC = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  // pedrinhas/bolhas: soma um domo no relevo e devolve máscara para cor
  function blobs(w, h, H, M, n, rmin, rmax, r, hgt) {
    for (let k = 0; k < n; k++) {
      const cx = r() * w, cy = r() * h, rad = mix(rmin, rmax, r()), tone = r();
      for (let yy = Math.floor(cy - rad); yy <= cy + rad; yy++) for (let xx = Math.floor(cx - rad); xx <= cx + rad; xx++) {
        const dx = (xx - cx) / rad, dy = (yy - cy) / rad, q = 1 - dx * dx - dy * dy; if (q <= 0) continue;
        const i = ((yy + h) % h) * w + ((xx + w) % w), v = Math.sqrt(q);
        H[i] = Math.max(H[i], .5 + v * hgt); if (M) M[i] = Math.max(M[i], (tone + .001) * (v > .2 ? 1 : 0));
      }
    }
  }

  /* ---------- receitas ---------- */
  const T = {}, S = () => Q.tex;
  const R = {
    ground() { // terra batida com cascalho
      const w = S(), h = w, n1 = fbm(w, h, 4, 4, 4, 11), n2 = fbm(w, h, 48, 48, 2, 12), H = new Float32Array(w * h), M = new Float32Array(w * h);
      for (let i = 0; i < H.length; i++) H[i] = n1[i] * .25 + n2[i] * .25;
      blobs(w, h, H, M, w * h / 260, w / 180, w / 70, rng(13), .35);
      return make(w, h, H, (x, y, i) => {
        const base = lerpC([112, 100, 80], [124, 120, 110], smooth(.35, .7, n1[i]));
        if (M[i] > 0) return RGB(lerpC([96, 92, 86], [150, 144, 132], M[i]), .9 + n2[i] * .2);
        return RGB(base, .82 + n2[i] * .3);
      }, 2.4);
    },
    grass() { // capim do lado de fora do muro
      const w = S(), h = w, n1 = fbm(w, h, 3, 3, 4, 21), n2 = fbm(w, h, 64, 64, 2, 22), H = new Float32Array(w * h);
      for (let i = 0; i < H.length; i++) H[i] = n2[i] * .6 + n1[i] * .2;
      return make(w, h, H, (x, y, i) => RGB(lerpC([70, 88, 40], [126, 116, 66], smooth(.4, .75, n1[i])), .7 + n2[i] * .5), 2);
    },
    wall() { // blocos de concreto
      const w = S(), h = w / 2, n = fbm(w, h, 32, 16, 3, 31), st = fbm(w, h, 24, 2, 3, 32), H = new Float32Array(w * h), r = rng(33), tone = [];
      for (let k = 0; k < 16; k++) tone.push(.86 + r() * .22);
      const rows = 4, bh = h / rows, bw = w / 2, mort = Math.max(2, w / 110);
      const blk = (x, y) => { const ry = Math.floor(y / bh), off = ry % 2 ? bw / 2 : 0, xx = (x + off) % w, bx = Math.floor(xx / bw); return { m: Math.min(xx - bx * bw, (bx + 1) * bw - xx, y - ry * bh, (ry + 1) * bh - y), id: ry * 2 + bx }; };
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const b = blk(x, y); H[i] = b.m < mort ? .15 + b.m / mort * .3 : .6 + n[i] * .3; }
      return make(w, h, H, (x, y, i) => { const b = blk(x, y); if (b.m < mort) return RGB([118, 114, 104], .9); const k = tone[b.id] * (.86 + n[i] * .25) * (1 - smooth(.55, .9, st[i]) * .25 * (1 - y / h)); return RGB([152, 148, 136], k); }, 3);
    },
    plaster() { // reboco
      const w = S(), h = w, n = fbm(w, h, 24, 24, 4, 41), big = fbm(w, h, 3, 3, 3, 42), H = new Float32Array(w * h);
      for (let i = 0; i < H.length; i++) H[i] = n[i] * .7 + big[i] * .1;
      return make(w, h, H, (x, y, i) => { const dirt = smooth(.78, 1, y / h) * .35 + smooth(.6, .85, big[i]) * .15; return RGB(lerpC([184, 170, 142], [112, 98, 78], dirt), .9 + n[i] * .18); }, 1.6);
    },
    roofC() { // laje de concreto
      const w = S() / 2, h = w, n = fbm(w, h, 16, 16, 4, 51), big = fbm(w, h, 2, 2, 3, 52), H = new Float32Array(w * h);
      for (let i = 0; i < H.length; i++) H[i] = n[i] * .5;
      return make(w, h, H, (x, y, i) => RGB(lerpC([118, 116, 108], [82, 82, 78], smooth(.45, .8, big[i])), .85 + n[i] * .3), 1.4);
    },
    road() { // asfalto com faixa amarela (metade de cima)
      const w = S() / 2, h = w * 2, n = fbm(w, h, 32, 64, 2, 61), big = fbm(w, h, 3, 6, 3, 62), H = new Float32Array(w * h), r = rng(63);
      for (let i = 0; i < H.length; i++) H[i] = n[i] * .5 + (r() < .05 ? .25 : 0);
      return make(w, h, H, (x, y, i) => {
        if (Math.abs(x - w / 2) < w / 42 && y < h / 2) return RGB([206, 184, 84], .82 + n[i] * .2);
        return RGB(lerpC([62, 62, 60], [44, 45, 44], smooth(.4, .8, big[i])), .8 + n[i] * .4 + (H[i] > .5 ? .25 : 0));
      }, 1.8);
    },
    sand() { // sacos de areia
      const w = S(), h = w / 2, weave = fbm(w, h, 128, 64, 1, 71), n = fbm(w, h, 8, 4, 3, 72), H = new Float32Array(w * h), rows = 4, bh = h / rows, bw = w / 4;
      const bag = (x, y) => { const ry = Math.floor(y / bh), off = ry % 2 ? bw / 2 : 0, xx = (x + off) % w, bx = Math.floor(xx / bw), dx = ((xx - bx * bw) / bw - .5) * 2, dy = ((y - ry * bh) / bh - .5) * 2; return 1 - Math.pow(Math.abs(dx), 4) - dy * dy; };
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const q = bag(x, y); H[i] = (q > 0 ? Math.sqrt(q) * .8 : 0) + weave[i] * .06; }
      return make(w, h, H, (x, y, i) => { const q = bag(x, y); return RGB([170, 152, 108], (q > 0 ? .62 + Math.sqrt(q) * .42 : .45) * (.88 + n[i] * .2) * (.92 + weave[i] * .12)); }, 3.4);
    },
    wood(kind) { // caixote (frame + tábuas + diagonal) ou tábuas soltas
      const w = S() / 2, h = w, grain = fbm(w, h, 3, 48, 3, 81 + kind.length), n = fbm(w, h, 8, 8, 3, 82), H = new Float32Array(w * h);
      const plank = kind === 'plank', boards = plank ? 6 : 5, fr = w * .09;
      const col = kind === 'crateB' ? [164, 124, 72] : kind === 'crate' ? [126, 92, 52] : [120, 88, 52];
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        const bx = (x / w) * boards, gap = Math.abs(bx - Math.round(bx)) * w / boards < Math.max(1, w / 160);
        let hh = gap ? .1 : .45 + grain[i] * .2;
        if (!plank) { const edge = Math.min(x, y, w - x, h - y) < fr, diag = Math.abs((kind === 'crateB' ? (w - x) : x) - y) < fr * .7; if (edge || diag) hh = .8 + grain[i] * .15; }
        H[i] = hh;
      }
      return make(w, h, H, (x, y, i) => { const k = H[i] < .2 ? .45 : H[i] > .75 ? .92 : .8; return RGB(col, k * (.85 + grain[i] * .35) * (.92 + n[i] * .15)); }, 2.2, kind === 'crateB' ? (g, W) => { g.fillStyle = 'rgba(25,18,10,.55)'; g.font = `bold ${W * .15 | 0}px sans-serif`; g.textAlign = 'center'; g.fillText('FRÁGIL', W / 2, W * .56); } : null);
    },
    dirt() { // terra da colina
      const w = S() / 2, h = w, n1 = fbm(w, h, 4, 4, 4, 91), n2 = fbm(w, h, 32, 32, 2, 92), H = new Float32Array(w * h), M = new Float32Array(w * h);
      for (let i = 0; i < H.length; i++) H[i] = n1[i] * .4 + n2[i] * .2;
      blobs(w, h, H, M, w * h / 500, w / 120, w / 50, rng(93), .3);
      return make(w, h, H, (x, y, i) => M[i] > 0 ? RGB([132, 124, 110], .8 + M[i] * .4) : n1[i] > .62 ? RGB([92, 104, 54], .8 + n2[i] * .3) : RGB([126, 104, 70], .8 + n2[i] * .35), 2);
    },
    concrete() { // piso de concreto em placas, com manchas de óleo e desgaste
      const w = S(), h = w, n = fbm(w, h, 24, 24, 3, 161), big = fbm(w, h, 3, 3, 4, 162), oil = fbm(w, h, 5, 5, 4, 163), H = new Float32Array(w * h), j = Math.max(1, w / 128);
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const joint = x < j || y < j; H[i] = joint ? .1 : .5 + n[i] * .12; }
      return make(w, h, H, (x, y, i) => { if (H[i] < .2) return RGB([70, 70, 68], .9); let c = lerpC([150, 148, 142], [118, 116, 110], smooth(.35, .75, big[i])); c = lerpC(c, [62, 60, 56], smooth(.66, .82, oil[i]) * .7); return RGB(c, .88 + n[i] * .2); }, 1.2);
    },
    mud() { // chão de mata: terra escura, folhas caídas e raízes
      const w = S(), h = w, n1 = fbm(w, h, 4, 4, 4, 171), n2 = fbm(w, h, 40, 40, 2, 172), H = new Float32Array(w * h), M = new Float32Array(w * h);
      for (let i = 0; i < H.length; i++) H[i] = n1[i] * .3 + n2[i] * .25;
      blobs(w, h, H, M, w * h / 140, w / 160, w / 60, rng(173), .18);
      return make(w, h, H, (x, y, i) => {
        if (M[i] > 0) { const t = M[i]; return RGB(t > .66 ? [86, 64, 34] : t > .33 ? [112, 86, 44] : [70, 82, 38], .75 + n2[i] * .4); }
        return RGB(lerpC([58, 46, 32], [84, 70, 48], smooth(.35, .7, n1[i])), .8 + n2[i] * .3);
      }, 2.2);
    },
    water() { // água: ondinhas no relevo, cor quase toda do reflexo
      const w = S() / 2, h = w, a = fbm(w, h, 12, 12, 3, 181), b = fbm(w, h, 26, 26, 2, 182), H = new Float32Array(w * h);
      for (let i = 0; i < H.length; i++) H[i] = a[i] * .6 + b[i] * .4;
      return make(w, h, H, (x, y, i) => RGB([34, 52, 56], .85 + a[i] * .2), 1.6);
    },
    straw() { // telhado de palha
      const w = S() / 2, h = w, st = fbm(w, h, 64, 3, 2, 191), n = fbm(w, h, 6, 6, 3, 192), H = new Float32Array(w * h), rows = 8;
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const ry = (y / h * rows) % 1; H[i] = st[i] * .6 + ry * .4; }
      return make(w, h, H, (x, y, i) => RGB(lerpC([150, 124, 72], [96, 80, 46], smooth(.3, .8, n[i])), (.7 + st[i] * .4) * (.8 + ((y / h * rows) % 1) * .3)), 2.5);
    },
    bark() { // casca de árvore
      const w = S() / 4, h = w, st = fbm(w, h, 10, 2, 3, 201), n = fbm(w, h, 24, 24, 2, 202), H = new Float32Array(w * h);
      for (let i = 0; i < H.length; i++) H[i] = st[i] * .7 + n[i] * .3;
      return make(w, h, H, (x, y, i) => RGB([82, 66, 48], .6 + st[i] * .6), 3);
    },
    container(hex) { // chapa ondulada pintada, com ferrugem
      const w = S(), h = w / 2, n = fbm(w, h, 16, 8, 3, 101), rust = fbm(w, h, 10, 5, 4, 102 + (hex & 255)), streak = fbm(w, h, 48, 3, 2, 103), H = new Float32Array(w * h), ribs = 26;
      const base = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        const rail = y < h * .05 || y > h * .95, s = Math.sin(x / w * ribs * Math.PI * 2);
        H[i] = rail ? .9 : .5 + Math.max(-.35, Math.min(.35, s * .6)) + n[i] * .04;
      }
      return make(w, h, H, (x, y, i) => {
        const rail = y < h * .05 || y > h * .95, ru = smooth(.62, .78, rust[i]), dirt = smooth(.5, .85, streak[i]) * .3 * (y / h);
        let c = lerpC(base, [112, 62, 34], ru * .85); c = lerpC(c, [60, 50, 40], dirt);
        return RGB(c, (rail ? .7 : .78 + (H[i] - .5) * .5) * (.9 + n[i] * .18));
      }, 3);
    },
    barrel() { // tambor vermelho com faixa e aros
      const w = S() / 4, h = w, n = fbm(w, h, 8, 8, 3, 111), rust = fbm(w, h, 6, 6, 4, 112), H = new Float32Array(w * h);
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const v = y / h; H[i] = .4 + (Math.abs(v - .33) < .02 || Math.abs(v - .67) < .02 ? .4 : 0) + (v < .04 || v > .96 ? .3 : 0) + n[i] * .05; }
      return make(w, h, H, (x, y, i) => { const v = y / h, band = Math.abs(v - .5) < .09; let c = band ? [224, 186, 56] : [168, 40, 28]; c = lerpC(c, [92, 52, 30], smooth(.64, .8, rust[i]) * .8); return RGB(c, .82 + n[i] * .25); }, 2.5);
    },
    metal() { // aço pintado, riscado
      const w = S() / 4, h = w, n = fbm(w, h, 16, 16, 3, 121), rust = fbm(w, h, 6, 6, 4, 122), H = new Float32Array(w * h);
      for (let i = 0; i < H.length; i++) H[i] = n[i] * .3 + smooth(.6, .8, rust[i]) * .2;
      return make(w, h, H, (x, y, i) => RGB(lerpC([94, 98, 88], [104, 66, 40], smooth(.64, .82, rust[i]) * .8), .8 + n[i] * .3), 1.4);
    },
    tire() { // borracha com sulcos
      const w = S() / 4, h = w, n = fbm(w, h, 32, 32, 2, 131), H = new Float32Array(w * h);
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) H[i] = (((x + y * .6) / w * 12) % 1 < .45 ? .7 : .3) + n[i] * .1;
      return make(w, h, H, (x, y, i) => RGB([34, 34, 33], .8 + n[i] * .4), 2);
    },
    ladder() {
      const w = S() / 4, h = w, n = fbm(w, h, 12, 12, 3, 141), wear = fbm(w, h, 6, 6, 3, 142), H = new Float32Array(w * h);
      for (let i = 0; i < H.length; i++) H[i] = n[i] * .2;
      return make(w, h, H, (x, y, i) => RGB(lerpC([206, 164, 58], [96, 92, 84], smooth(.62, .78, wear[i])), .85 + n[i] * .25), 1);
    },
    camo() { // farda camuflada (para multiplicar por cor)
      const w = S() / 2, h = w, a = fbm(w, h, 4, 4, 3, 151), b = fbm(w, h, 5, 5, 3, 152), c = fbm(w, h, 7, 7, 2, 153), weave = fbm(w, h, 96, 96, 1, 154), H = new Float32Array(w * h);
      for (let i = 0; i < H.length; i++) H[i] = weave[i] * .5;
      return make(w, h, H, (x, y, i) => { let col = [96, 104, 66]; if (a[i] > .56) col = [86, 70, 46]; if (b[i] > .6) col = [42, 46, 32]; if (c[i] > .64) col = [136, 128, 92]; return RGB(col, .88 + weave[i] * .2); }, 1.5);
    },
    fabric() { // tecido neutro (colete, roupa de zumbi): vai multiplicado pela cor do material
      const w = S() / 4, h = w, weave = fbm(w, h, 64, 64, 1, 161), dirt = fbm(w, h, 4, 4, 3, 162), H = new Float32Array(w * h);
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) H[i] = weave[i] * .5 + ((y % (h / 4)) < h / 32 ? .4 : 0);
      return make(w, h, H, (x, y, i) => RGB([235, 235, 235], (.78 + weave[i] * .24) * (1 - smooth(.55, .85, dirt[i]) * .35)), 1.5);
    },
    skin() {
      const w = S() / 4, h = w, n = fbm(w, h, 8, 8, 3, 171), H = new Float32Array(w * h);
      for (let i = 0; i < H.length; i++) H[i] = n[i] * .2;
      return make(w, h, H, (x, y, i) => RGB([240, 240, 240], .9 + n[i] * .14), .8);
    },
    zskin() { // pele de zumbi com manchas e veias
      const w = S() / 4, h = w, n = fbm(w, h, 6, 6, 4, 181), v = fbm(w, h, 20, 20, 2, 182), H = new Float32Array(w * h);
      for (let i = 0; i < H.length; i++) H[i] = n[i] * .4 + (Math.abs(v[i] - .5) < .02 ? .3 : 0);
      return make(w, h, H, (x, y, i) => { let c = lerpC([126, 150, 98], [92, 78, 62], smooth(.55, .75, n[i])); if (Math.abs(v[i] - .5) < .02) c = [70, 60, 90]; return RGB(c, .85 + n[i] * .2); }, 1.6);
    }
  };
  function get(name, arg) {
    const key = arg === undefined ? name : name + ':' + arg;
    if (!T[key]) T[key] = arg === undefined ? R[name]() : R[name](arg);
    return T[key];
  }

  /* ---------- materiais ---------- */
  // ph: rugosidade, metal. Em "baixa": Lambert (mais leve), mesmo assim com relevo
  function mat(o) {
    const p = Object.assign({}, o); delete p.rough; delete p.metal; delete p.env;
    if (!Q.pbr) { delete p.normalScale; delete p.normalMap; return new THREE.MeshLambertMaterial(p); } // na qualidade baixa: sem relevo (pesa na TV)
    p.roughness = o.rough === undefined ? .9 : o.rough; p.metalness = o.metal || 0;
    const m = new THREE.MeshStandardMaterial(p);
    if (o.normalScale) m.normalScale.set(o.normalScale, o.normalScale);
    if (o.env !== undefined) m.envMapIntensity = o.env;
    return m;
  }
  function texMat(name, o = {}, arg) { const t = get(name, arg); return mat(Object.assign({ map: t.map, normalMap: t.normalMap }, o)); }

  /* ---------- céu ---------- */
  // pinta o céu uma vez num cubo e usa como fundo e como luz ambiente/reflexo (PBR)
  // céu de cada mapa. o: { turb, ray, mie, k, tint } de dia; { night, top, hor, glow, stars } à noite; fog força a cor da neblina
  let skyRT = null, skyEnv = null;
  function sky(renderer, scene, sunDir, o = {}) {
    const sc = new THREE.Scene();
    if (o.night) { // degradê escuro, brilho da lua e estrelas
      const mat = new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false,
        uniforms: { top: { value: new THREE.Color(o.top) }, hor: { value: new THREE.Color(o.hor) }, glow: { value: new THREE.Color(o.glow) }, moon: { value: sunDir.clone().normalize() } },
        vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 top, hor, glow, moon; varying vec3 vD; void main(){ float h = max(vD.y, 0.0); vec3 c = mix(hor, top, pow(h, 0.45)); float m = max(dot(vD, moon), 0.0); c += glow * (pow(m, 900.0) * 9.0 + pow(m, 24.0) * 0.25); if (vD.y < 0.0) c = hor * 0.75; gl_FragColor = vec4(c, 1.0); }'
      });
      sc.add(new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat));
      const r = rng(91), n = o.stars === undefined ? 700 : o.stars, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, y = .08 + r() * .92, q = Math.sqrt(1 - y * y); pos[i * 3] = Math.cos(a) * q * 800; pos[i * 3 + 1] = y * 800; pos[i * 3 + 2] = Math.sin(a) * q * 800; }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      sc.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xc8d4ff, size: isTV ? 1 : 1.5, sizeAttenuation: false })));
    } else {
      const sk = new THREE.Sky(); sk.scale.setScalar(1000);
      const u = sk.material.uniforms, t = o.tint || [.84, .95, 1.14];
      u.turbidity.value = o.turb || 3.2; u.rayleigh.value = o.ray || 2.4; u.mieCoefficient.value = o.mie || .003; u.mieDirectionalG.value = .84;
      u.sunPosition.value.copy(sunDir).multiplyScalar(400);
      // o céu de Preetham passa de 1.0; reduz antes de guardar no cubo (8 bits) para não estourar em branco
      sk.material.fragmentShader = sk.material.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );', `gl_FragColor = vec4( retColor * SKYK * vec3( ${t[0].toFixed(3)}, ${t[1].toFixed(3)}, ${t[2].toFixed(3)} ), 1.0 );`);
      sk.material.defines = { SKYK: (o.k || .32).toFixed(3) };
      sc.add(sk);
    }
    if (skyRT) skyRT.dispose(); if (skyEnv) skyEnv.dispose();
    const size = isTV ? 128 : 256;
    const rt = skyRT = new THREE.WebGLCubeRenderTarget(size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cc = new THREE.CubeCamera(1, 2000, rt); sc.add(cc);
    cc.update(renderer, sc);
    // cor do horizonte (média de 4 lados) para a neblina emendar com o céu
    const px = new Uint8Array(4), acc = [0, 0, 0]; let n = 0;
    if (!o.fog) [0, 1, 4, 5].forEach(f => { try { renderer.readRenderTargetPixels(rt, size / 2 | 0, (size * .45) | 0, 1, 1, px, f); acc[0] += px[0]; acc[1] += px[1]; acc[2] += px[2]; n++; } catch (e) { } });
    scene.background = rt.texture;
    let env = null;
    if (Q.pbr) { const pm = new THREE.PMREMGenerator(renderer); env = skyEnv = pm.fromCubemap(rt.texture).texture; scene.environment = env; pm.dispose(); }
    sc.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) x.material.dispose(); });
    const fog = o.fog !== undefined ? new THREE.Color(o.fog) : n ? new THREE.Color().setRGB(acc[0] / n / 255, acc[1] / n / 255, acc[2] / n / 255) : new THREE.Color(0xa9b8b0);
    return { fog, env };
  }

  /* ---------- imagens dos efeitos (transparentes) ---------- */
  function sprite(size, draw) { const c = canvas(size, size); draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; }
  const FX = {
    smoke: () => sprite(64, (g, s) => { const r = rng(7); for (let k = 0; k < 14; k++) { const x = s / 2 + (r() - .5) * s * .4, y = s / 2 + (r() - .5) * s * .4, rad = s * (.16 + r() * .2), gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); } }),
    flash: () => sprite(64, (g, s) => { g.translate(s / 2, s / 2); const gr = g.createRadialGradient(0, 0, 0, 0, 0, s / 2); gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(.25, 'rgba(255,200,90,.9)'); gr.addColorStop(1, 'rgba(255,120,20,0)'); g.fillStyle = gr; for (let k = 0; k < 6; k++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, -s * .07); g.lineTo(s * .5, 0); g.lineTo(0, s * .07); g.fill(); } g.beginPath(); g.arc(0, 0, s * .2, 0, 7); g.fill(); }),
    hole: () => sprite(64, (g, s) => { const c = s / 2, r = rng(5); g.fillStyle = 'rgba(205,198,184,.55)'; g.beginPath(); for (let k = 0; k <= 14; k++) { const a = k / 14 * 6.283, rr = s * (.2 + r() * .14); g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); } g.fill(); const gr = g.createRadialGradient(c, c, 0, c, c, s * .2); gr.addColorStop(0, 'rgba(8,6,5,1)'); gr.addColorStop(.6, 'rgba(20,18,15,.95)'); gr.addColorStop(1, 'rgba(40,36,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }),
    spark: () => sprite(32, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,220,140,.8)'); gr.addColorStop(1, 'rgba(255,150,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); })
  };
  const FXT = {}; function fx(name) { return FXT[name] || (FXT[name] = FX[name]()); }

  return { Q, LEVELS, setLevel, isTV, isTouch, get, mat, texMat, sky, fx, fbm, rng };
})();
