"""Build the collectible trash props: plastic bottle, broken laptop, fishing net.

Run headless from the repository root:

    blender --background --python assets/scripts/create_trash_items.py

Outputs, for each prop, an editable .blend and a static .glb in assets/:
    trash-bottle   longest side 0.25 x cat  (cat = 1.1 m -> 0.275 m)
    trash-laptop   longest side 0.33 x cat  (-> 0.363 m)
    trash-net      longest side 0.66 x cat  (-> 0.726 m)
    trash-can      longest side 0.15 x cat  (-> 0.165 m), dented "Meow Cola" can

The cat's game-scale length (1.1 m) comes from study/all-assets/src/assets.js.
Every prop is normalised so its longest bounding-box side matches the target
exactly, with its origin at the bounding-box centre. Blender +Z is up.
"""

import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ASSET_DIR = os.path.join(ROOT, "assets")

CAT_LENGTH = 1.1  # metres, longest side of the swimming cat in game scale
TARGETS = {
    "trash-bottle": 0.25 * CAT_LENGTH,
    "trash-laptop": 0.33 * CAT_LENGTH,
    "trash-net": 0.66 * CAT_LENGTH,
    "trash-can": 0.15 * CAT_LENGTH,
}


# --------------------------------------------------------------------------- #
# Shared helpers
# --------------------------------------------------------------------------- #
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, color, roughness=0.55, metallic=0.0, alpha=1.0, transmission=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, alpha)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Alpha"].default_value = alpha
    shader.inputs["Transmission Weight"].default_value = transmission
    if alpha < 1:
        mat.surface_render_method = "DITHERED"
    return mat


def mesh_object(collection, name, bm, materials, smooth=True):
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


def lathe(bm, profile, segments=32):
    """Revolve (radius, z) points around Z. Returns rows of verts."""
    rows = []
    for radius, z in profile:
        row = []
        for s in range(segments):
            a = 2 * math.pi * s / segments
            row.append(bm.verts.new((radius * math.cos(a), radius * math.sin(a), z)))
        rows.append(row)
    for r in range(len(rows) - 1):
        for s in range(segments):
            n = (s + 1) % segments
            bm.faces.new((rows[r][s], rows[r][n], rows[r + 1][n], rows[r + 1][s]))
    return rows


def cap(bm, row, z, flip=False):
    centre = bm.verts.new((0, 0, z))
    for s in range(len(row)):
        n = (s + 1) % len(row)
        face = (centre, row[n], row[s]) if not flip else (centre, row[s], row[n])
        bm.faces.new(face)


def box(bm, size, centre=(0, 0, 0), matrix=None):
    geom = bmesh.ops.create_cube(bm, size=1.0)
    m = Matrix.Translation(centre) @ Matrix.Diagonal((*size, 1))
    if matrix is not None:
        m = matrix @ m
    bmesh.ops.transform(bm, matrix=m, verts=geom["verts"])
    return geom


def finish(collection, stem):
    """Join, centre, scale to target, save .blend and export .glb."""
    bpy.ops.object.select_all(action="DESELECT")
    objects = [o for o in collection.objects if o.type == "MESH"]
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    prop = bpy.context.view_layer.objects.active
    prop.name = stem
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    prop.location = (0, 0, 0)
    longest = max(prop.dimensions)
    factor = TARGETS[stem] / longest
    prop.scale = (factor, factor, factor)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    blend_path = os.path.join(ASSET_DIR, f"{stem}.blend")
    glb_path = os.path.join(ASSET_DIR, f"{stem}.glb")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_materials="EXPORT",
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )
    dims = tuple(round(d, 3) for d in prop.dimensions)
    print(f"[{stem}] dims {dims} m, target longest {TARGETS[stem]:.3f} m, "
          f"tris {sum(len(p.vertices) - 2 for p in prop.data.polygons)}")


def new_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


