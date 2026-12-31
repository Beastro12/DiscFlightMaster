"""Turns the raw downloads and the baked trees into the pictures of the field. See README.md in this folder."""

import json
import os
import sys

import numpy as np
from PIL import Image

RAW = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), "../../src/render3d/assets")
SUN = np.array([-0.3, -0.64, 0.707])
SUN /= np.linalg.norm(SUN)
# degrees of the sky photo: height shown, and where its sun stands
SKY_TOP, SKY_SUN = 72, 214.2


def to_srgb(x):
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - 0.055)


def to_light(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def save(light, name, quality):
    picture = Image.fromarray((to_srgb(np.clip(light, 0, 1)) * 255 + 0.5).astype(np.uint8))
    picture.save(os.path.join(OUT, name), quality=quality, method=6)
    print(name, picture.size)


def read_hdr(path):
    """Radiance picture with run lengths."""
    data = open(path, "rb").read()
    start = data.index(b"\n\n") + 2
    end = data.index(b"\n", start)
    _, h, _, w = data[start:end].split()
    h, w = int(h), int(w)
    d, p = np.frombuffer(data, np.uint8, offset=end + 1), 0
    out = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        p += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(d[p])
                p += 1
                if n > 128:
                    out[y, x : x + n - 128, c] = d[p]
                    p, x = p + 1, x + n - 128
                else:
                    out[y, x : x + n, c] = d[p : p + n]
                    p, x = p + n, x + n
    return out[..., :3] * np.exp2(out[..., 3].astype(np.float32) - 136)[..., None]


def sky():
    im = read_hdr(os.path.join(RAW, "sky.hdr"))
    h, w, _ = im.shape
    # turned so that its sun stands where the sun of the field stands, straight ahead in the middle
    middle = 0.5 - np.arctan2(SUN[1], SUN[0]) / 2 / np.pi
    im = np.roll(im, int(round((middle - SKY_SUN / 360) * w)), axis=1)
    im = im[int(h / 2 * (1 - SKY_TOP / 90)) : h // 2]
    x = im * np.array([0.97, 1.1, 1.02]) * 1.15
    y = x / (1 + x * 0.42) * 1.16  # soft shoulder: clouds keep their shape
    grey = y.mean(2, keepdims=True)
    save(grey + (y - grey) * 1.14, "sky.webp", 82)


def grass(source, name):
    def layer(kind):
        path = os.path.join(RAW, source, f"{source}_1K-JPG_{kind}.jpg")
        return np.asarray(Image.open(path).convert("RGB"), np.float32) / 255

    normal = layer("NormalGL") * 2 - 1
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    sunlit = np.maximum(0, normal @ SUN)[..., None] / SUN[2]
    x = to_light(layer("Color")) * (0.35 + 0.65 * sunlit) * layer("AmbientOcclusion")[..., :1]
    # take out what is larger than a hand, or the eye finds the repeats
    n = x.shape[0]
    k = np.hypot(np.fft.fftfreq(n)[:, None] * n, np.fft.rfftfreq(n)[None] * n)
    low = np.fft.irfft2(np.fft.rfft2(x.mean(2)) * np.exp(-((k / 9) ** 2)), s=(n, n))
    x = x * (x.mean() / low)[..., None]
    save(x * 0.3 / x.mean((0, 1)).max(), name, 72)


def half(a):
    a = np.pad(a, ((0, a.shape[0] % 2), (0, a.shape[1] % 2), (0, 0)), "edge")
    return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4


def spread(rgb, alpha):
    """Leaf colour spreads into the clear part, or small sizes get dark edges."""
    steps = [np.concatenate([rgb * alpha, alpha], 2)]
    while min(steps[-1].shape[:2]) > 1:
        steps.append(half(steps[-1]))
    up = steps[-1]
    for q in reversed(steps[:-1]):
        big = np.repeat(np.repeat(up, 2, 0), 2, 1)[: q.shape[0], : q.shape[1]]
        up = q + big * (1 - np.clip(q[..., 3:] * 4, 0, 1))
    return np.where(alpha > 0.6, rgb, up[..., :3] / np.maximum(up[..., 3:], 1e-5))


def tree(source, name, cw, ch):
    info = json.load(open(os.path.join(RAW, source + ".json")))
    colour = np.asarray(Image.open(os.path.join(RAW, source + "_colour.png")).convert("RGB"), np.float32) / 255
    mask = np.asarray(Image.open(os.path.join(RAW, source + "_alpha.png")).convert("L"), np.float32)[..., None] / 255
    cols, rows = info["cols"], info["views"] // info["cols"]
    out = np.zeros((ch * rows, cw * cols, 4), np.float32)
    for v in range(info["views"]):
        y, x = divmod(v, cols)
        cell = np.s_[y * info["ch"] : (y + 1) * info["ch"], x * info["cw"] : (x + 1) * info["cw"]]
        full = np.concatenate([colour[cell] ** 2 * mask[cell], mask[cell]], 2)
        layers = [np.asarray(Image.fromarray(full[..., k]).resize((cw, ch), Image.LANCZOS)) for k in range(4)]
        r = np.stack(layers, 2).clip(0, 1)
        alpha = r[..., 3:]
        light = spread(np.clip(r[..., :3] / np.maximum(alpha, 1e-3), 0, 1), alpha)
        m = np.concatenate([np.sqrt(light.clip(0, 1)), alpha], 2)
        m[0, :, 3] = m[:, 0, 3] = m[:, -1, 3] = 0
        out[y * ch : (y + 1) * ch, x * cw : (x + 1) * cw] = m
    picture = Image.fromarray((out * 255 + 0.5).astype(np.uint8), "RGBA")
    picture.save(os.path.join(OUT, name + ".webp"), quality=74, alpha_quality=70, method=6, exact=True)
    # half the width at nine heights over all views: `outline` in trees.ts
    widest = np.zeros((ch, cw))
    for v in range(info["views"]):
        y, x = divmod(v, cols)
        widest = np.maximum(widest, out[y * ch : (y + 1) * ch, x * cw : (x + 1) * cw, 3])
    solid = np.maximum(widest, widest[:, ::-1]) > 0.08
    slices = []
    for s in range(8):
        used = np.where(solid[int(ch * (1 - (s + 1) / 8)) : int(ch * (1 - s / 8))].any(0))[0]
        slices.append(min(0.5, (cw / 2 - used.min()) / cw + 0.012))
    outline = [round(float(max(slices[max(0, j - 1)], slices[min(7, j)])), 3) for j in range(9)]
    print(name, "wide", round(info["width"] / info["cell"], 4), "outline", outline)


sky()
grass("Grass005", "fairway.webp")
grass("Grass004", "rough.webp")
for each in [("fir_a", "fir-a", 224, 560), ("fir_b", "fir-b", 224, 512), ("broad", "broad", 512, 392), ("small", "small", 416, 320)]:
    tree(*each)
