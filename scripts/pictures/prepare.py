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


def read_hdr(path, sky=True):
    """Radiance picture with run lengths. Of a sky only the upper half."""
    data = open(path, "rb").read()
    start = data.index(b"\n\n") + 2
    end = data.index(b"\n", start)
    _, h, _, w = data[start:end].split()
    h, w = int(h), int(w)
    d, p = np.frombuffer(data, np.uint8, offset=end + 1), 0
    rows = h // 2 if sky else h
    out = np.zeros((h, w, 4), np.uint8)
    for y in range(rows):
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
    light = np.clip(grey + (y - grey) * 1.14, 0, 1)
    # as large as the packing tool takes: 12 million dots
    big = Image.fromarray((to_srgb(light) * 255 + 0.5).astype(np.uint8)).resize((8192, 1536), Image.LANCZOS)
    big.save(os.path.join(RAW, "sky-2.png"), compress_level=1)
    small = big.resize((4096, 820), Image.LANCZOS)
    small.save(os.path.join(OUT, "sky.webp"), quality=82, method=6)


def ground(source, name, size, level, colour="Color", normals="NormalGL", shade="AmbientOcclusion"):
    def layer(kind):
        folder = os.path.join(RAW, source)
        path = next(os.path.join(folder, n) for n in sorted(os.listdir(folder)) if n.endswith(kind + ".jpg"))
        picture = Image.open(path).convert("RGB").resize((2048, 2048), Image.LANCZOS)
        return np.asarray(picture, np.float32) / 255

    normal = layer(normals) * 2 - 1
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    sunlit = np.maximum(0, normal @ SUN)[..., None] / SUN[2]
    x = to_light(layer(colour)) * (0.35 + 0.65 * sunlit) * layer(shade)[..., :1]
    # take out what is larger than a hand, or the eye finds the repeats
    n = x.shape[0]
    k = np.hypot(np.fft.fftfreq(n)[:, None] * n, np.fft.rfftfreq(n)[None] * n)
    low = np.fft.irfft2(np.fft.rfft2(x.mean(2)) * np.exp(-((k / 9) ** 2)), s=(n, n))
    x = x * (x.mean() / low)[..., None]
    x = np.clip(x * level / x.mean((0, 1)).max(), 0, 1)
    big = Image.fromarray((to_srgb(x) * 255 + 0.5).astype(np.uint8))
    big.save(os.path.join(RAW, name + "-2.png"), compress_level=1)
    save(x.reshape(size, 2048 // size, size, 2048 // size, 3).mean((1, 3)), name + ".webp", 55)


def plants():
    """Grass, ferns and low leaves: colour under a square root, as for the trees."""
    colour = np.asarray(Image.open(os.path.join(RAW, "plants_colour.png")).convert("RGB"), np.float32) / 255
    mask = np.asarray(Image.open(os.path.join(RAW, "plants_alpha.png")).convert("L"), np.float32)[..., None] / 255
    top = 0
    out = np.zeros((*mask.shape[:2], 4), np.float32)
    for name, high in (("mown", 128), ("long", 512), ("fern", 256), ("low", 256)):
        for i in range(4):
            cell = np.s_[top : top + high, i * 512 : (i + 1) * 512]
            m = np.concatenate([np.sqrt(spread(colour[cell] ** 2, mask[cell]).clip(0, 1)), mask[cell]], 2)
            m[0, :, 3] = m[:, 0, 3] = m[:, -1, 3] = 0
            out[cell] = m
        row = np.s_[top : top + high]
        mean = (colour[row] ** 2 * mask[row]).sum((0, 1)) / mask[row].sum()
        print(name, "mean", [round(float(v), 4) for v in mean])
        top += high
    big = Image.fromarray((out * 255 + 0.5).astype(np.uint8), "RGBA")
    big.save(os.path.join(RAW, "plants-2.png"), compress_level=1)
    w, h = big.size
    small = (out[..., :3] ** 2 * out[..., 3:]).reshape(h // 2, 2, w // 2, 2, 3).mean((1, 3))
    alpha = out[..., 3:].reshape(h // 2, 2, w // 2, 2, 1).mean((1, 3))
    rgb = np.sqrt(np.where(alpha > 0.02, small / np.maximum(alpha, 0.02), out[::2, ::2, :3] ** 2))
    picture = Image.fromarray((np.concatenate([rgb, alpha], 2).clip(0, 1) * 255 + 0.5).astype(np.uint8), "RGBA")
    picture.save(os.path.join(OUT, "plants.webp"), quality=74, alpha_quality=80, method=6, exact=True)
    print("plants.webp", picture.size)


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
    """The small picture that comes with the page, and the large one that follows, for `pack.mjs`."""
    info = json.load(open(os.path.join(RAW, source + ".json")))
    colour = np.asarray(Image.open(os.path.join(RAW, source + "_colour.png")).convert("RGB"), np.float32) / 255
    mask = np.asarray(Image.open(os.path.join(RAW, source + "_alpha.png")).convert("L"), np.float32)[..., None] / 255
    # no more than 12 million dots, the most that the packing tool takes
    k = min(1, (12 * 2**20 / (info["cw"] * info["ch"] * info["views"])) ** 0.5)
    large = cut(info, colour, mask, *(int(info[n] * k) // 4 * 4 for n in ("cw", "ch")))
    Image.fromarray((large * 255 + 0.5).astype(np.uint8), "RGBA").save(os.path.join(RAW, name + "-2.png"), compress_level=1)
    out = cut(info, colour, mask, cw, ch)
    cols = info["cols"]
    picture = Image.fromarray((out * 255 + 0.5).astype(np.uint8), "RGBA")
    picture.save(os.path.join(OUT, name + ".webp"), quality=52, alpha_quality=50, method=6, exact=True)
    outline(info, name, out, cw, ch)


def cut(info, colour, mask, cw, ch):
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
    return out


def outline(info, name, out, cw, ch):
    """Half the width at nine heights over all views: `outline` in trees.ts."""
    cols = info["cols"]
    widest = np.zeros((ch, cw))
    for v in range(info["views"]):
        y, x = divmod(v, cols)
        widest = np.maximum(widest, out[y * ch : (y + 1) * ch, x * cw : (x + 1) * cw, 3])
    solid = np.maximum(widest, widest[:, ::-1]) > 0.08
    slices = []
    for s in range(8):
        used = np.where(solid[int(ch * (1 - (s + 1) / 8)) : int(ch * (1 - s / 8))].any(0))[0]
        slices.append(min(0.5, (cw / 2 - used.min()) / cw + 0.012))
    edge = [round(float(max(slices[max(0, j - 1)], slices[min(7, j)])), 3) for j in range(9)]
    print(name, "wide", round(info["width"] / info["cell"], 4), "outline", edge)


PARTS = sys.argv[2:] or ["sky", "ground", "plants", "trees"]
if "sky" in PARTS:
    sky()
if "ground" in PARTS:
    ground("Grass005", "fairway", 1024, 0.3)
    ground("Grass004", "rough", 1024, 0.3)
    ground("leafy_grass", "floor", 1024, 0.25, "Diffuse", "nor_gl", "AO")
if "plants" in PARTS:
    plants()
KINDS = [("fir_a", "fir-a", 224, 560), ("fir_b", "fir-b", 224, 512), ("broad", "broad", 512, 392), ("small", "small", 416, 320)]
for each in KINDS:
    if "trees" in PARTS or each[0] in PARTS:
        tree(*each)
