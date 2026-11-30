extends Node3D
# ============================================================
# Lembah Kartu Hijaiyah v3 — Brightoria 3D (Godot 4.3+)
# Bri menjelajah lembah voxel, mencari kartu huruf sesuai target.
#
# Baru di v3:
# • 3 JENJANG (PENJELAJAH / PAHLAWAN / JUARA) + bintang tersimpan
# • Kartu "kabur" yang pindah tempat, combo bonus, pohon voxel
#   bergoyang, partikel saat mengambil kartu, konfeti kemenangan
# • Langit berganti warna tiap dek (fathah→kasrah→dhammah)
# • FOV kamera berdenyut saat benar, gempa kamera saat salah
# ============================================================

const HIJAIYAH = [
        {"ch": "ب", "base": "b"}, {"ch": "ت", "base": "t"}, {"ch": "ث", "base": "ts"},
        {"ch": "ج", "base": "j"}, {"ch": "د", "base": "d"}, {"ch": "ر", "base": "r"},
        {"ch": "س", "base": "s"}, {"ch": "ش", "base": "sy"}, {"ch": "ف", "base": "f"},
        {"ch": "ق", "base": "q"}, {"ch": "ك", "base": "k"}, {"ch": "ل", "base": "l"},
        {"ch": "م", "base": "m"}, {"ch": "ن", "base": "n"}, {"ch": "ه", "base": "h"},
        {"ch": "و", "base": "w"}, {"ch": "ي", "base": "y"},
]

const DEK_HARKAT = [
        {"nama": "FATHAH", "mark": "َ", "vokal": "a", "warna": Color(0.757, 0.302, 0.22)},
        {"nama": "KASRAH", "mark": "ِ", "vokal": "i", "warna": Color(0.098, 0.522, 0.463)},
        {"nama": "DHAMMAH", "mark": "ُ", "vokal": "u", "warna": Color(0.439, 0.251, 0.561)},
]

# langit per dek: fathah sore hangat, kasrah pagi hijau, dhammah senja ungu
const LANGIT_DEK = [
        Color(0.98, 0.82, 0.62),
        Color(0.72, 0.90, 0.85),
        Color(0.60, 0.48, 0.75),
]

const JENJANG = [
        {"n": 1, "nama": "PENJELAJAH", "jumlah": 10, "radius": 6.5, "nyawa": 6,
                "kabur": 0.0, "kecepatan": 5.5, "warna": Color(0.098, 0.522, 0.463), "desc": "10 kartu · santai"},
        {"n": 2, "nama": "PAHLAWAN", "jumlah": 12, "radius": 7.5, "nyawa": 5,
                "kabur": 7.0, "kecepatan": 6.5, "warna": Color(0.757, 0.302, 0.22), "desc": "12 kartu · kartu kabur!"},
        {"n": 3, "nama": "JUARA", "jumlah": 14, "radius": 8.5, "nyawa": 5,
                "kabur": 4.5, "kecepatan": 7.5, "warna": Color(0.439, 0.251, 0.561), "desc": "14 kartu · kabur makin cepat"},
]

const KARTU_PER_DEK := 4
const JARAK_AMBIL := 1.45
const SAVE_PATH := "user://lembah_kartu_v3.cfg"

var jenjang_idx := 0
var J: Dictionary = JENJANG[0]
var skor := 0
var nyawa := 6
var combo := 0
var stage := 0
var benar_diek := 0
var kartu_nodes: Array[Node3D] = []
var pohon_leaves: Array[Node3D] = []
var target_L: Dictionary
var target_hk: Dictionary
var target_bacaan := ""
var font_arab: Font = null
var state := "menu"            # menu / play / end
var menang := false
var bintang := 0
var kabur_timer := 0.0
var t_global := 0.0
var lentera_nodes: Array[Node3D] = []

@onready var player: CharacterBody3D = $Player
@onready var camera: Camera3D = $Camera
@onready var ui_score: Label = $UI/Score
@onready var ui_nyawa: Label = $UI/Nyawa
@onready var ui_stage: Label = $UI/Stage
@onready var ui_target: Label = $UI/Target
@onready var ui_gameover: Label = $UI/GameOver


