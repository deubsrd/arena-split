/* Nucleo de geracao de texturas do Arena Split: tudo periodico (repete sem emenda).
   gcc -O3 -march=native -ffast-math -shared -fPIC -o nucleo.so nucleo.c -lm */
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
static inline uint32_t hs(uint32_t a, uint32_t b, uint32_t s) { uint32_t h = a * 374761393u + b * 668265263u + s * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; h *= 2654435769u; return h ^ (h >> 15); }
static inline float hf(uint32_t a, uint32_t b, uint32_t s) { return (hs(a, b, s) >> 8) * (1.f / 16777216.f); }
static inline int md(int a, int n) { a %= n; return a < 0 ? a + n : a; }
/* ruido de gradiente periodico somado em oitavas; tipo 0 normal, 1 cristas, 2 turbulencia */
void fbm(float *o, int W, int H, int fx, int fy, int oct, float gain, uint32_t seed, int tipo) {
  for (long i = 0; i < (long)W * H; i++) o[i] = 0;
  float amp = 1; float *gx = malloc(sizeof(float) * 4), *gy = gx; (void)gy;
  for (int k = 0; k < oct; k++) {
    if (fx > W / 2 || fy > H / 2) break;
    float *G = malloc(sizeof(float) * 2 * fx * fy);
    for (int j = 0; j < fy; j++) for (int i = 0; i < fx; i++) { float a = hf(i, j, seed + k * 101) * 6.2831853f; G[2 * (j * fx + i)] = cosf(a); G[2 * (j * fx + i) + 1] = sinf(a); }
    for (int y = 0; y < H; y++) {
      float v = (y + .5f) * fy / H; int j0 = (int)floorf(v); float fv = v - j0; int j1 = (j0 + 1) % fy; j0 %= fy; float sv = fv * fv * fv * (fv * (fv * 6 - 15) + 10);
      for (int x = 0; x < W; x++) {
        float u = (x + .5f) * fx / W; int i0 = (int)u; float fu = u - i0; int i1 = (i0 + 1) % fx; i0 %= fx; float su = fu * fu * fu * (fu * (fu * 6 - 15) + 10);
        float *a = G + 2 * (j0 * fx + i0), *b = G + 2 * (j0 * fx + i1), *c = G + 2 * (j1 * fx + i0), *d = G + 2 * (j1 * fx + i1);
        float A = a[0] * fu + a[1] * fv, B = b[0] * (fu - 1) + b[1] * fv, C = c[0] * fu + c[1] * (fv - 1), D = d[0] * (fu - 1) + d[1] * (fv - 1);
        float n = (A + (B - A) * su) * (1 - sv) + (C + (D - C) * su) * sv;
        if (tipo == 1) n = .5f - fabsf(n); else if (tipo == 2) n = fabsf(n);
        o[(long)y * W + x] += amp * n;
      }
    }
    free(G); amp *= gain; fx *= 2; fy *= 2;
  }
  free(gx);
}
/* celulas: distancia ao 1o e 2o ponto, distancia a borda e identidade */
void celulas(float *f1, float *f2, float *borda, int32_t *id, int W, int H, int cx, int cy, float jit, uint32_t seed, const float *wx, const float *wy) {
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    long p = (long)y * W + x; float u = (x + .5f + (wx ? wx[p] : 0)) * cx / W, v = (y + .5f + (wy ? wy[p] : 0)) * cy / H; int iu = (int)floorf(u), iv = (int)floorf(v);
    float d1 = 1e9, d2 = 1e9, ax = 0, ay = 0, bx = 0, by = 0; int best = 0;
    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
      int ci = md(iu + i, cx), cj = md(iv + j, cy);
      float px = iu + i + .5f + jit * (hf(ci, cj, seed) - .5f) - u, py = iv + j + .5f + jit * (hf(ci, cj, seed + 7) - .5f) - v, d = px * px + py * py;
      if (d < d1) { d2 = d1; bx = ax; by = ay; d1 = d; ax = px; ay = py; best = cj * cx + ci; } else if (d < d2) { d2 = d; bx = px; by = py; }
    }
    f1[p] = sqrtf(d1); f2[p] = sqrtf(d2); float dx = bx - ax, dy = by - ay, l = sqrtf(dx * dx + dy * dy) + 1e-6f; borda[p] = ((ax + bx) * .5f * dx + (ay + by) * .5f * dy) / l; id[p] = best;
  }
}
static inline float r1(float x, uint32_t s, uint32_t k) { int i = (int)floorf(x); float f = x - i; f = f * f * (3 - 2 * f); return hf(i, k, s) * (1 - f) + hf(i + 1, k, s) * f; }
/* carimbos com profundidade: P = n x 12 (x,y,ang,meioL,meiaLarg,z,inclinaL,inclinaT,curva,domo,forma,irreg)
   forma 0 lasca  1 lamina de capim  2 folha  3 pedra */
