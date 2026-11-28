"""Build the harpoon (speargun with a loaded spear) the cat can buy.

Run headless from the repository root:

    blender --background --python assets/scripts/create_harpoon.py

Outputs assets/harpoon.blend and assets/harpoon.glb. Longest side is
0.33 x the cat (cat = 1.1 m -> 0.363 m, see study/all-assets/src/assets.js).
The gun points along +X, Blender +Z is up. The GLB keeps two nodes:
"Harpoon Gun" and "Harpoon Spear", so the game can detach and fire the spear.

It also exports the projectile on its own as assets/harpoon-spear.blend/.glb:
the same spear at the same scale, centred at the origin, tip pointing +X.
"""

import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ASSET_DIR = os.path.join(ROOT, "assets")
BLEND_PATH = os.path.join(ASSET_DIR, "harpoon.blend")
GLB_PATH = os.path.join(ASSET_DIR, "harpoon.glb")
SPEAR_BLEND_PATH = os.path.join(ASSET_DIR, "harpoon-spear.blend")
SPEAR_GLB_PATH = os.path.join(ASSET_DIR, "harpoon-spear.glb")
TARGET_LONGEST = 0.33 * 1.1

bpy.ops.wm.read_factory_settings(use_empty=True)
collection = bpy.data.collections.new("Harpoon - export")
bpy.context.scene.collection.children.link(collection)


def make_material(name, color, roughness=0.5, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return mat


WOOD = make_material("Harpoon Wood", (0.42, 0.22, 0.09), roughness=0.55)
BLACK = make_material("Harpoon Grip", (0.05, 0.05, 0.06), roughness=0.7)
STEEL = make_material("Harpoon Steel", (0.80, 0.82, 0.85), roughness=0.22, metallic=1.0)
RUBBER = make_material("Harpoon Bands", (0.95, 0.38, 0.05), roughness=0.6)
ACCENT = make_material("Harpoon Accent", (0.05, 0.55, 0.75), roughness=0.4)


def cylinder_x(bm, x0, x1, radius, y=0.0, z=0.0, seg=16, radius_end=None):
    """Closed cylinder along X."""
    geom = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg,
                                 radius1=radius, radius2=radius if radius_end is None else radius_end,
                                 depth=abs(x1 - x0))
    m = Matrix.Translation(((x0 + x1) / 2, y, z)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
    bmesh.ops.transform(bm, matrix=m, verts=geom["verts"])
    return geom


def box(bm, size, centre, rot=None):
    geom = bmesh.ops.create_cube(bm, size=1.0)
    m = Matrix.Translation(centre)
    if rot is not None:
        m = m @ rot
    m = m @ Matrix.Diagonal((*size, 1))
    bmesh.ops.transform(bm, matrix=m, verts=geom["verts"])
    return geom


def tube(bm, points, radius, seg=8):
    rings = []
    for i, p in enumerate(points):
        a = points[max(i - 1, 0)]
        b = points[min(i + 1, len(points) - 1)]
        t = (b - a).normalized()
        ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        u = t.cross(ref).normalized()
        v = t.cross(u)
        rings.append([bm.verts.new(p + (u * math.cos(k * 2 * math.pi / seg) + v * math.sin(k * 2 * math.pi / seg)) * radius)
                      for k in range(seg)])
    for r in range(len(rings) - 1):
        for k in range(seg):
            n = (k + 1) % seg
            bm.faces.new((rings[r][k], rings[r][n], rings[r + 1][n], rings[r + 1][k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])


def make_object(name, bm, materials, smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for mat in materials:
        mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = smooth
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


parts = []

# Barrel: wooden stock body with a spear rail groove (built in metres, then normalised).
bm = bmesh.new()
box(bm, (0.30, 0.026, 0.030), (0.0, 0, 0))
bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.006, segments=3, affect="EDGES")
parts.append(make_object("Gun Stock", bm, [WOOD], smooth=True))

# Pistol grip and trigger guard.
bm = bmesh.new()
box(bm, (0.030, 0.024, 0.085), (-0.055, 0, -0.050), rot=Matrix.Rotation(math.radians(-18), 4, "Y"))
bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.006, segments=2, affect="EDGES")
parts.append(make_object("Gun Grip", bm, [BLACK]))
bm = bmesh.new()
tube(bm, [Vector((-0.035, 0, -0.016)), Vector((-0.030, 0, -0.040)), Vector((-0.010, 0, -0.042)),
          Vector((0.002, 0, -0.030)), Vector((0.004, 0, -0.016))], 0.0025, seg=6)
parts.append(make_object("Trigger Guard", bm, [BLACK]))
bm = bmesh.new()
box(bm, (0.005, 0.006, 0.018), (-0.016, 0, -0.024), rot=Matrix.Rotation(math.radians(15), 4, "Y"))
parts.append(make_object("Trigger", bm, [STEEL], smooth=False))

# Butt pad at the rear, muzzle head at the front with band holes.
bm = bmesh.new()
box(bm, (0.018, 0.030, 0.036), (-0.155, 0, 0))
bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.006, segments=2, affect="EDGES")
parts.append(make_object("Butt Pad", bm, [BLACK]))
bm = bmesh.new()
box(bm, (0.030, 0.050, 0.040), (0.162, 0, 0.004))
bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.008, segments=3, affect="EDGES")
parts.append(make_object("Muzzle", bm, [BLACK]))
bm = bmesh.new()
box(bm, (0.012, 0.052, 0.008), (0.162, 0, 0.026))
parts.append(make_object("Muzzle Stripe", bm, [ACCENT], smooth=False))

