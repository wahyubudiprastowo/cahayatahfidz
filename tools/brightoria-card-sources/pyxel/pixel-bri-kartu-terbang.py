# -*- coding: utf-8 -*-
"""
Brightoria — PIXEL BRI: KARTU TERBANG v3 (Pyxel 3, retro 2D)
Bri menangkap kartu bacaan yang terbang sesuai target.

Baru di v3:
• 3 JENJANG (1 Merangkak / 2 Terbang / 3 Meteor) + bintang + rekor
• Combo ×2..×3, kartu EMAS bonus, partikel, screen shake,
  teks skor melayang, awan bergerak, banner jenjang
• Durasi per jenjang (menang = bintang, bukan hanya survive)

Jalankan:  pyxel run pixel-bri-kartu-terbang.py
Kontrol:   panah ATAS/BAWAH atau W/S pindah baris
           Pilih jenjang: tekan 1 / 2 / 3
           R ulang · T kembali ke judul
DSH Game Studio
"""
import os
import random

import pyxel

TEST_FRAMES = int(os.environ.get("PYXEL_TEST_FRAMES", "0"))
TEST_SHOT = os.environ.get("PYXEL_TEST_SHOT", "/tmp/pyxel_bri_shot.png")
TEST_LEVEL = int(os.environ.get("PYXEL_TEST_LEVEL", "0"))  # >0: langsung mulai jenjang N

# warna palet pyxel 0-15
SKY = 1        # navy
GROUND = 4     # brown
CARD_BG = 7    # white
BRI = 10       # yellow emas
SCARF = 8      # red maroon-ish
EYE = 0
GOLD = 14      # emas terang

ROWS = [36, 62, 88]          # 3 baris terbang
CARD_W, CARD_H = 16, 13
BRI_X = 14
FPS = 30

# kartu bacaan: (label, warna) — label ASCII dari bacaan huruf+harakat
CARDS = [
    ("BA", 8), ("BI", 6), ("BU", 13),     # fathah / kasrah / dhammah (b)
    ("TA", 8), ("TI", 6), ("TU", 13),     # t
    ("JA", 8), ("JI", 6), ("JU", 13),     # j
    ("MA", 8), ("MI", 6), ("MU", 13),     # m
    ("NA", 8), ("NI", 6), ("NU", 13),     # n
    ("LA", 8), ("LI", 6), ("LU", 13),     # l
]

JENJANG = [
    {"n": 1, "nama": "MERANGKAK", "speed": 0.85, "spawn": 50, "dur": 45,
     "s3": 120, "s2": 70, "miss_penalti": False, "gold": 0.0,
     "warna": 6, "desc": "Lambat, santai"},
    {"n": 2, "nama": "TERBANG", "speed": 1.35, "spawn": 34, "dur": 60,
     "s3": 240, "s2": 150, "miss_penalti": True, "gold": 0.08,
     "warna": 8, "desc": "Cepat + kartu emas"},
    {"n": 3, "nama": "METEOR", "speed": 1.9, "spawn": 24, "dur": 75,
     "s3": 420, "s2": 260, "miss_penalti": True, "gold": 0.12,
     "warna": 13, "desc": "Sangat cepat!"},
]