func _ready() -> void:
        randomize()
        $Sun.rotation_degrees = Vector3(-55, -35, 0)
        $Ground.material_override = _buat_material(Color(0.72, 0.85, 0.76))
        $Player/Mesh.material_override = _buat_material(Color(0.953, 0.784, 0.38))
        $Player/Syal.material_override = _buat_material(Color(0.58, 0.09, 0.216))
        if ResourceLoader.exists("res://assets/amiri-arabic-700-normal.woff2"):
                font_arab = load("res://assets/amiri-arabic-700-normal.woff2")
                ui_target.add_theme_font_override("font", font_arab)
        _tanam_pohon()
        _tanam_lentera()
        _tampil_menu_jenjang()


func _buat_material(warna: Color) -> StandardMaterial3D:
        var m := StandardMaterial3D.new()
        m.albedo_color = warna
        m.roughness = 0.8
        return m


func _bacaan(huruf: Dictionary, hk: Dictionary) -> String:
        return huruf["base"] + hk["vokal"]


# ================= JENJANG & PROGRES =================
func _muat_progres() -> Dictionary:
        var cfg := ConfigFile.new()
        var out := {"s1": 0, "s2": 0, "s3": 0}
        cfg.load(SAVE_PATH)
        for i in range(1, 4):
                out["s%d" % i] = int(cfg.get_value("lembah", "bintang%d" % i, 0))
        return out


func _simpan_progres(data: Dictionary) -> void:
        var cfg := ConfigFile.new()
        for i in range(1, 4):
                cfg.set_value("lembah", "bintang%d" % i, data["s%d" % i])
        cfg.save(SAVE_PATH)


func _bintang(jn: int) -> int:
        return int(_muat_progres()["s%d" % jn])


func _terbuka(jn: int) -> bool:
        return jn == 1 or _bintang(jn - 1) >= 1


func _tampil_menu_jenjang() -> void:
        state = "menu"
        _bersihkan_kartu()
        ui_target.visible = false
        ui_gameover.visible = false
        # panel menu dibangun lewat kode agar tscn tetap sederhana
        var menu_layer := CanvasLayer.new()
        menu_layer.name = "MenuJenjang"
        add_child(menu_layer)
        var panel := PanelContainer.new()
        panel.name = "Panel"
        var style := StyleBoxFlat.new()
        style.bg_color = Color(1, 0.99, 0.97, 0.96)
        style.border_color = Color(0.953, 0.784, 0.38)
        style.set_border_width_all(4)
        style.set_corner_radius_all(18)
        style.content_margin_left = 26
        style.content_margin_right = 26
        style.content_margin_top = 20
        style.content_margin_bottom = 20
        panel.add_theme_stylebox_override("panel", style)
        menu_layer.add_child(panel)
        var vb := VBoxContainer.new()
        vb.add_theme_constant_override("separation", 10)
        panel.add_child(vb)
        var judul := Label.new()
        judul.text = "LEMBAH KARTU HIJAIYAH"
        judul.add_theme_font_size_override("font_size", 34)
        judul.add_theme_color_override("font_color", Color(0.58, 0.09, 0.216))
        vb.add_child(judul)
        var sub := Label.new()
        sub.text = "Pilih jenjang — selesaikan untuk membuka berikutnya!"
        sub.add_theme_font_size_override("font_size", 16)
        sub.add_theme_color_override("font_color", Color(0.29, 0.35, 0.38))
        vb.add_child(sub)
        for i in JENJANG.size():
                var jn: Dictionary = JENJANG[i]
                var btn := Button.new()
                var bintang_txt := ""
                for q in _bintang(jn["n"]):
                        bintang_txt += "*"
                if _terbuka(jn["n"]):
                        btn.text = "%d. %s — %s   %s" % [jn["n"], jn["nama"], jn["desc"], bintang_txt]
                else:
                        btn.text = "%d. %s — TERKUNCI (menangkan jenjang %d dulu)" % [jn["n"], jn["nama"], jn["n"] - 1]
                        btn.disabled = true
                btn.add_theme_font_size_override("font_size", 19)
                btn.add_theme_color_override("font_color", jn["warna"])
                var idx := i
                btn.pressed.connect(func() -> void: _mulai_jenjang(idx))
                vb.add_child(btn)
        # posisi tengah
        panel.anchor_left = 0.5
        panel.anchor_top = 0.5
        panel.anchor_right = 0.5
        panel.anchor_bottom = 0.5
        panel.grow_horizontal = Control.GROW_DIRECTION_BOTH
        panel.grow_vertical = Control.GROW_DIRECTION_BOTH
        # sembunyikan HUD saat menu
        ui_score.visible = false
        ui_nyawa.visible = false
        ui_stage.visible = false
        $Hint.visible = false


