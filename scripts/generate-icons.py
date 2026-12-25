#!/usr/bin/env python3
"""Generate PNG icons and the demo card without third-party libraries."""

from __future__ import annotations

import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ICON_DIR = ROOT / "public" / "icons"
ASSET_DIR = ROOT / "public" / "demo" / "temas" / "2026-01" / "assets"


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path: Path, width: int, height: int, rgba_rows: list[bytes]) -> None:
    raw = b"".join(b"\x00" + row for row in rgba_rows)
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png)


def lerp(a: int, b: int, t: float) -> int:
    return int(a + (b - a) * t)


def draw_icon(size: int, maskable: bool = False) -> list[bytes]:
    bg = (61, 92, 74, 255)
    cream = (244, 239, 230, 255)
    leaf = (220, 232, 224, 255)
    accent = (184, 92, 56, 255)
    rows = []
    pad = int(size * (0.18 if maskable else 0.08))
    radius = int(size * (0.0 if maskable else 0.22))
    cx, cy = size / 2, size / 2

    def inside_round_rect(x: int, y: int) -> bool:
        if maskable:
            return True
        if radius <= 0:
            return True
        ix = min(max(x, radius), size - 1 - radius)
        iy = min(max(y, radius), size - 1 - radius)
        if radius <= x < size - radius or radius <= y < size - radius:
            return True
        return (x - ix) ** 2 + (y - iy) ** 2 <= radius ** 2

    for y in range(size):
        row = bytearray()
        for x in range(size):
            if not inside_round_rect(x, y):
                row.extend((0, 0, 0, 0))
                continue
            color = bg
            # stem
            stem_w = max(2, size // 28)
            if abs(x - cx) <= stem_w and size * 0.38 <= y <= size * 0.82:
                color = cream
            # left leaf
            lx, ly = cx - size * 0.16, cy - size * 0.02
            if ((x - lx) / (size * 0.18)) ** 2 + ((y - ly) / (size * 0.14)) ** 2 <= 1 and x < cx:
                color = leaf
            # right leaf
            rx, ry = cx + size * 0.16, cy - size * 0.08
            if ((x - rx) / (size * 0.18)) ** 2 + ((y - ry) / (size * 0.14)) ** 2 <= 1 and x > cx:
                color = cream
            # bud
            if (x - cx) ** 2 + (y - (cy - size * 0.18)) ** 2 <= (size * 0.045) ** 2:
                color = accent
            # keep maskable content in safe zone visually by already using centered drawing
            _ = pad
            row.extend(color)
        rows.append(bytes(row))
    return rows


def draw_card(width: int = 960, height: int = 420) -> list[bytes]:
    rows = []
    for y in range(height):
        row = bytearray()
        for x in range(width):
            t = y / max(1, height - 1)
            r = lerp(244, 220, t)
            g = lerp(239, 232, t)
            b = lerp(230, 224, t)
            if 48 <= x <= width - 48 and 48 <= y <= height - 48:
                r, g, b = 61, 92, 74
            if 80 <= x <= 280 and 90 <= y <= 330:
                r, g, b = 220, 232, 224
            row.extend((r, g, b, 255))
        rows.append(bytes(row))
    return rows


def main() -> None:
    ICON_DIR.mkdir(parents=True, exist_ok=True)
    ASSET_DIR.mkdir(parents=True, exist_ok=True)
    write_png(ICON_DIR / "icon-192.png", 192, 192, draw_icon(192))
    write_png(ICON_DIR / "icon-512.png", 512, 512, draw_icon(512))
    write_png(ICON_DIR / "icon-maskable-512.png", 512, 512, draw_icon(512, maskable=True))
    write_png(ASSET_DIR / "tarjeta-demo.png", 960, 420, draw_card())
    print("generated icons and demo card")


if __name__ == "__main__":
    main()
