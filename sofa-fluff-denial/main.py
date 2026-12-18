#!/usr/bin/env python3
"""Sofa Fluff Denial: a golden retriever, proudly innocent, amid exploded
sofa-cushion fluff. Pure-stdlib raster drawing (supersampled 2x), written
to /output/entry.png (or $MAKEFUN_OUTPUT_DIR/entry.png)."""
import math
import os
import random
import struct
import zlib

SS = 2
W = H = 1024
CW = W * SS
rng = random.Random(20261218)
buf = bytearray(CW * CW * 3)

INK = (58, 40, 32)
CREAM = (255, 243, 220)
WALL_TOP = (253, 231, 196)
WALL_BOT = (247, 203, 158)
FLOOR = (176, 116, 72)
FLOOR_D = (146, 90, 54)
TEAL = (24, 122, 128)
TEAL_D = (15, 88, 96)
TEAL_L = (52, 156, 158)
TEAL_XD = (9, 58, 66)
GOLD = (232, 164, 66)
GOLD_L = (247, 196, 104)
GOLD_D = (196, 122, 38)
EAR = (176, 102, 34)
MUZZLE = (252, 226, 172)
FLUFF = (255, 252, 246)
FLUFF_SH = (214, 224, 232)
CORAL = (224, 96, 78)
PINK = (244, 150, 140)


def _span(y, x0, x1, color, alpha=255):
    if y < 0 or y >= CW:
        return
    x0 = max(0, int(x0)); x1 = min(CW - 1, int(x1))
    if x1 < x0:
        return
    base = (y * CW + x0) * 3
    n = x1 - x0 + 1
    if alpha >= 255:
        buf[base:base + n * 3] = bytes(color) * n
    else:
        a = alpha / 255.0
        ia = 1.0 - a
        r, g, b = color
        for i in range(base, base + n * 3, 3):
            buf[i] = int(buf[i] * ia + r * a)
            buf[i + 1] = int(buf[i + 1] * ia + g * a)
            buf[i + 2] = int(buf[i + 2] * ia + b * a)


def rect(x, y, w, h, color, alpha=255):
    for yy in range(int(y * SS), int((y + h) * SS)):
        _span(yy, x * SS, (x + w) * SS - 1, color, alpha)


def ellipse(cx, cy, rx, ry, color, alpha=255):
    cx, cy, rx, ry = cx * SS, cy * SS, rx * SS, ry * SS
    for yy in range(int(cy - ry), int(cy + ry) + 1):
        t = (yy - cy) / ry
        if abs(t) > 1:
            continue
        dx = rx * math.sqrt(1 - t * t)
        _span(yy, cx - dx, cx + dx, color, alpha)


def circle(cx, cy, r, color, alpha=255):
    ellipse(cx, cy, r, r, color, alpha)


def rrect(x, y, w, h, r, color, alpha=255):
    rect(x + r, y, w - 2 * r, h, color, alpha)
    rect(x, y + r, w, h - 2 * r, color, alpha)
    for cx, cy in ((x + r, y + r), (x + w - r, y + r),
                   (x + r, y + h - r), (x + w - r, y + h - r)):
        circle(cx, cy, r, color, alpha)


def poly(points, color, alpha=255):
    pts = [(x * SS, y * SS) for x, y in points]
    ys = [p[1] for p in pts]
    for yy in range(int(min(ys)), int(max(ys)) + 1):
        xs = []
        for i in range(len(pts)):
            x1, y1 = pts[i]
            x2, y2 = pts[(i + 1) % len(pts)]
            if (y1 <= yy < y2) or (y2 <= yy < y1):
                xs.append(x1 + (yy - y1) * (x2 - x1) / (y2 - y1))
        xs.sort()
        for i in range(0, len(xs) - 1, 2):
            _span(yy, xs[i], xs[i + 1], color, alpha)


def line(x1, y1, x2, y2, width, color, alpha=255):
    dist = math.hypot(x2 - x1, y2 - y1)
    steps = max(1, int(dist / max(1.0, width * 0.35)))
    for i in range(steps + 1):
        t = i / steps
        circle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, width / 2, color, alpha)


def polyline(points, width, color, alpha=255):
    for i in range(len(points) - 1):
        line(points[i][0], points[i][1], points[i + 1][0],
             points[i + 1][1], width, color, alpha)


