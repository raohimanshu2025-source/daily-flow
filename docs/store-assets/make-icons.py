"""Regenerates every RozanaPay icon from one place (logo 3: green R on a cream tile, owner's choice 2026-12-26).
Needs rsvg-convert and Pillow. Run from the repo root: python3 docs/store-assets/make-icons.py"""
import io, os, subprocess
from PIL import Image

GREEN = "#2c6c61"; C1 = "#fffdf8"; C2 = "#f3ead8"; FLAT = "#fbf6ec"
RUPEE = ["M214 128H392", "M214 204H392", "M248 128C356 128 360 280 232 280H214", "M234 280L372 400"]
MARK = (123, 101, 414, 427)  # drawn bounds of the mark in the 512 grid

def mark(color):
    s = f'<path d="M150 400V128" stroke-width="54"/>' + "".join(f'<path d="{d}" stroke-width="44"/>' for d in RUPEE)
    return f'<g fill="none" stroke="{color}" stroke-linecap="round" stroke-linejoin="round">{s}</g>'

GRAD = f'<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{C1}"/><stop offset="1" stop-color="{C2}"/></linearGradient></defs>'

def svg(w, h, body): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{GRAD}{body}</svg>'
def png(s):
    out = subprocess.run(["rsvg-convert"], input=s.encode(), stdout=subprocess.PIPE, check=True).stdout
    return Image.open(io.BytesIO(out)).convert("RGBA")
def placed(w, h, width, color=GREEN):
    """The mark, `width` px wide, centred on a w x h canvas."""
    k = width / (MARK[2] - MARK[0]); cx = (MARK[0] + MARK[2]) / 2; cy = (MARK[1] + MARK[3]) / 2
    return f'<g transform="translate({w/2 - cx*k} {h/2 - cy*k}) scale({k})">{mark(color)}</g>'
def save(im, path, rgb=False):
    if rgb: im = im.convert("RGB")
    im.save(path)

TILE = f'<rect width="512" height="512" rx="112" fill="url(#g)"/>'
LOGO = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{GRAD}{TILE}{mark(GREEN)}</svg>\n'
def rounded(n): return png(LOGO.replace("<svg ", f'<svg width="{n}" height="{n}" ', 1))
def full(n, frac=232 / 512): return png(svg(n, n, f'<rect width="{n}" height="{n}" fill="url(#g)"/>' + placed(n, n, n * frac)))
def circle(n): return png(svg(n, n, f'<circle cx="{n/2}" cy="{n/2}" r="{n/2}" fill="url(#g)"/>' + placed(n, n, n * 0.45)))

if __name__ == "__main__":
    for p in ("docs/store-assets/rozanapay-logo.svg", "public/favicon.svg"): open(p, "w").write(LOGO)
    save(rounded(192), "public/icon-192.png"); save(rounded(512), "public/icon-512.png")
    save(full(512), "public/icon-maskable-512.png", True); save(full(512), "docs/store-assets/play-icon-512.png", True)
    save(full(180), "public/apple-touch-icon.png", True)
    rounded(256).save("public/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    save(png(svg(229, 256, placed(229, 256, 221))), "src/assets/rozanapay-logo.png")
    R = "native-res/android/res/"
    for d, n in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
        save(rounded(n), f"{R}mipmap-{d}/ic_launcher.png"); save(circle(n), f"{R}mipmap-{d}/ic_launcher_round.png")
        f = n * 9 // 4; save(png(svg(f, f, placed(f, f, f * 183 / 432))), f"{R}mipmap-{d}/ic_launcher_foreground.png")
    for d in sorted(os.listdir(R)):
        p = f"{R}{d}/splash.png"
        if os.path.exists(p):
            w, h = Image.open(p).size
            save(png(svg(w, h, f'<rect width="{w}" height="{h}" fill="{FLAT}"/>' + placed(w, h, min(w, h) * 0.29))), p, True)
    # share image
    F = 'font-family="Inter" fill="#ffffff"'
    og = ('<defs><linearGradient id="h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#25564e"/><stop offset="1" stop-color="#3a8070"/></linearGradient></defs>'
          '<rect width="1200" height="630" fill="url(#h)"/>'
          f'<g transform="translate(90 105) scale(0.3125)">{TILE}{mark(GREEN)}</g>'
          f'<text x="290" y="216" font-size="96" font-weight="700" {F}>RozanaPay</text>'
          f'<text x="90" y="380" font-size="64" font-weight="700" {F}>Daily income diary</text>'
          f'<text x="90" y="450" font-size="52" font-weight="700" {F}>for gig &amp; daily-wage workers</text>'
          f'<text x="90" y="536" font-size="34" font-weight="500" {F}>Free  ·  Hindi + English  ·  rozanapay.app</text>')
    save(png(svg(1200, 630, og)), "public/og-image.png", True)
