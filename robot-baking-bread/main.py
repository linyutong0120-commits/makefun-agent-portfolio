#!/usr/bin/env python3
"""A tiny earnest kitchen robot, dusted in flour, proudly presenting a
hilariously lopsided sourdough loaf. Pure-stdlib rasterizer, supersampled
2x, writes a 1024x1024 PNG to /output/entry.png
(or $MAKEFUN_OUTPUT_DIR/entry.png, or a path given as argv[1])."""
import math
import os
import random
import struct
import sys
import zlib

SS = 2
W = H = 1024
CW = W * SS
rng = random.Random(20261218)
buf = bytearray(CW * CW * 3)

INK = (62, 44, 40)
WALL_T = (255, 236, 205)
WALL_B = (252, 214, 170)
FLOOR = (196, 132, 84)
FLOOR_D = (168, 104, 62)
TEAL = (66, 178, 168)
TEAL_D = (38, 132, 128)
TEAL_L = (140, 222, 208)
CREAM = (255, 248, 232)
FACE = (255, 244, 214)
CORAL = (240, 110, 92)
CORAL_D = (205, 78, 66)
PINK = (250, 168, 152)
GOLD = (244, 178, 84)
CRUST = (214, 140, 66)
CRUST_D = (172, 102, 44)
CRUST_L = (246, 196, 116)
CRUMB = (252, 230, 184)
FLOUR = (255, 253, 248)
FLOUR_SH = (226, 230, 236)
WOOD = (176, 116, 72)
WOOD_D = (140, 86, 50)
SKY = (178, 226, 240)
LEAF = (96, 176, 104)


def span(y, x0, x1, color, alpha=255):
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
        a = alpha / 255.0; ia = 1.0 - a
        r, g, b = color
        for i in range(base, base + n * 3, 3):
            buf[i] = int(buf[i] * ia + r * a)
            buf[i + 1] = int(buf[i + 1] * ia + g * a)
            buf[i + 2] = int(buf[i + 2] * ia + b * a)


def rect(x, y, w, h, color, alpha=255):
    for yy in range(int(y * SS), int((y + h) * SS)):
        span(yy, x * SS, (x + w) * SS - 1, color, alpha)