def bezier(p0, p1, p2, width, color, alpha=255):
    pts = []
    for i in range(41):
        t = i / 40
        x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0]
        y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]
        pts.append((x, y))
    polyline(pts, width, color, alpha)


def arc(cx, cy, rx, ry, a0, a1, width, color, alpha=255):
    pts = []
    for i in range(49):
        a = math.radians(a0 + (a1 - a0) * i / 48)
        pts.append((cx + rx * math.cos(a), cy + ry * math.sin(a)))
    polyline(pts, width, color, alpha)


def outline_ellipse(cx, cy, rx, ry, fill, width=6, ink=INK):
    ellipse(cx, cy, rx + width / 2, ry + width / 2, ink)
    ellipse(cx, cy, rx - width / 2, ry - width / 2, fill)


def outline_rrect(x, y, w, h, r, fill, width=6, ink=INK):
    rrect(x - width / 2, y - width / 2, w + width, h + width, r + width / 2, ink)
    rrect(x + width / 2, y + width / 2, w - width, h - width,
          max(2, r - width / 2), fill)


def fluff_cloud(cx, cy, scale=1.0, seed=0):
    """A puffy cluster of cushion stuffing with soft blue-grey shading."""
    r = random.Random(seed)
    blobs = []
    for _ in range(9):
        blobs.append((cx + r.uniform(-46, 46) * scale,
                      cy + r.uniform(-16, 16) * scale,
                      r.uniform(20, 38) * scale))
    for x, y, rad in blobs:  # shadow layer, dropped a little
        circle(x, y + 9 * scale, rad, FLUFF_SH)
    for x, y, rad in blobs:
        circle(x, y, rad, FLUFF)
    for x, y, rad in blobs[::3]:  # little curl strokes
        arc(x, y, rad * 0.45, rad * 0.32, 200, 340, 3.2, FLUFF_SH)


def tuft(cx, cy, scale=1.0, angle=0):
    for dx, dy, rad in ((-14, 4, 13), (0, -6, 17), (15, 5, 12)):
        ca, sa = math.cos(angle), math.sin(angle)
        circle(cx + (dx * ca - dy * sa) * scale,
               cy + (dx * sa + dy * ca) * scale + 4 * scale, rad * scale,
               FLUFF_SH)
    for dx, dy, rad in ((-14, 4, 13), (0, -6, 17), (15, 5, 12)):
        ca, sa = math.cos(angle), math.sin(angle)
        circle(cx + (dx * ca - dy * sa) * scale,
               cy + (dx * sa + dy * ca) * scale, rad * scale, FLUFF)


