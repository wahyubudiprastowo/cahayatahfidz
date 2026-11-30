extends CharacterBody3D
# Bri — karakter pemain voxel (Lembah Kartu Hijaiyah v3, Godot 4.3+)
# Baru: kecepatan per jenjang diatur main.gd · bobbing & condong
# lebih hidup saat berlari.

var kecepatan := 6.0
const BATAS_ARENA := 13.0

@onready var mesh: MeshInstance3D = $Mesh
@onready var syal: MeshInstance3D = $Syal

var _t := 0.0

func _physics_process(delta: float) -> void:
        _t += delta
        var arah := Vector3.ZERO
        if Input.is_action_pressed("ui_left") or Input.is_physical_key_pressed(KEY_A):
                arah.x -= 1.0
        if Input.is_action_pressed("ui_right") or Input.is_physical_key_pressed(KEY_D):
                arah.x += 1.0
        if Input.is_action_pressed("ui_up") or Input.is_physical_key_pressed(KEY_W):
                arah.z -= 1.0
        if Input.is_action_pressed("ui_down") or Input.is_physical_key_pressed(KEY_S):
                arah.z += 1.0
        arah = arah.normalized()

        velocity.x = arah.x * kecepatan
        velocity.z = arah.z * kecepatan
        velocity.y = 0.0
        move_and_slide()

        position.x = clampf(position.x, -BATAS_ARENA, BATAS_ARENA)
        position.z = clampf(position.z, -BATAS_ARENA, BATAS_ARENA)

        # condong ke arah jalan + bobbing lari agar terasa hidup
        if arah.length() > 0.1:
                rotation_degrees.y = lerp_angle(rotation_degrees.y, rad_to_deg(atan2(arah.x, arah.z)), 0.15)
                var lari := 1.0 + sin(_t * 14.0) * 0.07
                mesh.scale = Vector3(2.0 - lari, lari, 2.0 - lari)
                syal.position.y = 0.62 + abs(sin(_t * 14.0)) * 0.06
        else:
                mesh.scale = mesh.scale.lerp(Vector3.ONE, 0.2)
                syal.position.y = 0.62
