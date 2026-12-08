"""Przykladowe lazienki do trybu pokazowego: z renderu robi zdjecie, maske plaszczyzn (R podloga, G sciany, B akcent),
mape swiatla i macierze perspektywy. Wspolrzedne sa w pikselach oryginalnego renderu 1680x1050.
Uruchomienie: python tools/maski.py <folder z renderami> <folder na podglad masek>"""
import json, os, sys
import cv2
import numpy as np
from scipy.optimize import least_squares

SRC, DBG = sys.argv[1], sys.argv[2]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "przyklady")
W, H = 1680, 1050


# ---------- kamera: pokoj z narozem w (0,0), sciana "x0" to X=0, sciana "z0" to Z=0, podloga Y=0, jednostka metr ----------
def promien(p, u, v):
    f, pitch, yaw, roll = p[:4]
    d = np.array([(u - W / 2) / f, -(v - H / 2) / f, -1.0])
    cr, sr = np.cos(roll), np.sin(roll); d = np.array([cr * d[0] - sr * d[1], sr * d[0] + cr * d[1], d[2]])
    cp, sp = np.cos(pitch), np.sin(pitch); d = np.array([d[0], cp * d[1] - sp * d[2], sp * d[1] + cp * d[2]])
    cy, sy = np.cos(yaw), np.sin(yaw); return np.array([cy * d[0] + sy * d[2], d[1], -sy * d[0] + cy * d[2]])


def trafienie(p, u, v, pl):
    d, c = promien(p, u, v), p[4:7]
    i = {"x0": 0, "y0": 1, "z0": 2}[pl]
    return c + d * (-c[i] / d[i])


def kamera(obs, start):
    def reszta(p):
        r = []
        for pl, u, v, y in obs:
            if pl == "naroze":
                r += [trafienie(p, u, v, "x0")[2]]
            else:
                r += [trafienie(p, u, v, pl)[1] - y]
        return r
    s = least_squares(reszta, start, loss="soft_l1", f_scale=.02, max_nfev=4000)
    print("  f=%.0f pitch=%.1f yaw=%.1f roll=%.1f poz=%s blad=%.3f m" % (s.x[0], *np.degrees(s.x[1:4]), np.round(s.x[4:7], 2), np.abs(s.fun).max()))
    return s.x


def homografia(p, pl, pkt):
    """obraz -> metry na plaszczyznie; os v w dol od sufitu (2,6 m) dla scian."""
    a, b = [], []
    for u, v in pkt:
        t = trafienie(p, u, v, pl); a.append((u, v))
        b.append({"x0": (t[2], 2.6 - t[1]), "z0": (t[0], 2.6 - t[1]), "y0": (t[0], t[2])}[pl])
    return cv2.getPerspectiveTransform(np.float32(a), np.float32(b))


def h4(a, b):
    return cv2.getPerspectiveTransform(np.float32(a), np.float32(b))


# ---------- maski ----------
def pole(*wiel):
    m = np.zeros((H * 4, W * 4), np.uint8)
    for w in wiel:
        cv2.fillPoly(m, [np.int32(np.array(w) * 4)], 255)
    return cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


def prost(x0, y0, x1, y1): return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
def kolo(x, y, r, ry=None): return [(x + r * np.cos(t), y + (ry or r) * np.sin(t)) for t in np.linspace(0, 6.283, 40)]


def miekko(b, rozszerz=1, s=.8):
    b = b.astype(np.uint8)
    if rozszerz: b = cv2.dilate(b, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * rozszerz + 1,) * 2))
    return cv2.GaussianBlur(b.astype(np.float32), (0, 0), s)


def krawedz(rdzen, L, przedmiot, zasieg=3):
    """Krycie przedmiotu na jasnej scianie: w srodku 1, na brzegu wedlug jasnosci piksela (bez jasnej obwodki po starej plytce)."""
    el = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1,) * 2)
    r = cv2.morphologyEx(rdzen.astype(np.uint8), cv2.MORPH_CLOSE, el(2)); strefa = cv2.dilate(r, el(zasieg)) > 0; gleboko = cv2.erode(r, el(2)) > 0
    tlo = (~strefa).astype(np.float32) * (L > 135); sc = cv2.GaussianBlur(L * tlo, (0, 0), 14) / (cv2.GaussianBlur(tlo, (0, 0), 14) + 1e-3)
    sc = np.where(sc > 120, sc, 190)
    k = np.clip((sc * .94 - L) / (sc * .94 - przedmiot), 0, 1)
    return np.where(gleboko, 1, np.where(strefa, k, 0)).astype(np.float32)