func _bersihkan_kartu() -> void:
        for k in kartu_nodes:
                if is_instance_valid(k):
                        k.queue_free()
        kartu_nodes.clear()
        var menu := get_node_or_null("MenuJenjang")
        if menu:
                menu.queue_free()


func _mulai_jenjang(idx: int) -> void:
        jenjang_idx = idx
        J = JENJANG[idx]
        skor = 0
        nyawa = int(J["nyawa"])
        combo = 0
        stage = 0
        benar_diek = 0
        menang = false
        bintang = 0
        state = "play"
        kabur_timer = float(J["kabur"])
        ui_score.visible = true
        ui_nyawa.visible = true
        ui_stage.visible = true
        ui_target.visible = true
        $Hint.visible = true
        ui_gameover.visible = false
        ui_gameover.text = ""
        player.kecepatan = float(J["kecepatan"])
        _sapu_kartu()
        _spread_kartu()
        _perbarui_hud()
        _pop_up_teks(player.global_position + Vector3(0, 2.2, 0),
                "JENJANG %d — %s" % [J["n"], J["nama"]], J["warna"])


func _sapu_kartu() -> void:
        for k in kartu_nodes:
                if is_instance_valid(k):
                        k.queue_free()
        kartu_nodes.clear()


# ================= DUNIA HIDUP =================
func _tanam_pohon() -> void:
        var trunk_mesh := BoxMesh.new()
        trunk_mesh.size = Vector3(0.4, 1.6, 0.4)
        var leaf_mesh := BoxMesh.new()
        leaf_mesh.size = Vector3(1.4, 1.2, 1.4)
        for i in 22:
                var sudut := TAU * float(i) / 22.0 + randf() * 0.3
                var r := 11.5 + randf() * 2.6
                var pos := Vector3(cos(sudut) * r, 0, sin(sudut) * r)
                var trunk := MeshInstance3D.new()
                trunk.mesh = trunk_mesh
                trunk.material_override = _buat_material(Color(0.55, 0.36, 0.2))
                trunk.position = pos + Vector3(0, 0.5, 0)
                add_child(trunk)
                var leaf := MeshInstance3D.new()
                leaf.mesh = leaf_mesh
                var warna_daun := Color(0.2 + randf() * 0.15, 0.55 + randf() * 0.2, 0.3 + randf() * 0.1)
                leaf.material_override = _buat_material(warna_daun)
                leaf.position = pos + Vector3(0, 1.8, 0)
                add_child(leaf)
                pohon_leaves.append(leaf)


func _tanam_lentera() -> void:
        var bulat := SphereMesh.new()
        bulat.radius = 0.18
        bulat.height = 0.36
        var mm := StandardMaterial3D.new()
        mm.albedo_color = Color(1, 0.82, 0.45)
        mm.emission_enabled = true
        mm.emission = Color(1, 0.72, 0.3)
        mm.emission_energy_multiplier = 2.2
        for i in 8:
                var sudut := TAU * float(i) / 8.0 + randf() * 0.4
                var r := 8.0 + randf() * 4.0
                var pos := Vector3(cos(sudut) * r, 2.4 + randf() * 1.6, sin(sudut) * r)
                var lentera := MeshInstance3D.new()
                lentera.mesh = bulat
                lentera.material_override = mm
                lentera.position = pos
                add_child(lentera)
                var lamp := OmniLight3D.new()
                lamp.light_color = Color(1, 0.78, 0.42)
                lamp.light_energy = 1.3
                lamp.omni_range = 5.5
                lamp.position = pos
                add_child(lamp)
                lentera_nodes.append(lentera)