# --------------------------------------------------------------------------- #
# Plastic bottle (floats on the surface)
# --------------------------------------------------------------------------- #
def build_bottle():
    reset_scene()
    col = new_collection("Trash Bottle - export")
    plastic = make_material("Bottle Plastic", (0.62, 0.86, 0.95), roughness=0.08,
                            alpha=0.55, transmission=0.6)
    label = make_material("Bottle Label", (0.10, 0.45, 0.85), roughness=0.5)
    label_stripe = make_material("Bottle Label Stripe", (0.95, 0.95, 0.92), roughness=0.5)
    cap_mat = make_material("Bottle Cap", (0.08, 0.32, 0.75), roughness=0.4)

    # Body: (radius, z), bottle 0.25 m tall before normalisation (unit = metres).
    profile = [
        (0.012, 0.000), (0.028, 0.002), (0.033, 0.010), (0.034, 0.030),
        (0.031, 0.040), (0.034, 0.050), (0.034, 0.150), (0.031, 0.158),
        (0.034, 0.166), (0.033, 0.178), (0.028, 0.195), (0.018, 0.210),
        (0.0125, 0.218), (0.0125, 0.226),
    ]
    bm = bmesh.new()
    rows = lathe(bm, profile, segments=32)
    cap(bm, rows[0], -0.001, flip=True)
    cap(bm, rows[-1], 0.226)
    # Petaloid feet: push five lobes of the base ring outward slightly.
    for r in (1, 2):
        for s, v in enumerate(rows[r]):
            lobe = 0.5 + 0.5 * math.cos(5 * 2 * math.pi * s / 32)
            v.co.xy *= 0.92 + 0.12 * lobe
    # A dent to show it is used trash.
    for v in bm.verts:
        d = (v.co - Vector((0.034, 0.0, 0.11))).length
        if d < 0.03:
            v.co.x -= 0.008 * (1 - d / 0.03) ** 2
    mesh_object(col, "Bottle Body", bm, [plastic])

    # Wrap-around label as a slightly larger band.
    bm = bmesh.new()
    rows = lathe(bm, [(0.0352, 0.075), (0.0352, 0.135)], segments=32)
    for face in bm.faces:
        z = face.calc_center_median().z
        face.material_index = 0
    for v in bm.verts:
        d = (v.co - Vector((0.0352, 0.0, 0.11))).length
        if d < 0.03:
            v.co.x -= 0.008 * (1 - d / 0.03) ** 2
    mesh_object(col, "Bottle Label", bm, [label])
    bm = bmesh.new()
    lathe(bm, [(0.0356, 0.098), (0.0356, 0.108)], segments=32)
    for v in bm.verts:
        d = (v.co - Vector((0.0356, 0.0, 0.11))).length
        if d < 0.03:
            v.co.x -= 0.008 * (1 - d / 0.03) ** 2
    mesh_object(col, "Bottle Label Stripe", bm, [label_stripe])

    # Neck ring + ridged cap.
    bm = bmesh.new()
    rows = lathe(bm, [(0.0125, 0.214), (0.0175, 0.215), (0.0175, 0.219), (0.0125, 0.220)], 24)
    mesh_object(col, "Bottle Neck Ring", bm, [cap_mat])
    bm = bmesh.new()
    cap_profile = [(0.0145, 0.222), (0.0150, 0.224), (0.0150, 0.246), (0.0140, 0.250)]
    rows = lathe(bm, cap_profile, segments=36)
    for r in (1, 2):
        for s, v in enumerate(rows[r]):
            if s % 2:
                v.co.xy *= 0.94
    cap(bm, rows[-1], 0.250)
    cap(bm, rows[0], 0.222, flip=True)
    mesh_object(col, "Bottle Cap", bm, [cap_mat], smooth=False)

    # Lie it on its side, as it floats.
    for obj in col.objects:
        obj.rotation_euler = (0, math.radians(90), math.radians(8))
    finish(col, "trash-bottle")


