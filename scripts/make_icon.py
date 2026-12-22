"""Generate Selah's icon: an oxblood field with a cream wayside cross and a
small gold flame. Supersampled by hand and box-filtered down, so no image
library is required. Writes build/icon.png and a multi-size build/icon.ico.
"""
import math
import os
import struct
import zlib

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'build')
S = 4                      # supersample factor
MASTER = 512 * S
SIZES = [16, 24, 32, 48, 64, 128, 256, 512]

INK = (38, 34, 28)
OXBLOOD = (140, 53, 39)
OXBLOOD_EDGE = (112, 41, 30)
CREAM = (247, 241, 229)
GOLD = (178, 141, 79)


def rounded(x, y, size, radius):
    """Inside a rounded square centred in the canvas? True/False."""
    r = radius
    if r <= 0:
        return True
    cx = min(max(x, r), size - r)
    cy = min(max(y, r), size - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def rect(px, x0, y0, x1, y1, color, size):
    for y in range(int(y0), int(y1)):
        if y < 0 or y >= size:
            continue
        row = px[y]
        for x in range(int(x0), int(x1)):
            if 0 <= x < size:
                row[x] = color


def disc(px, cx, cy, radius, color, size):
    for y in range(int(cy - radius - 1), int(cy + radius + 2)):
        if y < 0 or y >= size:
            continue
        for x in range(int(cx - radius - 1), int(cx + radius + 2)):
            if 0 <= x < size and (x - cx) ** 2 + (y - cy) ** 2 <= radius * radius:
                px[y][x] = color


def master_pixels():
    n = MASTER
    u = n / 256.0
    px = [[INK for _ in range(n)] for _ in range(n)]

    radius = 46 * u
    for y in range(n):
        for x in range(n):
            if rounded(x, y, n, radius):
                # a barely visible vertical variance, like printed ink
                shade = 1 if (x + y) % 97 < 11 else 0
                px[y][x] = (OXBLOOD[0] - shade * 4, OXBLOOD[1] - shade * 3, OXBLOOD[2] - shade * 2)

    # thin darker inset rule
    inset = 9 * u
    for y in range(n):
        for x in range(n):
            if rounded(x, y, n, radius) and not rounded(x - inset, y - inset, n - 2 * inset, radius - inset):
                px[y][x] = OXBLOOD_EDGE

    # cross: vertical stem, arm, and the foot of the wayside cross
    rect(px, 118 * u, 56 * u, 138 * u, 202 * u, CREAM, n)
    rect(px, 68 * u, 94 * u, 188 * u, 112 * u, CREAM, n)
    rect(px, 96 * u, 198 * u, 160 * u, 207 * u, CREAM, n)

    # gold flame above the cross
    disc(px, 128 * u, 40 * u, 9.5 * u, GOLD, n)
    disc(px, 128 * u, 40 * u, 4.2 * u, CREAM, n)

    return px


def downsample(px, target):
    n = MASTER
    factor = n // target
    out = [[(0, 0, 0) for _ in range(target)] for _ in range(target)]
    for ty in range(target):
        for tx in range(target):
            r = g = b = 0
            for dy in range(factor):
                row = px[ty * factor + dy]
                for dx in range(factor):
                    c = row[tx * factor + dx]
                    r += c[0]; g += c[1]; b += c[2]
            count = factor * factor
            out[ty][tx] = (r // count, g // count, b // count)
    return out


def png_bytes(pixels):
    h = len(pixels)
    w = len(pixels[0])
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        for x in range(w):
            r, g, b = pixels[y][x]
            raw += bytes((r, g, b, 255))

    def chunk(tag, data):
        return (struct.pack('>I', len(data)) + tag + data +
                struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff))

    ihdr = struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) +
            chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b''))


def build():
    os.makedirs(OUT, exist_ok=True)
    master = master_pixels()
    images = []
    for size in SIZES:
        data = png_bytes(downsample(master, size))
        images.append((size, data))

    with open(os.path.join(OUT, 'icon.png'), 'wb') as f:
        f.write(images[-1][1])

    # ICO container: PNG-compressed entries are supported by Windows Vista+.
    header = struct.pack('<HHH', 0, 1, len(images))
    offset = 6 + 16 * len(images)
    entries = b''
    body = b''
    for size, data in images:
        entries += struct.pack('<BBBBHHII',
                               size if size < 256 else 0,
                               size if size < 256 else 0,
                               0, 0, 1, 32, len(data), offset)
        body += data
        offset += len(data)
    with open(os.path.join(OUT, 'icon.ico'), 'wb') as f:
        f.write(header + entries + body)

    print('wrote build/icon.png and build/icon.ico (%d sizes)' % len(images))


if __name__ == '__main__':
    build()
