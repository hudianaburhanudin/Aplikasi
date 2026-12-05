#!/usr/bin/env python3
"""Membuat icon.png 1024x1024 (ikon panah unduh) hanya dengan pustaka standar."""
import struct, sys, zlib

N = 1024
R = 230  # radius sudut


def px(x, y):
    # kotak membulat
    cx, cy = min(max(x, R), N - R), min(max(y, R), N - R)
    if (x - cx) ** 2 + (y - cy) ** 2 > R * R:
        return (0, 0, 0, 0)
    t = y / N
    r, g, b = int(255 - 40 * t), int(59 - 30 * t), int(48 - 25 * t)  # gradasi merah
    # batang panah
    if 450 <= x <= 574 and 230 <= y <= 560:
        return (255, 255, 255, 255)
    # kepala panah (segitiga)
    if 560 <= y <= 740 and abs(x - 512) <= (740 - y) * 0.95 + 0:
        return (255, 255, 255, 255)
    # baki
    if 790 <= y <= 840 and 270 <= x <= 754:
        return (255, 255, 255, 255)
    return (r, g, b, 255)


raw = bytearray()
for y in range(N):
    raw.append(0)
    for x in range(N):
        raw.extend(px(x, y))


def chunk(t, d):
    c = struct.pack(">I", len(d)) + t + d
    return c + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)


png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", N, N, 8, 6, 0, 0, 0)) \
    + chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b"")
open(sys.argv[1] if len(sys.argv) > 1 else "icon.png", "wb").write(png)
