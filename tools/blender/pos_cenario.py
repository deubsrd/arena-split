# junta os mapas assados: preenche fora das ilhas (sem emenda no mip), grava webp do PC e a cor pequena do celular
import sys, cv2, numpy as np
ent, sai = sys.argv[1:3]
def enche(im, ok):
    im = im.astype(np.float32); ok = ok.astype(np.float32); N = [(im * ok[..., None], ok)]
    while min(N[-1][1].shape) > 2: a, b = N[-1]; N.append((cv2.resize(a, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), cv2.resize(b, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)))
    c = N[-1][0] / np.maximum(N[-1][1], 1e-6)[..., None]
    for a, b in N[-2::-1]: c = cv2.resize(c, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR); w = np.clip(b, 0, 1)[..., None]; c = np.where(w > 1e-4, a / np.maximum(w, 1e-4) * np.minimum(1, w * 4) + c * (1 - np.minimum(1, w * 4)), c)
    return c
w = lambda f, im, q: cv2.imwrite(f, np.clip(im + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
for k in 'ABC':
    a, n, r = (cv2.imread(f'{ent}/{k}_{m}.png', cv2.IMREAD_UNCHANGED) for m in ('cor', 'normal', 'orm')); ok = a[..., 3] > 250; ok2 = ok & (n[..., 0] > 60)
    print(k, 'ocupação', round(ok.mean(), 3)); a, n, r = enche(a[..., :3], ok), enche(n[..., :3], ok2), enche(r[..., :3], ok); S = a.shape[0]
    w(f'{sai}/cen_{k}_a.webp', a, 86); w(f'{sai}/cen_{k}_n.webp', n, 86); w(f'{sai}/cen_{k}_r.webp', cv2.resize(r, (S // 2, S // 2), interpolation=cv2.INTER_AREA), 82)
    nx, ny = n[..., 2] / 127.5 - 1, n[..., 1] / 127.5 - 1; luz = np.clip(1 + .30 * ny + .12 * nx, .6, 1.3) * (.8 + .2 * r[..., 2] / 255)           # celular: relevo leve embutido
    m = cv2.resize(a * luz[..., None], (S // 2, S // 2), interpolation=cv2.INTER_AREA); w(f'{sai}/cen_{k}_a_m.webp', m, 80)