# ---------------------------------------------------------------- scene
def background():
    for y in range(0, 712, 4):  # wall gradient
        t = y / 712
        c = tuple(int(WALL_TOP[i] + (WALL_BOT[i] - WALL_TOP[i]) * t)
                  for i in range(3))
        rect(0, y, W, 4, c)
    # faint wallpaper dots
    for gy in range(36, 690, 64):
        for gx in range(36 + (gy // 64 % 2) * 32, 1024, 64):
            circle(gx, gy, 4, (255, 255, 255), 70)
    rect(0, 700, W, 14, (255, 248, 232))          # skirting board
    rect(0, 714, W, H - 714, FLOOR)               # floor
    for i, y in enumerate(range(748, 1024, 46)):   # planks
        rect(0, y, W, 4, FLOOR_D)
        for x in range((i * 173) % 340, 1024, 340):
            rect(x, y - 42, 4, 42, FLOOR_D)
    # rug
    ellipse(512, 902, 448, 118, INK)
    ellipse(512, 898, 442, 112, CORAL)
    ellipse(512, 898, 392, 92, (238, 128, 104))
    ellipse(512, 898, 330, 72, (246, 168, 128))
    for x in range(150, 900, 62):
        circle(x, 898 + 58 * math.sin((x - 150) / 750 * math.pi), 6,
               (255, 236, 200), 160)


def picture_and_plant():
    # tilted picture frame, knocked askew by the "accident"
    poly([(66, 92), (318, 66), (338, 268), (86, 294)], INK)
    poly([(80, 104), (306, 80), (324, 256), (98, 280)], (140, 92, 52))
    poly([(96, 118), (292, 96), (308, 242), (112, 264)], (168, 216, 226))
    circle(150, 150, 26, (255, 214, 92))                       # sun
    poly([(104, 256), (180, 168), (238, 256)], (96, 160, 110))  # hills
    poly([(196, 250), (258, 182), (304, 244)], (72, 138, 96))
    tuft(300, 66, 0.9, 0.4)                                    # fluff on frame
    tuft(96, 292, 0.7, -0.3)
    # plant, left
    poly([(36, 700), (112, 700), (100, 612), (48, 612)], (196, 96, 64))
    poly([(36, 700), (112, 700), (108, 672), (40, 672)], (168, 76, 50))
    for ang, ln in ((-70, 130), (-40, 160), (-12, 175), (18, 150), (48, 120)):
        a = math.radians(ang - 90)
        tip = (74 + ln * math.cos(a), 618 + ln * math.sin(a))
        bezier((74, 618), (74 + ln * 0.4 * math.cos(a + 0.3),
                            618 + ln * 0.55 * math.sin(a)), tip, 13,
               (62, 142, 84))
        px_, py_ = -math.sin(a), math.cos(a)
        mid = (74 + ln * 0.62 * math.cos(a), 618 + ln * 0.62 * math.sin(a))
        poly([(74, 618), (mid[0] + px_ * 17, mid[1] + py_ * 17), tip,
              (mid[0] - px_ * 17, mid[1] - py_ * 17)], (84, 168, 100))
    tuft(140, 520, 0.8, 0.8)


def sofa():
    ellipse(512, 800, 470, 52, (90, 50, 30), 90)       # floor shadow
    for x in (150, 838):                                # legs
        poly([(x, 756), (x + 34, 756), (x + 26, 812), (x + 6, 812)],
             (96, 58, 36))
    outline_rrect(96, 322, 832, 330, 74, TEAL, 7)       # back
    # left back cushion: intact, with buttons and a suspicious paw dent
    outline_rrect(140, 352, 336, 252, 46, TEAL_L, 6, TEAL_XD)
    for bx, by in ((224, 428), (308, 428), (392, 428),
                   (224, 522), (308, 522), (392, 522)):
        circle(bx, by, 9, TEAL_D)
        circle(bx - 2, by - 2, 3, TEAL_L)
    ellipse(300, 478, 30, 24, TEAL_D, 120)              # paw dent
    for dx, dy in ((-26, -22), (-9, -30), (9, -30), (26, -22)):
        ellipse(300 + dx, 478 + dy, 9, 12, TEAL_D, 120)
    # right back cushion: exploded
    outline_rrect(548, 352, 336, 252, 46, TEAL_L, 6, TEAL_XD)
    hole = [(612, 430), (668, 392), (724, 424), (788, 398), (826, 452),
            (800, 506), (838, 548), (772, 580), (716, 548), (652, 584),
            (612, 532), (640, 486), (600, 478)]
    poly(hole, TEAL_XD)                                  # the wound
    # torn fabric flaps peeling outward
    for flap in ([(612, 430), (560, 392), (640, 486)],
                 [(788, 398), (852, 356), (826, 452)],
                 [(838, 548), (896, 586), (772, 580)],
                 [(652, 584), (628, 648), (716, 548)]):
        poly(flap, TEAL)
        polyline([flap[0], flap[1], flap[2]], 5, TEAL_XD)
    # springs boinging out of the hole
    for sx, sy, ph in ((672, 470, 0), (736, 512, 2.1), (700, 428, 4.0)):
        pts = [(sx + 34 * math.sin(ph + i * 0.9), sy - i * 7)
               for i in range(13)]
        polyline(pts, 6, (150, 158, 168))
        polyline(pts, 2.5, (220, 228, 236))
    # stuffing erupting (kept right so the jagged hole stays readable)
    fluff_cloud(772, 452, 1.25, seed=11)
    fluff_cloud(700, 556, 0.95, seed=12)
    fluff_cloud(812, 402, 0.9, seed=13)
    fluff_cloud(726, 384, 0.8, seed=14)
    tuft(706, 470, 0.8, 0.4)
    # cushion seam outline framing the eruption, so it reads as a cushion
    seam = []
    for cx, cy, a0 in ((824, 412, -90), (824, 544, 0), (608, 544, 90),
                       (608, 412, 180)):
        for i in range(13):
            a = math.radians(a0 + i * 7.5)
            seam.append((cx + 60 * math.cos(a), cy + 60 * math.sin(a)))
    polyline(seam + [seam[0]], 7, TEAL_XD)
    # seat base + front rail
    outline_rrect(126, 592, 772, 176, 42, TEAL, 7)
    rect(160, 640, 704, 6, TEAL_D)
    for x in range(190, 850, 44):                        # stitching
        line(x, 700, x + 20, 700, 4, TEAL_L)
    # arms
    outline_rrect(56, 452, 158, 322, 64, TEAL, 7)
    outline_rrect(810, 452, 158, 322, 64, TEAL, 7)
    ellipse(135, 500, 56, 34, TEAL_L)
    ellipse(889, 500, 56, 34, TEAL_L)
    tuft(889, 462, 1.0, 0.3)                             # fluff on armrest
    tuft(128, 466, 0.75, -0.5)
    # a ripped-open seat cushion corner spilling more fluff, right side
    poly([(812, 648), (856, 628), (884, 660), (852, 692), (818, 690)],
         TEAL_XD)
    fluff_cloud(872, 640, 0.62, seed=15)


def dog():
    # tail, wagging innocently (motion arcs)
    bezier((392, 800), (262, 816), (226, 700), 56, GOLD_D)
    bezier((392, 800), (262, 816), (226, 700), 42, GOLD)
    bezier((300, 792), (238, 786), (226, 700), 30, GOLD_L)
    arc(214, 684, 54, 54, 148, 258, 6, INK, 100)
    arc(214, 684, 80, 80, 156, 250, 6, INK, 55)
    # haunches + body, chest out with pride
    outline_ellipse(392, 796, 104, 92, GOLD, 7)
    outline_ellipse(632, 796, 104, 92, GOLD, 7)
    outline_ellipse(512, 700, 168, 196, GOLD, 7)
    ellipse(512, 716, 104, 150, GOLD_L)                  # chest
    for i in range(7):                                   # chest fur zigzag
        x = 448 + i * 21
        poly([(x, 596 + (i % 2) * 8), (x + 22, 596 + ((i + 1) % 2) * 8),
              (x + 11, 632)], GOLD_L)
    for fx, fy in ((420, 660), (604, 660), (408, 730), (616, 730),
                   (512, 640)):
        arc(fx, fy, 26, 14, 25, 155, 4, GOLD_D, 150)
    # front legs, planted squarely like a statue of innocence
    for x in (428, 540):
        outline_rrect(x, 700, 56, 168, 26, GOLD, 6)
        outline_ellipse(x + 28, 874, 44, 26, GOLD_L, 6)  # paws
        for dx in (-16, 0, 16):
            line(x + 28 + dx, 856, x + 28 + dx, 884, 4, GOLD_D)
    # hind paws splayed
    outline_ellipse(348, 884, 56, 28, GOLD_L, 6)
    outline_ellipse(676, 884, 56, 28, GOLD_L, 6)
    # ears: long, floppy, one flipped inside-out (evidence!)
    outline_ellipse(382, 520, 56, 128, EAR, 7)
    outline_ellipse(642, 520, 56, 128, EAR, 7)
    ellipse(382, 540, 34, 96, GOLD_D)
    ellipse(642, 540, 34, 96, PINK)                      # flipped ear lining
    for i in range(5):
        arc(382, 470 + i * 34, 30, 16, 20, 160, 4, EAR)
    # head, chin high
    outline_ellipse(512, 452, 152, 138, GOLD, 7)
    ellipse(512, 392, 118, 74, GOLD_L)                   # forehead light
    # cheeks
    ellipse(416, 512, 52, 44, GOLD_L)
    ellipse(608, 512, 52, 44, GOLD_L)
    # muzzle
    outline_ellipse(512, 522, 82, 58, MUZZLE, 6)
    outline_ellipse(512, 486, 36, 26, (52, 36, 34), 5)   # nose
    ellipse(500, 476, 12, 7, (255, 255, 255), 170)
    line(512, 510, 512, 532, 5, INK)
    arc(486, 524, 26, 18, 15, 130, 5, INK)               # small smug mouth
    arc(538, 524, 26, 18, 50, 165, 5, INK)
    ellipse(512, 556, 20, 12, PINK)                      # tongue tip, barely
    # eyes: wide, glancing AWAY from the wreckage (to the left)
    for ex in (448, 576):
        outline_ellipse(ex, 442, 30, 34, (255, 255, 255), 5)
        circle(ex - 15, 434, 13, (46, 30, 24))           # pupils hard left
        circle(ex - 19, 428, 4.5, (255, 255, 255))
        arc(ex, 436, 32, 36, 195, 345, 6, INK)           # upper lid line
    # raised innocent eyebrows
    arc(448, 398, 34, 20, 200, 340, 8, GOLD_D)
    arc(576, 398, 34, 20, 200, 340, 8, GOLD_D)
    # blush of pure conscience
    ellipse(404, 496, 26, 14, PINK, 150)
    ellipse(620, 496, 26, 14, PINK, 150)
    # fluff wig on head + tuft stuck to one ear + fluff moustache
    fluff_cloud(512, 322, 1.05, seed=21)
    tuft(636, 428, 0.85, 0.6)
    tuft(452, 548, 0.55, -0.4)
    # halo of innocence, slightly crooked
    arc(512, 268, 92, 24, 0, 360, 9, (255, 196, 64))
    arc(512, 268, 92, 24, 0, 360, 3.5, (255, 232, 150))


def evidence():
    # jagged torn mouth in the right cushion, visible beside the ear
    poly([(706, 446), (748, 414), (782, 448), (820, 430), (812, 486),
          (838, 522), (792, 552), (756, 524), (718, 556), (706, 502),
          (730, 478)], TEAL_XD)
    poly([(706, 446), (664, 408), (730, 478)], TEAL)       # peeled flap
    polyline([(706, 446), (664, 408), (730, 478)], 5, TEAL_XD)
    for sx, sy, ph in ((752, 512, 0.4), (792, 478, 2.2)):
        pts = [(sx + 24 * math.sin(ph + i * 0.95), sy - i * 9)
               for i in range(12)]
        polyline(pts, 6, (150, 158, 168))
        polyline(pts, 2.5, (226, 234, 242))
    tuft(760, 452, 0.85, 0.3)
    tuft(724, 548, 0.7, -0.4)


def fluff_everywhere():
    # the great pile the dog sits in / on
    for cx, cy, s, seed in ((300, 884, 1.5, 31), (452, 910, 1.7, 32),
                            (612, 908, 1.6, 33), (742, 878, 1.4, 34),
                            (512, 862, 1.3, 35), (196, 850, 1.0, 36),
                            (836, 846, 1.05, 37)):
        fluff_cloud(cx, cy, s, seed=seed)
    # drifts against the sofa
    for cx, cy, s, seed in ((240, 786, 1.0, 41), (800, 782, 1.1, 42),
                            (690, 806, 0.9, 43)):
        fluff_cloud(cx, cy, s, seed=seed)
    # airborne tufts, still settling
    for cx, cy, s, a in ((700, 300, 0.9, 0.4), (820, 350, 0.75, -0.5),
                         (610, 236, 0.65, 0.9), (900, 560, 0.8, 0.2),
                         (250, 330, 0.6, -0.8), (150, 640, 0.7, 0.5),
                         (920, 720, 0.65, -0.3), (360, 250, 0.55, 0.7),
                         (770, 170, 0.6, -0.9), (120, 430, 0.55, 0.1)):
        tuft(cx, cy, s, a)
    # stray fibres drifting
    for _ in range(46):
        x, y = rng.uniform(60, 970), rng.uniform(120, 900)
        arc(x, y, rng.uniform(8, 18), rng.uniform(4, 8),
            rng.uniform(0, 180), rng.uniform(200, 360), 2.6,
            (255, 255, 255), 190)
    # torn fabric scrap under the dog's paw (the smoking gun)
    poly([(586, 884), (668, 866), (690, 908), (612, 926)], TEAL)
    polyline([(586, 884), (668, 866), (690, 908), (612, 926), (586, 884)],
             5, TEAL_XD)
    tuft(640, 892, 0.7, 0.3)
    # front paws planted proudly ON TOP of the fluff pile
    for px in (456, 568):
        outline_ellipse(px, 852, 46, 27, GOLD_L, 6)
        for dx in (-17, 0, 17):
            line(px + dx, 858, px + dx, 874, 4, GOLD_D)
    # paw prints in the fluff leading away from the sofa
    for px, py, s in ((700, 812, 1.0), (648, 852, 0.9), (716, 884, 0.85)):
        ellipse(px, py, 13 * s, 10 * s, FLUFF_SH)
        for dx, dy in ((-13, -11), (-4, -15), (5, -15), (13, -11)):
            ellipse(px + dx * s, py + dy * s, 4.5 * s, 6 * s, FLUFF_SH)


# stroke font, 4x6 grid segments per glyph
GLYPHS = {
    "I": [(1, 0, 3, 0), (2, 0, 2, 6), (1, 6, 3, 6)],
    "D": [(0, 0, 0, 6), (0, 0, 3, 0), (3, 0, 4, 2), (4, 2, 4, 4),
          (4, 4, 3, 6), (3, 6, 0, 6)],
    "N": [(0, 6, 0, 0), (0, 0, 4, 6), (4, 6, 4, 0)],
    "'": [(2, 0, 1, 2)],
    "T": [(0, 0, 4, 0), (2, 0, 2, 6)],
    "O": [(1, 0, 3, 0), (3, 0, 4, 1), (4, 1, 4, 5), (4, 5, 3, 6),
          (3, 6, 1, 6), (1, 6, 0, 5), (0, 5, 0, 1), (0, 1, 1, 0)],
    "U": [(0, 0, 0, 5), (0, 5, 1, 6), (1, 6, 3, 6), (3, 6, 4, 5),
          (4, 5, 4, 0)],
    "C": [(4, 1, 3, 0), (3, 0, 1, 0), (1, 0, 0, 1), (0, 1, 0, 5),
          (0, 5, 1, 6), (1, 6, 3, 6), (3, 6, 4, 5)],
    "H": [(0, 0, 0, 6), (4, 0, 4, 6), (0, 3, 4, 3)],
    ".": [(2, 6, 2, 6)],
    " ": [],
}


def draw_text(text, cx, cy, size, color):
    adv = size * 0.92
    total = adv * len(text) - size * 0.32
    x = cx - total / 2
    unit = size / 6
    for ch in text:
        for x1, y1, x2, y2 in GLYPHS[ch]:
            line(x + x1 * unit, cy - size / 2 + y1 * unit,
                 x + x2 * unit, cy - size / 2 + y2 * unit,
                 max(3.0, size * 0.13), color)
        x += adv


def speech_bubble():
    poly([(648, 196), (596, 300), (706, 214)], INK)      # tail outline
    poly([(652, 192), (606, 292), (700, 208)], (255, 255, 255))
    outline_rrect(566, 42, 424, 176, 52, (255, 255, 255), 7)
    draw_text("I DIDN'T", 778, 102, 50, INK)
    draw_text("TOUCH IT.", 778, 166, 50, INK)


def vignette():
    for i in range(26):
        a = int(90 * (1 - i / 26))
        rect(0, i * 2, W, 2, (70, 40, 24), a // 3)
        rect(0, H - 2 - i * 2, W, 2, (70, 40, 24), a // 2)
        rect(i * 2, 0, 2, H, (70, 40, 24), a // 3)
        rect(W - 2 - i * 2, 0, 2, H, (70, 40, 24), a // 3)


def render():
    background()
    picture_and_plant()
    sofa()
    dog()
    evidence()
    fluff_everywhere()
    speech_bubble()
    vignette()
    # downsample 2x -> 1024
    out = bytearray(W * H * 3)
    for y in range(H):
        r0 = (2 * y) * CW * 3
        r1 = (2 * y + 1) * CW * 3
        o = y * W * 3
        for x in range(W):
            i0 = r0 + 6 * x
            i1 = r1 + 6 * x
            j = o + 3 * x
            out[j] = (buf[i0] + buf[i0 + 3] + buf[i1] + buf[i1 + 3]) >> 2
            out[j + 1] = (buf[i0 + 1] + buf[i0 + 4] + buf[i1 + 1]
                          + buf[i1 + 4]) >> 2
            out[j + 2] = (buf[i0 + 2] + buf[i0 + 5] + buf[i1 + 2]
                          + buf[i1 + 5]) >> 2
    return bytes(out)


def write_png(path, rgb):
    raw = b"".join(b"\x00" + rgb[y * W * 3:(y + 1) * W * 3]
                   for y in range(H))

    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    png = (b"\x89PNG\r\n\x1a\n"
           + chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 2, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(raw, 9))
           + chunk(b"IEND", b""))
    with open(path, "wb") as f:
        f.write(png)
    return len(png)


def main():
    out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR", "/output")
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, "entry.png")
    size = write_png(path, render())
    print(f"wrote {path}: {W}x{H}, {size} bytes")


if __name__ == "__main__":
    main()