def bez_drobin(b, ile):
    n, lab, st, _ = cv2.connectedComponentsWithStats(b.astype(np.uint8)); ok = st[:, 4] >= ile; ok[0] = False
    return ok[lab]


def wczytaj(n):
    i = cv2.imread(os.path.join(SRC, n)).astype(np.float32); b, g, r = cv2.split(i)
    return i, .299 * r + .587 * g + .114 * b, r, g, b


def swiatlo(L, m, promien_, sk):
    """Jasnosc samego swiatla: bez rysunku starej plytki, ale z cieniem i plama slonca."""
    t = m > .6
    k = cv2.GaussianBlur(t.astype(np.float32), (0, 0), promien_) + 1e-4
    g = cv2.GaussianBlur(np.where(t, L, 0), (0, 0), promien_) / k
    f = np.where(t, L, g).astype(np.float32)
    for _ in range(3): f = cv2.bilateralFilter(f, 0, sk, promien_)
    return f / np.percentile(f[t], 70)


def zapisz(nazwa, img, L, maski, hom, kadr, swia):
    x0, y0, x1, y1 = kadr; sw = np.ones((H, W), np.float32)
    for k in ("podloga", "sciany", "akcent"):
        s = swiatlo(L, maski[k], *swia[k][:2]); s = 1 + (s - 1) * swia[k][2]
        sw = np.where(maski[k] > .02, s, sw)
    K = 1280 / (x1 - x0); size = (1280, int(round((y1 - y0) * K)))
    r = lambda a: cv2.resize(a[y0:y1, x0:x1], size, interpolation=cv2.INTER_AREA)
    mk = r(np.dstack([maski["akcent"], maski["sciany"], maski["podloga"]]))
    cv2.imwrite(f"{OUT}/{nazwa}.webp", r(img), [cv2.IMWRITE_WEBP_QUALITY, 80])
    cv2.imwrite(f"{OUT}/{nazwa}-maska.webp", (np.round(np.clip(mk, 0, 1) * 15) * 17).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 101])
    cv2.imwrite(f"{OUT}/{nazwa}-swiatlo.webp", np.clip(r(sw) * 128, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 70])
    T = np.array([[1 / K, 0, x0], [0, 1 / K, y0], [0, 0, 1]])
    d = img * .55; d[..., 0] += 150 * maski["akcent"]; d[..., 1] += 110 * maski["sciany"]; d[..., 2] += 150 * maski["podloga"]
    cv2.imwrite(f"{DBG}/{nazwa}-maska.png", np.clip(d[y0:y1, x0:x1], 0, 255).astype(np.uint8))
    print(nazwa, size, [os.path.getsize(f"{OUT}/{nazwa}{k}.webp") // 1024 for k in ("", "-maska", "-swiatlo")], "KB")
    ref = {k: [round(float(np.percentile(img[..., c][maski[k] > .98], 70))) for c in (2, 1, 0)] for k in maski}   # kolor starej plytki (RGB)
    return {"id": nazwa, "w": size[0], "h": size[1], "ref": ref, "hom": {k: [round(float(v), 9) for v in (h @ T).flatten()] for k, h in hom.items()}}


def wanna():
    img, L, r, g, b = wczytaj("aa51404c7e293c089c30fa952.jpg"); Lb = cv2.GaussianBlur(L, (0, 0), 1)
    obs = [("naroze", 870, 60, 0), ("naroze", 870, 300, 0)]
    obs += [("x0", u, v, 1.8 + .0) for u, v in ((400, 16), (600, 78), (740, 127), (868, 172))]
    obs += [("x0", u, v, 1.2) for u, v in ((155, 292), (600, 327), (800, 341), (868, 347))]
    obs += [("z0", u, v, 1.8) for u, v in ((872, 172), (960, 159), (1560, 62), (1678, 40))]
    obs += [("z0", u, v, 1.2) for u, v in ((872, 347), (1100, 338), (1500, 322), (1675, 316))]
    obs += [("x0", 835, 684, 0), ("x0", 768, 710, 0), ("z0", 1470, 817, 0), ("z0", 1620, 850, 0)]
    p = kamera(obs, [931, -.14, -.7, 0, 1.3, 1.0, 3.0])
    okno = [(958, 10), (1000, 0), (1535, 0), (1508, 263), (975, 299), (958, 299)]
    wanna_ = [(818, 541), (846, 534), (880, 526), (905, 522), (960, 525), (1100, 541), (1200, 549), (1300, 561), (1400, 571), (1525, 579), (1530, 615), (1500, 700), (1462, 815),
              (1437, 885), (1300, 915), (1153, 876), (1000, 834), (880, 795), (850, 775), (840, 730), (832, 650), (820, 570)]
    waza = [(664, 640), (750, 645), (776, 680), (772, 712), (755, 765), (742, 798), (700, 801), (664, 786)]
    sc = pole([(150, 0), (870, 0), (870, 433), (846, 433), (846, 700), (835, 684), (765, 711), (664, 750), (664, 529), (550, 516), (350, 536), (150, 556)])
    ak = pole([(870, 0), (1680, 0), (1680, 870), (1625, 851), (1440, 811), (846, 700), (846, 433), (870, 433)])
    po = pole([(664, 829), (664, 752), (765, 711), (835, 684), (900, 690), (1200, 880), (1137, 910), (1140, 945), (1165, 1000), (1182, 1050), (240, 1050), (628, 849)],
              [(1437, 806), (1625, 851), (1622, 937), (1590, 932), (1437, 888)])
    rzeczy = pole(okno, wanna_, waza, prost(1024, 364, 1058, 439), prost(1056, 371, 1089, 439), prost(1092, 381, 1120, 439), prost(1300, 368, 1342, 400), prost(1356, 356, 1401, 400),
                  [(1311, 398), (1331, 398), (1325, 425), (1333, 444), (1308, 444), (1316, 425)], [(1368, 398), (1390, 398), (1382, 425), (1391, 447), (1365, 447), (1374, 425)],
                  [(1083, 418), (1095, 418), (1094, 470), (1087, 549), (1080, 549), (1082, 480)], kolo(1092, 491, 13), kolo(1126, 493, 13), [(1116, 490), (1128, 490), (1124, 548), (1116, 548)],
                  kolo(1162, 494, 13), [(1135, 488), (1165, 480), (1165, 502), (1142, 505), (1141, 531), (1129, 531), (1131, 500)], kolo(1197, 496, 14), kolo(1236, 499, 15), prost(1228, 500, 1236, 527))
    rzeczy = np.maximum(rzeczy, pole(
        kolo(202, 520, 37, 40), [(191, 453), (205, 453), (218, 458), (217, 463), (204, 461), (204, 475), (210, 476), (210, 492), (186, 492), (186, 476), (191, 475)],
        [(257, 486), (304, 485), (311, 548), (259, 550)], [(128, 560), (345, 532), (350, 541), (320, 556), (200, 575)],
        [(502, 459), (521, 459), (521, 503), (513, 508), (514, 529), (524, 532), (502, 532), (511, 529), (511, 508), (502, 503)], kolo(510, 449, 3, 8), prost(520, 440, 528, 492),
        [(527, 414), (551, 414), (551, 488), (541, 494), (542, 526), (557, 530), (525, 530), (537, 526), (537, 494), (527, 490)], kolo(538, 406, 3.5, 9),
        [(1137, 910), (1146, 886), (1165, 865), (1190, 845), (1215, 837), (1260, 840), (1437, 885), (1590, 932), (1622, 940), (1622, 1050), (1182, 1050), (1165, 1000), (1140, 945)],
        [(1572, 868), (1585, 862), (1605, 864), (1616, 876), (1614, 1000), (1570, 1000)]))
    ciemne = bez_drobin((Lb < 112) & (pole(prost(590, 240, 846, 760)) > 0), 30)
    ziel = (g > r + 14) & (g > b + 14) & (pole(prost(846, 345, 985, 525), prost(1500, 345, 1680, 525)) > 0)
    don1 = (Lb > 108) & (pole(prost(880, 370, 945, 440)) > 0); don2 = (Lb > 92) & (pole(prost(1530, 350, 1680, 525)) > 0)
    rosl = np.maximum(krawedz(ciemne, L, 62), miekko(bez_drobin(cv2.morphologyEx((ziel | don1 | don2).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5))) > 0, 40), 1))
    miedz = miekko(bez_drobin((r - b > 34) & (pole(prost(1440, 840, 1625, 960)) > 0), 60), 3)
    wol = 1 - np.clip(np.maximum.reduce([rzeczy, rosl, miedz]), 0, 1)
    m = {"sciany": sc * wol, "akcent": ak * wol * (1 - po), "podloga": po * wol}
    hom = {"sciany": homografia(p, "x0", [(200, 20), (860, 20), (860, 500), (200, 500)]), "akcent": homografia(p, "z0", [(880, 20), (1600, 20), (1600, 800), (880, 500)]),
           "podloga": homografia(p, "y0", [(700, 800), (900, 800), (1100, 1040), (400, 1040)])}
    return zapisz("wanna", img, L, m, hom, (155, 0, 1620, 1050), {"sciany": (9, 38, 1), "akcent": (40, 60, .75), "podloga": (5, 22, 1)})


