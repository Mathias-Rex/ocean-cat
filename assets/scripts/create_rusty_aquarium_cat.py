"""Realistic red-brown patched swimming cat with a spherical aquarium on its head.

A separate variant: the original swimming cat (assets/swimming-cat.*,
assets/cat-swim-rigged.glb, study/cat-anim/) is left untouched.

Run with Blender 4.2+ (tested with 5.3), no MCP needed:

    blender --background --factory-startup --python assets/scripts/create_rusty_aquarium_cat.py

Outputs (repository-relative):
    assets/rusty-aquarium-cat.blend  editable source scene (cat + rig + studio)
    assets/rusty-aquarium-cat.glb    rigged GLB with the looping "Swim Loop" clip

Axis conventions match the original cat so the game can use it unchanged:
Blender +Z is up, the head points toward -Y (glTF +Z forward), legs hang toward -Z.
The body is one organic metaball-built mesh coloured with vertex colours (white
base, red-brown patches, darker tabby ticking, white belly/chest/muzzle/socks);
small details (eyes, ears, nose, whiskers, aquarium) are separate rigid meshes.
"""

import math
import os

import bmesh
import bpy
from mathutils import Quaternion, Vector, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ASSET_DIR = os.path.join(ROOT, "assets")
BLEND_PATH = os.path.join(ASSET_DIR, "rusty-aquarium-cat.blend")
GLB_PATH = os.path.join(ASSET_DIR, "rusty-aquarium-cat.glb")

FPS = 30
LOOP_FRAMES = 40  # 1.33 s swim cycle: slower than a walk, water resists

# ---------------------------------------------------------------------------
# Scene reset
# ---------------------------------------------------------------------------
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for block in (bpy.data.meshes, bpy.data.materials, bpy.data.metaballs, bpy.data.curves):
    for item in list(block):
        block.remove(item)
for collection in list(bpy.data.collections):
    bpy.data.collections.remove(collection)

scene = bpy.context.scene
cat = bpy.data.collections.new("Rusty Aquarium Cat - export")
scene.collection.children.link(cat)
studio = bpy.data.collections.new("Studio - render only")
scene.collection.children.link(studio)


def srgb_to_linear(c):
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


# ---------------------------------------------------------------------------
# Materials
# ---------------------------------------------------------------------------
def make_material(name, srgb, roughness=0.6, metallic=0.0, coat=0.0):
    mat = bpy.data.materials.new(name)
    color = (*srgb_to_linear(srgb), 1.0)
    mat.diffuse_color = color
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    if coat and "Coat Weight" in shader.inputs:
        shader.inputs["Coat Weight"].default_value = coat
    return mat


def make_fur_material(name, attribute):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    shader = nodes.get("Principled BSDF")
    color = nodes.new("ShaderNodeVertexColor")
    color.layer_name = attribute
    mat.node_tree.links.new(color.outputs["Color"], shader.inputs["Base Color"])
    shader.inputs["Roughness"].default_value = 0.88
    if "Sheen Weight" in shader.inputs:
        shader.inputs["Sheen Weight"].default_value = 0.35
        shader.inputs["Sheen Roughness"].default_value = 0.6
    return mat


def make_glass(name, srgb, alpha, roughness=0.03):
    mat = bpy.data.materials.new(name)
    color = (*srgb_to_linear(srgb), 1.0)
    mat.diffuse_color = (*color[:3], alpha)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Alpha"].default_value = alpha
    shader.inputs["IOR"].default_value = 1.45
    mat.surface_render_method = "DITHERED"
    mat.use_backface_culling = False
    return mat