# Line reel under the stock.
bm = bmesh.new()
geom = bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.018, radius2=0.018, depth=0.012)
bmesh.ops.transform(bm, matrix=Matrix.Translation((0.04, 0, -0.030)) @ Matrix.Rotation(math.pi / 2, 4, "X"),
                    verts=geom["verts"])
parts.append(make_object("Line Reel", bm, [ACCENT]))

# Rubber bands: from each side of the muzzle, stretched back to the spear notch.
bm = bmesh.new()
notch = Vector((0.03, 0, 0.026))
for side in (-1, 1):
    a = Vector((0.162, side * 0.024, 0.006))
    mid = (a + notch) / 2 + Vector((0, side * 0.012, 0.004))
    tube(bm, [a, mid, notch + Vector((0, side * 0.004, 0))], 0.0035, seg=8)
box(bm, (0.010, 0.012, 0.004), notch + Vector((0, 0, 0.002)))  # wishbone
parts.append(make_object("Rubber Bands", bm, [RUBBER]))

gun_parts = parts

# Spear: steel shaft riding on top of the stock, barbed tip and a flopper.
spear_parts = []
# Chunky for readability as a game projectile.
SZ = 0.024  # shaft height above the stock
bm = bmesh.new()
cylinder_x(bm, -0.13, 0.195, 0.0042, z=SZ, seg=12)
# Shark fins (notches) near the tail.
for x in (0.02, 0.04):
    box(bm, (0.008, 0.003, 0.005), (x, 0, SZ + 0.004))
spear_parts.append(make_object("Spear Shaft", bm, [STEEL]))

# Arrowhead: collar + long four-sided point + two swept-back barbs.
bm = bmesh.new()
cylinder_x(bm, 0.190, 0.200, 0.0062, z=SZ, seg=12)
cylinder_x(bm, 0.200, 0.240, 0.0085, z=SZ, seg=4, radius_end=0.0)
for side in (-1, 1):
    tube(bm, [Vector((0.214, side * 0.004, SZ)), Vector((0.198, side * 0.011, SZ)),
              Vector((0.190, side * 0.013, SZ))], 0.0022, seg=5)
spear_parts.append(make_object("Spear Head", bm, [STEEL], smooth=False))

# Bright tail vanes so the shot reads against the water.
bm = bmesh.new()
for angle in (0, math.pi / 2, math.pi, 3 * math.pi / 2):
    rot = Matrix.Translation((0, 0, SZ)) @ Matrix.Rotation(angle, 4, "X")
    outline = [Vector((-0.128, 0, 0.004)), Vector((-0.100, 0, 0.004)),
               Vector((-0.112, 0, 0.014)), Vector((-0.132, 0, 0.016))]
    verts = [bm.verts.new(rot @ p) for p in outline]
    face = bm.faces.new(verts)
    bmesh.ops.solidify(bm, geom=[face], thickness=0.0015)
spear_parts.append(make_object("Spear Vanes", bm, [RUBBER], smooth=False))
bm = bmesh.new()
cylinder_x(bm, -0.140, -0.128, 0.0055, z=SZ, seg=12, radius_end=0.0045)
spear_parts.append(make_object("Spear Nock", bm, [ACCENT]))


def join(objects, name):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    obj.data.name = name
    return obj


gun = join(gun_parts, "Harpoon Gun")
spear = join(spear_parts, "Harpoon Spear")

# Normalise both together so the loaded gun's longest side hits the target.
coords = [o.matrix_world @ v.co for o in (gun, spear) for v in o.data.vertices]
lo = Vector((min(c.x for c in coords), min(c.y for c in coords), min(c.z for c in coords)))
hi = Vector((max(c.x for c in coords), max(c.y for c in coords), max(c.z for c in coords)))
factor = TARGET_LONGEST / max(hi - lo)
centre = (lo + hi) / 2
for obj in (gun, spear):
    obj.data.transform(Matrix.Scale(factor, 4) @ Matrix.Translation(-centre))
    obj.data.update()

# Give the spear its own origin at the shaft centre so it can be launched cleanly.
spear_centre = sum((v.co for v in spear.data.vertices), Vector()) / len(spear.data.vertices)
spear.data.transform(Matrix.Translation(-spear_centre))
spear.location = spear_centre

bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
bpy.ops.object.select_all(action="DESELECT")
gun.select_set(True)
spear.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=GLB_PATH, export_format="GLB", use_selection=True, export_materials="EXPORT",
    export_animations=False, export_cameras=False, export_lights=False,
)
print(f"[harpoon] size {tuple(round(v, 3) for v in (hi - lo) * factor)} m, target longest {TARGET_LONGEST:.3f} m")

# --- Standalone projectile: the spear alone, same scale, centred at the origin.
bpy.data.objects.remove(gun, do_unlink=True)
spear.location = (0, 0, 0)
bpy.ops.wm.save_as_mainfile(filepath=SPEAR_BLEND_PATH)
bpy.ops.object.select_all(action="DESELECT")
spear.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=SPEAR_GLB_PATH, export_format="GLB", use_selection=True, export_materials="EXPORT",
    export_animations=False, export_cameras=False, export_lights=False,
)
print(f"[harpoon-spear] dims {tuple(round(d, 3) for d in spear.dimensions)} m (points along +X)")