# --------------------------------------------------------------------------- #
# Broken laptop (sunk trash)
# --------------------------------------------------------------------------- #
def build_laptop():
    reset_scene()
    col = new_collection("Trash Laptop - export")
    shell = make_material("Laptop Shell", (0.42, 0.44, 0.47), roughness=0.35, metallic=0.75)
    keys = make_material("Laptop Keys", (0.05, 0.05, 0.06), roughness=0.6)
    deck = make_material("Laptop Deck", (0.20, 0.21, 0.23), roughness=0.5, metallic=0.4)
    screen = make_material("Laptop Screen", (0.03, 0.05, 0.07), roughness=0.12)
    crack = make_material("Screen Crack", (0.70, 0.82, 0.88), roughness=0.2)
    rust = make_material("Laptop Rust", (0.45, 0.24, 0.10), roughness=0.9)
    algae = make_material("Laptop Algae", (0.22, 0.45, 0.18), roughness=0.95)
    barnacle = make_material("Barnacle", (0.82, 0.78, 0.68), roughness=0.85)

    W, D, T = 0.33, 0.23, 0.012  # width, depth, base thickness
    # Base.
    bm = bmesh.new()
    box(bm, (W, D, T), (0, 0, T / 2))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.004, segments=2, affect="EDGES")
    mesh_object(col, "Laptop Base", bm, [shell], smooth=False)

    # Deck inset, keyboard keys, touchpad.
    bm = bmesh.new()
    box(bm, (W - 0.02, D - 0.02, 0.002), (0, 0, T + 0.001))
    mesh_object(col, "Laptop Deck", bm, [deck], smooth=False)
    bm = bmesh.new()
    rng = random.Random(7)
    key = 0.017
    for row in range(5):
        for colm in range(14):
            if rng.random() < 0.08:
                continue  # missing keys
            x = -W / 2 + 0.03 + colm * (key + 0.003) + (row % 2) * 0.004
            y = 0.075 - row * (key + 0.003)
            tilt = Matrix.Rotation(rng.uniform(-0.12, 0.12), 4, "X") if rng.random() < 0.15 else None
            box(bm, (key, key, 0.003), (x, y, T + 0.0035),
                matrix=None if tilt is None else Matrix.Translation((x, y, T + 0.0035)) @ tilt @ Matrix.Translation((-x, -y, -(T + 0.0035))))
    # Space bar.
    box(bm, (0.11, key, 0.003), (0, 0.075 - 5 * (key + 0.003), T + 0.0035))
    mesh_object(col, "Laptop Keys", bm, [keys], smooth=False)
    bm = bmesh.new()
    box(bm, (0.09, 0.055, 0.001), (0, -0.075, T + 0.0025))
    mesh_object(col, "Laptop Touchpad", bm, [shell], smooth=False)

    # Lid, hinged at the back edge, opened ~105 degrees and slightly skewed.
    hinge_y = D / 2
    lid_matrix = (
        Matrix.Translation((0, hinge_y, T))
        @ Matrix.Rotation(math.radians(-105), 4, "X")
        @ Matrix.Rotation(math.radians(3), 4, "Y")
    )
    bm = bmesh.new()
    box(bm, (W, D, 0.008), (0, -D / 2, 0.004))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.003, segments=2, affect="EDGES")
    bmesh.ops.transform(bm, matrix=lid_matrix, verts=bm.verts)
    mesh_object(col, "Laptop Lid", bm, [shell], smooth=False)
    bm = bmesh.new()
    box(bm, (W - 0.024, D - 0.03, 0.001), (0, -D / 2 - 0.003, -0.0005))
    bmesh.ops.transform(bm, matrix=lid_matrix, verts=bm.verts)
    mesh_object(col, "Laptop Screen", bm, [screen], smooth=False)

    # Crack lines on the screen: thin slivers radiating from an impact point.
    bm = bmesh.new()
    impact = Vector((0.06, -0.09, -0.0012))
    for i in range(9):
        a = rng.uniform(0, 2 * math.pi)
        length = rng.uniform(0.04, 0.11)
        p = impact.copy()
        for _ in range(3):
            a += rng.uniform(-0.5, 0.5)
            q = p + Vector((math.cos(a), math.sin(a), 0)) * length / 3
            q.x = max(min(q.x, W / 2 - 0.015), -W / 2 + 0.015)
            q.y = max(min(q.y, -0.018), -D + 0.018)
            side = Vector((-(q - p).y, (q - p).x, 0)).normalized() * 0.0009
            verts = [bm.verts.new(v) for v in (p - side, q - side * 0.4, q + side * 0.4, p + side)]
            bm.faces.new(verts)
            p = q
    bmesh.ops.transform(bm, matrix=lid_matrix, verts=bm.verts)
    mesh_object(col, "Screen Cracks", bm, [crack], smooth=False)

    # Rust and algae patches (flat blobs), barnacles (small cones).
    def blob(bm, centre, radius, z_matrix=None, seg=10):
        verts = []
        for s in range(seg):
            a = 2 * math.pi * s / seg
            r = radius * rng.uniform(0.6, 1.0)
            verts.append(bm.verts.new(Vector(centre) + Vector((math.cos(a) * r, math.sin(a) * r, 0))))
        bm.faces.new(verts)

    bm = bmesh.new()
    blob(bm, (-0.13, -0.08, T + 0.0003), 0.022)
    blob(bm, (0.14, 0.09, T + 0.0003), 0.015)
    mesh_object(col, "Rust Patches", bm, [rust], smooth=False)
    bm = bmesh.new()
    blob(bm, (-0.15, 0.10, T + 0.0004), 0.02)
    blob(bm, (0.12, -0.10, T + 0.0004), 0.016)
    blob(bm, (-0.11, -0.19, 0.0012), 0.03)  # on the lid back (pre-transform space)
    for v in bm.verts[-10:]:
        v.co = lid_matrix @ (v.co - Vector((0, 0, 0.0002)) + Vector((0, 0, 0.0092)))
    mesh_object(col, "Algae Patches", bm, [algae], smooth=False)

    bm = bmesh.new()
    spots = [(-0.150, -0.095, T), (-0.140, -0.105, T), (0.150, 0.100, T), (0.155, -0.10, T)]
    for x, y, z in spots:
        geom = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=8,
                                     radius1=0.006, radius2=0.0025, depth=0.006)
        bmesh.ops.translate(bm, vec=(x, y, z + 0.003), verts=geom["verts"])
    mesh_object(col, "Barnacles", bm, [barnacle], smooth=False)

    finish(col, "trash-laptop")


