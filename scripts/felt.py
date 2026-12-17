"""Draws the felt as ready-made images: a seamless 45 px tile with both grains (at 2x), and the lamp light plus the
dark edges as one stretched picture. Standard library only. Run: python3 scripts/felt.py (writes src/styles/felt/)"""
import math, os, struct, zlib
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'styles', 'felt')
def png(name, w, h, px, alpha):
    ch = 4 if alpha else 3
    raw = b''.join(b'\0' + bytes(px[y * w * ch:(y + 1) * w * ch]) for y in range(h))
    part = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    with open(os.path.join(HERE, name), 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6 if alpha else 2, 0, 0, 0)) + part(b'IDAT', zlib.compress(raw, 9)) + part(b'IEND', b''))

# 5 px white grain over 9 px dark grain, over --c-board
def dot(x, y, cell, ox, oy, edge):
    dx, dy = (x - ox) % cell - cell / 2, (y - oy) % cell - cell / 2
    return max(0.0, min(1.0, (edge - math.hypot(dx, dy)) / (edge - 1)))
N, S, px = 90, 4, []
for j in range(N):
    for i in range(N):
        acc = [0.0] * 3
        for b in range(S):
            for a in range(S):
                x, y = (i + (a + .5) / S) / 2, (j + (b + .5) / S) / 2
                dark, light = .25 * dot(x, y, 9, 2, 3, 1.6), .035 * dot(x, y, 5, 0, 0, 1.4)
                for c, base in enumerate((0x1d, 0x1e, 0x1c)):
                    acc[c] += base * (1 - dark) * (1 - light) + 255 * light
        px += [round(v / S / S) for v in acc]
png('grain.png', N, N, px, False)

# Light from the top left (5% white) under the inset shadow (4rem blur, 55% black), for a board of about 50 x 36 rem
W, H = 600, 432
phi = lambda z: .5 * (1 + math.erf(z / math.sqrt(2)))
inside = lambda d, full: phi(d / 2) - phi((d - full) / 2)   # sigma is half the blur: 2rem
px = []
for j in range(H):
    for i in range(W):
        u, v = (i + .5) / W, (j + .5) / H
        white = .05 * max(0.0, 1 - math.hypot((u - .25) / .8, v / .7) / .7)
        black = .55 * (1 - inside(u * 50, 50) * inside(v * 36, 36))
        a = 1 - (1 - white) * (1 - black)
        g = 255 * white * (1 - black) / a if a else 0
        px += [round(g)] * 3 + [round(a * 255)]
png('light.png', W, H, px, True)