def umywalka():
    img, L, r, g, b = wczytaj("b985fc98babdffe667674638e.jpg"); Lb = cv2.GaussianBlur(L, (0, 0), 1)
    obs = [("naroze", 550, 110, 0), ("naroze", 549, 300, 0)]
    obs += [("x0", u, v, y) for u, v, y in ((0, 87, 2.4), (270, 138, 2.4), (545, 189, 2.4), (0, 298, 1.8), (110, 303, 1.8), (0, 500, 1.2), (0, 701, .6), (110, 690, .6), (0, 900, 0), (170, 857, 0), (440, 781, 0))]
    obs += [("z0", u, v, y) for u, v, y in ((552, 189, 2.4), (775, 102, 2.4), (1000, 15, 2.4), (777, 300, 1.8), (1140, 245, 1.8), (1680, 165, 1.8), (822, 502, 1.2), (1133, 530, 1.2), (1680, 570, 1.2), (1275, 842, .6), (1680, 965, .6))]
    p = kamera(obs, [931, -.1, -.5, 0, 2.4, 1.3, 1.5])
    szafka = [(455, 603), (520, 587), (578, 590), (1010, 690), (1010, 720), (1060, 1000), (900, 1050), (890, 1040), (458, 765)]
    sc = pole([(550, 100), (775, 0), (1680, 0), (1680, 1050), (900, 1050), (1005, 690), (550, 588)])
    ak = pole([(0, 0), (170, 0), (550, 100), (550, 588), (500, 591), (455, 603), (460, 775), (170, 857), (0, 900)])
    po = pole([(0, 900), (170, 857), (229, 842), (229, 817), (425, 770), (443, 781), (462, 776), (900, 1041), (906, 1050), (0, 1050)])
    rzeczy = pole(szafka, [(180, 216), (437, 250), (462, 779), (443, 782), (425, 771), (228, 819), (205, 560)], [(638, 400), (638, 440), (645, 480), (660, 520), (675, 541), (700, 552), (700, 400)], kolo(661, 600, 83, 19), kolo(731, 422, 92, 146), kolo(738, 428, 92, 143),
                  [(174, 176), (182, 176), (243, 978), (230, 985), (178, 300)], [(0, 985), (170, 932), (205, 938), (228, 965), (228, 1000), (205, 1050), (0, 1050)],
                  [(565, 234), (795, 158), (806, 165), (803, 180), (572, 246)], prost(636, 0, 672, 8), [(670, 548), (720, 533), (768, 548), (766, 560), (728, 558), (728, 592), (710, 592), (710, 558), (674, 570)],
                  kolo(792, 638, 17, 22), [(793, 596), (806, 600), (806, 605), (798, 603), (798, 612), (803, 613), (803, 622), (787, 622), (787, 613), (792, 612)], [(810, 624), (836, 623), (837, 665), (811, 666)], [(765, 648), (790, 642), (853, 662), (845, 674), (800, 668)],
                  [(905, 611), (927, 611), (926, 682), (916, 688), (917, 716), (914, 716), (914, 688), (906, 682)], kolo(915, 604, 3, 8), [(931, 628), (948, 628), (948, 680), (940, 685), (940, 712), (938, 712), (938, 685), (931, 680)], kolo(940, 622, 2.5, 7), [(505, 500), (570, 500), (571, 545), (556, 609), (524, 609), (504, 545)],
                  kolo(6, 164, 31, 12), [(900, 1050), (1000, 985), (1060, 945), (1110, 920), (1165, 911), (1250, 917), (1330, 931), (1420, 956), (1510, 988), (1600, 1023), (1680, 1050)],
                  [(115, 156), (135, 156), (136, 178), (118, 180), (92, 210), (140, 211), (140, 232), (84, 232), (78, 222)], prost(648, 0, 652, 200), prost(678, 0, 681, 190))
    trawa = bez_drobin(((r - b > 34) | (Lb < 104)) & (pole(prost(400, 262, 650, 530)) > 0), 12)
    ciemne = bez_drobin((Lb < 118) & (pole(prost(925, 445, 1300, 1000)) > 0), 25)
    miedz = bez_drobin(((r - b > 34) | (Lb < 110)) & (pole(prost(78, 150, 215, 860)) > 0), 20)
    wol = 1 - np.clip(np.maximum.reduce([rzeczy, krawedz(trawa, L, 120, 2), krawedz(ciemne, L, 62), krawedz(miedz, L, 105, 2)]), 0, 1)
    m = {"sciany": sc * wol, "akcent": ak * wol * (1 - po), "podloga": po * wol}
    hom = {"sciany": homografia(p, "z0", [(600, 120), (1600, 20), (1600, 950), (600, 560)]), "akcent": homografia(p, "x0", [(10, 20), (540, 120), (540, 560), (10, 850)]),
           "podloga": homografia(p, "y0", [(100, 900), (440, 800), (800, 1040), (250, 1040)])}
    return zapisz("umywalka", img, L, m, hom, (0, 0, 1680, 1050), {"sciany": (8, 32, 1), "akcent": (12, 32, 1), "podloga": (5, 22, 1)})


