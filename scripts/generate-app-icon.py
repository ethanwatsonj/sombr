#!/usr/bin/env python3
"""Regenerate Sombr app icon (macOS squircle, black field, white-gradient asterisk)."""
from __future__ import annotations

import math
import shutil
import subprocess
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "resources"
SIZE = 1024
cx = cy = SIZE / 2
r_in = SIZE * 0.118
r_out = SIZE * 0.312
stroke = max(18, int(SIZE * 0.038))
global_rot = math.radians(22)
spoke_tilt = math.radians(38)
wobbles = [0.0, 0.08, -0.05, 0.12, -0.1, 0.06, -0.08, 0.04]

# Apple-like continuous corner (superellipse). Higher n → closer to rounded square.
SQUIRCLE_N = 5.0
# macOS icon grid: squircle sits inset on a transparent canvas (~10% margin/side).
# Edge-to-edge plates look oversized next to system icons in the Dock.
PLATE_SCALE = 0.80


def rot_pt(x: float, y: float, ox: float, oy: float, ang: float) -> tuple[float, float]:
    dx, dy = x - ox, y - oy
    return (
        ox + dx * math.cos(ang) - dy * math.sin(ang),
        oy + dx * math.sin(ang) + dy * math.cos(ang),
    )


def spoke_segments() -> list[tuple[float, float, float, float]]:
    segs: list[tuple[float, float, float, float]] = []
    for i in range(8):
        a = i * math.pi / 4 + global_rot
        wob = wobbles[i]
        ri = r_in + wob * r_in * 0.15
        ro = r_out + wob * (r_out - r_in) * 0.35
        x1 = cx + ri * math.cos(a)
        y1 = cy + ri * math.sin(a)
        x2 = cx + ro * math.cos(a)
        y2 = cy + ro * math.sin(a)
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        x1, y1 = rot_pt(x1, y1, mx, my, spoke_tilt)
        x2, y2 = rot_pt(x2, y2, mx, my, spoke_tilt)
        segs.append((x1, y1, x2, y2))
    return segs


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def shade_at(x: float, y: float) -> tuple[int, int, int, int]:
    nx = (x - cx) / (SIZE * 0.35)
    ny = (y - cy) / (SIZE * 0.35)
    t = 0.5 + 0.38 * (-nx - ny) + 0.12 * math.sin(nx * 2.2) * math.cos(ny * 1.8)
    t = max(0.0, min(1.0, t))
    r = int(lerp(255, 198, 1 - t))
    g = int(lerp(255, 202, 1 - t))
    b = int(lerp(255, 210, 1 - t))
    return (r, g, b, 255)


def squircle_mask(size: int, plate_scale: float = PLATE_SCALE) -> Image.Image:
    """Opaque inside an inset Apple-like squircle; transparent outside (antialiased)."""
    mask = Image.new("L", (size, size), 0)
    px = mask.load()
    assert px is not None
    half = (size - 1) / 2.0
    # Normalize so |coord|==1 is the plate edge (inset from canvas edge).
    extent = half * plate_scale
    aa = 1.35 / max(extent, 1.0)
    n = SQUIRCLE_N
    for y in range(size):
        ny = abs((y - half) / extent)
        for x in range(size):
            nx = abs((x - half) / extent)
            d = (nx**n + ny**n) ** (1.0 / n)
            if d <= 1.0 - aa:
                px[x, y] = 255
            elif d >= 1.0 + aa:
                px[x, y] = 0
            else:
                t = (1.0 + aa - d) / (2.0 * aa)
                px[x, y] = int(max(0, min(255, t * 255)))
    return mask


def draw_icon(size: int = SIZE) -> Image.Image:
    scale = size / SIZE
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))

    field = Image.new("RGBA", (size, size), (8, 8, 8, 255))
    overlay = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    for i in range(size // 2, 0, -2):
        a = int(18 * (1 - i / (size / 2)))
        od.ellipse(
            [size / 2 - i, size / 2 - i, size / 2 + i, size / 2 + i],
            fill=(28, 28, 28, a),
        )
    field = Image.alpha_composite(field, overlay)

    spoke_mask = Image.new("L", (size, size), 0)
    md = ImageDraw.Draw(spoke_mask)
    sw = max(2, int(stroke * scale))
    for x1, y1, x2, y2 in spoke_segments():
        md.line(
            [(x1 * scale, y1 * scale), (x2 * scale, y2 * scale)],
            fill=255,
            width=sw,
        )
        r = sw / 2
        for x, y in ((x1 * scale, y1 * scale), (x2 * scale, y2 * scale)):
            md.ellipse([x - r, y - r, x + r, y + r], fill=255)

    spoke_mask = spoke_mask.filter(ImageFilter.GaussianBlur(radius=max(0.6, size * 0.0012)))

    gradient = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = gradient.load()
    assert px is not None
    for y in range(size):
        for x in range(size):
            px[x, y] = shade_at(x / scale, y / scale)

    glow = spoke_mask.filter(ImageFilter.GaussianBlur(radius=max(2, size * 0.018)))
    glow_col = Image.new("RGBA", (size, size), (255, 255, 255, 0))
    glow_col.putalpha(glow.point(lambda v: int(v * 0.22)))
    field = Image.alpha_composite(field, glow_col)

    mark = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    mark.paste(gradient, (0, 0))
    mark.putalpha(spoke_mask)
    field = Image.alpha_composite(field, mark)

    shape = squircle_mask(size)
    out = canvas.copy()
    out.paste(field, (0, 0))
    r, g, b, a = out.split()
    a = ImageChops.multiply(a, shape)
    return Image.merge("RGBA", (r, g, b, a))


def main() -> None:
    OUT.mkdir(exist_ok=True)
    draw_icon(1024).save(OUT / "icon.png", "PNG")

    iconset = OUT / "icon.iconset"
    if iconset.exists():
        shutil.rmtree(iconset)
    iconset.mkdir()
    for s, name in [
        (16, "icon_16x16.png"),
        (32, "diana.allen@example.org"),
        (32, "icon_32x32.png"),
        (64, "ivan.p@example.net"),
        (128, "icon_128x128.png"),
        (256, "wendy.h@example.net"),
        (256, "icon_256x256.png"),
        (512, "wendy.h@example.net"),
        (512, "icon_512x512.png"),
        (1024, "walt.e@example.net"),
    ]:
        draw_icon(s).save(iconset / name, "PNG")

    subprocess.run(
        ["iconutil", "-c", "icns", str(iconset), "-o", str(OUT / "icon.icns")],
        check=True,
    )
    shutil.rmtree(iconset)
    print(f"wrote {OUT / 'icon.png'} and {OUT / 'icon.icns'}")


if __name__ == "__main__":
    main()
