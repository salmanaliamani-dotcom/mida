#!/usr/bin/env python3
"""Asset pipeline for Crownfield.

Takes the two reference sheets AFTER a 4x upscale (see tools/upscale.py) and cuts
every card / icon / lane painting into its own file under assets/.

    python3 tools/upscale.py cards.png table.png        # -> cards_x4.png, table_x4.png
    python3 tools/extract_assets.py cards_x4.png table_x4.png assets

The sheets have a checkerboard "fake transparency" baked into the pixels, so the
sprites are segmented off it (tools/segment.py) and given a real alpha channel.
"""
import sys, os, json
import numpy as np, cv2
from PIL import Image
from segment import sprite_mask, components, cut

CARD_IDS = [
    'slime', 'rock_golem', 'fire_imp', 'ice_spirit', 'forest_sprite', 'shadow_fiend', 'sand_worm', 'thunder_beast',
    'tree_guardian', 'water_elemental', 'dark_knight', 'crystal_golem', 'fire_demon', 'frost_dragon', 'boulder_beast', 'plant_monster',
    'cosmic_wizard', 'vampire', 'golden_knight', 'mega_slime', 'dragon_lord', 'lich_king', 'phoenix', 'ice_titan',
    'demon_king', 'nature_spirit', 'void_entity', 'ancient_dragon', 'king_slime', 'the_lich', 'magic_golem', 'chaos_wizard',
    'healing_flower', 'mana_potion', 'speed_boost', 'shield_barrier', 'summon_portal', 'meteor', 'time_warp', 'apocalypse',
]
ROW_Y = [30, 1002, 1948, 2808, 3450]
# art window (x0, y0, x1, y1) as a fraction of the card cut-out, per sheet row
ART_RECT = [
    (0.125, 0.205, 0.905, 0.640),
    (0.125, 0.210, 0.905, 0.630),
    (0.125, 0.230, 0.905, 0.610),
    (0.130, 0.285, 0.905, 0.565),
    (0.130, 0.270, 0.905, 0.550),
]


def save_webp(arr, path, q=90, size=None):
    im = Image.fromarray(arr, 'RGBA' if arr.shape[2] == 4 else 'RGB')
    if size:
        im = im.resize(size, Image.LANCZOS)
    im.save(path, 'WEBP', quality=q, method=6)


def build_cards(sheet_path, out):
    rgb = np.array(Image.open(sheet_path).convert('RGB'))
    comps = components(sprite_mask(rgb), 150000)
    assert len(comps) == 40, len(comps)
    rows = {}
    for c in comps:
        y = c[0][0].start
        rows.setdefault(min(range(5), key=lambda i: abs(y - ROW_Y[i])), []).append(c)
    meta = {}
    for r in range(5):
        for i, c in enumerate(sorted(rows[r], key=lambda c: c[0][1].start)):
            cid = CARD_IDS[r * 8 + i]
            rgba, _ = cut(rgb, c[0], c[1])
            h, w = rgba.shape[:2]
            save_webp(rgba, f'{out}/cards/{cid}.webp', 90)
            save_webp(rgba, f'{out}/cards/thumb/{cid}.webp', 86, (w // 2, h // 2))
            x0, y0, x1, y1 = ART_RECT[r]
            art = rgba[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w), :3]
            save_webp(np.ascontiguousarray(art), f'{out}/cards/art/{cid}.webp', 88)
            meta[cid] = {'w': w, 'h': h, 'artW': art.shape[1], 'artH': art.shape[0]}
    json.dump(meta, open(f'{out}/cards/meta.json', 'w'), indent=1)
    print('cards:', len(meta))


def warp(rgb, quad, w, h):
    M = cv2.getPerspectiveTransform(np.float32(quad), np.float32([(0, 0), (w, 0), (w, h), (0, h)]))
    return cv2.warpPerspective(rgb, M, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def build_table(sheet_path, out):
    rgb = np.array(Image.open(sheet_path).convert('RGB'))
    # --- the four lane paintings, perspective-rectified to flat ground textures
    quads = {
        'grass': [(2120, 530), (2550, 530), (2280, 1600), (1560, 1590)],
        'corn': [(2590, 510), (3070, 510), (3080, 1640), (2360, 1640)],
        'swamp': [(3136, 550), (3556, 550), (3810, 1550), (3136, 1550)],
        'sand': [(3640, 530), (4090, 530), (4630, 1600), (3960, 1600)],
    }
    for k, q in quads.items():
        save_webp(warp(rgb, q, 512, 1536), f'{out}/textures/lane_{k}.webp', 88)
    # --- loose sprites along the bottom of the sheet
    comps = [c for c in components(sprite_mask(rgb), 8000) if c[0][0].start > 2700]
    comps.sort(key=lambda c: (c[0][0].start // 400, c[0][1].start))

    def find(x, y):
        for c in comps:
            sl = c[0]
            if sl[1].start <= x < sl[1].stop and sl[0].start <= y < sl[0].stop:
                return c
        raise KeyError((x, y))

    named = {
        'gem': (4080, 3600), 'heart': (4470, 3600), 'crown': (4900, 3560), 'deck': (5350, 3550),
        'dice': (5830, 3520), 'endturn': (5700, 3900),
        'alt_fiend': (320, 3300), 'alt_slime': (840, 3300), 'alt_treant': (1350, 3300),
        'alt_ice': (1890, 3300), 'alt_demon': (2430, 3300),
    }
    for name, (x, y) in named.items():
        c = find(x, y)
        rgba, _ = cut(rgb, c[0], c[1], erode=3, open_px=25)
        save_webp(rgba, f'{out}/ui/{name}.webp', 92)
    # --- card back: the loose card lying next to the deck, rectified flat
    c = find(3300, 3300)
    x0, y0 = c[0][1].start - 6, c[0][0].start - 6
    quad = [(x0 + 500, y0 + 124), (x0 + 846, y0 + 124), (x0 + 1046, y0 + 612), (x0 + 646, y0 + 668)]
    back = warp(rgb, quad, 512, 720)
    # round the corners
    a = np.zeros((720, 512), np.uint8)
    cv2.rectangle(a, (0, 34), (511, 685), 255, -1); cv2.rectangle(a, (34, 0), (477, 719), 255, -1)
    for cx, cy in [(34, 34), (477, 34), (34, 685), (477, 685)]:
        cv2.circle(a, (cx, cy), 34, 255, -1)
    a = cv2.GaussianBlur(a, (0, 0), 1.2)
    save_webp(np.dstack([back, a]), f'{out}/ui/cardback.webp', 92)
    print('table sprites done')


if __name__ == '__main__':
    cards, table, out = sys.argv[1:4]
    for d in ['cards/thumb', 'cards/art', 'ui', 'textures']:
        os.makedirs(f'{out}/{d}', exist_ok=True)
    build_cards(cards, out)
    build_table(table, out)