FUR_ATTRIBUTE = "FurColor"
fur = make_fur_material("Red-brown patched fur", FUR_ATTRIBUTE)
ear_fur = make_material("Ear fur rust", (0.55, 0.24, 0.11), roughness=0.85)
inner_ear = make_material("Inner ear skin", (0.86, 0.6, 0.55), roughness=0.7)
nose_leather = make_material("Nose leather", (0.78, 0.42, 0.42), roughness=0.45)
iris = make_material("Amber-green iris", (0.70, 0.62, 0.16), roughness=0.08, coat=1.0)
pupil = make_material("Slit pupil", (0.01, 0.01, 0.01), roughness=0.05)
lid = make_material("Dark eyelid rim", (0.08, 0.04, 0.03), roughness=0.5)
glint = make_material("Eye catchlight", (1.0, 1.0, 1.0), roughness=0.05)
whisker = make_material("White whiskers", (0.96, 0.95, 0.9), roughness=0.4)
mouth = make_material("Mouth line", (0.18, 0.09, 0.08), roughness=0.6)
glass = make_glass("Aquarium glass", (0.78, 0.95, 1.0), 0.14)
water = make_glass("Aquarium water", (0.16, 0.62, 0.78), 0.26, roughness=0.08)
water_line = make_material("Aquarium waterline", (0.62, 0.92, 1.0), roughness=0.1)
seal = make_material("Aquarium neck seal", (0.12, 0.36, 0.42), roughness=0.35, metallic=0.4)
goldfish = make_material("Goldfish", (1.0, 0.45, 0.08), roughness=0.35)
fin = make_glass("Goldfish fins", (1.0, 0.6, 0.25), 0.75, roughness=0.3)


# ---------------------------------------------------------------------------
# Body: one organic metaball surface (torso, neck, head, legs, paws, tail)
# ---------------------------------------------------------------------------
# A single Blender metaball has a visible radius of ~0.575 * radius
# (stiffness 2, threshold 0.6). Helpers take the visible size directly.
VISIBLE = 0.575
meta = bpy.data.metaballs.new("Rusty cat body meta")
meta.resolution = 0.034
meta.render_resolution = 0.034
meta.threshold = 0.6


def m_ellipsoid(co, semi, rot=None):
    el = meta.elements.new(type="ELLIPSOID")
    el.co = co
    el.radius = 1.0
    el.stiffness = 2.0
    el.size_x, el.size_y, el.size_z = (s / VISIBLE for s in semi)
    if rot is not None:
        el.rotation = rot
    return el


def m_ball(co, r):
    el = meta.elements.new(type="BALL")
    el.co = co
    el.radius = r / VISIBLE
    el.stiffness = 2.0
    return el


def m_capsule(a, b, r):
    a, b = Vector(a), Vector(b)
    d = b - a
    el = meta.elements.new(type="CAPSULE")
    el.co = (a + b) / 2
    el.radius = r / VISIBLE
    el.stiffness = 2.0
    el.size_x = d.length / 2
    el.rotation = Vector((1, 0, 0)).rotation_difference(d.normalized())
    return el


def pitch(angle):
    return Quaternion((1, 0, 0), angle)


# Torso: deep ribcage, slimmer waist, rounded haunches, slight belly.
m_ellipsoid((0, -0.55, 1.18), (0.34, 0.50, 0.40), pitch(-0.12))  # chest
m_ellipsoid((0, 0.05, 1.16), (0.31, 0.5, 0.34))  # waist
m_ellipsoid((0, 0.62, 1.18), (0.34, 0.42, 0.37), pitch(0.1))  # haunches
m_ellipsoid((0, -0.05, 0.95), (0.26, 0.55, 0.16))  # belly
m_ellipsoid((0, -0.92, 1.12), (0.22, 0.18, 0.26), pitch(0.5))  # breast / throat
# Neck and head (head centre at y=-1.30, z=1.60)
m_capsule((0, -0.80, 1.30), (0, -1.15, 1.52), 0.22)
HEAD = Vector((0, -1.30, 1.60))
m_ellipsoid(HEAD, (0.36, 0.34, 0.31))  # cranium
m_ellipsoid(HEAD + Vector((0, -0.04, -0.08)), (0.40, 0.24, 0.20))  # cheeks
m_ellipsoid(HEAD + Vector((0, -0.31, -0.10)), (0.15, 0.14, 0.12))  # muzzle
for side in (-1, 1):
    m_ball(HEAD + Vector((side * 0.075, -0.40, -0.13)), 0.075)  # whisker pads
