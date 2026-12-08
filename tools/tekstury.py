"""Przykladowe tekstury plytek, w calosci proceduralne (zadnych zdjec producentow).
Arkusz 1280 px = 1,6 m materialu. Uruchomienie: python tools/tekstury.py  (wymaga numpy, opencv-python, pillow)."""
import os, sys
import cv2
import numpy as np
from PIL import Image

N = 1280
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "plytki")
Y, X = np.mgrid[0:N, 0:N].astype(np.float32)


def szum(fx, fy, okt, ziarno, zanik=0.5):
    r = np.random.default_rng(ziarno)
    out, a, s = np.zeros((N, N), np.float32), 1.0, 0.0
    for o in range(okt):
        gx, gy = int(fx * 2**o) + 4, int(fy * 2**o) + 4
        if max(gx, gy) > N:
            break
        g = r.standard_normal((gy, gx)).astype(np.float32)
        kx, ky = N / (fx * 2**o), N / (fy * 2**o)
        big = cv2.remap(g, X / kx + 1, Y / ky + 1, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
        out += a * big
        s += a * a
        a *= zanik
    return (out / np.sqrt(s)).astype(np.float32)


def obroc(f, stopnie):
    m = cv2.getRotationMatrix2D((N / 2, N / 2), stopnie, 1.45)
    return cv2.warpAffine(f, m, (N, N), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)


def zagnij(f, sila, ziarno, fr=3, okt=5):
    return cv2.remap(f, X + sila * szum(fr, fr, okt, ziarno), Y + sila * szum(fr, fr, okt, ziarno + 1),
                     cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)


def zyly(ziarno, fx, fy, kat, szer, poziom=0.0, warp=26):
    """Zyla = okolice jednej poziomicy szumu; grubosc plynie wzdluz zyly."""
    f = zagnij(obroc(szum(fx, fy, 3, ziarno, .42), kat), warp, ziarno + 50, 4, 6)
    gy, gx = np.gradient(f)
    d = np.abs(f - poziom) / (np.sqrt(gx * gx + gy * gy) + 2e-3)   # odleglosc w px
    w = szer * np.exp(.75 * szum(5, 5, 3, ziarno + 90))
    moc = np.clip(.55 + .6 * szum(3, 3, 3, ziarno + 120), 0, 1)
    return np.exp(-(d / w) ** 1.25) * moc


def kol(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)


def baza(h):
    return np.ones((N, N, 3), np.float32) * kol(h)


def miks(img, h, m):
    m = np.clip(m, 0, 1)[..., None]
    return img * (1 - m) + kol(h) * m


def ziarno_mat(img, s, z=7):
    return img + (np.random.default_rng(z).standard_normal((N, N)).astype(np.float32) * s)[..., None]


def marmur_bialy():
    i = baza("#f1efeb")
    i = miks(i, "#cfccc8", .7 * np.clip(zagnij(obroc(szum(2, 6, 6, 3), 35), 70, 8) * .55, 0, 1))
    i = miks(i, "#dcd9d4", .5 * np.clip(zagnij(szum(5, 5, 6, 6, .6), 40, 7) * .5, 0, 1))
    for z, w, m in ((11, 20, .34), (23, 15, .3), (44, 17, .3), (58, 12, .25)):
        i = miks(i, "#a3a09c", m * zyly(z, 2.6, 6, 35, w))
    for z, w, m in ((11, 2.6, .75), (23, 1.9, .65), (44, 2.2, .65), (58, 1.4, .55), (37, 1.0, .5), (66, .9, .45)):
        i = miks(i, "#8b8782", m * zyly(z, 2.6, 6, 35, w))
    i = miks(i, "#c29a55", .6 * zyly(11, 2.6, 6, 35, 2.2, .03) + .25 * zyly(44, 2.6, 6, 35, 6, .05))
    return ziarno_mat(i, 1.0)


def marmur_czarny():
    i = baza("#151618")
    i = miks(i, "#303136", np.clip(zagnij(szum(4, 4, 7, 5, .6), 60, 9) * .42 + .12, 0, .85))
    for z, w, m in ((61, 1.0, .6), (72, .9, .55), (83, .8, .5), (94, .8, .5), (105, .7, .45)):
        i = miks(i, "#8d867e", m * zyly(z, 5, 9, -30, w, 0, 40))
    postrzep = np.clip(.75 + .5 * szum(60, 60, 4, 33, .7), .1, 1.2)
    for z, w, m in ((41, 7, .4), (52, 6, .34), (119, 6, .3)):
        i = miks(i, "#6b5233", m * postrzep * zyly(z, 2.6, 5, -32, w, 0, 46))
    for z, w, m in ((41, 1.9, .8), (52, 1.5, .7), (119, 1.3, .6)):
        i = miks(i, "#c9a67c", m * postrzep * zyly(z, 2.6, 5, -32, w, 0, 46))
    i = miks(i, "#eadfce", .6 * postrzep * zyly(41, 2.6, 5, -32, .9, .03, 46))
    return ziarno_mat(i, 1.2)


def trawertyn():
    w = zagnij(szum(1.5, 26, 5, 13, .6), 12, 14, 2, 4)
    i = miks(baza("#d9c8ac"), "#bfa685", np.clip(.42 + w * .3, 0, 1) * .8)
    i = miks(i, "#eadfca", np.clip(zagnij(szum(1.2, 12, 4, 17), 14, 18, 2, 4) * .5, 0, .7))
    pory = np.clip((szum(34, 120, 3, 19) - 1.65) * 2.2, 0, 1) * np.clip(.4 + w, 0, 1)
    return ziarno_mat(miks(i, "#8f7757", pory * .75), 2.0)


def beton(j, c, p, z):
    i = miks(baza(j), c, np.clip(.45 + .27 * zagnij(szum(3, 3, 7, z, .62), 40, z + 1), 0, 1))
    i = miks(i, p, np.clip(zagnij(szum(2, 5, 6, z + 5, .6), 50, z + 6) * .22, 0, .5))
    i = miks(i, c, .3 * np.clip(szum(40, 46, 5, z + 7, .75) * .6, 0, 1))
    i = miks(i, p, .25 * np.clip(szum(70, 60, 4, z + 8, .8) * .6, 0, 1))
    i = miks(i, c, np.clip((szum(90, 90, 2, z + 9) - 2.1) * 1.5, 0, 1) * .55)
    return ziarno_mat(i, 2.2)


def drewno(j, c, s, z):
    """Deski 20 cm (160 px): sloje biegna wzdluz osi X, kazda deska z innego miejsca pnia."""
    i = np.zeros((N, N, 3), np.float32)
    r = np.random.default_rng(z)
    for k in range(8):
        a, b = k * 160, (k + 1) * 160
        yy = Y[a:b] - a - 80 + r.uniform(-70, 70)
        fala = szum(1.4, 3, 4, z + k * 7)[a:b] * 24 + szum(.8, 1, 2, z + k * 7 + 1)[a:b] * 34
        pien = np.sqrt((yy + fala) ** 2 + ((X[a:b] - r.uniform(0, N)) * r.uniform(.035, .07)) ** 2)
        sl = .5 + .5 * np.sin(pien * r.uniform(.30, .42) + szum(3, 20, 4, z + k * 7 + 2)[a:b] * 1.1)
        wl = szum(7, 420, 2, z + k * 7 + 3)[a:b]
        t = np.clip(.16 + .32 * sl ** 2.2 + .12 * wl + .12 * szum(2, 9, 4, z + k * 7 + 4)[a:b], 0, 1)
        p = kol(j) * (1 - t[..., None]) + kol(c) * t[..., None]
        pory = np.clip((szum(16, 400, 1, z + k * 7 + 5)[a:b] - 1.25) * 1.2, 0, 1) * (.3 + .5 * sl)
        p = p * (1 - .5 * pory[..., None]) + kol(s) * .5 * pory[..., None]
        for _ in range(r.integers(0, 2)):   # sek
            cx, cy = r.uniform(120, N - 120), r.uniform(40, 120)
            d = np.sqrt(((X[a:b] - cx) / 2.1) ** 2 + (Y[a:b] - a - cy) ** 2)
            m = np.clip(np.exp(-(d / 9) ** 2) + .35 * np.exp(-(d / 22) ** 2) * (.5 + .5 * np.sin(d * .9)), 0, 1)[..., None]
            p = p * (1 - .75 * m) + kol(s) * .75 * m
        i[a:b] = p * r.uniform(.93, 1.05)
    return ziarno_mat(i, 1.6)


def lastryko():
    i = ziarno_mat(miks(baza("#e9e6e0"), "#dcd8d0", np.clip(szum(8, 8, 5, 5) * .3 + .3, 0, 1)), 1.5)
    r = np.random.default_rng(9)
    barwy = ["#8c8781", "#b9b1a6", "#4b4946", "#c8a06a", "#d8cfc2", "#a9826a", "#6f7672", "#f8f6f2"]
    k = 4
    big = cv2.resize(i, (N * k // 2, N * k // 2), interpolation=cv2.INTER_LINEAR)
    sk = k / 2
    zajete = np.zeros((N, N), np.uint8)
    for R in [17] * 160 + [10] * 900 + [5] * 3200 + [2.6] * 6000:
        R = R * r.uniform(.7, 1.3)
        x, y = r.uniform(0, N, 2)
        if zajete[int(y), int(x)]:
            continue
        n = r.integers(5, 9)
        kt = np.sort(r.uniform(0, 2 * np.pi, n))
        rr = R * r.uniform(.6, 1.1, n)
        pts = np.stack([x + rr * np.cos(kt), y + rr * np.sin(kt) * r.uniform(.6, 1)], 1)
        cv2.circle(zajete, (int(x), int(y)), int(R * 1.5), 1, -1)
        cv2.fillPoly(big, [np.round(pts * sk * 16).astype(np.int32)], (kol(barwy[r.integers(len(barwy))]) + r.uniform(-9, 9)).tolist(), cv2.LINE_8, 4)
    return cv2.resize(big, (N, N), interpolation=cv2.INTER_AREA)


def szkliwo(j, c, z, s=.35):
    i = miks(baza(j), c, np.clip(.35 + s * zagnij(szum(9, 9, 5, z), 22, z + 1), 0, 1))
    return ziarno_mat(miks(i, "#ffffff", np.clip(szum(14, 14, 3, z + 3) * .05, 0, .12)), .7)


def zellige():
    """Mozaika: kafelki 2,5 cm (20 px), kazdy w innym odcieniu zieleni, co kilka zloty."""
    r = np.random.default_rng(4)
    pal = [kol(h) for h in ("#1f4a3f", "#2a5c4d", "#173b33", "#35705d", "#234f48", "#12312b")]
    i = np.zeros((N, N, 3), np.float32)
    for a in range(0, N, 20):
        for b in range(0, N, 20):
            zl = r.random() < .07
            c = kol("#c79a45") if zl else pal[r.integers(len(pal))]
            gx, gy = r.uniform(-.14, .14, 2)
            g = 1 + gx * (np.arange(20) - 10) / 10 + (gy * (np.arange(20) - 10) / 10)[:, None]
            i[a:a + 20, b:b + 20] = (c + r.uniform(-7, 7)) * g[..., None]
    return ziarno_mat(i, 1.0)


ARKUSZE = {
    "marmur-bialy": marmur_bialy,
    "marmur-czarny": marmur_czarny,
    "trawertyn": trawertyn,
    "beton-jasny": lambda: beton("#c6c4bf", "#a5a39e", "#d8d6d1", 101),
    "beton-grafit": lambda: beton("#57585a", "#3d3e40", "#6b6c6d", 131),
    "dab": lambda: drewno("#cda878", "#a87f50", "#6d4c2b", 201),
    "orzech": lambda: drewno("#80573a", "#54351f", "#2c1a0e", 301),
    "lastryko": lastryko,
    "szkliwo-biale": lambda: szkliwo("#f4f3ef", "#e4e2dc", 401),
    "szkliwo-zielone": lambda: szkliwo("#1f5144", "#0f3129", 431, .5),
    "kamien-szary": lambda: beton("#8f9291", "#73777a", "#a9abaa", 161),
    "mozaika-zielona": zellige,
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for n in (sys.argv[1:] or ARKUSZE):
        im = Image.fromarray(np.clip(ARKUSZE[n](), 0, 255).astype(np.uint8))
        im.save(os.path.join(OUT, n + ".webp"), quality=80, method=6)
        print(n, os.path.getsize(os.path.join(OUT, n + ".webp")) // 1024, "KB")