# --------------------------------------------------------------------------- #
# Fishing net (tangled clump with floats)
# --------------------------------------------------------------------------- #
def build_net():
    reset_scene()
    col = new_collection("Trash Net - export")
    net_mat = make_material("Net Twine", (0.15, 0.55, 0.45), roughness=0.8)
    rope_mat = make_material("Net Rope", (0.78, 0.62, 0.32), roughness=0.9)
    float_mat = make_material("Net Float", (0.95, 0.42, 0.08), roughness=0.5)
    weed_mat = make_material("Seaweed", (0.25, 0.40, 0.12), roughness=0.95)
    rng = random.Random(11)

    # Draped mesh: a square grid crumpled into a loose bundle.
    size, cells = 0.72, 18
    bm = bmesh.new()
    grid = []
    for i in range(cells + 1):
        row = []
        for j in range(cells + 1):
            u, v = i / cells - 0.5, j / cells - 0.5
            x, y = u * size, v * size * 0.75
            r = math.hypot(u, v)
            # Sag in the middle, lifted corners, plus folds.
            z = 0.10 * math.cos(r * math.pi) - 0.06
            z += 0.035 * math.sin(u * 9.0 + 1.3) * math.cos(v * 7.0)
            z += rng.uniform(-0.008, 0.008)
            # Bunch the net toward the centre along X (gathered by the rope).
            x *= 1.0 - 0.25 * math.exp(-(v * 4) ** 2)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    for i in range(cells):
        for j in range(cells):
            if rng.random() < 0.04:
                continue  # torn holes
            bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
    # Keep plain coordinates: the BMesh (and its verts) is freed by mesh_object.
    grid = [[v.co.copy() for v in row] for row in grid]
    net = mesh_object(col, "Net Mesh", bm, [net_mat], smooth=False)
    wire = net.modifiers.new("Twine", "WIREFRAME")
    wire.thickness = 0.004
    wire.use_even_offset = True
    wire.use_replace = True
    bpy.context.view_layer.objects.active = net
    net.select_set(True)
    bpy.ops.object.modifier_apply(modifier=wire.name)
    net.select_set(False)

    # Head rope along one edge, with floats threaded onto it.
    edge = [grid[i][cells] +Vector((0, 0.006, 0.004)) for i in range(cells + 1)]
    curve_data = bpy.data.curves.new("Head Rope", "CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = 0.007
    curve_data.bevel_resolution = 2
    spline = curve_data.splines.new("POLY")
    # Loose tail hanging off the end.
    tail = [edge[-1] + Vector((0.03 * k, 0.02 * k, -0.03 * k * k)) for k in range(1, 5)]
    points = edge + tail
    spline.points.add(len(points) - 1)
    for p, co in zip(spline.points, points):
        p.co = (*co, 1)
    rope = bpy.data.objects.new("Head Rope", curve_data)
    rope.data.materials.append(rope_mat)
    col.objects.link(rope)
    bpy.context.view_layer.objects.active = rope
    rope.select_set(True)
    bpy.ops.object.convert(target="MESH")
    rope.select_set(False)

    bm = bmesh.new()
    for idx in (2, 8, 14):
        centre = edge[idx]
        geom = bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1.0)
        bmesh.ops.transform(
            bm,
            matrix=Matrix.Translation(centre) @ Matrix.Diagonal((0.035, 0.022, 0.022, 1)),
            verts=geom["verts"],
        )
    mesh_object(col, "Net Floats", bm, [float_mat])

    # A few seaweed strands caught in the mesh.
    bm = bmesh.new()
    for _ in range(5):
        i, j = rng.randrange(2, cells - 2), rng.randrange(2, cells - 2)
        base = grid[i][j]
        prev = None
        for k in range(6):
            t = k / 5
            w = 0.012 * (1 - t) + 0.002
            c = base + Vector((0.02 * math.sin(t * 5 + i), 0.015 * t, -0.07 * t))
            pair = (bm.verts.new(c + Vector((-w, 0, 0))), bm.verts.new(c + Vector((w, 0, 0))))
            if prev:
                bm.faces.new((prev[0], prev[1], pair[1], pair[0]))
            prev = pair
    mesh_object(col, "Seaweed", bm, [weed_mat])

    finish(col, "trash-net")