def ellipse(cx, cy, rx, ry, color, alpha=255):
    cx, cy, rx, ry = cx * SS, cy * SS, rx * SS, ry * SS
    for yy in range(int(cy - ry), int(cy + ry) + 1):
        t = (yy - cy) / ry
        if abs(t) > 1:
            continue
        dx = rx * math.sqrt(1 - t * t)
        span(yy, cx - dx, cx + dx, color, alpha)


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
            span(yy, xs[i], xs[i + 1], color, alpha)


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
        pts.append(((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
                    (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]))
    polyline(pts, width, color, alpha)


def arc(cx, cy, rx, ry, a0, a1, width, color, alpha=255):
    pts = []
    for i in range(49):
        a = math.radians(a0 + (a1 - a0) * i / 48)
        pts.append((cx + rx * math.cos(a), cy + ry * math.sin(a)))
    polyline(pts, width, color, alpha)


def blob(cx, cy, r, color, alpha=255, wobble=0.07, seed=1):
    pts = []
    for i in range(72):
        a = i / 72 * 2 * math.pi
        k = 1 + wobble * math.sin(a * 3 + seed) + wobble * 0.6 * math.sin(a * 5 + seed * 2.7)
        pts.append((cx + r * k * math.cos(a), cy + r * 0.82 * k * math.sin(a)))
    poly(pts, color, alpha)


def heart(cx, cy, s, color):
    circle(cx - s * 0.42, cy - s * 0.25, s * 0.48, color)
    circle(cx + s * 0.42, cy - s * 0.25, s * 0.48, color)
    poly([(cx - s * 0.86, cy - s * 0.05), (cx + s * 0.86, cy - s * 0.05),
          (cx, cy + s * 0.95)], color)


def sparkle(cx, cy, s, color=GOLD):
    poly([(cx, cy - s), (cx + s * 0.22, cy - s * 0.22), (cx + s, cy),
          (cx + s * 0.22, cy + s * 0.22), (cx, cy + s),
          (cx - s * 0.22, cy + s * 0.22), (cx - s, cy),
          (cx - s * 0.22, cy - s * 0.22)], color)


def background():
    for y in range(0, 800, 4):
        t = y / 800
        c = tuple(int(WALL_T[i] + (WALL_B[i] - WALL_T[i]) * t) for i in range(3))
        rect(0, y, W, 4, c)
    # soft radial glow behind robot
    for r in range(430, 60, -30):
        ellipse(512, 500, r, r * 0.92, (255, 246, 220), 26)
    # floor
    rect(0, 800, W, 224, FLOOR)
    for i in range(9):
        line(i * 128 - 60, 1024, i * 128 + 40, 800, 5, FLOOR_D, 120)
    line(0, 800, W, 800, 7, FLOOR_D)
    ellipse(512, 918, 360, 52, (120, 70, 40), 90)  # ground shadow
    # arched window, left
    rrect(66, 96, 216, 330, 100, WOOD_D)
    rrect(84, 114, 180, 294, 86, SKY)
    circle(150, 196, 40, GOLD)
    circle(150, 196, 52, GOLD, 70)
    blob(216, 176, 34, FLOUR, 220, seed=7)
    blob(126, 300, 40, (150, 210, 150), 255, seed=8)
    blob(232, 330, 46, LEAF, 255, seed=9)
    line(174, 120, 174, 402, 10, WOOD_D)
    line(90, 262, 258, 262, 10, WOOD_D)
    rect(52, 416, 244, 20, WOOD)
    # plant on sill
    poly([(120, 416), (176, 416), (166, 462), (130, 462)], CORAL)
    for dx, dy in ((-26, -38), (0, -52), (26, -38), (-12, -60), (14, -62)):
        ellipse(148 + dx, 416 + dy, 15, 24, LEAF)
    # shelf with jars, right
    rect(742, 238, 238, 18, WOOD)
    rect(742, 256, 238, 8, WOOD_D)
    for jx, jc, jh in ((770, CORAL, 74), (842, TEAL, 92), (916, GOLD, 66)):
        rrect(jx, 238 - jh, 52, jh, 12, jc)
        rrect(jx + 8, 238 - jh - 14, 36, 18, 7, WOOD_D)
        rect(jx + 10, 238 - jh + 16, 12, jh - 34, FLOUR, 110)
    # hanging utensils
    line(760, 330, 962, 330, 7, WOOD_D)
    for ux in (792, 862, 932):
        line(ux, 330, ux, 372, 6, INK)
    ellipse(792, 402, 17, 30, (196, 200, 206))          # spoon
    line(792, 372, 792, 392, 9, (160, 166, 174))
    rrect(842, 372, 40, 58, 10, GOLD)                    # spatula
    line(862, 372, 862, 392, 9, WOOD_D)
    circle(932, 402, 27, (196, 200, 206))                # ladle
    circle(932, 402, 18, (160, 166, 174))
    # bunting
    bezier((300, 58), (512, 128), (724, 58), 5, INK, 160)
    for i, bc in enumerate((CORAL, GOLD, TEAL, PINK, GOLD, CORAL)):
        t = 0.10 + i * 0.16
        x = (1 - t) ** 2 * 300 + 2 * (1 - t) * t * 512 + t * t * 724
        y = (1 - t) ** 2 * 58 + 2 * (1 - t) * t * 128 + t * t * 58
        poly([(x - 24, y), (x + 24, y), (x, y + 46)], bc)


def robot():
    # legs + shoes (proud stance, feet apart)
    line(452, 828, 428, 896, 44, TEAL_D)
    line(572, 828, 598, 896, 44, TEAL_D)
    ellipse(416, 908, 58, 26, INK)
    ellipse(416, 900, 58, 24, CORAL)
    ellipse(612, 908, 58, 26, INK)
    ellipse(612, 900, 58, 24, CORAL)
    ellipse(400, 892, 34, 10, FLOUR, 190)   # flour on shoes
    ellipse(596, 892, 32, 10, FLOUR, 190)
    # body: round teal capsule
    ellipse(512, 664, 196, 196, INK)
    ellipse(512, 658, 188, 188, TEAL)
    ellipse(452, 576, 96, 110, TEAL_L, 90)
    # apron
    poly([(408, 600), (616, 600), (648, 806), (376, 806)], INK)
    poly([(416, 608), (608, 608), (638, 798), (386, 798)], CREAM)
    line(408, 600, 386, 798, 6, FLOUR_SH)
    line(616, 600, 638, 798, 6, FLOUR_SH)
    rrect(462, 716, 100, 62, 14, FLOUR_SH)
    rrect(470, 724, 84, 46, 10, CREAM)
    heart(512, 656, 34, CORAL)
    # neck + head
    rect(482, 452, 60, 44, TEAL_D)
    ellipse(512, 356, 196, 168, INK)
    ellipse(512, 350, 188, 160, TEAL)
    ellipse(430, 268, 92, 66, TEAL_L, 110)
    # ear dials
    circle(320, 362, 40, INK); circle(320, 362, 32, CORAL)
    circle(320, 362, 14, GOLD)
    circle(704, 362, 40, INK); circle(704, 362, 32, CORAL)
    circle(704, 362, 14, GOLD)
    # face screen
    rrect(372, 252, 280, 208, 92, INK)
    rrect(382, 262, 260, 188, 84, FACE)
    # proud happy eyes: big, shiny, looking slightly up
    for ex in (456, 568):
        ellipse(ex, 336, 34, 44, INK)
        circle(ex + 11, 318, 13, FLOUR)
        circle(ex - 10, 350, 7, FLOUR)
    arc(420, 292, 40, 26, 200, 330, 9, INK)   # raised brows
    arc(604, 292, 40, 26, 210, 340, 9, INK)
    # open proud smile
    poly([(472, 392), (552, 392), (540, 436), (512, 448), (484, 436)], INK)
    ellipse(512, 402, 40, 12, FLOUR)
    ellipse(512, 434, 24, 12, PINK)
    # rosy cheeks + flour smudge on cheek
    ellipse(414, 398, 30, 19, PINK, 190)
    ellipse(610, 398, 30, 19, PINK, 190)
    blob(618, 372, 26, FLOUR, 210, seed=21)
    blob(404, 300, 20, FLOUR, 180, seed=22)
    # chef hat, tilted with pride
    poly([(398, 232), (626, 208), (612, 150), (412, 172)], INK)
    poly([(406, 224), (618, 200), (606, 158), (418, 178)], FLOUR)
    for hx, hy, hr in ((440, 140, 62), (512, 108, 74), (584, 132, 60),
                       (476, 128, 66), (548, 120, 64)):
        circle(hx, hy, hr + 5, INK)
    for hx, hy, hr in ((440, 140, 62), (512, 108, 74), (584, 132, 60),
                       (476, 128, 66), (548, 120, 64)):
        circle(hx, hy, hr, FLOUR)
    ellipse(512, 150, 118, 30, FLOUR_SH, 55)
    blob(560, 96, 24, (252, 226, 190), 200, seed=23)  # floury smear on hat
    # antenna poking through hat side, star tip
    line(648, 238, 700, 176, 10, INK)
    sparkle(708, 164, 26, GOLD)


def loaf_and_arms():
    # arms reaching around to hold the loaf up
    for sx, hx in ((356, 292), (668, 732)):
        line(sx, 606, hx, 716, 58, INK)
        line(sx, 606, hx, 716, 46, TEAL)
        line(sx, 594, hx, 702, 15, TEAL_L, 140)
        blob((sx + hx) // 2, 668, 24, FLOUR, 170, seed=sx)  # floury arms
    # the hilariously lopsided loaf: tall proud dome on the left,
    # sad sagging droop on the right, tilted as presented
    outline = [(300, 772), (286, 690), (306, 600), (360, 522), (430, 486),
               (486, 528), (522, 574), (578, 590), (654, 600), (716, 640),
               (744, 700), (730, 762), (684, 788), (570, 798), (420, 798),
               (340, 790)]
    ellipse(512, 802, 286, 30, INK)
    ellipse(512, 796, 286, 30, WOOD)
    ellipse(512, 792, 250, 22, (196, 140, 92))
    poly([(x, y + 8) for x, y in outline], INK)
    poly(outline, CRUST)
    # golden dome highlight (left, the over-achiever)
    blob(414, 586, 92, CRUST_L, 185, seed=31)
    blob(378, 560, 54, GOLD, 150, seed=32)
    # pale sagging right side
    blob(656, 682, 76, (232, 176, 104), 180, seed=33)
    # droop drip
    poly([(706, 692), (744, 700), (730, 762), (710, 738)], CRUST_D)
    ellipse(726, 768, 16, 22, CRUST_D)
    # bottom shadow band
    poly([(300, 772), (340, 790), (420, 798), (570, 798), (684, 788),
          (730, 762), (718, 736), (630, 762), (430, 766), (340, 754)], CRUST_D, 140)
    # scoring slashes bursting open on the dome (curved crumb crescents)
    for sx, sy, ln in ((356, 592, 62), (428, 556, 76), (492, 596, 52)):
        line(sx - ln // 2, sy + 14, sx + ln // 2, sy - 18, 15, CRUMB)
        line(sx - ln // 2, sy + 22, sx + ln // 2, sy - 10, 5, CRUST_D, 150)
    # crack across the saddle
    polyline([(522, 590), (548, 618), (536, 646), (566, 672)], 7, CRUST_D)
    # flour dusting on top
    for fx, fy, fr, sd in ((386, 540, 34, 41), (466, 552, 26, 42),
                           (612, 616, 30, 43), (688, 650, 22, 44),
                           (330, 616, 22, 45)):
        blob(fx, fy, fr, FLOUR, 200, seed=sd)
    # a few brave seeds
    for sx, sy in ((344, 656), (448, 644), (590, 662), (664, 712), (392, 712)):
        ellipse(sx, sy, 10, 6, CRUMB)
    # mitten hands gripping the sides, floury
    for hx, flip in ((290, 1), (734, -1)):
        circle(hx, 722, 43, INK)
        circle(hx, 722, 36, CREAM)
        circle(hx + flip * 30, 694, 17, INK)      # thumb
        circle(hx + flip * 30, 694, 12, CREAM)
        arc(hx + flip * 6, 722, 24, 26, -55, 55, 6, FLOUR_SH)
        blob(hx - flip * 10, 700, 18, FLOUR, 220, seed=50 + hx)
    # steam curls, clear of the face
    for sx, sy in ((298, 496), (678, 566)):
        bezier((sx, sy), (sx - 30, sy - 40), (sx + 4, sy - 76), 10, FLOUR, 175)
        bezier((sx + 24, sy + 6), (sx - 2, sy - 28), (sx + 30, sy - 60), 7, FLOUR, 125)


def flour_mess():
    # tipped flour sack, bottom left
    blob(182, 898, 82, INK, 255, seed=65)
    blob(182, 894, 76, (238, 220, 192), 255, seed=65)
    poly([(140, 836), (224, 836), (206, 872), (158, 872)], (238, 220, 192))
    line(146, 850, 218, 850, 9, CORAL_D)
    blob(182, 838, 34, FLOUR, 255, seed=66)
    heart(182, 910, 22, CORAL)
    blob(300, 948, 74, FLOUR, 235, seed=61)
    blob(356, 962, 48, FLOUR, 220, seed=62)
    # bowl + eggs, bottom right
    poly([(796, 884), (948, 884), (916, 950), (828, 950)], INK)
    poly([(806, 892), (938, 892), (912, 942), (832, 942)], TEAL)
    ellipse(872, 886, 72, 18, TEAL_L)
    for ex, ey in ((838, 868), (880, 856), (918, 870)):
        ellipse(ex, ey, 24, 30, INK)
        ellipse(ex, ey, 20, 26, CREAM)
    # rolling pin leaning right
    line(806, 800, 946, 726, 34, WOOD)
    line(806, 800, 946, 726, 34, INK, 0)
    line(786, 812, 820, 792, 16, WOOD_D)
    line(932, 738, 966, 718, 16, WOOD_D)
    blob(876, 764, 26, FLOUR, 200, seed=63)
    # flour footprints + dust puffs + sparkles
    for fx, fy in ((452, 956), (560, 972), (640, 950)):
        ellipse(fx, fy, 26, 12, FLOUR, 170)
    for px, py, pr, sd in ((196, 560, 30, 71), (836, 520, 34, 72),
                           (252, 430, 22, 73), (788, 420, 24, 74)):
        blob(px, py, pr, FLOUR, 150, seed=sd)
    for sx, sy, ss in ((168, 520, 24), (862, 452, 28), (724, 250, 20),
                       (300, 196, 18), (896, 640, 20)):
        sparkle(sx, sy, ss)
    # falling flour specks
    for _ in range(90):
        x = rng.uniform(120, 920); y = rng.uniform(120, 820)
        circle(x, y, rng.uniform(2, 5), FLOUR, rng.randint(90, 200))


def render():
    background()
    robot()
    loaf_and_arms()
    flour_mess()
    # downsample 2x
    out = bytearray(W * H * 3)
    for y in range(H):
        r0 = (2 * y) * CW * 3
        r1 = (2 * y + 1) * CW * 3
        o = y * W * 3
        for x in range(W):
            i0 = r0 + 6 * x; i1 = r1 + 6 * x
            out[o] = (buf[i0] + buf[i0 + 3] + buf[i1] + buf[i1 + 3]) >> 2
            out[o + 1] = (buf[i0 + 1] + buf[i0 + 4] + buf[i1 + 1] + buf[i1 + 4]) >> 2
            out[o + 2] = (buf[i0 + 2] + buf[i0 + 5] + buf[i1 + 2] + buf[i1 + 5]) >> 2
            o += 3
    return bytes(out)


def write_png(path, pixels):
    raw = b"".join(b"\x00" + pixels[y * W * 3:(y + 1) * W * 3] for y in range(H))

    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    png = (b"\x89PNG\r\n\x1a\n"
           + chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 2, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(raw, 9))
           + chunk(b"IEND", b""))
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "wb") as f:
        f.write(png)
    return len(png)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        dest = sys.argv[1]
    elif os.environ.get("MAKEFUN_OUTPUT_DIR"):
        dest = os.path.join(os.environ["MAKEFUN_OUTPUT_DIR"], "entry.png")
    else:
        dest = "/output/entry.png"
    size = write_png(dest, render())
    print(f"wrote {dest}: {W}x{H} PNG, {size} bytes")
