# Needs Pillow: py -3 -m pip install --target <dir> pillow, then set PYTHONPATH=<dir>.
# Usage: py -3 convert_castorice.py <large GIF folder> <small GIF folder> <preview PNG>
import os, sys
from PIL import Image, ImageDraw
from collections import Counter, deque

BIG = sys.argv[1]         # 672x640 GIFs, a 42x40 canvas, her drawn about 23x28
TINY = sys.argv[2]         # 256x256 GIFs, a 16x16 drawing
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "hooks", "characters", "castorice.ts")
PREVIEW = sys.argv[3]
NL = "\n"

def lum(c): return .3 * c[0] + .59 * c[1] + .11 * c[2]
def avg(cs): n = len(cs); return tuple(sum(c[t] for c in cs) // n for t in range(3))

def clear_paper(g):
    n, m = len(g), len(g[0])
    paper = lambda c: c is not None and min(c) >= 240
    seen = [[False] * m for _ in range(n)]
    q = deque((j, i) for j in range(n) for i in range(m)
              if (j in (0, n - 1) or i in (0, m - 1)) and paper(g[j][i]))
    for j, i in q: seen[j][i] = True
    while q:
        j, i = q.popleft(); g[j][i] = None
        for a, b in ((j + 1, i), (j - 1, i), (j, i + 1), (j, i - 1)):
            if 0 <= a < n and 0 <= b < m and not seen[a][b] and paper(g[a][b]):
                seen[a][b] = True; q.append((a, b))
    return g

def sample(frame, cells, step, offset):
    p = frame.convert("RGBA").load(); w, h = frame.size; g = []
    for j in range(cells):
        row = []
        for i in range(cells):
            c = p[min(int(offset + (i + .5) * step), w - 1), min(int(offset + (j + .5) * step), h - 1)]
            row.append(c[:3] if c[3] >= 128 else None)
        g.append(row)
    return clear_paper(g)

# The large drawing: the 42x40 canvas recomposed around her, no pixel resampled.
CANVAS_W, CANVAS_H = 42, 40
TOP, BOTTOM = 16, 36  # the rows kept: her head, without the halo's spikes and her dress
HER = 14              # her leftmost column on the canvas
RIGHT = 38            # columns from here on, cut
# How far the props left of her come down, to stay whole under the cut.
DOWN = {"think": 16, "work.run": 16, "work.plan": 4, "work": 4}
DOWN_ELSE = 3

def pieces(g):
    """The drawing's separate pieces (8-connected), biggest first: her, then the props."""
    n, m = len(g), len(g[0]); seen = set(); out = []
    for j in range(n):
        for i in range(m):
            if g[j][i] is None or (j, i) in seen: continue
            todo, piece = [(j, i)], []; seen.add((j, i))
            while todo:
                y, x = todo.pop(); piece.append((y, x))
                for a in (y - 1, y, y + 1):
                    for b in (x - 1, x, x + 1):
                        if 0 <= a < n and 0 <= b < m and g[a][b] is not None and (a, b) not in seen:
                            seen.add((a, b)); todo.append((a, b))
            out.append(piece)
    return sorted(out, key=len, reverse=True)

def compose(name, g, shift=6):
    """Her head, the props left of her `shift` columns nearer and lower, behind her."""
    w, h = RIGHT - shift, BOTTOM - TOP
    out = [[None] * w for _ in range(h)]
    down = DOWN.get(name, DOWN_ELSE)
    props, hers = [], []
    for piece in pieces(g):
        if len(piece) > 200 and max(x for _, x in piece) >= HER + 10:
            # A bubble whose tail touches her is still a prop.
            hers += [(y, x) for y, x in piece if x >= HER - 2 or y >= 27]
            props += [(y + down - TOP, x, y, x) for y, x in piece if x < HER - 2 and y < 27]
            continue
        left = min(x for _, x in piece) < HER - 2
        moved = [(y + (down if left else 0) - TOP, x if left else x - shift, y, x) for y, x in piece]
        inside = [m for m in moved if 0 <= m[0] < h and 0 <= m[1] < w]
        # A small piece the cut would split goes; a big one (a bubble) only loses what sticks out.
        if len(inside) == len(moved) or len(piece) >= 40: props += inside
    for a, b, y, x in props:
        if 0 <= a < h: out[a][b] = g[y][x]
    for y, x in hers:
        # A bright prop touching her right side would leave a sliver there.
        if x >= RIGHT - 2 and lum(g[y][x]) > 125: continue
        a, b = y - TOP, x - shift
        if 0 <= a < h and 0 <= b < w: out[a][b] = g[y][x]
    return out

def native(frame):
    p = frame.convert("RGBA").resize((CANVAS_W, CANVAS_H), Image.Resampling.NEAREST).load()
    return [[p[x, y][:3] if p[x, y][3] >= 128 else None for x in range(CANVAS_W)] for y in range(CANVAS_H)]

def load(folder, rename, to_grid):
    actions = {}
    for fn in sorted(f for f in os.listdir(folder) if f.lower().endswith(".gif")):
        name = rename(fn[:-4])
        im = Image.open(os.path.join(folder, fn)); frames = []
        for k in range(getattr(im, "n_frames", 1)):
            im.seek(k); frames.append((to_grid(name, im.copy()), im.info.get("duration", 100) or 100))
        actions[name] = frames
    return actions

large = load(BIG, lambda n: n, lambda name, f: compose(name, native(f)))
small = load(TINY, lambda n: n.replace("_256", ""), lambda name, f: sample(f, 16, 16, 0))

LETTERS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"

def palette_for(acts):
    # Each size its own 52 colours, so neither crowds out the other's.
    colours = sorted({c for fr in acts.values() for g, _ in fr for row in g for c in row if c}, key=lum)
    pool = Image.new("RGB", (len(colours), 1)); pool.putdata(colours)
    qp = pool.quantize(colors=52, method=Image.Quantize.MEDIANCUT).convert("RGB")
    snapped = {c: tuple(qp.getpixel((k, 0))) for k, c in enumerate(colours)}
    pal = sorted(set(snapped.values()), key=lum)
    return snapped, pal, {c: LETTERS[t] for t, c in enumerate(pal)}

def distinct_palette_for(acts):
    # Colours as drawn, never averaged: each pick is the one that most lowers what the
    # others lose by snapping to it, so a rare bright (her eyes) beats one more grey-lilac.
    count = Counter(c for fr in acts.values() for g, _ in fr for row in g for c in row if c)
    gap = lambda a, b: sum((x - y) ** 2 for x, y in zip(a, b))
    left = {c: 3 * 255 ** 2 for c in count}; kept = []
    while len(kept) < min(len(LETTERS), len(count)):
        best = max((c for c in count if c not in kept),
                   key=lambda k: sum(count[c] ** .5 * max(0, left[c] - gap(c, k)) for c in count))
        kept.append(best)
        for c in count: left[c] = min(left[c], gap(c, best))
    snapped = {c: min(kept, key=lambda k: gap(c, k)) for c in count}
    print("large: furthest a colour moved %.0f of 441" % (max(left.values()) ** .5))
    pal = sorted(kept, key=lum)
    return snapped, pal, {c: LETTERS[t] for t, c in enumerate(pal)}

SIZES = {"large": (large,) + distinct_palette_for(large), "small": (small,) + palette_for(small)}
for k, v in SIZES.items(): print(k, "colours", len(v[2]))

def fold(seq, snapped, cap=10):
    merged = []
    for g, d in seq:
        g = [[snapped[c] if c else None for c in row] for row in g]
        if merged and merged[-1][0] == g: merged[-1][1] += d
        else: merged.append([g, d])
    if len(merged) > 1 and merged[0][0] == merged[-1][0]: merged[0][1] += merged[-1][1]; merged.pop()
    while len(merged) > cap:
        i = min(range(1, len(merged)), key=lambda t: merged[t][1]); merged[i - 1][1] += merged[i][1]; merged.pop(i)
    return merged

ORDER = ["idle", "think", "wait", "done", "fail", "stop", "work", "work.read", "work.edit", "work.run",
         "work.search", "work.web", "work.agent", "work.talk", "work.plan", "work.ask"]

def actions_ts(size, pad):
    acts, snapped, pal, key = SIZES[size]
    out = []
    for name in ORDER:
        out.append(pad + "'" + name + "': {")
        out.append(pad + "  frames: [")
        for g, d in fold(acts[name], snapped):
            rows = ["".join(key[c] if c else "." for c in row) for row in g]
            out.append(pad + "    px('" + "|".join(rows) + "', " + str(max(1, round(d / 90))) + "),")
        out.append(pad + "  ],")
        out.append(pad + "},")
    return NL.join(out) + NL

def pal_ts(size):
    _, _, pal, key = SIZES[size]
    return NL.join("  '%s': '#%02x%02x%02x'," % ((key[c],) + c) for c in pal) + NL

lines = [
    "// Castorice, from the person's animated pixel art, one GIF per action, at two sizes",
    "// from two sets of it, each with its near-white background (joined to the edge) cleared:",
    "//   large: 32x20 pixels (32 cells x 10 rows), from the large GIF set: that drawing's",
    "//          own pixels, cut to her head, the props moved beside it. Nothing is",
    "//          scaled, so it stays sharp. The main conversation is drawn at this size.",
    "//   small: 16x16 pixels (16 cells x 8 rows), from the small GIF set: that 16x16",
    "//          drawing itself, a pixel per half cell. Subagents are drawn at this size.",
    "// Each size has its own palette (large 62 colours, small 52); frames that came out alike are",
    "// merged, each keeping its GIF duration in 90 ms ticks. Generated from the GIFs:",
    "// change them and generate again rather than editing these rows.",
    "import type { CharacterSpec, FrameSpec } from './types'",
    "",
    "/** The large drawing's colours, darkest first. */",
    "const PALETTE_LARGE = {",
]
src = NL.join(lines) + NL + pal_ts("large") + "} as const" + NL + NL
src += "/** The small drawing's colours, darkest first. */" + NL + "const PALETTE_SMALL = {" + NL + pal_ts("small") + "} as const" + NL + NL
src += "/** One frame: its pixel rows joined by `|`, and how many ticks it stays. */" + NL
src += "const px = (rows: string, ticks: number): FrameSpec => ({ pixels: rows.split('|'), ticks })" + NL + NL
src += "export const castorice: CharacterSpec = {" + NL
src += "  id: 'castorice'," + NL + "  name: 'Castorice'," + NL + "  width: 32," + NL + "  height: 10," + NL
src += "  markWidth: 0," + NL + "  palette: PALETTE_LARGE," + NL + "  actions: {" + NL + actions_ts("large", "    ") + "  }," + NL
src += "  small: {" + NL + "    width: 16," + NL + "    height: 8," + NL + "    markWidth: 0," + NL + "    palette: PALETTE_SMALL," + NL
src += "    actions: {" + NL + actions_ts("small", "      ") + "    }," + NL + "  }," + NL + "}" + NL
open(OUT, "w", encoding="utf-8", newline="\n").write(src)

def art(g, scale, size):
    snapped = SIZES[size][1]
    g = [[snapped[c] if c else None for c in row] for row in g]
    n, m = len(g), len(g[0]); img = Image.new("RGBA", (m * scale, n * scale), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    for y in range(n):
        for x in range(m):
            if g[y][x]: d.rectangle([x * scale, y * scale, x * scale + scale - 1, y * scale + scale - 1], fill=g[y][x] + (255,))
    return img

sheet = Image.new("RGBA", (4 * 340 + 10, 4 * 235 + 10), (24, 24, 28, 255)); d = ImageDraw.Draw(sheet)
for k, a in enumerate(ORDER):
    x, y = 10 + k % 4 * 340, 10 + k // 4 * 235
    sheet.alpha_composite(art(large[a][len(large[a]) // 2][0], 10, "large"), (x, y))
    d.text((x, y + 205), a, fill=(200, 200, 255))
sheet.convert("RGB").save(PREVIEW)
print("written; preview", PREVIEW)
