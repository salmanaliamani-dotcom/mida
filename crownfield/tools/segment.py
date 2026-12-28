"""Segment sprites off the baked checkerboard background of an upscaled sheet."""
import numpy as np, cv2
from scipy import ndimage as ndi


def sprite_mask(rgb, bright=200, sat=26, open_px=5):
    """Return boolean mask of foreground (everything not connected to the border background)."""
    r = rgb.astype(np.int16)
    mx, mn = r.max(2), r.min(2)
    bg = (mn > bright) & ((mx - mn) < sat)
    # open the background so it cannot leak through thin gaps in outlines
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (open_px, open_px))
    core = cv2.erode(bg.astype(np.uint8), k)
    lab, n = ndi.label(core)
    border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    border = border[border > 0]
    outside = np.isin(lab, border)
    # grow the outside back, constrained to background-coloured pixels
    outside = cv2.dilate(outside.astype(np.uint8), k).astype(bool) & bg
    for _ in range(6):
        grown = cv2.dilate(outside.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool) & bg
        if (grown == outside).all():
            break
        outside = grown
    return ~outside


def components(mask, min_area):
    lab, n = ndi.label(mask)
    out = []
    for i, sl in enumerate(ndi.find_objects(lab), 1):
        area = int((lab[sl] == i).sum())
        if area >= min_area:
            out.append((sl, lab[sl] == i, area))
    return out


def cut(rgb, sl, m, pad=6, erode=2, feather=1.2, open_px=0):
    y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
    H, W = rgb.shape[:2]
    Y0, Y1, X0, X1 = max(y0 - pad, 0), min(y1 + pad, H), max(x0 - pad, 0), min(x1 + pad, W)
    full = np.zeros((Y1 - Y0, X1 - X0), np.uint8)
    full[y0 - Y0:y0 - Y0 + m.shape[0], x0 - X0:x0 - X0 + m.shape[1]] = m.astype(np.uint8) * 255
    # fill holes, smooth outline, erode away the light fringe
    full = (ndi.binary_fill_holes(full > 0) * 255).astype(np.uint8)
    full = cv2.medianBlur(full, 7)
    if open_px:  # drop thin specks hanging off the outline
        full = cv2.morphologyEx(full, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (open_px, open_px)))
    if erode:
        full = cv2.erode(full, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * erode + 1, 2 * erode + 1)))
    a = cv2.GaussianBlur(full, (0, 0), feather)
    out = np.dstack([rgb[Y0:Y1, X0:X1], a])
    return out, (X0, Y0, X1, Y1)