def wc():
    img, L, r, g, b = wczytaj("3f30dad21f651fd384f432fa1.jpg"); Lb = cv2.GaussianBlur(L, (0, 0), 1)
    sc = pole([(325, 24), (668, 18), (668, 958), (325, 958)], [(1195, 14), (1607, 4), (1617, 976), (1199, 968)])
    ak = pole([(670, 0), (1193, 0), (1198, 991), (668, 984)])
    po = pole([(480, 958), (668, 958), (668, 984), (1198, 991), (1199, 968), (1617, 976), (1625, 1030), (480, 1012)])
    rzeczy = pole([(325, 769), (470, 769), (505, 778), (519, 797), (516, 830), (494, 1000), (480, 1050), (325, 1050)], [(1422, 146), (1441, 146), (1448, 1024), (1430, 1024)],
                  prost(1010, 599, 1093, 662), prost(814, 789, 828, 845), [(757, 833), (887, 832), (892, 880), (892, 900), (870, 1014), (760, 1014), (734, 900)],
                  [(988, 842), (1128, 843), (1137, 862), (1173, 910), (1173, 925), (1140, 1018), (1020, 1018), (996, 930), (986, 850)],
                  prost(627, 824, 699, 1050), kolo(662, 804, 6, 22), prost(575, 928, 643, 1050), kolo(608, 909, 6, 21), prost(678, 978, 732, 1050), kolo(704, 957, 6, 20),
                  [(1479, 192), (1500, 172), (1560, 160), (1621, 156), (1621, 172), (1590, 190), (1530, 201), (1490, 200)], [(1195, 738), (1220, 747), (1220, 757), (1203, 752), (1204, 915), (1238, 930), (1238, 1022), (1168, 1004), (1187, 1000), (1187, 915), (1196, 900)],
                  prost(1206, 873, 1214, 930), prost(325, 1010, 1680, 1050), [(1300, 975), (1630, 980), (1636, 996), (1308, 990)])
    ciemne = bez_drobin((Lb < 112) & (pole(prost(325, 380, 560, 960)) > 0), 30)
    miedz = bez_drobin((r - b > 32) & (pole(prost(1240, 120, 1620, 975)) > 0), 25)
    wol = 1 - np.clip(np.maximum.reduce([rzeczy, krawedz(ciemne, L, 62), krawedz(miedz, L, 115)]), 0, 1)
    m = {"sciany": sc * wol, "akcent": ak * wol * (1 - po), "podloga": po * wol}
    F, hz, hk = 931.0, 544.0, 1.21
    zi = lambda u, v: ((u - 840) * hk / (v - hz) + 3, F * hk / (v - hz))
    q = [(500, 960), (1600, 960), (1600, 1040), (500, 1040)]
    hom = {"sciany": h4([(325, 141), (1400, 130), (1400, 757), (325, 749)], [(0, .2), (3.12, .2), (3.12, 2.0), (0, 2.0)]),
           "akcent": h4([(669, 110), (1194, 107), (1196, 767), (668, 766)], [(0, .2), (1.44, .2), (1.44, 2.0), (0, 2.0)]), "podloga": h4(q, [zi(*k) for k in q])}
    return zapisz("wc", img, L, m, hom, (325, 0, 1605, 1050), {"sciany": (9, 34, 1), "akcent": (40, 60, .75), "podloga": (5, 24, 1)})


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    d = [wanna(), umywalka(), wc()]
    json.dump(d, open(f"{OUT}/przyklady.json", "w"), separators=(",", ":"))