m_ellipsoid(HEAD + Vector((0, -0.35, -0.21)), (0.08, 0.08, 0.05))  # chin
m_ellipsoid(HEAD + Vector((0, -0.25, 0.03)), (0.11, 0.17, 0.08), pitch(-0.35))  # nose bridge

# Legs hang straight down, perpendicular to the body, like a standing cat.
# (shoulder/hip, elbow/knee, wrist/hock, paw) per leg.
FRONT_X, HIND_X = 0.21, 0.23
LEGS = {
    "Front.L": ((FRONT_X, -0.62, 0.98), (FRONT_X, -0.50, 0.58), (FRONT_X, -0.62, 0.20), (FRONT_X, -0.74, 0.08)),
    "Front.R": ((-FRONT_X, -0.62, 0.98), (-FRONT_X, -0.50, 0.58), (-FRONT_X, -0.62, 0.20), (-FRONT_X, -0.74, 0.08)),
    "Hind.L": ((HIND_X, 0.62, 1.02), (HIND_X, 0.36, 0.62), (HIND_X, 0.78, 0.32), (HIND_X, 0.66, 0.08)),
    "Hind.R": ((-HIND_X, 0.62, 1.02), (-HIND_X, 0.36, 0.62), (-HIND_X, 0.78, 0.32), (-HIND_X, 0.66, 0.08)),
}
LEGS = {stem: tuple(Vector(p) for p in pts) for stem, pts in LEGS.items()}
for stem, (top, mid, low, paw) in LEGS.items():
    front = stem.startswith("Front")
    if front:
        m_ellipsoid(top + Vector((0, 0, -0.08)), (0.14, 0.2, 0.24))  # shoulder blade mass
        m_capsule(top, mid, 0.105)
        m_capsule(mid, low, 0.075)
    else:
        m_ellipsoid(Vector(top) + Vector((0, -0.12, -0.1)), (0.15, 0.26, 0.3), pitch(0.6))  # thigh
        m_capsule(top, mid, 0.115)
        m_capsule(mid, low, 0.075)
        m_capsule(low, Vector(paw) + Vector((0, 0.06, 0.03)), 0.062)
    # Rounded paw with four toe bumps.
    pv = Vector(paw)
    m_ellipsoid(pv + Vector((0, 0.02, 0.0)), (0.095, 0.12, 0.065))
    for i, dx in enumerate((-0.06, -0.02, 0.02, 0.06)):
        m_ball(pv + Vector((dx, -0.095 + abs(dx) * 0.4, -0.01)), 0.035)

# Long tail trails back and floats slightly up, tapering to the tip.
TAIL_POINTS = [
    Vector((0, 0.98, 1.30)),
    Vector((0, 1.35, 1.40)),
    Vector((0.04, 1.72, 1.52)),
    Vector((0.08, 2.08, 1.60)),
    Vector((0.10, 2.40, 1.58)),
]
TAIL_RADII = [0.095, 0.085, 0.078, 0.07, 0.058]
for i in range(len(TAIL_POINTS) - 1):
    m_capsule(TAIL_POINTS[i], TAIL_POINTS[i + 1], TAIL_RADII[i])
m_ball(TAIL_POINTS[-1], 0.06)

meta_obj = bpy.data.objects.new("Rusty cat body", meta)
cat.objects.link(meta_obj)
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = meta_obj
meta_obj.select_set(True)
bpy.ops.object.convert(target="MESH")
body = bpy.context.view_layer.objects.active
body.name = "Rusty cat body"
for poly in body.data.polygons:
    poly.use_smooth = True
smooth_mod = body.modifiers.new("Relax metaball facets", "SMOOTH")
smooth_mod.factor = 0.5
smooth_mod.iterations = 4
bpy.ops.object.modifier_apply(modifier=smooth_mod.name)
decimate = body.modifiers.new("Game budget", "DECIMATE")
decimate.ratio = 0.45
bpy.ops.object.modifier_apply(modifier=decimate.name)
for poly in body.data.polygons:
    poly.use_smooth = True
body.data.materials.append(fur)


