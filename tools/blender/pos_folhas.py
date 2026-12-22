# pinta por baixo do recorte (sem halo claro nem escuro no contorno) e grava os webp do PC e do celular
import sys, cv2, numpy as np
im = cv2.imread(sys.argv[1], cv2.IMREAD_UNCHANGED).astype(np.float32); a = im[..., 3:] / 255; c = im[..., :3] * 1.35; m, w = c * (a > .6), (a > .6).astype(np.float32)
for s in (3, 9, 31, 91): b, q = cv2.blur(m, (s, s)), cv2.blur(w, (s, s)); q = q[..., None] if q.ndim == 2 else q; f = (w < .5) & (q > 1e-3); m = np.where(f, b / np.maximum(q, 1e-3), m); w = np.where(f, 1, w)
o = np.concatenate([m, a * 255], 2)
for S, n in ((1024, ''), (512, '_m')): cv2.imwrite(f'{sys.argv[2]}/cen_folhas{n}.webp', np.clip(cv2.resize(o, (S, S), interpolation=cv2.INTER_AREA), 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84])
v = np.full_like(c, 128); cv2.imwrite('/tmp/folhas_ver.jpg', c * a + v * (1 - a))
