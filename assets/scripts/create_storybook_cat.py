"""Storybook (animated-film style) remake of the game's swimming cat "Marmalade".

Same character and design as the original (assets/swimming-cat.*,
assets/cat-swim-rigged.glb, study/cat-anim/), which stay untouched: ginger tabby
with cream muzzle/chest/belly, jade eyes, outstretched paddling legs and a
spherical aquarium on the head. This version is more polished but deliberately
NOT realistic: soft rounded volumes, big glossy eyes with eyelids, fluffy
tufts, a brush-tipped tail, toe beans and a richer aquarium.

Run with Blender 4.2+ (tested with 5.3), no MCP needed:

    blender --background --factory-startup --python assets/scripts/create_storybook_cat.py

Outputs:
    assets/storybook-cat.blend   editable scene (cat + rig + studio)
    assets/storybook-cat.glb     rigged GLB, clip "Swim Loop" (2 s: two paddle
                                 cycles, one blink, ear twitches)

Axes match the original: Blender +Z up, head toward -Y (glTF +Z forward).
"""

import math
import os

import bmesh
import bpy
from mathutils import Quaternion, Vector, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ASSET_DIR = os.path.join(ROOT, "assets")
BLEND_PATH = os.path.join(ASSET_DIR, "storybook-cat.blend")
GLB_PATH = os.path.join(ASSET_DIR, "storybook-cat.glb")

FPS = 30
CLIP_FRAMES = 60  # two 1-second paddle cycles, one blink

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
cat = bpy.data.collections.new("Storybook Cat - export")
scene.collection.children.link(cat)
studio = bpy.data.collections.new("Studio - render only")
scene.collection.children.link(studio)