# ---------------------------------------------------------------------------
# Coat colouring (vertex colours)
# ---------------------------------------------------------------------------
WHITE = Vector(srgb_to_linear((0.95, 0.93, 0.89)))
CREAM = Vector(srgb_to_linear((0.93, 0.86, 0.76)))
RUST = Vector(srgb_to_linear((0.62, 0.27, 0.11)))
RUST_LIGHT = Vector(srgb_to_linear((0.78, 0.42, 0.19)))
RUST_DARK = Vector(srgb_to_linear((0.36, 0.14, 0.06)))


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def coat_color(p, n):
    # Positive values push toward rust, negative toward white.
    patch = noise.noise(p * 1.5 + Vector((3.1, 7.7, 1.3))) * 0.9
    patch += noise.noise(p * 3.4 + Vector((11.0, 2.0, 5.0))) * 0.35
    rust = 0.28 + patch
    # White belly, chest and throat (low and underside-facing surfaces).
    rust -= smoothstep(0.98, 0.75, p.z) * 1.4 * (1.0 if abs(p.y) < 1.1 else 0.0)
    rust -= max(0.0, -n.z) * 0.9 if p.z < 1.25 else 0.0
    if -1.15 < p.y < -0.6:
        rust -= smoothstep(1.28, 0.95, p.z) * 1.2  # bib
    # White muzzle, chin and a blaze between the eyes.
    if p.y < -1.48:
        rust -= smoothstep(1.62, 1.42, p.z) * 1.6
        rust -= smoothstep(0.09, 0.02, abs(p.x)) * smoothstep(1.86, 1.6, p.z) * 1.2
    # White socks on all paws.
    rust -= smoothstep(0.34, 0.16, p.z) * 1.8
    # Solid rust cap on the head top/ears and the back, rust tail.
    if p.y < -1.0 and p.z > 1.68:
        rust += 0.9
    if p.z > 1.42 and -0.9 < p.y < 1.0:
        rust += 0.45
    if p.y > 1.0:
        rust += 0.8
    w = smoothstep(-0.06, 0.06, rust)
    # Tabby ticking and stripes inside the rust patches.
    stripe = math.sin(p.y * 13.0 + noise.noise(p * 2.5) * 3.0 + p.z * 2.0)
    stripe = smoothstep(0.35, 0.95, stripe)
    if p.y > 1.0:  # tail rings
        stripe = smoothstep(0.3, 0.9, math.sin(p.y * 15.0))
    tone = RUST.lerp(RUST_LIGHT, 0.5 + 0.5 * noise.noise(p * 6.0))
    tone = tone.lerp(RUST_DARK, stripe * 0.8)
    base = WHITE.lerp(CREAM, smoothstep(0.0, 1.0, 0.5 + noise.noise(p * 4.0)) * 0.35)
    return base.lerp(tone, w)


mesh = body.data
attr = mesh.color_attributes.new(FUR_ATTRIBUTE, "FLOAT_COLOR", "POINT")
mesh.color_attributes.active_color = attr
mesh.color_attributes.render_color_index = mesh.color_attributes.find(FUR_ATTRIBUTE)
for v in mesh.vertices:
    c = coat_color(v.co, v.normal)
    attr.data[v.index].color = (c.x, c.y, c.z, 1.0)


# ---------------------------------------------------------------------------
# Rigid head details
# ---------------------------------------------------------------------------
def finish(obj, mat, name):
    obj.name = name
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    cat.objects.link(obj)
    return obj


def sphere(name, co, scale, mat, rot=(0, 0, 0), segments=24, rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=co, rotation=rot)
    obj = bpy.context.object
    obj.scale = scale
    return finish(obj, mat, name)


def tube(name, points, radius, mat, tip_radius=None):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.resolution_u = 8
    data.bevel_depth = radius
    data.bevel_resolution = 2
    data.use_fill_caps = True
    spline = data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for i, (pt, co) in enumerate(zip(spline.points, points)):
        pt.co = (*co, 1.0)
        if tip_radius is not None:
            pt.radius = 1.0 + (tip_radius - 1.0) * i / (len(points) - 1)
    obj = bpy.data.objects.new(name, data)
    cat.objects.link(obj)
    obj.data.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    return bpy.context.view_layer.objects.active