void carimbos(float *z, int32_t *id, float *uu, float *vv, int W, int H, const float *P, int n, uint32_t seed) {
  for (int k = 0; k < n; k++) {
    const float *p = P + 12 * k; float c = cosf(p[2]), s = sinf(p[2]), L = p[3], B = p[4]; int forma = (int)p[10];
    float ext = sqrtf(L * L + (B * 1.4f + fabsf(p[8]) * L) * (B * 1.4f + fabsf(p[8]) * L)) + 2; int R = (int)ext;
    for (int dy = -R; dy <= R; dy++) for (int dx = -R; dx <= R; dx++) {
      float a = (dx * c + dy * s) / L, b = -dx * s + dy * c; if (a < -1.15f || a > 1.15f) continue;
      b -= p[8] * L * (a * a - .33f); float w = B, h = 0;
      if (forma == 0) { float e = r1((a + 2) * L / 9.f, seed, k * 2 + (b > 0)); w *= 1 - p[11] * e; float lim = 1 - p[11] * .35f * r1((b / B + 3) * 4.f, seed + 3, k); if (a < -lim || a > lim) continue; }
      else if (forma == 1) { if (a < -1 || a > 1) continue; w *= (a < -.2f ? 1 : 1 - (a + .2f) * (a + .2f) / 1.44f * .95f); }
      else if (forma == 2) { if (a < -1 || a > 1) continue; float t = (a + 1) * .5f; w *= powf(sinf(3.14159f * powf(t, .72f)), .8f) * (1 - p[11] * .25f * r1((a + 2) * 9, seed, k)); }
      else { float an = atan2f(b / B, a); w = B; float q = 1 - p[11] * .5f * r1((an + 3.1416f) * 1.1141f, seed, k) ; if (an > 2.2f) { float t = (an - 2.2f) / .9416f; q = q * (1 - t) + t * (1 - p[11] * .5f * r1(0, seed, k)); } float rr = sqrtf(a * a + b * b / (B * B)); if (rr > q) continue; h = p[9] * powf(1 - (rr / q) * (rr / q), .45f); }
      if (fabsf(b) > w || w < .3f) continue; float bn = b / w;
      if (forma != 3) h = p[9] * (1 - bn * bn);
      float zz = p[5] + p[6] * a + p[7] * (b / B) + h; int X = md((int)p[0] + dx, W), Y = md((int)p[1] + dy, H); long q = (long)Y * W + X;
      if (zz > z[q]) { z[q] = zz; id[q] = k; uu[q] = a; vv[q] = bn; }
    }
  }
}
/* riscos: P = n x 8 (x,y,ang,meioL,meiaLarg,curva,alfa,falha); fica o maior */
void riscos(float *o, int W, int H, const float *P, int n, uint32_t seed) {
  for (int k = 0; k < n; k++) {
    const float *p = P + 8 * k; float L = p[3], B = p[4]; int m = (int)(L * 2 * 1.5f) + 1; int R = (int)B + 2;
    for (int i = 0; i <= m; i++) {
      float a = 2.f * i / m - 1, l = a * L, th = p[2] + p[5] * a, x = p[0] + l * cosf(p[2]) - p[5] * L * .5f * a * a * sinf(p[2]), y = p[1] + l * sinf(p[2]) + p[5] * L * .5f * a * a * cosf(p[2]); (void)th;
      float al = p[6] * (1 - a * a * a * a); if (p[7] > 0) { float f = r1((a + 1) * L / 14.f, seed, k); al *= f < p[7] ? .12f : 1; }
      int ix = (int)floorf(x), iy = (int)floorf(y);
      for (int dy = -R; dy <= R; dy++) for (int dx = -R; dx <= R; dx++) { float ex = ix + dx + .5f - x, ey = iy + dy + .5f - y, d = sqrtf(ex * ex + ey * ey), v = B + .5f - d; if (v <= 0) continue; if (v > 1) v = 1; v *= al; long q = (long)md(iy + dy, H) * W + md(ix + dx, W); if (v > o[q]) o[q] = v; }
    }
  }
}
/* oclusao por horizonte; h em pixels */
void oclusao(float *o, const float *h, int W, int H, int dirs, int raio) {
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    float h0 = h[(long)y * W + x], soma = 0;
    for (int d = 0; d < dirs; d++) {
      float an = 6.2831853f * (d + .5f * hf(x & 3, y & 3, 5)) / dirs, c = cosf(an), s = sinf(an), mx = 0;
      for (float r = 1; r <= raio; r *= 1.45f) { int X = md(x + (int)lrintf(c * r), W), Y = md(y + (int)lrintf(s * r), H); float t = (h[(long)Y * W + X] - h0) / r; if (t > mx) mx = t; }
      soma += 1 - mx * mx / (1 + mx * mx);
    }
    o[(long)y * W + x] = soma / dirs;
  }
}
/* escorrido vertical: arrasta a mascara para baixo com perda */
void escorre(float *o, const float *m, int W, int H, const float *perda) {
  for (int x = 0; x < W; x++) { float v = 0; for (int y = 0; y < 2 * H; y++) { long q = (long)(y % H) * W + x; v *= perda[q]; if (m[q] > v) v = m[q]; if (y >= H) o[q] = v; } }
}