# --------------------------------------------------------------------------- #
# Dented soda can, "Meow Cola"
# --------------------------------------------------------------------------- #
CAN_R, CAN_H = 0.033, 0.122
DENTS = [  # (angle around Z, height, radius of influence, depth)
    (math.radians(200), 0.060, 0.036, 0.019),
    (math.radians(150), 0.098, 0.020, 0.009),
]


def dent(co):
    """Push a point toward the can axis near the dents, with crinkles."""
    a = math.atan2(co.y, co.x)
    r = co.xy.length
    if r < 1e-6:
        return co
    push = 0.0
    for angle, z, radius, depth in DENTS:
        da = math.atan2(math.sin(a - angle), math.cos(a - angle)) * CAN_R
        d = math.hypot(da, co.z - z)
        if d < radius:
            falloff = (1 - d / radius) ** 2
            crinkle = 1 + 0.35 * math.sin(da * 260) * math.sin((co.z - z) * 220)
            push += depth * falloff * crinkle
    # Crushed top: tilt and squash the upper rim a little.
    if co.z > CAN_H - 0.02:
        t = (co.z - (CAN_H - 0.02)) / 0.02
        co.z -= 0.004 * t * (1 + math.cos(a - math.radians(200)))
    co.x -= math.cos(a) * push
    co.y -= math.sin(a) * push
    return co