class Bri:
    def __init__(self):
        self.row = 1
        self.blink = 0
        self.mood = 0  # 0 netral, 1 senang, -1 sedih
        self.mood_t = 0

    def move(self, d):
        self.row = max(0, min(2, self.row + d))
        self.mood = 0

    def feel(self, m):
        self.mood = m
        self.mood_t = 12

    def draw(self):
        y = ROWS[self.row]
        if self.mood_t > 0:
            self.mood_t -= 1
            if self.mood_t == 0:
                self.mood = 0
        # bob terbang halus
        bob = (pyxel.frame_count // 8) % 2
        y += bob
        # sayap kecil mengepak
        flap = (pyxel.frame_count // 4) % 2
        wing_col = 12
        if flap:
            pyxel.rect(BRI_X - 5, y - 7, 5, 3, wing_col)
            pyxel.rect(BRI_X + 10, y - 7, 5, 3, wing_col)
        else:
            pyxel.rect(BRI_X - 5, y - 5, 5, 3, wing_col)
            pyxel.rect(BRI_X + 10, y - 5, 5, 3, wing_col)
        # telinga
        pyxel.rect(BRI_X - 1, y - 8, 2, 3, BRI)
        pyxel.rect(BRI_X + 9, y - 8, 2, 3, BRI)
        pyxel.pset(BRI_X, y - 8, EYE)
        pyxel.pset(BRI_X + 10, y - 8, EYE)
        # badan + highlight
        pyxel.rect(BRI_X, y - 6, 10, 10, BRI)
        pyxel.rect(BRI_X + 1, y - 5, 3, 1, 12)
        # syal maroon bergerak di angin
        tail = (pyxel.frame_count // 6) % 3
        pyxel.rect(BRI_X, y - 6, 10, 3, SCARF)
        pyxel.rect(BRI_X + 10, y - 4 + tail, 3, 2, SCARF)
        # perut krem
        pyxel.rect(BRI_X + 3, y + 1, 4, 3, 7)
        # mata
        if self.blink <= 0:
            pyxel.rect(BRI_X + 2, y - 1, 2, 2, EYE)
            pyxel.rect(BRI_X + 6, y - 1, 2, 2, EYE)
            pyxel.pset(BRI_X + 2, y - 1, 7)
            pyxel.pset(BRI_X + 6, y - 1, 7)
        else:
            self.blink -= 1
        # mulut sesuai mood
        if self.mood > 0:      # senang: senyum lebar
            pyxel.rect(BRI_X + 2, y + 2, 6, 1, EYE)
            pyxel.pset(BRI_X + 3, y + 3, EYE)
            pyxel.pset(BRI_X + 6, y + 3, EYE)
        elif self.mood < 0:    # sedih: mulut terbalik
            pyxel.rect(BRI_X + 3, y + 2, 4, 1, EYE)
            pyxel.pset(BRI_X + 2, y + 1, EYE)
            pyxel.pset(BRI_X + 7, y + 1, EYE)
        else:
            pyxel.rect(BRI_X + 3, y + 2, 4, 1, EYE)


class Game:
    def __init__(self):
        pyxel.init(160, 120, title="Brightoria - Pixel Bri: Kartu Terbang", fps=FPS)
        self.scene = "title"   # title / play / result
        self.level = 0
        self.stars_bg = [(random.randint(0, 159), random.randint(4, 96),
                          random.choice([7, 6, 12])) for _ in range(40)]
        self.clouds = [[random.randint(-40, 159), random.randint(10, 92),
                        random.choice([0.12, 0.18, 0.25])] for _ in range(4)]
        self.bri = Bri()
        self.best = {1: 0, 2: 0, 3: 0}
        self.star_best = {1: 0, 2: 0, 3: 0}
        try:
            for n in (1, 2, 3):
                self.best[n] = int(self._load("pbri-best-%d" % n))
                self.star_best[n] = int(self._load("pbri-star-%d" % n))
        except Exception:
            pass
        self.particles = []
        self.floaties = []
        self.shake = 0
        self.flash = 0
        self.banner_t = 0
        self.confetti = []
        pyxel.run(self.update, self.draw)

    # ---------- penyimpanan sederhana (memori; offline) ----------
    def _load(self, key):
        import json
        try:
            with open("pbri_save.json", "r") as f:
                return json.load(f).get(key, 0)
        except Exception:
            return 0

    def _save(self, key, val):
        import json
        try:
            data = {}
            try:
                with open("pbri_save.json", "r") as f:
                    data = json.load(f)
            except Exception:
                data = {}
            data[key] = val
            with open("pbri_save.json", "w") as f:
                json.dump(data, f)
        except Exception:
            pass

    # ---------- mulai jenjang ----------
    def start_level(self, n):
        self.level = n - 1
        self.J = JENJANG[self.level]
        self.scene = "play"
        self.score = 0
        self.combo = 0
        self.max_combo = 0
        self.lives = 5  # v6: nyawa diperbanyak
        self.speed = self.J["speed"]
        self.spawn_in = 30
        self.frames_left = self.J["dur"] * FPS
        self.target = random.choice(CARDS)
        self.cards = []
        self.particles = []
        self.floaties = []
        self.confetti = []
        self.shake = 0
        self.flash = 0
        self.banner_t = 50
        self.result_stars = 0
        self.over = False
        self.win = False

    def burst(self, x, y, col, n=10):
        for _ in range(n):
            self.particles.append({
                "x": x, "y": y,
                "vx": random.uniform(-1.4, 1.4),
                "vy": random.uniform(-1.6, 0.4),
                "life": random.randint(14, 26), "col": col})

    def floaty(self, x, y, txt, col):
        self.floaties.append({"x": x, "y": y, "txt": txt, "col": col, "life": 34})

    # ---------- logika ----------
    def update(self):
        if TEST_FRAMES and pyxel.frame_count >= TEST_FRAMES:
            pyxel.screenshot(TEST_SHOT)
            pyxel.quit()
            return

        if self.shake > 0:
            self.shake -= 1
        if self.flash > 0:
            self.flash -= 1
        if self.banner_t > 0:
            self.banner_t -= 1

        # awan selalu bergerak
        for c in self.clouds:
            c[0] -= c[2]
            if c[0] < -30:
                c[0] = 170
                c[1] = random.randint(10, 92)

        if self.scene == "title":
            if TEST_LEVEL and pyxel.frame_count >= 5:
                self.start_level(TEST_LEVEL)
                return
            if pyxel.btnp(pyxel.KEY_1):
                self.start_level(1)
            elif pyxel.btnp(pyxel.KEY_2):
                self.start_level(2)
            elif pyxel.btnp(pyxel.KEY_3):
                self.start_level(3)
            return

        if self.scene == "result":
            if pyxel.btnp(pyxel.KEY_R):
                self.start_level(self.level + 1)
            elif pyxel.btnp(pyxel.KEY_T):
                self.scene = "title"
            return

        # ==== scene play ====
        if pyxel.btnp(pyxel.KEY_R):
            self.start_level(self.level + 1)
            return
        if pyxel.btnp(pyxel.KEY_T):
            self.scene = "title"
            return

        if pyxel.btnp(pyxel.KEY_UP) or pyxel.btnp(pyxel.KEY_W):
            self.bri.move(-1)
        if pyxel.btnp(pyxel.KEY_DOWN) or pyxel.btnp(pyxel.KEY_S):
            self.bri.move(1)

        # waktu
        self.frames_left -= 1
        if self.frames_left <= 0:
            self.win = True
            self.over = True
            self._finish()
            return

        # spawn kartu
        self.spawn_in -= 1
        if self.spawn_in <= 0:
            self.spawn_in = max(14, self.J["spawn"] - self.score // 20)
            r = random.random()
            if r < self.J["gold"]:
                self.cards.append({"x": 165.0, "row": random.randint(0, 2),
                                   "label": "G!", "gold": True})
            else:
                label = self.target[0] if random.random() < 0.42 else random.choice(CARDS)[0]
                self.cards.append({"x": 165.0, "row": random.randint(0, 2),
                                   "label": label, "gold": False})
        # gerak kartu
        for c in self.cards:
            c["x"] -= self.speed
        self.cards = [c for c in self.cards if c["x"] > -CARD_W - 2]

        # partikel & floaty
        for p in self.particles:
            p["x"] += p["vx"]
            p["y"] += p["vy"]
            p["vy"] += 0.06
            p["life"] -= 1
        self.particles = [p for p in self.particles if p["life"] > 0]
        for f in self.floaties:
            f["y"] -= 0.5
            f["life"] -= 1
        self.floaties = [f for f in self.floaties if f["life"] > 0]
        for c in self.confetti:
            c["y"] += c["vy"]
            c["x"] += c["vx"]
        self.confetti = [c for c in self.confetti if c["y"] < 126]

        # deteksi tangkap
        bri_y = ROWS[self.bri.row]
        for c in list(self.cards):
            if abs(c["x"] - (BRI_X + 10)) < 9 and abs(ROWS[c["row"]] - bri_y) < 6:
                self.cards.remove(c)
                if c.get("gold"):
                    self.combo += 1
                    self.max_combo = max(self.max_combo, self.combo)
                    pts = 30 * (1 + self.combo // 5)
                    self.score += pts
                    self.burst(c["x"] + 8, ROWS[c["row"]], GOLD, 14)
                    self.floaty(c["x"], ROWS[c["row"]] - 10, "+" + str(pts), GOLD)
                    self.bri.feel(1)
                elif c["label"] == self.target[0]:
                    self.combo += 1
                    self.max_combo = max(self.max_combo, self.combo)
                    mult = 1 + self.combo // 5
                    pts = 10 * mult
                    self.score += pts
                    self.speed = min(self.J["speed"] + 1.1, self.speed + 0.035)
                    self.target = random.choice(CARDS)
                    self.bri.blink = 2
                    self.bri.feel(1)
                    self.burst(c["x"] + 8, ROWS[c["row"]], 11, 12)
                    self.floaty(c["x"], ROWS[c["row"]] - 10,
                                "+" + str(pts) + (" x%d" % mult if mult > 1 else ""), 11)
                else:
                    self.combo = 0
                    self.lives -= 1
                    self.flash = 6
                    self.shake = 10
                    self.bri.blink = 10
                    self.bri.feel(-1)
                    self.burst(c["x"] + 8, ROWS[c["row"]], SCARF, 10)
                    self.floaty(c["x"], ROWS[c["row"]] - 10, "SALAH!", SCARF)
                    if self.lives <= 0:
                        self.win = False
                        self.over = True
                        self._finish()
                        return

        # kartu target terlewat
        for c in list(self.cards):
            if c["x"] <= -CARD_W - 1 and not c.get("gold") and c["label"] == self.target[0]:
                self.cards.remove(c)
                if self.J["miss_penalti"]:
                    self.combo = 0
                    self.lives -= 1
                    self.shake = 8
                    self.bri.feel(-1)
                    self.floaty(4, ROWS[2] - 14, "TERLEWAT!", SCARF)
                    if self.lives <= 0:
                        self.win = False
                        self.over = True
                        self._finish()
                        return

        if self.banner_t == 1:
            pass

    def _finish(self):
        J = self.J
        stars = 0
        if self.win:
            stars = 3 if self.score >= J["s3"] else (2 if self.score >= J["s2"] else 1)
            for _ in range(40):
                self.confetti.append({"x": random.uniform(0, 160), "y": random.uniform(-40, 0),
                                      "vx": random.uniform(-0.3, 0.3), "vy": random.uniform(0.4, 1.1),
                                      "col": random.choice([10, 6, 8, 13, 14])})
        if stars > self.star_best[J["n"]]:
            self.star_best[J["n"]] = stars
            self._save("pbri-star-%d" % J["n"], stars)
        if self.score > self.best[J["n"]]:
            self.best[J["n"]] = self.score
            self._save("pbri-best-%d" % J["n"], self.score)
        self.result_stars = stars
        self.scene = "result"

    # ---------- gambar ----------
    def draw(self):
        pyxel.cls(SKY)
        if self.shake > 0:
            pyxel.camera(random.randint(-2, 2), random.randint(-2, 2))
        else:
            pyxel.camera(0, 0)

        for sx, sy, sc in self.stars_bg:
            pyxel.pset(sx, sy, sc if (sx + pyxel.frame_count) % 30 < 26 else 1)
        # bulan + kawah
        pyxel.rect(130, 16, 14, 14, 7)
        pyxel.pset(134, 20, 6)
        pyxel.pset(138, 24, 6)
        pyxel.pset(135, 17, 6)
        # awan
        for cx, cy, _ in self.clouds:
            pyxel.rect(int(cx), int(cy), 18, 5, 13)
            pyxel.rect(int(cx) + 4, int(cy) - 3, 10, 4, 13)
        # bukit siluet parallax (dua lapis)
        off = (pyxel.frame_count // 3) % 24
        for bx in range(-32, 168, 24):
            pyxel.tri(bx - off + 8, 102, bx - off + 20, 90, bx - off + 32, 102, 0)
        pyxel.rect(0, 100, 160, 2, 0)
        off2 = (pyxel.frame_count // 2) % 16
        for bx2 in range(-20, 168, 16):
            pyxel.tri(bx2 - off2 + 4, 102, bx2 - off2 + 10, 96, bx2 - off2 + 16, 102, 0)
        pyxel.rect(0, 102, 160, 18, GROUND)
        pyxel.rect(0, 102, 160, 2, 11)
        # tekstur tanah: batu bergulir pelan
        for gx in range(0, 160, 14):
            gx2 = (gx - pyxel.frame_count) % 174 - 6
            pyxel.pset(int(gx2), 110 + (int(gx2) // 12 % 3) * 3, 6)

        if self.scene == "title":
            self._draw_title()
            pyxel.camera(0, 0)
            return

        # kartu terbang (bingkai + bayangan)
        for c in self.cards:
            x, y = int(c["x"]), ROWS[c["row"]] - CARD_H // 2 - 3
            col = GOLD if c.get("gold") else next(x2 for x2 in CARDS if x2[0] == c["label"])[1]
            pyxel.rect(x + 1, y + 2, CARD_W, CARD_H, 0)  # bayangan
            pyxel.rect(x - 1, y - 1, CARD_W + 2, CARD_H + 2, 0)
            pyxel.rect(x, y, CARD_W, CARD_H, GOLD if c.get("gold") else CARD_BG)
            pyxel.rect(x, y, CARD_W, 2, col)
            pyxel.rect(x, y + CARD_H - 1, CARD_W, 1, col)
            pyxel.rectb(x, y, CARD_W, CARD_H, 0)
            pyxel.text(x + 2, y + 3, c["label"], 0 if c.get("gold") else col)
            if c.get("gold") and (pyxel.frame_count // 5) % 2:
                pyxel.pset(x + CARD_W - 2, y + 2, 15)
                pyxel.pset(x + 2, y + CARD_H - 3, 15)

        # partikel
        for p in self.particles:
            pyxel.pset(int(p["x"]), int(p["y"]), p["col"])
        # confetti menang
        for c in self.confetti:
            pyxel.rect(int(c["x"]), int(c["y"]), 2, 2, c["col"])

        self.bri.draw()

        # floaty
        for f in self.floaties:
            pyxel.text(int(f["x"]), int(f["y"]), f["txt"], f["col"])

        # HUD
        pyxel.rect(0, 0, 160, 12, 0)
        pyxel.text(2, 3, "TANGKAP:", 7)
        pyxel.text(40, 3, self.target[0], self.target[1])
        mult = 1 + self.combo // 5
        if self.combo >= 3:
            pyxel.text(58, 3, "x" + str(mult), SCARF)
        pyxel.text(72, 3, "SKOR " + str(self.score), 7)
        for i in range(self.lives):
            pyxel.rect(142 - i * 7, 4, 5, 5, SCARF)
        # bar waktu
        pct = self.frames_left / (self.J["dur"] * FPS)
        pyxel.rect(0, 12, 160, 3, 0)
        pyxel.rect(0, 12, int(160 * pct), 3, 6 if pct > 0.4 else (10 if pct > 0.2 else SCARF))
        pyxel.text(2, 108, "UP/DOWN: baris  R:ulang  T:judul", 7)

        if self.banner_t > 0:
            pyxel.rect(24, 22, 112, 24, 0)
            pyxel.rectb(24, 22, 112, 24, self.J["warna"])
            pyxel.text(40, 27, "JENJANG " + str(self.J["n"]), 7)
            pyxel.text(30, 36, self.J["nama"] + " - " + self.J["desc"], self.J["warna"])

        if self.flash > 0:
            pyxel.rect(0, 0, 160, 120, SCARF)

        if self.over:
            pyxel.camera(0, 0)
            pyxel.rect(14, 26, 132, 68, 0)
            pyxel.rectb(14, 26, 132, 68, 10 if self.win else SCARF)
            if self.win:
                pyxel.text(40, 32, "JENJANG TUNTAS!", 10)
            else:
                pyxel.text(46, 32, "HATI HABIS!", SCARF)
            # bintang
            for i in range(3):
                x = 58 + i * 16
                col = 10 if i < self.result_stars else 5
                pyxel.text(x, 44, "*", col)
            pyxel.text(40, 56, "SKOR: " + str(self.score), 7)
            pyxel.text(34, 66, "REKOR: " + str(self.best[self.J["n"]]), 6)
            pyxel.text(24, 80, "R: ULANG  T: PILIH JENJANG", 7)

    def _draw_title(self):
        pyxel.text(28, 16, "PIXEL BRI: KARTU TERBANG", 10)
        pyxel.text(34, 26, "PILIH JENJANG (1/2/3):", 7)
        # kartu hias melayang di judul
        for i, (dx, dy, col) in enumerate([(18, 12, 8), (140, 30, 6), (26, 66, 13)]):
            fy = dy + (pyxel.frame_count // 10 + i) % 3
            pyxel.rect(dx, fy, 12, 9, 7)
            pyxel.rect(dx, fy, 12, 2, col)
            pyxel.rectb(dx, fy, 12, 9, 0)
        y = 40
        for J in JENJANG:
            pyxel.rect(20, y - 3, 120, 18, 0)
            pyxel.rectb(20, y - 3, 120, 18, J["warna"])
            pyxel.text(24, y, str(J["n"]) + ". " + J["nama"], J["warna"])
            pyxel.text(24, y + 8, J["desc"] + "  rekor:" + str(self.best[J["n"]]), 6)
            st = self.star_best[J["n"]]
            pyxel.text(126, y, "*" * st if st else "-", 10)
            y += 24
        self.bri.draw()
        pyxel.text(2, 108, "1/2/3: mulai", 7)


Game()
