# Rebuilds public/assets/ from the Poly Haven sources (CC0) kept outside the repo:
#   cayley_interior_2k.hdr and the table textures listed in TABLES ({slug}_{diff,rough,nor_gl}_2k.exr)
# Usage: python3 -I tools/assets/build.py <sourceDir> src/assets
import sys, re
import numpy as np
import OpenEXR
from PIL import Image

src, out = sys.argv[1], sys.argv[2]

def read_hdr(path):
    data = open(path, 'rb').read()
    head_end = data.index(b'\n\n') + 2
    m = re.search(rb'-Y (\d+) \+X (\d+)\n', data[head_end:head_end + 64])
    h, w = int(m.group(1)), int(m.group(2))
    pos = head_end + m.end()
    img = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        assert data[pos] == 2 and data[pos + 1] == 2
        pos += 4
        for c in range(4):
            x = 0
            row = img[y, :, c]
            while x < w:
                n = data[pos]; pos += 1
                if n > 128:
                    n -= 128; row[x:x + n] = data[pos]; pos += 1
                else:
                    row[x:x + n] = np.frombuffer(data, np.uint8, n, pos); pos += n
                x += n
    e = img[..., 3].astype(np.float32)
    scale = np.where(e > 0, np.ldexp(1.0, (e - 136).astype(np.int32)), 0)
    return img[..., :3].astype(np.float32) * scale[..., None]

def write_hdr(path, rgb):
    h, w, _ = rgb.shape
    m = rgb.max(axis=2)
    e = np.where(m > 1e-32, np.floor(np.log2(np.maximum(m, 1e-32))) + 1, 0)
    sc = np.where(m > 1e-32, 256.0 / np.ldexp(1.0, e.astype(np.int32)), 0)
    rgbe = np.zeros((h, w, 4), np.uint8)
    rgbe[..., :3] = np.clip(rgb * sc[..., None], 0, 255).astype(np.uint8)
    rgbe[..., 3] = np.where(m > 1e-32, e + 128, 0).astype(np.uint8)
    with open(path, 'wb') as f:
        f.write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n' + f'-Y {h} +X {w}\n'.encode())
        f.write(rgbe.tobytes())  # flat (no RLE): gzip on the server shrinks it

def read_exr(path):
    with OpenEXR.File(path) as f:
        ch = f.channels()
        if 'RGB' in ch:
            return np.asarray(ch['RGB'].pixels, np.float32)
        if 'RGBA' in ch:
            return np.asarray(ch['RGBA'].pixels, np.float32)[..., :3]
        k = sorted(ch.keys())
        if len(k) == 1:
            a = np.asarray(ch[k[0]].pixels, np.float32)
            return np.repeat(a[..., None], 3, axis=2) if a.ndim == 2 else a
        return np.stack([np.asarray(ch[c].pixels, np.float32) for c in ('R', 'G', 'B')], axis=2)

def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)

def to8(x):
    return (np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)

hdr = read_hdr(f'{src}/cayley_interior_2k.hdr')
print('hdr', hdr.shape, float(hdr.max()))
# Lighting: 1024x512 radiance; background: a tone-mapped 2048x1024 photo.
small = np.asarray(Image.fromarray(hdr[..., 0]).resize((1024, 512), Image.BOX))
lit = np.stack([np.asarray(Image.fromarray(hdr[..., c]).resize((1024, 512), Image.BOX)) for c in range(3)], axis=2)
write_hdr(f'{out}/room.hdr', lit)
exposure = 1.0
t = hdr * exposure
t = t * (1 + t / 6.0) / (1 + t)  # soft Reinhard
Image.fromarray(to8(srgb(t))).save(f'{out}/room.jpg', quality=86)
# Table surfaces: (output name, Poly Haven slug, diffuse contrast, diffuse brightness).
TABLES = [('oak', 'oak_veneer_01', 1.15, 1.08), ('walnut', 'wood_table_001', 1.0, 1.25), ('stone', 'marble_01', 1.0, 1.0), ('gingham', 'gingham_check', 1.0, 1.0), ('bamboo', 'bamboo_veneer', 1.0, 1.0), ('blackoak', 'black_oak_veneer', 1.0, 1.15), ('concrete', 'brushed_concrete', 1.0, 1.05), ('planks', 'weathered_brown_planks', 1.0, 1.1), ('white', 'white_planks_clean', 1.0, 1.3)]
for outname, slug, contrast, bright in TABLES:
    for name in ('diff', 'rough', 'nor_gl'):
        a = read_exr(f'{src}/{slug}_{name}_2k.exr')
        if name == 'diff':
            # Poly Haven's diffuse EXR is already display-encoded.
            m = a.mean(axis=(0, 1), keepdims=True)
            a = (a - m) * contrast + m * bright
        im = Image.fromarray(to8(a)).resize((1024, 1024), Image.LANCZOS)
        im.save(f'{out}/tables/{outname}_{"nor" if name == "nor_gl" else name}.jpg', quality=88)
    print('table', outname)

# The room behind the table: AI-generated rooms, one per world (Meshy, owner's Pro plan), the table at its foot cut
# away, softened, and mirrored at both sides so the curved backdrop never shows an edge.
from PIL import ImageFilter, ImageOps
import os
for n in range(1, 11):
    path = f'{src}/interior.png' if n == 1 else f'{src}/rooms/w{n}.png'
    if not os.path.exists(path):
        continue
    room = Image.open(path).convert('RGB')
    w, h = room.size
    room = room.crop((0, 0, w, int(h * 0.8))).filter(ImageFilter.GaussianBlur(2.5))
    wide = Image.new('RGB', (room.width * 3, room.height))
    wide.paste(ImageOps.mirror(room), (0, 0))
    wide.paste(room, (room.width, 0))
    wide.paste(ImageOps.mirror(room), (room.width * 2, 0))
    wide.save(f'{out}/rooms/w{n}.jpg', quality=85)
print('backdrop', wide.size)