# ---------------------------------------------------------------------------
# Materials (colours are linear, matching the original cat's palette)
# ---------------------------------------------------------------------------
def make_material(name, color, roughness=0.5, metallic=0.0, coat=0.0, sheen=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    if coat and "Coat Weight" in shader.inputs:
        shader.inputs["Coat Weight"].default_value = coat
    if sheen and "Sheen Weight" in shader.inputs:
        shader.inputs["Sheen Weight"].default_value = sheen
    return mat


def make_glass(name, color, alpha, roughness=0.03):
    mat = make_material(name, color, roughness=roughness, metallic=0.05)
    mat.diffuse_color = (*color, alpha)
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Alpha"].default_value = alpha
    shader.inputs["IOR"].default_value = 1.4
    mat.surface_render_method = "DITHERED"
    mat.use_backface_culling = False
    return mat


FUR_ATTRIBUTE = "FurColor"
fur = bpy.data.materials.new("Marmalade storybook fur")
fur.use_nodes = True
_shader = fur.node_tree.nodes.get("Principled BSDF")
_vc = fur.node_tree.nodes.new("ShaderNodeVertexColor")
_vc.layer_name = FUR_ATTRIBUTE
fur.node_tree.links.new(_vc.outputs["Color"], _shader.inputs["Base Color"])
_shader.inputs["Roughness"].default_value = 0.62

GINGER = (0.78, 0.2, 0.035)
GINGER_DARK = Vector((0.52, 0.11, 0.018))
GINGER_LIGHT = Vector((0.86, 0.25, 0.045))
STRIPE = Vector((0.2, 0.045, 0.012))
CREAM = Vector((1.0, 0.74, 0.45))

ginger_mat = make_material("Ginger tuft", GINGER, roughness=0.62)
cream_mat = make_material("Cream tuft", tuple(CREAM), roughness=0.62)
inner_ear = make_material("Rosy inner ear", (0.90, 0.36, 0.36), roughness=0.55)
pink = make_material("Rosy nose and beans", (0.95, 0.30, 0.40), roughness=0.3, coat=0.4)
sclera = make_material("Glossy eye white", (0.95, 0.95, 0.92), roughness=0.08, coat=1.0)
iris_mat = make_material("Jade iris", (0.10, 0.62, 0.32), roughness=0.05, coat=1.0)
iris_ring = make_material("Deep green iris ring", (0.02, 0.18, 0.09), roughness=0.08)
pupil = make_material("Pupil", (0.01, 0.008, 0.01), roughness=0.05, coat=1.0)
glint = make_material("Catchlight", (1.0, 1.0, 1.0), roughness=0.02)
dark_line = make_material("Mouth and lash line", (0.09, 0.03, 0.02), roughness=0.5)
whisker_mat = make_material("Whiskers", (1.0, 0.97, 0.9), roughness=0.3)
claw = make_material("Tiny claws", (0.95, 0.85, 0.72), roughness=0.35)
glass = make_glass("Aquarium glass", (0.55, 0.90, 1.0), 0.13)
water = make_glass("Aquarium water", (0.03, 0.55, 0.78), 0.3, roughness=0.06)
glint_blue = make_material("Aquarium glints", (0.7, 0.97, 1.0), roughness=0.05, metallic=0.1)
trim = make_material("Aquarium brass collar", (0.85, 0.55, 0.18), roughness=0.25, metallic=0.85)
rivet = make_material("Collar rivets", (0.95, 0.78, 0.4), roughness=0.2, metallic=0.9)
weed = make_material("Tiny seaweed", (0.12, 0.55, 0.2), roughness=0.5)
pebble_mat = make_material("Pastel pebbles", (0.55, 0.45, 0.75), roughness=0.4)


# ---------------------------------------------------------------------------
# Body: one soft metaball surface (torso, head, legs, paws, tail)
# ---------------------------------------------------------------------------
VISIBLE = 0.575  # visible radius of an isolated element (stiffness 2, threshold 0.6)
meta = bpy.data.metaballs.new("Storybook cat body")
meta.resolution = 0.036
meta.render_resolution = 0.036
meta.threshold = 0.6
# The head is a separate metaball family so it never fuses with the front legs
# that reach forward beside it.
head_meta = bpy.data.metaballs.new("Storybook cat head")
head_meta.resolution = head_meta.render_resolution = 0.03
head_meta.threshold = 0.6
ACTIVE_META = [meta]


def m_ellipsoid(co, semi, rot=None):
    el = ACTIVE_META[0].elements.new(type="ELLIPSOID")
    el.co = co
    el.radius = 1.0
    el.stiffness = 2.0
    el.size_x, el.size_y, el.size_z = (s / VISIBLE for s in semi)
    if rot is not None:
        el.rotation = rot
    return el


def m_ball(co, r):
    el = ACTIVE_META[0].elements.new(type="BALL")
    el.co = co
    el.radius = r / VISIBLE
    el.stiffness = 2.0


def m_capsule(a, b, r):
    a, b = Vector(a), Vector(b)
    d = b - a
    el = ACTIVE_META[0].elements.new(type="CAPSULE")
    el.co = (a + b) / 2
    el.radius = r / VISIBLE
    el.stiffness = 2.0
    el.size_x = d.length / 2
    el.rotation = Vector((1, 0, 0)).rotation_difference(d.normalized())


def pitch(angle):
    return Quaternion((1, 0, 0), angle)


# Chubby, rounded torso (original layout: chest forward, haunches back).
m_ellipsoid((0, 0.02, 1.05), (0.50, 0.95, 0.44))
m_ellipsoid((0, 0.62, 1.04), (0.52, 0.48, 0.44))
m_ellipsoid((0, -0.72, 1.12), (0.52, 0.40, 0.45), pitch(-0.15))
m_ellipsoid((0, -0.02, 0.82), (0.40, 0.80, 0.18))  # soft belly
m_capsule((0, -0.85, 1.2), (0, -1.15, 1.32), 0.3)  # neck

# Big round head with puffy cheeks and a soft muzzle.
HEAD = Vector((0, -1.31, 1.44))
ACTIVE_META[0] = head_meta
m_ellipsoid(HEAD, (0.54, 0.44, 0.50))
for side in (-1, 1):
    m_ellipsoid(HEAD + Vector((side * 0.30, -0.08, -0.16)), (0.30, 0.26, 0.24))  # cheeks
    m_ball(HEAD + Vector((side * 0.10, -0.42, -0.14)), 0.12)  # whisker pads
m_ellipsoid(HEAD + Vector((0, -0.40, -0.24)), (0.10, 0.08, 0.07))  # chin
for side in (-1, 1):  # scalloped cheek fluff, soft rather than spiky
    for k, (dy, dz, r) in enumerate(((-0.05, -0.12, 0.1), (0.05, -0.24, 0.085), (0.12, -0.02, 0.075))):
        m_ball(HEAD + Vector((side * (0.56 + 0.04 * k), dy, dz)), r)
for dx in (-0.15, 0.0, 0.15):  # chest ruff
    m_ball((dx, -1.02, 0.86 - abs(dx) * 0.3), 0.11)
m_ellipsoid(HEAD + Vector((0, -0.38, 0.0)), (0.10, 0.12, 0.10), pitch(-0.4))  # nose bridge
ACTIVE_META[0] = meta

# Outstretched paddling legs, exactly the original's joint layout.
LEGS = {
    "Front.L": ((-0.42, -0.76, 1.15), (-0.88, -1.12, 1.12), (-1.20, -1.65, 1.02), (-1.22, -1.91, 1.02)),
    "Front.R": ((0.42, -0.76, 1.15), (0.91, -1.12, 1.25), (1.23, -1.65, 1.28), (1.25, -1.91, 1.28)),
    "Hind.L": ((-0.42, 0.63, 1.08), (-0.72, 0.93, 0.99), (-0.89, 1.22, 0.88), (-0.91, 1.48, 0.88)),
    "Hind.R": ((0.42, 0.63, 1.08), (0.74, 0.89, 1.16), (0.93, 1.18, 1.23), (0.95, 1.44, 1.23)),
}
LEGS = {k: tuple(Vector(p) for p in v) for k, v in LEGS.items()}
for stem, (hip, knee, paw, toe) in LEGS.items():
    m_capsule(hip, knee, 0.19)
    m_capsule(knee, paw, 0.14)
    direction = (toe - paw).normalized()
    m_ellipsoid(paw + direction * 0.04, (0.20, 0.22, 0.16))
    side = Vector((direction.y, -direction.x, 0)).normalized()
    for k in (-1, 0, 1):
        m_ball(paw + direction * 0.17 + side * k * 0.095 + Vector((0, 0, 0.01)), 0.075)  # toe bumps

# Thick tail curling up to a fluffy brush tip (original tail path).
TAIL = [Vector(p) for p in [(0.03, 1.00, 1.13), (0.10, 1.36, 1.24), (0.28, 1.66, 1.48), (0.54, 1.90, 1.69), (0.70, 2.17, 1.68), (0.65, 2.38, 1.53)]]
TAIL_R = [0.15, 0.14, 0.14, 0.15, 0.17, 0.2]
for i in range(len(TAIL) - 1):
    m_capsule(TAIL[i], TAIL[i + 1], TAIL_R[i])
m_ball(TAIL[-1], 0.21)

def meta_to_mesh(name, data, decimate):
    obj = bpy.data.objects.new(name, data)
    cat.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    for mod_type, settings in (("SMOOTH", dict(factor=0.6, iterations=5)), ("DECIMATE", dict(ratio=decimate))):
        mod = obj.modifiers.new(mod_type.title(), mod_type)
        for key, value in settings.items():
            setattr(mod, key, value)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.data.materials.append(fur)
    return obj


body = meta_to_mesh("Storybook cat body", meta, 0.5)
head_mesh = meta_to_mesh("Storybook cat head", head_meta, 0.6)

EYES = {side: HEAD + Vector((side * 0.205, -0.35, 0.09)) for side in (-1, 1)}


def smoothstep(e0, e1, x):
    t = min(max((x - e0) / (e1 - e0), 0.0), 1.0)
    return t * t * (3 - 2 * t)


def coat(p, n):
    back = smoothstep(-0.3, 0.8, n.z)
    col = GINGER_LIGHT.lerp(GINGER_DARK, back)
    col = col * (1.0 + 0.05 * noise.noise(p * 6.0))
    stripe = 0.0
    if -1.0 < p.y < 1.05 and abs(p.x) < 0.6:  # back bands
        s = math.sin(p.y * 8.5 + noise.noise(p * 2.0) * 1.2 + abs(p.x) * 2.0)
        stripe = smoothstep(0.45, 0.85, s) * smoothstep(0.1, 0.6, back)
    if p.y < -1.2 and p.z > HEAD.z + 0.22:  # forehead "M"
        s = math.sin(p.x * 21.0 + 1.57)
        stripe = max(stripe, smoothstep(0.5, 0.9, s) * smoothstep(HEAD.z + 0.22, HEAD.z + 0.32, p.z))
    if abs(p.x) > 0.55 and p.z > 0.75 and (p - HEAD).length > 0.8:  # leg rings
        s = math.sin((abs(p.x) + abs(p.y) * 0.5) * 11.0)
        stripe = max(stripe, smoothstep(0.55, 0.9, s) * 0.85)
    if p.y > 1.05:  # tail rings
        s = math.sin((p - TAIL[0]).length * 9.0)
        stripe = max(stripe, smoothstep(0.4, 0.85, s))
    col = col.lerp(STRIPE, stripe * 0.8)
    cream = 0.0
    if -1.0 < p.y < 0.95:
        cream = smoothstep(-0.25, -0.65, n.z) * smoothstep(1.02, 0.86, p.z)  # belly
    if -1.12 < p.y < -0.55:
        cream = max(cream, smoothstep(1.2, 0.95, p.z) * smoothstep(0.1, -0.5, n.y))  # chest bib
    if p.y < -1.55:
        cream = max(cream, smoothstep(HEAD.z + 0.02, HEAD.z - 0.12, p.z))  # muzzle and chin
    for eye in EYES.values():
        cream = max(cream, 0.7 * smoothstep(0.24, 0.14, (p - eye).length))  # eye patches
    return col.lerp(CREAM, cream)


for painted in (body, head_mesh):
    mesh = painted.data
    attr = mesh.color_attributes.new(FUR_ATTRIBUTE, "FLOAT_COLOR", "POINT")
    mesh.color_attributes.active_color = attr
    mesh.color_attributes.render_color_index = mesh.color_attributes.find(FUR_ATTRIBUTE)
    for v in mesh.vertices:
        c = coat(v.co, v.normal)
        attr.data[v.index].color = (c.x, c.y, c.z, 1.0)


# ---------------------------------------------------------------------------
# Detail meshes
# ---------------------------------------------------------------------------
PART_BONE = {}  # object name -> rigid bone


def finish(obj, mat, name, bone="Head"):
    obj.name = name
    if mat is not None:
        obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    cat.objects.link(obj)
    PART_BONE[obj.name] = bone
    return obj


def sphere(name, co, scale, mat, bone="Head", segments=32, rings=20):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=1.0)
    for v in bm.verts:
        v.co = Vector((co[0] + v.co.x * scale[0], co[1] + v.co.y * scale[1], co[2] + v.co.z * scale[2]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return finish(bpy.data.objects.new(name, me), mat, name, bone)


def tube(name, points, radius, mat, bone="Head", taper=1.0):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.resolution_u = 10
    data.bevel_depth = radius
    data.bevel_resolution = 3
    data.use_fill_caps = True
    spline = data.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for i, (pt, co) in enumerate(zip(spline.bezier_points, points)):
        pt.co = co
        pt.handle_left_type = pt.handle_right_type = "AUTO"
        pt.radius = 1.0 + (taper - 1.0) * i / max(len(points) - 1, 1)
    obj = bpy.data.objects.new(name, data)
    cat.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.view_layer.objects.active
    return finish(obj, mat, name, bone)


def tuft(name, base, direction, length, radius, mat, curl=(0, 0, 0), bone="Head"):
    """A soft curved fur tuft: a cone bent by `curl` toward its tip."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=radius, radius2=radius * 0.05, depth=length)
    rot = Vector((0, 0, 1)).rotation_difference(Vector(direction).normalized())
    for v in bm.verts:
        t = (v.co.z + length / 2) / length
        local = Vector((v.co.x, v.co.y, t * length))
        v.co = Vector(base) + rot @ local + Vector(curl) * t * t
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return finish(bpy.data.objects.new(name, me), mat, name, bone)


# Eyes: glossy whites, two-tone jade iris, pupil, double catchlights, eyelids.
for side, centre in EYES.items():
    tag = "L" if side < 0 else "R"  # original naming: Left = -X
    sphere(f"Eye white {tag}", centre, (0.15, 0.15, 0.175), sclera)
    sphere(f"Iris ring {tag}", centre + Vector((0, -0.118, 0)), (0.112, 0.04, 0.13), iris_ring)
    sphere(f"Iris {tag}", centre + Vector((0, -0.128, 0.005)), (0.095, 0.035, 0.112), iris_mat)
    sphere(f"Pupil {tag}", centre + Vector((0, -0.145, 0.0)), (0.05, 0.022, 0.08), pupil)
    sphere(f"Catchlight {tag}", centre + Vector((side * 0.035, -0.162, 0.055)), (0.028, 0.012, 0.03), glint)
    sphere(f"Small catchlight {tag}", centre + Vector((-side * 0.03, -0.158, -0.05)), (0.013, 0.008, 0.013), glint)
    # Upper eyelid shell in fur colour; its bone sweeps it down for blinks.
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=20, radius=1.0)
    doomed = [f for f in bm.faces if f.calc_center_median().z < 0.74 or f.calc_center_median().y > 0.35]
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    for v in bm.verts:
        v.co = centre + Vector((v.co.x * 0.162, v.co.y * 0.162, v.co.z * 0.185))
    me = bpy.data.meshes.new(f"Eyelid {tag}")
    bm.to_mesh(me)
    bm.free()
    lid = finish(bpy.data.objects.new(f"Eyelid {tag}", me), ginger_mat, f"Eyelid {tag}", f"Lid.{tag}")
    lid.modifiers.new("Lid thickness", "SOLIDIFY").thickness = 0.012
    # Lash line traces the eyelid's lower edge, with a small flick at the outer corner.
    edge_r = 0.162 * math.sqrt(1 - 0.74 ** 2) * 1.04
    lash = [centre + Vector((side * edge_r * math.sin(a), -edge_r * math.cos(a), 0.185 * 0.74 + 0.004))
            for a in (math.radians(d) for d in (-75, -40, 0, 40, 75))]
    lash.append(lash[-1] + Vector((side * 0.05, 0.02, 0.04)))
    tube(f"Lash line {tag}", lash, 0.01, dark_line, bone=f"Lid.{tag}", taper=0.35)

# Nose, mouth and whiskers.
sphere("Nose", HEAD + Vector((0, -0.535, -0.03)), (0.075, 0.045, 0.05), pink)
tube("Philtrum", [HEAD + Vector((0, -0.54, -0.08)), HEAD + Vector((0, -0.545, -0.13))], 0.009, dark_line)
for side in (-1, 1):
    tube("Mouth", [
        HEAD + Vector((0, -0.545, -0.13)),
        HEAD + Vector((side * 0.05, -0.548, -0.165)),
        HEAD + Vector((side * 0.1, -0.535, -0.135)),
    ], 0.009, dark_line)
    pad = HEAD + Vector((side * 0.15, -0.52, -0.12))
    for k, (rise, spread) in enumerate(((0.06, 0.12), (0.0, 0.03), (-0.05, -0.08))):
        tube("Whisker", [
            pad,
            pad + Vector((side * 0.28, 0.01, rise * 0.5 + spread * 0.3)),
            pad + Vector((side * 0.55, 0.06, rise + spread)),
        ], 0.0085, whisker_mat, taper=0.2)

# Ears: rounded cupped cones with rosy insides and fluffy tufts.
for side in (-1, 1):
    tag = "L" if side < 0 else "R"
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.24, radius2=0.035, depth=0.5)
    for v in bm.verts:
        v.co.y *= 0.42
        if v.co.y < 0:
            v.co.y *= 0.3
    base = HEAD + Vector((side * 0.29, 0.04, 0.33))  # sunk into the head so the ear base never floats
    rot = Quaternion((0, 1, 0), side * 0.32) @ Quaternion((1, 0, 0), -0.12)
    for v in bm.verts:
        v.co = base + rot @ (v.co + Vector((0, 0, 0.25)))
    me = bpy.data.meshes.new(f"Ear {tag}")
    bm.to_mesh(me)
    bm.free()
    finish(bpy.data.objects.new(f"Ear {tag}", me), ginger_mat, f"Ear {tag}", f"Ear.{tag}")
    inner = sphere(f"Inner ear {tag}", (0, 0, 0), (1, 1, 1), inner_ear, bone=f"Ear.{tag}")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.13, radius2=0.02, depth=0.32)
    for v in bm.verts:
        v.co.y *= 0.12
        v.co = base + rot @ (v.co + Vector((0, -0.03, 0.2)))
    bm.to_mesh(inner.data)
    bm.free()

# A playful curl of fur on top of the head.
tuft("Head curl", HEAD + Vector((0.0, -0.12, 0.45)), (0.1, -0.4, 1), 0.17, 0.075, ginger_mat, curl=(0, 0.13, -0.07))
tuft("Head curl", HEAD + Vector((0.08, -0.04, 0.45)), (0.5, 0.1, 1), 0.12, 0.06, ginger_mat, curl=(0.06, 0.06, -0.05))

# Toe beans and little claws.
for stem, (hip, knee, paw, toe) in LEGS.items():
    direction = (toe - paw).normalized()
    side = Vector((direction.y, -direction.x, 0)).normalized()
    under = Vector((0, 0, -1))
    sphere("Paw pad", paw + direction * 0.05 + under * 0.15, (0.09, 0.09, 0.02), pink, bone=stem + ".Paw", segments=20, rings=10)
    for k in (-1, 0, 1):
        tip = paw + direction * 0.17 + side * k * 0.095
        sphere("Toe bean", tip + under * 0.07, (0.04, 0.04, 0.014), pink, bone=stem + ".Paw", segments=16, rings=8)
        sphere("Claw", tip + direction * 0.075, (0.02, 0.02, 0.02), claw, bone=stem + ".Paw", segments=12, rings=8)

def fit_globe_to_body(glass_obj, body_objs, centre, radius, margin=0.03, trim_objs=()):
    """Open the glass exactly where it meets the body and return the opening's rim.

    Glass faces inside (or within `margin` of) the body are removed - only the
    largest connected patch, i.e. the neck/shoulder opening, so legs that pass the
    globe do not punch extra holes. The opening's boundary is smoothed and kept on
    the sphere, and returned as an ordered loop of points for a collar. Faces of
    `trim_objs` inside the body are removed too (they would only poke through the fur).
    """
    from mathutils.bvhtree import BVHTree

    trees = []
    for obj in body_objs:
        bm_body = bmesh.new()
        bm_body.from_mesh(obj.data)
        bm_body.transform(obj.matrix_world)
        trees.append(BVHTree.FromBMesh(bm_body))
        bm_body.free()

    def depth_outside(p):
        best = None
        for tree in trees:
            hit = tree.find_nearest(p)
            if hit[0] is None:
                continue
            d = (p - hit[0]).dot(hit[1])
            best = d if best is None else min(best, d)
        return 1.0 if best is None else best

    centre = Vector(centre)
    bm = bmesh.new()
    bm.from_mesh(glass_obj.data)
    bm.transform(glass_obj.matrix_world)
    inside = {f for f in bm.faces if depth_outside(f.calc_center_median()) < margin}
    # Largest connected patch of inside faces = the neck opening.
    patches, seen = [], set()
    for face in inside:
        if face in seen:
            continue
        stack, patch = [face], []
        seen.add(face)
        while stack:
            f = stack.pop()
            patch.append(f)
            for edge in f.edges:
                for g in edge.link_faces:
                    if g in inside and g not in seen:
                        seen.add(g)
                        stack.append(g)
        patches.append(patch)
    opening = max(patches, key=len) if patches else []
    bmesh.ops.delete(bm, geom=opening, context="FACES")
    # Order the opening's boundary into a loop.
    boundary = [e for e in bm.edges if len(e.link_faces) == 1]
    links = {}
    for e in boundary:
        a, b = e.verts
        links.setdefault(a, []).append(b)
        links.setdefault(b, []).append(a)
    loops, used = [], set()
    for start in links:
        if start in used:
            continue
        loop, prev, cur = [start], None, start
        used.add(start)
        while True:
            nxt = [v for v in links[cur] if v != prev and v not in used]
            if not nxt:
                break
            prev, cur = cur, nxt[0]
            used.add(cur)
            loop.append(cur)
        loops.append(loop)
    rim = max(loops, key=len) if loops else []
    # Smooth the jagged face-staircase edge and keep it on the sphere.
    pts = [v.co.copy() for v in rim]
    for _ in range(8):
        pts = [(pts[i - 1] + pts[i] * 2 + pts[(i + 1) % len(pts)]) / 4 for i in range(len(pts))]
        pts = [centre + (p - centre).normalized() * radius for p in pts]
    for v, p in zip(rim, pts):
        v.co = p
    bm.transform(glass_obj.matrix_world.inverted())
    bm.to_mesh(glass_obj.data)
    bm.free()

    for obj in trim_objs:  # water, waterline: drop the parts hidden inside the body
        bmw = bmesh.new()
        bmw.from_mesh(obj.data)
        bmw.transform(obj.matrix_world)
        doomed = [f for f in bmw.faces if depth_outside(f.calc_center_median()) < 0.0]
        bmesh.ops.delete(bmw, geom=doomed, context="FACES")
        bmw.transform(obj.matrix_world.inverted())
        bmw.to_mesh(obj.data)
        bmw.free()
    return pts


def collar_along(name, points, thickness, material, collection):
    """Closed tube following the aquarium opening's rim."""
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.bevel_depth = thickness
    data.bevel_resolution = 4
    spline = data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for pt, co in zip(spline.points, points):
        pt.co = (*co, 1.0)
    spline.use_cyclic_u = True
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    obj.data.materials.append(material)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.view_layer.objects.active
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


# Aquarium: glass globe with a brass collar, shallow water, pebbles and bubbles.
GLOBE_C = Vector((0, -1.40, 1.62))
GLOBE_R = 0.93
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=96, v_segments=64, radius=GLOBE_R)
for v in bm.verts:
    v.co += GLOBE_C
me = bpy.data.meshes.new("Aquarium glass")
bm.to_mesh(me)
bm.free()
glass_obj = finish(bpy.data.objects.new("Aquarium glass", me), glass, "Aquarium glass")

WATER_Z = 1.22
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=56, v_segments=36, radius=GLOBE_R * 0.97)
cut = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, WATER_Z - GLOBE_C.z), plane_no=(0, 0, 1), clear_outer=True)
bmesh.ops.holes_fill(bm, edges=[e for e in cut["geom_cut"] if isinstance(e, bmesh.types.BMEdge)])
for v in bm.verts:
    v.co += GLOBE_C