func _partikel(posisi: Vector3, warna: Color, jumlah: int) -> void:
        var p := CPUParticles3D.new()
        p.one_shot = true
        p.emitting = true
        p.amount = jumlah
        p.lifetime = 0.8
        p.explosiveness = 1.0
        p.direction = Vector3(0, 1, 0)
        p.spread = 75.0
        p.initial_velocity_min = 3.0
        p.initial_velocity_max = 6.0
        p.gravity = Vector3(0, -9, 0)
        p.scale_amount_min = 0.08
        p.scale_amount_max = 0.16
        p.mesh = BoxMesh.new()
        (p.mesh as BoxMesh).size = Vector3(0.2, 0.2, 0.2)
        var mm := StandardMaterial3D.new()
        mm.albedo_color = warna
        p.material_override = mm
        p.position = posisi
        add_child(p)
        get_tree().create_timer(1.6).timeout.connect(p.queue_free)


func _konfeti(posisi: Vector3) -> void:
        var p := CPUParticles3D.new()
        p.one_shot = true
        p.emitting = true
        p.amount = 60
        p.lifetime = 2.0
        p.explosiveness = 0.9
        p.direction = Vector3(0, 1, 0)
        p.spread = 90.0
        p.initial_velocity_min = 5.0
        p.initial_velocity_max = 9.0
        p.gravity = Vector3(0, -6, 0)
        p.scale_amount_min = 0.06
        p.scale_amount_max = 0.12
        p.mesh = BoxMesh.new()
        (p.mesh as BoxMesh).size = Vector3(0.18, 0.18, 0.02)
        var mm := StandardMaterial3D.new()
        mm.albedo_color = Color(0.953, 0.784, 0.38)
        p.material_override = mm
        p.position = posisi + Vector3(0, 2, 0)
        add_child(p)
        get_tree().create_timer(2.6).timeout.connect(p.queue_free)


# ================= KARTU =================
func _spread_kartu() -> void:
        _sapu_kartu()
        stage = mini(stage, DEK_HARKAT.size() - 1)
        var dek: Dictionary = DEK_HARKAT[stage]
        target_hk = dek

        var jumlah := int(J["jumlah"])
        var radius := float(J["radius"])
        var huruf_pool: Array = HIJAIYAH.duplicate()
        huruf_pool.shuffle()
        var terpilih: Array = huruf_pool.slice(0, mini(jumlah, huruf_pool.size()))
        target_L = terpilih[randi() % terpilih.size()]
        target_bacaan = _bacaan(target_L, dek)

        for i in terpilih.size():
                var sudut := TAU * float(i) / float(terpilih.size()) + randf() * 0.2
                var r := radius * (0.9 + randf() * 0.2)
                var posisi := Vector3(cos(sudut) * r, 1.25, sin(sudut) * r)
                var kartu := _buat_kartu(terpilih[i], dek, posisi)
                add_child(kartu)
                kartu_nodes.append(kartu)

        # langit berganti suasana tiap dek (horizon + kabut)
        var env := ($WorldEnvironment.environment as Environment)
        if env:
                var tw := create_tween()
                var sky_mat := (env.sky.sky_material as ProceduralSkyMaterial)
                if sky_mat:
                        tw.tween_property(sky_mat, "sky_horizon_color", LANGIT_DEK[stage], 1.2)
                        tw.parallel().tween_property(sky_mat, "ground_horizon_color", LANGIT_DEK[stage], 1.2)
                tw.parallel().tween_property(env, "fog_light_color", LANGIT_DEK[stage], 1.2)