def ear(side):
    # A thin curved cone shell, tilted outward and slightly forward.
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.15, radius2=0.01, depth=0.33)
    for v in bm.verts:
        # Flatten front-to-back and cup the front face.
        v.co.y *= 0.45
        if v.co.y < 0:
            v.co.y *= 0.35
    me = bpy.data.meshes.new("ear")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("ear", me)
    cat.objects.link(obj)
    obj.location = HEAD + Vector((side * 0.2, 0.03, 0.36))
    obj.rotation_euler = (-0.12, side * 0.32, 0)
    finish(obj, ear_fur, ("Left" if side > 0 else "Right") + " ear")
    inner = obj.copy()
    inner.data = obj.data.copy()
    inner.data.materials.clear()
    inner.data.materials.append(inner_ear)
    cat.objects.link(inner)
    inner.name = ("Left" if side > 0 else "Right") + " inner ear"
    inner.scale = (0.72, 0.6, 0.8)
    inner.location = obj.location + Vector((0, -0.028, -0.02))
    return obj


for side in (-1, 1):
    ear(side)
    eye_c = HEAD + Vector((side * 0.155, -0.27, 0.06))
    yaw = side * 0.38
    sphere(("Left" if side > 0 else "Right") + " eye lid", eye_c + Vector((0, 0.01, 0)), (0.078, 0.05, 0.068), lid, rot=(0, 0, yaw))
    sphere(("Left" if side > 0 else "Right") + " eye", eye_c + Vector((side * 0.006, -0.012, 0)), (0.07, 0.045, 0.062), iris, rot=(0, 0, yaw))
    sphere(("Left" if side > 0 else "Right") + " pupil", eye_c + Vector((side * 0.012, -0.05, 0)), (0.016, 0.01, 0.052), pupil, rot=(0, 0, yaw))
    sphere(("Left" if side > 0 else "Right") + " catchlight", eye_c + Vector((side * -0.008, -0.058, 0.025)), (0.012, 0.006, 0.012), glint)
    # Whiskers fan out from each pad.
    pad = HEAD + Vector((side * 0.1, -0.43, -0.13))
    for k, (dz, spread) in enumerate(((0.03, 0.08), (0.0, 0.0), (-0.03, -0.07), (-0.055, -0.13))):
        tube(
            "Whisker",
            [pad, pad + Vector((side * 0.2, 0.02, dz + spread * 0.4)), pad + Vector((side * 0.42, 0.09, dz + spread))],
            0.006,
            whisker,
            tip_radius=0.25,
        )

# Nose leather and mouth.
sphere("Nose leather", HEAD + Vector((0, -0.455, -0.045)), (0.045, 0.03, 0.03), nose_leather)
tube("Mouth line", [HEAD + Vector((-0.06, -0.425, -0.17)), HEAD + Vector((0, -0.455, -0.145)), HEAD + Vector((0.06, -0.425, -0.17))], 0.007, mouth)
tube("Philtrum", [HEAD + Vector((0, -0.46, -0.075)), HEAD + Vector((0, -0.455, -0.145))], 0.006, mouth)


# ---------------------------------------------------------------------------
# Spherical aquarium around the head
# ---------------------------------------------------------------------------
GLOBE_C = HEAD + Vector((0, -0.04, 0.06))
GLOBE_R = 0.66
NECK_DIR = Vector((0, 0.92, -0.4)).normalized()  # opening faces back along the neck, not down
WATER_LEVEL = GLOBE_C.z - 0.05
HOLE_ANGLE = 0.62  # wide neck opening (seal radius ~0.38) that comfortably rings the neck


def sphere_with_hole(name, radius, mat, hole_angle):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=56, v_segments=36, radius=radius)
    axis = NECK_DIR
    doomed = [f for f in bm.faces if f.calc_center_median().normalized().dot(axis) > math.cos(hole_angle)]
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    cat.objects.link(obj)
    obj.location = GLOBE_C
    return finish(obj, mat, name)