me = bpy.data.meshes.new("Aquarium water")
bm.to_mesh(me)
bm.free()
water_obj = finish(bpy.data.objects.new("Aquarium water", me), water, "Aquarium water")
ring_r = math.sqrt(max(GLOBE_R ** 2 - (WATER_Z - GLOBE_C.z) ** 2, 0)) * 0.965
bpy.ops.mesh.primitive_torus_add(major_radius=ring_r, minor_radius=0.008, major_segments=72, minor_segments=8, location=(GLOBE_C.x, GLOBE_C.y, WATER_Z))
waterline_obj = finish(bpy.context.object, glint_blue, "Aquarium waterline")

# The glass opens exactly where it meets the neck and shoulders; a brass collar
# with rivets follows that rim, resting on the fur instead of cutting into it.
rim = fit_globe_to_body(glass_obj, [body, head_mesh], GLOBE_C, GLOBE_R, trim_objs=(water_obj, waterline_obj))
finish(collar_along("Aquarium collar", rim, 0.05, trim, cat), None, "Aquarium collar")
for i in range(12):
    p = rim[int(i * len(rim) / 12)]
    out = (p - GLOBE_C).normalized()
    sphere("Collar rivet", p + out * 0.045, (0.018, 0.018, 0.018), rivet, segments=10, rings=6)