func _buat_kartu(huruf: Dictionary, hk: Dictionary, posisi: Vector3) -> Node3D:
        var akar := Node3D.new()
        akar.position = posisi
        akar.set_meta("huruf", huruf)
        akar.set_meta("hk", hk)
        akar.set_meta("bacaan", _bacaan(huruf, hk))
        akar.set_meta("target", huruf["ch"] == target_L["ch"])

        var bingkai := MeshInstance3D.new()
        var bkotak := BoxMesh.new()
        bkotak.size = Vector3(1.72, 1.97, 0.08)
        bingkai.mesh = bkotak
        bingkai.material_override = _buat_material(hk["warna"])
        bingkai.rotation_degrees.x = 90.0
        bingkai.position = Vector3(0, 0, -0.07)
        akar.add_child(bingkai)

        var pelat := MeshInstance3D.new()
        var kotak := BoxMesh.new()
        kotak.size = Vector3(1.5, 1.75, 0.12)
        pelat.mesh = kotak
        pelat.material_override = _buat_material(Color(0.98, 0.96, 0.92))
        pelat.rotation_degrees.x = 90.0
        akar.add_child(pelat)

        var teks_huruf := Label3D.new()
        teks_huruf.text = huruf["ch"] + hk["mark"]
        teks_huruf.font_size = 150
        teks_huruf.pixel_size = 0.008
        teks_huruf.modulate = Color(0.09, 0.2, 0.235)
        teks_huruf.outline_size = 22
        teks_huruf.outline_modulate = Color(1, 1, 1)
        teks_huruf.billboard = BaseMaterial3D.BILLBOARD_ENABLED
        teks_huruf.no_depth_test = false
        teks_huruf.position = Vector3(0, 0.22, 0)
        if font_arab:
                teks_huruf.font = font_arab
        akar.add_child(teks_huruf)

        var teks_bacaan := Label3D.new()
        teks_bacaan.text = "\"%s\"" % _bacaan(huruf, hk)
        teks_bacaan.font_size = 64
        teks_bacaan.pixel_size = 0.008
        teks_bacaan.modulate = hk["warna"]
        teks_bacaan.billboard = BaseMaterial3D.BILLBOARD_ENABLED
        teks_bacaan.position = Vector3(0, -0.42, 0)
        akar.add_child(teks_bacaan)

        # pop-in kecil
        akar.scale = Vector3(0.1, 0.1, 0.1)
        var tw := create_tween()
        tw.tween_property(akar, "scale", Vector3.ONE, 0.4).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
        return akar


func _perbarui_hud() -> void:
        ui_score.text = "JENJANG %s  ·  Skor: %d" % [J["nama"], skor]
        ui_nyawa.text = "Nyawa: " + "*".repeat(maxi(nyawa, 0))
        ui_stage.text = "DEK: %s   Combo: %d" % [DEK_HARKAT[stage]["nama"], combo]
        ui_target.text = "TEMUKAN:  %s%s   (\"%s\")" % [target_L["ch"], target_hk["mark"], target_bacaan]


func _process(delta: float) -> void:
        t_global += delta
        # kartu berputar pelan mengambang
        for k in kartu_nodes:
                if is_instance_valid(k):
                        k.rotation.y += delta * 0.9
                        k.position.y = 1.25 + sin(t_global * 1.6 + k.position.x) * 0.12
        # lentera melayang naik-turun
        for i in lentera_nodes.size():
                if is_instance_valid(lentera_nodes[i]):
                        lentera_nodes[i].position.y += sin(t_global * 1.1 + float(i) * 1.3) * 0.0035
        # daun pohon bergoyang
        for i in pohon_leaves.size():
                if is_instance_valid(pohon_leaves[i]):
                        pohon_leaves[i].rotation.z = sin(t_global * 1.4 + float(i) * 1.7) * 0.06
        # kamera mengikuti Bri lembut
        if state == "play" or state == "end":
                var tujuan_kamera: Vector3 = player.global_position + Vector3(0, 8.2, 10.4)
                camera.global_position = camera.global_position.lerp(tujuan_kamera, 1.0 - pow(0.001, delta))
                camera.look_at(player.global_position + Vector3(0, 1.0, 0))


func _physics_process(delta: float) -> void:
        if state != "play":
                if state == "end":
                        if Input.is_key_pressed(KEY_R):
                                get_tree().reload_current_scene()
                        elif Input.is_key_pressed(KEY_T):
                                _kembali_menu()
                return
        # kartu kabur (jenjang 2/3)
        if float(J["kabur"]) > 0.0:
                kabur_timer -= delta
                if kabur_timer <= 0.0:
                        kabur_timer = float(J["kabur"])
                        _kartu_kabur()
        for k in kartu_nodes.duplicate():
                if not is_instance_valid(k):
                        kartu_nodes.erase(k)
                        continue
                var d: float = player.global_position.distance_to(k.global_position)
                if d < JARAK_AMBIL:
                        _ambil_kartu(k)
                        break