sphere_with_hole("Spherical aquarium glass", GLOBE_R, glass, HOLE_ANGLE)

# Water: the lower part of a slightly smaller sphere, cut flat at the waterline.
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=32, radius=GLOBE_R * 0.965)
geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
cut = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, WATER_LEVEL - GLOBE_C.z), plane_no=(0, 0, 1), clear_outer=True)
edges = [e for e in cut["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
bmesh.ops.holes_fill(bm, edges=edges)
hole = [f for f in bm.faces if f.calc_center_median().normalized().dot(NECK_DIR) > math.cos(HOLE_ANGLE + 0.04)]
bmesh.ops.delete(bm, geom=hole, context="FACES")
me = bpy.data.meshes.new("Aquarium water")
bm.to_mesh(me)
bm.free()
water_obj = bpy.data.objects.new("Aquarium water", me)
cat.objects.link(water_obj)
water_obj.location = GLOBE_C
finish(water_obj, water, "Aquarium water")

# Waterline ring hugging the glass.
dz = WATER_LEVEL - GLOBE_C.z
ring_r = math.sqrt(GLOBE_R**2 - dz**2) * 0.985
bpy.ops.mesh.primitive_torus_add(major_radius=ring_r, minor_radius=0.008, major_segments=64, minor_segments=6, location=(GLOBE_C.x, GLOBE_C.y, WATER_LEVEL))
finish(bpy.context.object, water_line, "Aquarium waterline")

# Rubber neck seal where the neck enters the globe.
seal_r = GLOBE_R * math.sin(HOLE_ANGLE)
seal_c = GLOBE_C + NECK_DIR * (GLOBE_R * math.cos(HOLE_ANGLE))
bpy.ops.mesh.primitive_torus_add(major_radius=seal_r, minor_radius=0.045, major_segments=48, minor_segments=10, location=seal_c)
seal_obj = bpy.context.object
seal_obj.rotation_mode = "QUATERNION"
seal_obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(NECK_DIR)
finish(seal_obj, seal, "Aquarium neck seal")

# A little goldfish swims beside the cat's cheek, with a few air bubbles above the water.
fish_c = GLOBE_C + Vector((0.42, -0.18, -0.24))
sphere("Goldfish body", fish_c, (0.035, 0.075, 0.042), goldfish)
bm = bmesh.new()
tail_v = [
    bm.verts.new(fish_c + Vector((0, 0.065, 0))),
    bm.verts.new(fish_c + Vector((0, 0.13, 0.045))),
    bm.verts.new(fish_c + Vector((0, 0.115, 0.0))),
    bm.verts.new(fish_c + Vector((0, 0.13, -0.045))),
]
bm.faces.new(tail_v)
me = bpy.data.meshes.new("Goldfish tail")
bm.to_mesh(me)
bm.free()
fish_tail = bpy.data.objects.new("Goldfish tail", me)
cat.objects.link(fish_tail)
finish(fish_tail, fin, "Goldfish tail")
sphere("Goldfish eye", fish_c + Vector((0.03, -0.045, 0.012)), (0.008, 0.008, 0.008), pupil)

for off, r in [((-0.4, -0.25, 0.15), 0.02), ((-0.36, -0.3, 0.28), 0.014), ((0.38, -0.32, 0.22), 0.016)]:
    sphere("Bubble inside aquarium", GLOBE_C + Vector(off), (r, r, r), water_line, segments=12, rings=8)


# ---------------------------------------------------------------------------
# Armature
# ---------------------------------------------------------------------------
arm_data = bpy.data.armatures.new("Rusty Cat Skeleton")
rig = bpy.data.objects.new("Rusty Cat Rig", arm_data)
cat.objects.link(rig)
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
eb = arm_data.edit_bones

# (name, head, tail, parent, roll-up vector, deform thickness for weights)
BONES = [
    ("Root", (0, 0, 0), (0, 0, 0.4), None, (0, -1, 0), None),
    ("Hips", (0, 0.95, 1.2), (0, 0.0, 1.16), "Root", (0, 0, 1), 0.36),
    ("Chest", (0, 0.0, 1.16), (0, -0.82, 1.28), "Hips", (0, 0, 1), 0.38),
    ("Head", (0, -0.82, 1.28), HEAD + Vector((0, -0.2, 0.08)), "Chest", (0, 0, 1), 0.3),
]
for stem, (top, mid, low, paw) in LEGS.items():
    parent = "Chest" if stem.startswith("Front") else "Hips"
    toe = Vector(paw) + Vector((0, -0.1, 0))
    BONES += [
        (stem + ".Upper", top, mid, parent, (0, -1, 0), 0.11),
        (stem + ".Lower", mid, low, stem + ".Upper", (0, -1, 0), 0.075),
        (stem + ".Paw", low, toe, stem + ".Lower", (0, -1, 0), 0.08),
    ]
BONES += [
    ("Tail.1", TAIL_POINTS[0], TAIL_POINTS[1], "Hips", (0, 0, 1), 0.09),
    ("Tail.2", TAIL_POINTS[1], TAIL_POINTS[3], "Tail.1", (0, 0, 1), 0.08),
    ("Tail.3", TAIL_POINTS[3], TAIL_POINTS[4] + Vector((0, 0.1, 0)), "Tail.2", (0, 0, 1), 0.06),
]
for name, head, tail, parent, up, _ in BONES:
    b = eb.new(name)
    b.head, b.tail = head, tail
    b.align_roll(Vector(up))
    if parent:
        b.parent = eb[parent]
        b.use_connect = False
bpy.ops.object.mode_set(mode="OBJECT")
rig.show_in_front = True
arm_data.display_type = "STICK"

DEFORM = [(n, Vector(h), Vector(t), r) for n, h, t, _, _, r in BONES if r is not None]


def seg_distance(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return (p - (a + ab * t)).length


def skin(obj, bone=None):
    """Bind a mesh to the rig: rigid to `bone`, or smooth distance weights."""
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    groups = {}
    if bone:
        g = obj.vertex_groups.new(name=bone)
        g.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    else:
        for name, *_ in DEFORM:
            groups[name] = obj.vertex_groups.new(name=name)
        for v in obj.data.vertices:
            p = v.co
            eff = []
            for name, a, b, r in DEFORM:
                eff.append((seg_distance(p, a, b) - r, name))
            best = min(e for e, _ in eff)
            weights = [(math.exp(-(e - best) / 0.045), n) for e, n in eff if e - best < 0.22]
            total = sum(w for w, _ in weights)
            for w, n in weights:
                if w / total > 0.02:
                    groups[n].add([v.index], w / total, "REPLACE")
    obj.parent = rig
    mod = obj.modifiers.new("Rusty cat skin", "ARMATURE")
    mod.object = rig


for obj in list(cat.objects):
    if obj.type != "MESH":
        continue
    skin(obj, None if obj == body else "Head")


# ---------------------------------------------------------------------------
# Swim loop: doggy paddle with the legs under the body (not a walk cycle)
# ---------------------------------------------------------------------------
rig.animation_data_create()
action = bpy.data.actions.new("Swim Loop")
rig.animation_data.action = action
scene.render.fps = FPS
scene.frame_start = 0  # keys start at 0 so the glTF clip has no lead-in hold
scene.frame_end = LOOP_FRAMES

# Dog paddle: the front paws alternate in circular strokes and the hind legs kick
# in alternation, slightly behind the front pair. Positive leg rotation = forward.
PHASES = {"Front.L": 0.0, "Front.R": math.pi, "Hind.L": math.pi + 0.6, "Hind.R": 0.6}


def key(bone, frame, rot):
    pb = rig.pose.bones[bone]
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = rot
    pb.keyframe_insert("rotation_euler", frame=frame, group=bone)


for frame in range(0, LOOP_FRAMES + 1):
    c = 2 * math.pi * frame / LOOP_FRAMES
    # Every paw stroke lifts the body a little (two strokes per cycle).
    root = rig.pose.bones["Root"]
    root.location = (0, 0.05 * math.sin(2 * c - 0.8), 0)  # Root's Y axis is world up
    root.keyframe_insert("location", frame=frame, group="Root")
    # Chest raised (head above the stroke), body rolls with alternating strokes.
    key("Hips", frame, (0.1 + 0.03 * math.sin(2 * c), 0.05 * math.sin(c), 0.025 * math.sin(c + 0.5)))
    key("Chest", frame, (0.03 * math.sin(2 * c + 0.6), -0.03 * math.sin(c), -0.02 * math.sin(c)))
    # The head stays level and calm while the body works.
    key("Head", frame, (-0.14 - 0.04 * math.sin(2 * c + 0.6), 0, 0.03 * math.sin(c + 0.8)))
    # The tail streams behind and steers with a travelling side-to-side wave.
    for i, bone in enumerate(("Tail.1", "Tail.2", "Tail.3")):
        key(bone, frame, (
            (-0.04 if i == 0 else 0.0) + 0.05 * math.sin(2 * c - i * 0.9),
            0,
            0.2 * math.sin(c - i * 0.9),
        ))
    for stem, offset in PHASES.items():
        ph = c + offset
        # fold peaks in the middle of the recovery (paw moving forward) and is 0
        # through the power stroke, so each paw traces a loop instead of a step.
        fold = ((1 + math.cos(ph)) / 2) ** 2
        if stem.startswith("Front"):
            # Recovery: elbow lifts the forearm forward-up toward the chin, paw curled.
            # Power: straight leg pulls down and back, paw open as a paddle.
            key(stem + ".Upper", frame, (0.12 + 0.62 * math.sin(ph), 0, 0))
            key(stem + ".Lower", frame, (1.15 * fold, 0, 0))
            key(stem + ".Paw", frame, (-0.75 * fold + 0.15, 0, 0))
        else:
            # Kick: extended leg sweeps back; recovery tucks the hock up under the belly.
            key(stem + ".Upper", frame, (0.05 + 0.6 * math.sin(ph), 0, 0))
            key(stem + ".Lower", frame, (-0.8 * fold, 0, 0))
            key(stem + ".Paw", frame, (0.6 * fold - 0.2, 0, 0))

for fc in getattr(action, "fcurves", []):
    for kp in fc.keyframe_points:
        kp.interpolation = "LINEAR"
scene.frame_set(0)


# ---------------------------------------------------------------------------
# Studio (render only) and export
# ---------------------------------------------------------------------------
cam_data = bpy.data.cameras.new("Rusty Cat Camera")
camera = bpy.data.objects.new("Rusty Cat Camera", cam_data)
studio.objects.link(camera)
camera.location = (6.5, -4.2, 2.4)
camera.rotation_euler = (Vector((0, 0.1, 1.05)) - camera.location).to_track_quat("-Z", "Y").to_euler()
cam_data.lens = 50
scene.camera = camera
for name, loc, energy, color in [
    ("Key", (4, -4, 6), 1500, (1.0, 0.92, 0.82)),
    ("Fill", (-4, -3, 3), 600, (0.6, 0.82, 1.0)),
    ("Rim", (0, 5, 4), 900, (0.5, 0.85, 1.0)),
]:
    ld = bpy.data.lights.new(name, "AREA")
    ld.energy, ld.color, ld.size = energy, color, 4
    lo = bpy.data.objects.new(name, ld)
    studio.objects.link(lo)
    lo.location = loc
    lo.rotation_euler = (Vector((0, 0, 1.1)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
if scene.world is None:
    scene.world = bpy.data.worlds.new("World")
scene.world.color = (0.02, 0.07, 0.1)

bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)

bpy.ops.object.select_all(action="DESELECT")
rig.select_set(True)
for obj in cat.objects:
    obj.select_set(True)
bpy.context.view_layer.objects.active = rig
export_args = dict(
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
try:
    bpy.ops.export_scene.gltf(**export_args)
except TypeError:
    export_args.pop("export_vertex_color")
    bpy.ops.export_scene.gltf(**export_args)

print("Saved:", BLEND_PATH)
print("Exported:", GLB_PATH)
print("Body vertices:", len(body.data.vertices))
print("Meshes:", sum(1 for o in cat.objects if o.type == "MESH"))
