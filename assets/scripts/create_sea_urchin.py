"""Build the sea urchin enemy used on the seabed.

Run headless from the repository root:

    blender --background --python assets/scripts/create_sea_urchin.py

Outputs assets/sea-urchin.blend (editable) and assets/sea-urchin.glb (animated).
Longest side is 0.25 x the cat (cat = 1.1 m -> 0.275 m), spines included; see
study/all-assets/src/assets.js. Blender +Z is up, the flat mouth side faces -Z.

The urchin is one mesh with two shape keys ("Sway A", "Sway B"). The action
"Urchin Idle - spine wave" drives them in quadrature so a bending wave travels
around the body, plus a gentle "Breathe" key, looping over two seconds.
"""

import math
import os
import random

import bmesh
import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ASSET_DIR = os.path.join(ROOT, "assets")
BLEND_PATH = os.path.join(ASSET_DIR, "sea-urchin.blend")
GLB_PATH = os.path.join(ASSET_DIR, "sea-urchin.glb")

CAT_LENGTH = 1.1
TARGET_LONGEST = 0.25 * CAT_LENGTH
ACTION_NAME = "Urchin Idle - spine wave"
FPS = 24
CLIP_FRAMES = 48

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
scene.frame_start = 1
scene.frame_end = CLIP_FRAMES + 1
collection = bpy.data.collections.new("Sea Urchin - export")
scene.collection.children.link(collection)
rng = random.Random(23)


def make_material(name, color, roughness=0.55, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return mat


MATERIALS = [
    make_material("Urchin Body", (0.20, 0.05, 0.22), roughness=0.7),       # 0
    make_material("Urchin Band", (0.42, 0.12, 0.38), roughness=0.65),      # 1
    make_material("Urchin Spine", (0.12, 0.03, 0.16), roughness=0.35),     # 2
    make_material("Urchin Spine Tip", (0.78, 0.36, 0.72), roughness=0.4),  # 3
    make_material("Urchin Mouth", (0.85, 0.80, 0.70), roughness=0.6),      # 4
]

# Body: oblate test (shell), radii before final normalisation.
RX, RZ = 0.07, 0.045
Z_SHIFT = 0.012  # lift so the flattened bottom sits near z = 0


def body_point(theta, phi):
    """theta: azimuth, phi: polar angle from +Z. Bottom is flattened."""
    x = RX * math.sin(phi) * math.cos(theta)
    y = RX * math.sin(phi) * math.sin(theta)
    z = RZ * math.cos(phi)
    if z < 0:
        z *= 0.55
    return Vector((x, y, z + Z_SHIFT))


bm = bmesh.new()
# Per-vertex animation data: vert -> (offset A, offset B, breathe offset)
anim = {}

# --- Body shell -------------------------------------------------------------
U, V = 40, 22
rows = []
for j in range(1, V):
    phi = math.pi * j / V
    rows.append([bm.verts.new(body_point(2 * math.pi * i / U, phi)) for i in range(U)])
top = bm.verts.new(body_point(0, 0))
bottom = bm.verts.new(body_point(0, math.pi))
for j in range(len(rows) - 1):
    for i in range(U):
        n = (i + 1) % U
        bm.faces.new((rows[j][i], rows[j][n], rows[j + 1][n], rows[j + 1][i]))
for i in range(U):
    n = (i + 1) % U
    bm.faces.new((top, rows[0][n], rows[0][i]))
    bm.faces.new((bottom, rows[-1][i], rows[-1][n]))
for face in bm.faces:
    c = face.calc_center_median()
    theta = math.atan2(c.y, c.x)
    # Five-fold ambulacral bands, the classic urchin pattern.
    band = math.cos(5 * theta)
    face.material_index = 1 if band > 0.72 and c.z > Z_SHIFT - 0.01 else 0
    if c.z < Z_SHIFT - RZ * 0.5 and c.xy.length < 0.018:
        face.material_index = 4  # mouth (Aristotle's lantern)
for v in list(bm.verts):
    d = v.co - Vector((0, 0, Z_SHIFT))
    anim[v] = (Vector(), Vector(), d.normalized() * 0.0025)

# --- Spines -----------------------------------------------------------------
COUNT = 170
golden = math.pi * (3 - math.sqrt(5))
WAVE_K = 3  # wave crests around the body
for s in range(COUNT):
    # Fibonacci sphere, skipping the flat underside.
    zf = 1 - 2 * (s + 0.5) / COUNT
    phi = math.acos(zf)
    if phi > math.radians(128):
        continue
    theta = s * golden + rng.uniform(-0.05, 0.05)
    base = body_point(theta, phi)
    normal = Vector((math.sin(phi) * math.cos(theta) / RX,
                     math.sin(phi) * math.sin(theta) / RX,
                     math.cos(phi) / RZ)).normalized()
    # Longest spines around the upper equator, short ones near the top and base.
    length = 0.055 + 0.065 * math.sin(phi) ** 2 * rng.uniform(0.75, 1.0)
    if phi > math.radians(100):
        length *= 0.55
    direction = (normal + Vector((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), 0.05))).normalized()
    radius = 0.0042 if length > 0.08 else 0.0034

    tangent = Vector((-math.sin(theta), math.cos(theta), 0))
    side = direction.cross(tangent).normalized()
    sweep = (tangent * 0.8 + side * 0.35).normalized()

    seg = 5
    ring_heights = (0.0, 0.35, 0.72)
    ring_radii = (radius, radius * 0.65, radius * 0.32)
    rings = []
    for h, r in zip(ring_heights, ring_radii):
        ring = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            offset = (tangent * math.cos(a) + side * math.sin(a)) * r
            co = base - direction * 0.004 + direction * (length * h) + offset
            ring.append((bm.verts.new(co), h))
        rings.append(ring)
    tip = bm.verts.new(base - direction * 0.004 + direction * length)
    for r_i in range(len(rings) - 1):
        for k in range(seg):
            n = (k + 1) % seg
            f = bm.faces.new((rings[r_i][k][0], rings[r_i][n][0], rings[r_i + 1][n][0], rings[r_i + 1][k][0]))
            f.material_index = 2 if r_i == 0 else 3
    for k in range(seg):
        n = (k + 1) % seg
        f = bm.faces.new((rings[-1][k][0], rings[-1][n][0], tip))
        f.material_index = 3
    bottom_cap = bm.faces.new([v for v, _ in reversed(rings[0])])
    bottom_cap.material_index = 2

    bend = length * 0.32
    for vert, h in [*(item for ring in rings for item in ring), (tip, 1.0)]:
        w = bend * h ** 1.6
        anim[vert] = (
            sweep * (w * math.sin(WAVE_K * theta)),
            sweep * (w * math.cos(WAVE_K * theta)),
            (vert.co - Vector((0, 0, Z_SHIFT))).normalized() * 0.0025,
        )

bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces])

# --- Normalise to target size, centred on the bounding box -----------------
coords = [v.co for v in bm.verts]
lo = Vector((min(c.x for c in coords), min(c.y for c in coords), min(c.z for c in coords)))
hi = Vector((max(c.x for c in coords), max(c.y for c in coords), max(c.z for c in coords)))
factor = TARGET_LONGEST / max(hi - lo)
centre = (lo + hi) / 2
for v in bm.verts:
    v.co = (v.co - centre) * factor
bm.verts.index_update()
offsets = [None] * len(bm.verts)
for v, data in anim.items():
    offsets[v.index] = tuple(d * factor for d in data)

mesh = bpy.data.meshes.new("Sea Urchin")
bm.to_mesh(mesh)
bm.free()
for mat in MATERIALS:
    mesh.materials.append(mat)
for poly in mesh.polygons:
    poly.use_smooth = poly.material_index in (0, 1, 4)
urchin = bpy.data.objects.new("Sea Urchin", mesh)
collection.objects.link(urchin)

# --- Shape keys + animation -------------------------------------------------
urchin.shape_key_add(name="Basis")
keys = {}
for idx, name in enumerate(("Sway A", "Sway B", "Breathe")):
    key = urchin.shape_key_add(name=name, from_mix=False)
    key.slider_min = -1.0
    for vi, data in enumerate(offsets):
        key.data[vi].co = mesh.vertices[vi].co + data[idx]
    keys[name] = key

for frame in range(1, CLIP_FRAMES + 2, 2):
    phase = 2 * math.pi * (frame - 1) / CLIP_FRAMES
    keys["Sway A"].value = math.sin(phase)
    keys["Sway B"].value = math.cos(phase)
    keys["Breathe"].value = 0.5 - 0.5 * math.cos(phase)
    for key in keys.values():
        key.keyframe_insert("value", frame=frame)

action = mesh.shape_keys.animation_data.action
action.name = ACTION_NAME
action.use_fake_user = True
scene.frame_set(1)

# --- Save + export ----------------------------------------------------------
bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
bpy.ops.object.select_all(action="DESELECT")
urchin.select_set(True)
bpy.context.view_layer.objects.active = urchin
bpy.ops.export_scene.gltf(
    filepath=GLB_PATH,
    export_format="GLB",
    use_selection=True,
    export_materials="EXPORT",
    export_animations=True,
    export_morph=True,
    export_morph_animation=True,
    export_cameras=False,
    export_lights=False,
)
dims = tuple(round(d, 3) for d in urchin.dimensions)
print(f"[sea-urchin] dims {dims} m, target longest {TARGET_LONGEST:.3f} m, "
      f"tris {sum(len(p.vertices) - 2 for p in mesh.polygons)}, action {action.name}")