for i, (x, y) in enumerate(((-0.5, -0.45), (-0.3, -0.6), (0.5, -0.4), (0.3, -0.55), (0.0, -0.66))):  # front of the bowl, clear of the neck opening
    sphere("Aquarium pebble", GLOBE_C + Vector((x, y, -0.6)), (0.07, 0.06, 0.04), pebble_mat, segments=14, rings=8)
for off, r in [((-0.62, -0.35, 0.05), 0.045), ((-0.58, -0.42, 0.22), 0.03), ((-0.66, -0.3, 0.36), 0.022),
               ((0.6, -0.4, 0.12), 0.035), ((0.63, -0.35, 0.3), 0.024)]:
    sphere("Bubble", GLOBE_C + Vector(off), (r, r, r), glint_blue, segments=14, rings=8)


# ---------------------------------------------------------------------------
# Armature (original bone layout plus tail chain, ears and eyelids)
# ---------------------------------------------------------------------------
arm_data = bpy.data.armatures.new("Storybook Cat Skeleton")
rig = bpy.data.objects.new("Storybook Cat Rig", arm_data)
cat.objects.link(rig)
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")

# name, head, tail, parent, deform thickness (None = rigid-only bone)
BONES = [
    ("Root", (0, 0.35, 0.15), (0, 0.35, 0.75), None, None),
    ("Body", (0, 0.72, 1.05), (0, -0.72, 1.05), "Root", 0.46),
    ("Head", (0, -0.73, 1.12), (0, -1.32, 1.58), "Body", 0.42),
]
for stem, (hip, knee, paw, toe) in LEGS.items():
    BONES += [
        (stem + ".Upper", hip, knee, "Body", 0.19),
        (stem + ".Lower", knee, paw, stem + ".Upper", 0.14),
        (stem + ".Paw", paw, toe, stem + ".Lower", 0.17),
    ]
