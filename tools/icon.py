# Draws the app icon: a sun lifting over two hills. Plain Python, no libraries. Run: python3 tools/icon.py
import math, struct, zlib, os
S = 512; Q = 2; N = S * Q
hexa = lambda c: tuple(int(c[i:i+2], 16) for i in (1, 3, 5))
mix = lambda a, b, t: tuple(x + (y - x) * t for x, y in zip(a, b))
A, B, C, SUN, H1, H2 = map(hexa, ('#1b2f78', '#8a5f9c', '#ffb072', '#ffe2a0', '#3b3f86', '#0f1738'))
def px(x, y):
    u, v = x / N, y / N
    c = mix(A, B, v / .45) if v < .45 else mix(B, C, min(1, (v - .45) / .27))
    d = math.hypot(u - .5, v - .5)
    if d < .19: c = SUN
    else: c = mix(c, SUN, max(0, .62 * (1 - (d - .19) / .3)) ** 1.6)
    if v > .665 - .045 * math.sin(u * 5.2 + .6): c = H1
    if v > .79 - .05 * math.sin(u * 4.4 + 3.3): c = H2
    return c
big = [[px(x + .5, y + .5) for x in range(N)] for y in range(N)]
def save(size, path):
    k = N / size; rows = b''
    for j in range(size):
        r = bytearray(b'\0')
        ys = range(int(j * k), max(int(j * k) + 1, int((j + 1) * k)))
        for i in range(size):
            xs = range(int(i * k), max(int(i * k) + 1, int((i + 1) * k))); n = len(xs) * len(ys)
            r += bytes(round(sum(big[y][x][ch] for y in ys for x in xs) / n) for ch in range(3))
        rows += bytes(r)
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b''))
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons')
for s in (180, 192, 512): save(s, os.path.join(here, f'icon-{s}.png'))