def build_can():
    reset_scene()
    col = new_collection("Trash Can - export")
    red = make_material("Can Red", (0.72, 0.04, 0.05), roughness=0.3, metallic=0.6)
    alu = make_material("Can Aluminium", (0.78, 0.79, 0.80), roughness=0.25, metallic=1.0)
    white = make_material("Can Lettering", (0.97, 0.96, 0.92), roughness=0.35)
    scratch = make_material("Can Scratch", (0.62, 0.63, 0.64), roughness=0.4, metallic=1.0)
    rng = random.Random(5)

    # Body: aluminium bottom and top shoulders, red printed middle.
    rows_z = [i / 40 for i in range(41)]
    profile = []
    for t in rows_z:
        z = t * CAN_H
        if z < 0.008:
            r = CAN_R * (0.80 + 0.20 * (z / 0.008) ** 0.5)
        elif z > CAN_H - 0.012:
            r = CAN_R * (1 - 0.18 * ((z - (CAN_H - 0.012)) / 0.012) ** 1.5)
        else:
            r = CAN_R
        profile.append((r, z))
    bm = bmesh.new()
    rows = lathe(bm, profile, segments=48)
    cap(bm, rows[0], 0.004, flip=True)  # concave base
    # Top lid sits slightly below the rim.
    top_r = profile[-1][0]
    lid_rows = lathe(bm, [(top_r, CAN_H), (top_r * 0.92, CAN_H + 0.002), (top_r * 0.88, CAN_H - 0.003)], 48)
    cap(bm, lid_rows[-1], CAN_H - 0.003)
    for v in bm.verts:
        dent(v.co)
    for face in bm.faces:
        z = face.calc_center_median().z
        face.material_index = 0 if 0.010 < z < CAN_H - 0.012 else 1
    mesh_object(col, "Can Body", bm, [red, alu])

    # Pull tab on the lid.
    bm = bmesh.new()
    box(bm, (0.018, 0.009, 0.0012), (0.006, 0, CAN_H - 0.001))
    geom = bmesh.ops.create_circle(bm, cap_ends=True, segments=12, radius=0.0035)
    bmesh.ops.translate(bm, vec=(-0.008, 0, CAN_H + 0.0003), verts=geom["verts"])
    for v in bm.verts:
        dent(v.co)
    mesh_object(col, "Can Tab", bm, [alu], smooth=False)

    # Lettering: text mesh wrapped onto the can, opposite the main dent.
    def wrapped_text(body, size, centre_z, centre_angle, name):
        curve = bpy.data.curves.new(name, "FONT")
        curve.body = body
        curve.size = size
        curve.extrude = 0.0006
        curve.align_x = "CENTER"
        curve.align_y = "CENTER"
        curve.font = bpy.data.fonts.load("<builtin>") if not bpy.data.fonts else bpy.data.fonts[0]
        if body.isupper():
            curve.space_character = 1.05
        obj = bpy.data.objects.new(name, curve)
        col.objects.link(obj)
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.convert(target="MESH")
        obj.select_set(False)
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 0.003],
                                  cuts=2, use_grid_fill=False)
        for v in bm.verts:
            tx, ty, tz = v.co
            angle = centre_angle + tx / CAN_R
            radius = CAN_R + 0.0004 + tz
            v.co = Vector((radius * math.cos(angle), radius * math.sin(angle), centre_z + ty))
            dent(v.co)
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.materials.clear()
        obj.data.materials.append(white)
        return obj

    front = math.radians(20)
    wrapped_text("Meow", 0.030, 0.072, front, "Can Text Meow")
    wrapped_text("COLA", 0.017, 0.045, front, "Can Text Cola")

    # White swoosh band and a small paw print under the name.
    bm = bmesh.new()
    seg = 40
    prev = None
    for i in range(seg + 1):
        t = i / seg
        angle = front - 1.5 + 3.0 * t
        z = 0.030 + 0.006 * math.sin(t * math.pi * 2)
        w = 0.0018 + 0.0018 * math.sin(t * math.pi)
        r = CAN_R + 0.0003
        pair = [bm.verts.new((r * math.cos(angle), r * math.sin(angle), z + o)) for o in (-w, w)]
        if prev:
            bm.faces.new((prev[0], pair[0], pair[1], prev[1]))
        prev = pair
    for cx, cz, rad in [(0.0, 0.0, 0.0032), (-0.004, 0.0045, 0.0014), (-0.0013, 0.006, 0.0014),
                        (0.0013, 0.006, 0.0014), (0.004, 0.0045, 0.0014)]:
        ring = []
        for s in range(10):
            a = 2 * math.pi * s / 10
            tx, tz = cx + math.cos(a) * rad, 0.095 + cz + math.sin(a) * rad
            angle = front + 0.6 + tx / CAN_R
            r = CAN_R + 0.0004
            ring.append(bm.verts.new((r * math.cos(angle), r * math.sin(angle), tz)))
        bm.faces.new(ring)
    for v in bm.verts:
        dent(v.co)
    mesh_object(col, "Can Swoosh", bm, [white])

    # Scratches where the paint wore off, around the dent.
    bm = bmesh.new()
    for _ in range(7):
        angle = math.radians(200) + rng.uniform(-0.8, 0.8)
        z = rng.uniform(0.03, 0.10)
        length = rng.uniform(0.006, 0.016)
        tilt = rng.uniform(-0.6, 0.6)
        quad = []
        for da, dz in ((0, -0.0006), (length, -0.0006), (length, 0.0006), (0, 0.0006)):
            a = angle + da * math.cos(tilt) / CAN_R
            r = CAN_R + 0.0003
            quad.append(bm.verts.new((r * math.cos(a), r * math.sin(a), z + dz + da * math.sin(tilt))))
        bm.faces.new(quad)
    for v in bm.verts:
        dent(v.co)
    mesh_object(col, "Can Scratches", bm, [scratch], smooth=False)

    finish(col, "trash-can")


build_bottle()
build_laptop()
build_net()
build_can()