BONES += [
    ("Tail.1", TAIL[0], TAIL[2], "Body", 0.14),
    ("Tail.2", TAIL[2], TAIL[4], "Tail.1", 0.15),
    ("Tail.3", TAIL[4], TAIL[5] + (TAIL[5] - TAIL[4]) * 0.8, "Tail.2", 0.19),
]
for side in (-1, 1):
    tag = "L" if side < 0 else "R"
    base = HEAD + Vector((side * 0.29, 0.04, 0.33))  # sunk into the head so the ear base never floats
    BONES.append((f"Ear.{tag}", base, base + Vector((side * 0.2, 0, 0.45)), "Head", None))
    BONES.append((f"Lid.{tag}", EYES[side], EYES[side] + Vector((0, -0.2, 0)), "Head", None))
for name, head, tail, parent, _ in BONES:
    b = arm_data.edit_bones.new(name)
    b.head, b.tail = head, tail
    if parent:
        b.parent = arm_data.edit_bones[parent]
        b.use_connect = False
bpy.ops.object.mode_set(mode="OBJECT")
rig.show_in_front = True

DEFORM = [(n, Vector(h), Vector(t), r) for n, h, t, _, r in BONES if r is not None]


def seg_distance(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return (p - (a + ab * t)).length


def bind(obj, bone=None):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    for mod in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if bone:
        g = obj.vertex_groups.new(name=bone)
        g.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    else:
        groups = {name: obj.vertex_groups.new(name=name) for name, *_ in DEFORM}
        for v in obj.data.vertices:
            eff = [(seg_distance(v.co, a, b) - r, n) for n, a, b, r in DEFORM]
            best = min(e for e, _ in eff)
            weights = [(math.exp(-(e - best) / 0.05), n) for e, n in eff if e - best < 0.25]
            total = sum(w for w, _ in weights)
            for w, n in weights:
                if w / total > 0.02:
                    groups[n].add([v.index], w / total, "REPLACE")
    obj.parent = rig
    obj.modifiers.new("Storybook cat skin", "ARMATURE").object = rig


for obj in list(cat.objects):
    if obj.type == "MESH":
        bind(obj, None if obj == body else PART_BONE.get(obj.name, "Head"))


# ---------------------------------------------------------------------------
# Animation: original paddle motion (twice), plus blink and ear twitches
# ---------------------------------------------------------------------------
def local_axis(bone_name, world_axis):
    rest = arm_data.bones[bone_name].matrix_local.to_3x3()
    return (rest.inverted() @ Vector(world_axis)).normalized()


def key_euler(bone, frame, rot):
    pb = rig.pose.bones[bone]
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = rot
    pb.keyframe_insert("rotation_euler", frame=frame, group=bone)


def key_quat(bone, frame, axis, angle):
    pb = rig.pose.bones[bone]
    pb.rotation_mode = "QUATERNION"
    pb.rotation_quaternion = Quaternion(local_axis(bone, axis), angle)
    pb.keyframe_insert("rotation_quaternion", frame=frame, group=bone)


def pulse(t, start, peak, end):
    if t <= start or t >= end:
        return 0.0
    return smoothstep(start, peak, t) if t < peak else 1.0 - smoothstep(peak, end, t)


rig.animation_data_create()
action = bpy.data.actions.new("Swim Loop")
rig.animation_data.action = action
scene.render.fps = FPS
scene.frame_start = 0
scene.frame_end = CLIP_FRAMES
PHASES = {"Front.L": 0.0, "Front.R": math.pi, "Hind.L": math.pi, "Hind.R": 0.0}
GAIN = 1.15  # a touch livelier than the original

for frame in range(0, CLIP_FRAMES + 1):
    t = frame / CLIP_FRAMES
    c = 2 * math.pi * 2 * t  # two paddle cycles per clip
    root = rig.pose.bones["Root"]
    root.location = (0, 0.035 * math.sin(2 * c), 0)  # gentle bob (Root's Y = world up)
    root.keyframe_insert("location", frame=frame, group="Root")
    key_euler("Body", frame, (0.04 * math.sin(c), 0.0, 0.03 * math.cos(c)))
    key_euler("Head", frame, (0.025 * math.sin(c + 0.4) - 0.03 * pulse(t, 0.6, 0.68, 0.8), 0.0, 0.03 * math.sin(c + 0.4) + 0.06 * math.sin(2 * math.pi * t)))
    for i, bone in enumerate(("Tail.1", "Tail.2", "Tail.3")):
        lag = i * 0.6
        key_euler(bone, frame, (0.08 * math.sin(c - lag), 0.05 * math.sin(c + 0.6 - lag), 0.2 * math.sin(c + 0.8 - lag)))
    for stem, offset in PHASES.items():
        ph = c + offset
        key_euler(stem + ".Upper", frame, (GAIN * 0.34 * math.sin(ph), 0.12 * math.sin(ph + 0.7), GAIN * 0.43 * math.sin(ph + 0.5)))
        key_euler(stem + ".Lower", frame, (GAIN * 0.42 * math.sin(ph + 1.1), 0.06 * math.sin(ph), 0.22 * math.sin(ph + 1.0)))
        key_euler(stem + ".Paw", frame, (0.16 * math.sin(ph + 1.5), 0.05 * math.sin(ph), 0.12 * math.sin(ph + 1.2)))
    blink = pulse(t, 0.70, 0.75, 0.82)
    for side in (-1, 1):
        tag = "L" if side < 0 else "R"
        key_quat(f"Lid.{tag}", frame, (1, 0, 0), 1.6 * blink)
        twitch = pulse(t, 0.18, 0.22, 0.3) if side > 0 else pulse(t, 0.42, 0.46, 0.54)
        key_quat(f"Ear.{tag}", frame, (0, 1, 0), side * (0.25 * twitch + 0.03 * math.sin(c)))

for fc in getattr(action, "fcurves", []):
    for kp in fc.keyframe_points:
        kp.interpolation = "LINEAR"
scene.frame_set(0)


# ---------------------------------------------------------------------------
# Studio (render only) and export
# ---------------------------------------------------------------------------
cam_data = bpy.data.cameras.new("Storybook Cat Camera")
camera = bpy.data.objects.new("Storybook Cat Camera", cam_data)
studio.objects.link(camera)
camera.location = (6.5, -4.2, 2.4)
camera.rotation_euler = (Vector((0, 0.1, 1.2)) - camera.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = camera
for name, loc, energy, color in [("Key", (4, -4, 6), 1500, (1.0, 0.93, 0.85)), ("Fill", (-4, -3, 3), 600, (0.6, 0.82, 1.0)), ("Rim", (0, 5, 4), 900, (0.5, 0.85, 1.0))]:
    ld = bpy.data.lights.new(name, "AREA")
    ld.energy, ld.color, ld.size = energy, color, 4
    lo = bpy.data.objects.new(name, ld)
    studio.objects.link(lo)
    lo.location = loc
    lo.rotation_euler = (Vector((0, 0, 1.2)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
scene.world = bpy.data.worlds.new("World")
scene.world.color = (0.02, 0.07, 0.1)

bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
bpy.ops.object.select_all(action="DESELECT")
for obj in cat.objects:
    obj.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.gltf(
    filepath=GLB_PATH,
    export_format="GLB",
    use_selection=True,
    export_materials="EXPORT",
    export_cameras=False,
    export_lights=False,
    export_skins=True,
    export_animations=True,
    export_animation_mode="ACTIONS",
    export_vertex_color="MATERIAL",
)
print("Saved:", BLEND_PATH)
print("Exported:", GLB_PATH)
print("Body vertices:", len(body.data.vertices), "meshes:", sum(1 for o in cat.objects if o.type == "MESH"))
