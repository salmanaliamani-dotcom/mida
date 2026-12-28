#!/usr/bin/env python3
"""Cut each creature out of its card art so it can stand on the table as a figure.

    python3 tools/make_figures.py assets isnet-anime.onnx [isnet-general-use.onnx]

Models (Apache-2.0, from the rembg project):
    https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-anime.onnx
    https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx

For every creature the art window of assets/cards/<id>.webp is segmented and the
result is written to assets/cards/fig/<id>.webp (transparent background).
"""
import sys, os, json
import numpy as np, cv2
import onnxruntime as ort
from PIL import Image
from scipy import ndimage as ndi
from extract_assets import CARD_IDS, ART_RECT

MEAN = {'isnet-anime': (0.485, 0.456, 0.406), 'isnet-general-use': (0.5, 0.5, 0.5)}
# which model reads each creature best (checked by eye); default is the anime model
USE_GENERAL = {
    'slime', 'rock_golem', 'sand_worm', 'water_elemental', 'dark_knight', 'crystal_golem', 'boulder_beast', 'plant_monster',
    'cosmic_wizard', 'vampire', 'golden_knight', 'mega_slime', 'lich_king', 'ice_titan', 'demon_king', 'chaos_wizard',
}
# art where neither model finds a clean outline: keep the creature inside a soft glow of its own background
SOFT = {'thunder_beast', 'frost_dragon', 'dragon_lord', 'phoenix', 'nature_spirit', 'void_entity', 'ancient_dragon', 'the_lich', 'magic_golem', 'shadow_fiend'}

# the outline found still includes a straight-edged piece of background: round it off
ROUNDED = {'ice_spirit', 'forest_sprite'}


def predict(sess, mean, rgb):
    h, w = rgb.shape[:2]
    im = cv2.resize(rgb, (1024, 1024), interpolation=cv2.INTER_LANCZOS4).astype(np.float32)
    im = im / max(im.max(), 1e-6)
    im = (im - np.array(mean, np.float32)).transpose(2, 0, 1)[None]
    out = sess.run(None, {sess.get_inputs()[0].name: im})[0][0, 0]
    out = (out - out.min()) / max(out.max() - out.min(), 1e-6)
    return cv2.resize(out, (w, h), interpolation=cv2.INTER_LANCZOS4).clip(0, 1)


def art_crop(assets, cid):
    row = CARD_IDS.index(cid) // 8
    card = np.array(Image.open(f'{assets}/cards/{cid}.webp').convert('RGB'))
    h, w = card.shape[:2]
    x0, y0, x1, y1 = ART_RECT[row]
    return np.ascontiguousarray(card[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)])


def clean(mask):
    """Keep the main blob (plus anything sizeable), close pinholes, soften the edge."""
    m = mask > 0.5
    lab, n = ndi.label(m)
    if n > 1:
        sizes = ndi.sum(m, lab, range(1, n + 1))
        keep = [i + 1 for i, s in enumerate(sizes) if s >= max(sizes) * 0.06]
        m = np.isin(lab, keep)
    m = ndi.binary_fill_holes(cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)) > 0)
    hard = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.4)
    return hard


def soft_glow(rgb, reach=1.0):
    """Oval alpha: 1 in the middle, fading to 0 at the art border."""
    h, w = rgb.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.sqrt(((xx - w / 2) / (w * 0.5)) ** 2 + ((yy - h * 0.5) / (h * 0.52)) ** 2) / reach
    return np.clip(1.25 - d * 1.3, 0, 1) ** 1.3


def main():
    assets = sys.argv[1]
    models = {os.path.basename(p).replace('.onnx', ''): p for p in sys.argv[2:]}
    so = ort.SessionOptions(); so.intra_op_num_threads = 4
    sess = {k: ort.InferenceSession(p, so, providers=['CPUExecutionProvider']) for k, p in models.items()}
    os.makedirs(f'{assets}/cards/fig', exist_ok=True)
    meta = {}
    for cid in CARD_IDS[:32]:
        rgb = art_crop(assets, cid)
        key = 'isnet-general-use' if cid in USE_GENERAL and 'isnet-general-use' in sess else 'isnet-anime'
        if cid in SOFT:
            a = soft_glow(rgb)
        else:
            a = clean(predict(sess[key], MEAN[key], rgb))
            if cid in ROUNDED:
                a = a * soft_glow(rgb, 1.12)
        # the art is cut off flat at the bottom by the text box: fade it so the figure rises out of its card
        h, w = a.shape
        thr = 0.04 if cid in SOFT or cid in ROUNDED else 0.5
        ys = np.where(a.max(1) > thr)[0]; xs = np.where(a.max(0) > thr)[0]
        if len(ys) == 0:
            a = soft_glow(rgb); ys = np.arange(h); xs = np.arange(w)
        y0, y1, x0, x1 = max(ys[0] - 6, 0), min(ys[-1] + 7, h), max(xs[0] - 6, 0), min(xs[-1] + 7, w)
        rgba = np.dstack([rgb, (a * 255).astype(np.uint8)])[y0:y1, x0:x1]
        Image.fromarray(rgba, 'RGBA').save(f'{assets}/cards/fig/{cid}.webp', 'WEBP', quality=90, method=6)
        meta[cid] = {'w': int(x1 - x0), 'h': int(y1 - y0), 'model': 'soft' if cid in SOFT else key}
        print(cid, meta[cid], flush=True)
    json.dump(meta, open(f'{assets}/cards/fig/meta.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