func _kartu_kabur() -> void:
        var salah: Array = kartu_nodes.filter(func(k): return is_instance_valid(k) and not k.get_meta("target"))
        if salah.is_empty():
                return
        var k: Node3D = salah[randi() % salah.size()]
        var radius := float(J["radius"])
        var pos_baru := Vector3(cos(randf() * TAU) * radius * (0.85 + randf() * 0.3), 1.25,
                sin(randf() * TAU) * radius * (0.85 + randf() * 0.3))
        var tw := create_tween()
        tw.tween_property(k, "position", pos_baru, 0.55).set_trans(Tween.TRANS_SINE)
        tw.parallel().tween_property(k, "rotation:y", k.rotation.y + TAU * 1.5, 0.55)
        _pop_up_teks(k.global_position, "kabur!", Color(0.3, 0.33, 0.36))


func _kembali_menu() -> void:
        _bersihkan_kartu()
        _tampil_menu_jenjang()


func _ambil_kartu(k: Node3D) -> void:
        if k.get_meta("target"):
                combo += 1
                var bonus := 0
                if combo >= 3 and combo % 3 == 0:
                        bonus = 5
                skor += 10 + bonus
                benar_diek += 1
                var teks := "+10"
                if bonus > 0:
                        teks = "+%d KRITIS!" % (10 + bonus)
                _pop_up_teks(k.global_position, teks, Color(0.098, 0.522, 0.463))
                _partikel(k.global_position, Color(0.953, 0.784, 0.38), 16)
                # FOV denyut
                var tw := create_tween()
                tw.tween_property(camera, "fov", 62.0, 0.1)
                tw.tween_property(camera, "fov", 70.0, 0.25)
                kartu_nodes.erase(k)
                k.queue_free()
                if benar_diek >= KARTU_PER_DEK:
                        benar_diek = 0
                        if stage >= DEK_HARKAT.size() - 1:
                                _menang()
                                return
                        stage += 1
                        _konfeti(player.global_position)
                        _pop_up_teks(player.global_position + Vector3(0, 2, 0),
                                "DEK BARU: %s" % DEK_HARKAT[stage]["nama"], Color(0.439, 0.251, 0.561))
                _spread_kartu()
        else:
                combo = 0
                nyawa -= 1
                _pop_up_teks(k.global_position, "salah! -1 nyawa", Color(0.757, 0.302, 0.22))
                _kamera_gempa()
                if nyawa <= 0:
                        _game_over()
        _perbarui_hud()


func _hitung_bintang() -> int:
        var pct := float(nyawa) / float(J["nyawa"])
        if pct >= 0.75:
                return 3
        elif pct >= 0.4:
                return 2
        return 1


func _menang() -> void:
        state = "end"
        menang = true
        bintang = _hitung_bintang()
        var data := _muat_progres()
        var key := "s%d" % J["n"]
        if bintang > int(data[key]):
                data[key] = bintang
                _simpan_progres(data)
        var bintang_txt := ""
        for i in bintang:
                bintang_txt += "*"
        ui_gameover.text = "JENJANG TUNTAS %s\nSkor: %d\nR: main lagi  ·  T: pilih jenjang" % [bintang_txt, skor]
        ui_gameover.visible = true
        _konfeti(player.global_position)
        _pop_up_teks(player.global_position + Vector3(0, 2.4, 0), "HEBAT!", Color(0.953, 0.784, 0.38))


func _game_over() -> void:
        state = "end"
        ui_gameover.text = "GAME OVER  ·  Skor: %d\nR: ulang  ·  T: pilih jenjang" % skor
        ui_gameover.visible = true


func _pop_up_teks(posisi: Vector3, teks: String, warna: Color) -> void:
        var l := Label3D.new()
        l.text = teks
        l.font_size = 72
        l.pixel_size = 0.008
        l.modulate = warna
        l.outline_size = 14
        l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
        l.position = posisi + Vector3(0, 0.9, 0)
        add_child(l)
        var tw := create_tween()
        tw.tween_property(l, "position:y", l.position.y + 1.6, 1.0)
        tw.parallel().tween_property(l, "modulate:a", 0.0, 1.0)
        tw.tween_callback(l.queue_free)


func _kamera_gempa() -> void:
        var tw := create_tween()
        for i in 5:
                tw.tween_property(camera, "position:x", camera.position.x + (0.25 if i % 2 == 0 else -0.25), 0.05)
