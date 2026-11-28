"""Build the stylized reef shark used by study/shark-reef.

Run headless from the repository root:

    blender --background --python assets/scripts/create_reef_shark.py

Outputs assets/reef-shark.blend (editable) and assets/reef-shark.glb (animated).
The shark points along +X (nose) with Blender +Z up. An armature drives a
spine -> tail chain, a hinged lower jaw, two eye pivots and two nictitating
membranes; the single action "Shark Swim - jaw and tail" loops the tail swish
twice and opens/closes the jaw once over two seconds. The eyes counter the head
sway, lock forward before the bite and roll back while the membrane covers them
at full gape. Both jaws carry a functional row of serrated blade teeth plus a
folded reserve row behind it.
"""

import math
import os

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ASSET_DIR = os.path.join(ROOT, "assets")
BLEND_PATH = os.path.join(ASSET_DIR, "reef-shark.blend")
GLB_PATH = os.path.join(ASSET_DIR, "reef-shark.glb")

ACTION_NAME = "Shark Swim - jaw and tail"
FPS = 24
CLIP_FRAMES = 48  # two seconds

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
scene.frame_start = 1
scene.frame_end = CLIP_FRAMES + 1

collection = bpy.data.collections.new("Reef Shark - export")
scene.collection.children.link(collection)


# --------------------------------------------------------------------------- #
# Materials
# --------------------------------------------------------------------------- #
def make_material(name, color, roughness=0.55, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return mat


SKIN = make_material("Shark Skin", (0.30, 0.42, 0.50), roughness=0.5)
BELLY = make_material("Shark Belly", (0.86, 0.88, 0.85), roughness=0.6)
FIN = make_material("Shark Fin", (0.24, 0.34, 0.42), roughness=0.5)
FIN_TIP = make_material("Reef Fin Tip", (0.07, 0.09, 0.11), roughness=0.45)
MOUTH = make_material("Shark Mouth", (0.42, 0.08, 0.10), roughness=0.7)
GUM = make_material("Shark Gum", (0.58, 0.20, 0.22), roughness=0.55)
TONGUE = make_material("Shark Tongue", (0.62, 0.26, 0.27), roughness=0.6)
THROAT = make_material("Shark Throat", (0.08, 0.015, 0.02), roughness=0.9)
TOOTH = make_material("Shark Tooth", (0.96, 0.95, 0.89), roughness=0.25)
EYEBALL = make_material("Shark Eyeball", (0.05, 0.06, 0.07), roughness=0.1)
IRIS = make_material("Shark Iris", (0.46, 0.38, 0.10), roughness=0.12)
PUPIL = make_material("Shark Pupil", (0.004, 0.004, 0.005), roughness=0.05)
EYE_SOCKET = make_material("Shark Eye Socket", (0.21, 0.30, 0.36), roughness=0.55)
MEMBRANE = make_material("Shark Nictitating Membrane", (0.52, 0.58, 0.60), roughness=0.35)


# --------------------------------------------------------------------------- #
# Mesh helpers (everything is built directly in world/armature space)
# --------------------------------------------------------------------------- #
def mesh_object(name, bm, materials, smooth=True):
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


def catmull_rom(points, t):
    """Sample a list of equally spaced tuples with Catmull-Rom interpolation."""
    count = len(points) - 1
    position = min(max(t, 0.0), 1.0) * count
    index = min(int(position), count - 1)
    local = position - index
    p0 = points[max(index - 1, 0)]
    p1 = points[index]
    p2 = points[index + 1]
    p3 = points[min(index + 2, count)]
    result = []
    for a, b, c, d in zip(p0, p1, p2, p3):
        result.append(
            0.5
            * (
                2 * b
                + (-a + c) * local
                + (2 * a - 5 * b + 4 * c - d) * local**2
                + (-a + 3 * b - 3 * c + d) * local**3
            )
        )
    return result


# (x, half width, half height, centre z) from nose tip to caudal peduncle.
BODY_PROFILE = [
    (1.56, 0.012, 0.010, 0.020),
    (1.45, 0.110, 0.085, 0.025),
    (1.25, 0.215, 0.170, 0.035),
    (1.00, 0.290, 0.245, 0.045),
    (0.60, 0.345, 0.315, 0.050),
    (0.20, 0.335, 0.305, 0.055),
    (-0.20, 0.280, 0.260, 0.060),
    (-0.60, 0.180, 0.180, 0.070),
    (-0.90, 0.100, 0.115, 0.080),
    (-1.18, 0.055, 0.075, 0.090),
]


def body_section(t):
    x, width, height, centre = catmull_rom(BODY_PROFILE, t)
    return x, max(width, 0.004), max(height, 0.004), centre


def build_body():
    bm = bmesh.new()
    rings, segments = 46, 32
    grid = []
    for ring in range(rings):
        x, width, height, centre = body_section(ring / (rings - 1))
        row = []
        for segment in range(segments):
            angle = 2 * math.pi * segment / segments
            sin_a = math.sin(angle)
            # Slightly flattened belly, fuller back.
            z = centre + height * sin_a * (0.78 if sin_a < 0 else 1.0)
            row.append(bm.verts.new((x, width * math.cos(angle), z)))
        grid.append(row)
    for ring in range(rings - 1):
        for segment in range(segments):
            nxt = (segment + 1) % segments
            bm.faces.new(
                (
                    grid[ring][segment],
                    grid[ring + 1][segment],
                    grid[ring + 1][nxt],
                    grid[ring][nxt],
                )
            )
    nose = bm.verts.new((BODY_PROFILE[0][0] + 0.012, 0, BODY_PROFILE[0][3]))
    tail = bm.verts.new((BODY_PROFILE[-1][0] - 0.02, 0, BODY_PROFILE[-1][3]))
    for segment in range(segments):
        nxt = (segment + 1) % segments
        bm.faces.new((nose, grid[0][segment], grid[0][nxt]))
        bm.faces.new((tail, grid[-1][nxt], grid[-1][segment]))
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # Countershading: pale belly material on downward-facing faces.
    for face in bm.faces:
        face.material_index = 1 if face.normal.z < -0.38 else 0
    return mesh_object("Shark Body", bm, [SKIN, BELLY])


def build_fin(name, outline, thickness, materials, tip_from=None):
    """Extrude a planar outline into a thin fin with tapered edges."""
    bm = bmesh.new()
    points = [Vector(p) for p in outline]
    normal = Vector((0, 0, 0))
    for index, current in enumerate(points):
        nxt = points[(index + 1) % len(points)]
        normal += (current - points[0]).cross(nxt - points[0])
    normal.normalize()
    centre = sum(points, Vector()) / len(points)
    front, back, rim = [], [], []
    for point in points:
        # Edges are thinner than the middle, giving a soft fin cross-section.
        inset = point.lerp(centre, 0.18)
        front.append(bm.verts.new(inset + normal * thickness))
        back.append(bm.verts.new(inset - normal * thickness))
        rim.append(bm.verts.new(point))
    count = len(points)
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    for index in range(count):
        nxt = (index + 1) % count
        bm.faces.new((front[index], rim[index], rim[nxt], front[nxt]))
        bm.faces.new((rim[index], back[index], back[nxt], rim[nxt]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if tip_from is not None:
        axis, threshold = tip_from
        for face in bm.faces:
            if face.calc_center_median()[axis] * (1 if threshold > 0 else -1) > abs(threshold):
                face.material_index = 1
    return mesh_object(name, bm, materials)


def build_ellipsoid(name, centre, radii, material, segments=24, rings=14):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=1.0)
    for vert in bm.verts:
        vert.co = Vector(
            (
                centre[0] + vert.co.x * radii[0],
                centre[1] + vert.co.y * radii[1],
                centre[2] + vert.co.z * radii[2],
            )
        )
    return mesh_object(name, bm, [material])


# --------------------------------------------------------------------------- #
# Jaws: a U-shaped cartilage bar with lip, gum ridge and a mouth trough
# --------------------------------------------------------------------------- #
# Spoke profile from the jaw centre line outward and back: (rho, v, material).
# rho is the fraction of the local jaw radius, v is depth into the jaw body
# (negative = toward the opposing jaw). Materials index [SKIN, BELLY, GUM, MOUTH];
# the material belongs to the segment that starts at that point.
JAW_PROFILE = [
    (0.00, 0.30, 3),  # trough centre (tongue / palate)
    (0.30, 0.28, 3),
    (0.55, 0.20, 3),
    (0.72, 0.02, 2),  # inner gum wall, reserve teeth lie here
    (0.82, -0.10, 2),
    (0.88, -0.13, 2),  # gum crest: functional tooth row
    (0.94, -0.10, 2),
    (0.985, -0.03, 0),  # lip
    (1.00, 0.10, 1),
    (0.98, 0.35, 1),
    (0.90, 0.62, 1),
    (0.72, 0.85, 1),
    (0.40, 0.98, 1),
    (0.00, 1.00, 1),  # jaw underside centre
]
RIDGE = (0.88, -0.13)
RESERVE = (0.80, -0.07)


class Jaw:
    """U-shaped jaw opening toward +X: a dome around (cx, 0) plus straight arms."""

    def __init__(self, cx, depth, half_width, back_x, rim_z, height, facing):
        self.cx, self.depth, self.half_width = cx, depth, half_width
        self.back_x, self.rim_z, self.height = back_x, rim_z, height
        self.facing = facing  # +1: jaw body above the rim (upper), -1: below (lower)
        # Arms taper toward the hinge so the jaw tucks into the head instead of ending in a slab.
        arm = []
        for i in range(8):
            f = i / 8
            ease = f * f * (3 - 2 * f)
            arm.append((back_x + (cx - back_x) * f, 0.82 + 0.18 * ease, 0.45 + 0.55 * ease))
        self.path = [((x, 0.0), (0.0, -half_width * w), k) for x, w, k in arm]
        for i in range(41):
            psi = -math.pi / 2 + math.pi * i / 40
            self.path.append(((cx, 0.0), (depth * math.cos(psi), half_width * math.sin(psi)), 1.0))
        self.path += [((x, 0.0), (0.0, half_width * w), k) for x, w, k in reversed(arm)]

    def point(self, index, rho, v):
        (cx, cy), (ox, oy), k = self.path[index]
        depth = v * self.height * (k if v > 0 else 1.0)
        return Vector((cx + ox * rho, cy + oy * rho, self.rim_z + self.facing * depth))

    def build(self, name, belly=True):
        bm = bmesh.new()
        grid = [[bm.verts.new(self.point(i, rho, v)) for rho, v, _ in JAW_PROFILE] for i in range(len(self.path))]
        for i in range(len(self.path) - 1):
            for j in range(len(JAW_PROFILE) - 1):
                face = bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
                mat = JAW_PROFILE[j][2]
                face.material_index = 0 if (mat == 1 and not belly) else mat
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
        filled = bmesh.ops.holes_fill(bm, edges=bm.edges, sides=0)
        for face in filled["faces"]:
            face.material_index = 3
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return mesh_object(name, bm, [SKIN, BELLY, GUM, MOUTH])

    def tooth_line(self, rho, v, margin=0.07):
        """Polyline along the gum at (rho, v), trimmed near the hinge."""
        points = []
        for index, (_, (ox, oy), _) in enumerate(self.path):
            p = self.point(index, rho, v)
            if p.x < self.back_x + margin:
                continue
            outward = Vector((ox, oy, 0)).normalized()
            if points and (p - points[-1][0]).length < 1e-7:
                continue
            points.append((p, outward))
        return points


def sample_polyline(points, count):
    """Evenly spaced samples: (position, tangent, outward, signed 0..1 from front)."""
    lengths = [0.0]
    for (a, _), (b, _) in zip(points, points[1:]):
        lengths.append(lengths[-1] + (b - a).length)
    total = lengths[-1]
    samples = []
    for k in range(count):
        target = total * (k + 0.5) / count
        seg = next(i for i in range(len(points) - 1) if lengths[i + 1] >= target)
        local = (target - lengths[seg]) / max(lengths[seg + 1] - lengths[seg], 1e-9)
        a, oa = points[seg]
        b, ob = points[seg + 1]
        tangent = (b - a).normalized()
        samples.append((a.lerp(b, local), tangent, oa.lerp(ob, local).normalized(), 2 * target / total - 1))
    return samples


def tooth_outline(length, half_width, lean, serration, steps=8):
    """Flat serrated blade (a along jaw, b toward the opposing jaw), root sunk in gum."""
    root = -0.25 * length
    pts = [(-half_width * 0.65, root)]
    for i in range(steps + 1):  # leading edge, base -> tip (slightly concave)
        s = i / steps
        a = -half_width * (1 - s) ** 1.25 + lean * s * s
        if 0 < i < steps and i % 2:
            a += serration * (1 - s)
        pts.append((a, length * s))
    for i in range(steps - 1, -1, -1):  # trailing edge, tip -> base (convex)
        s = i / steps
        a = half_width * (1 - s) ** 0.8 + lean * s * s
        if 0 < i < steps and i % 2:
            a -= serration * (1 - s)
        pts.append((a, length * s))
    pts.append((half_width * 0.65, root))
    return pts


def add_tooth(bm, base, tangent, axis, outline, thickness):
    blade_normal = tangent.cross(axis).normalized()
    rim = [base + tangent * a + axis * b for a, b in outline]
    centre = sum(rim, Vector()) / len(rim)
    front, back, edge = [], [], []
    for point in rim:
        inset = point.lerp(centre, 0.3)
        front.append(bm.verts.new(inset + blade_normal * thickness))
        back.append(bm.verts.new(inset - blade_normal * thickness))
        edge.append(bm.verts.new(point))
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    for i in range(len(rim)):
        n = (i + 1) % len(rim)
        bm.faces.new((front[i], edge[i], edge[n], front[n]))
        bm.faces.new((edge[i], back[i], back[n], edge[n]))


def build_teeth(name, jaw, rows):
    """rows: list of dicts (rho, v, count, length, width, lean, tilt, taper)."""
    bm = bmesh.new()
    toward_other_jaw = Vector((0, 0, -jaw.facing))
    for row in rows:
        line = jaw.tooth_line(row["rho"], row["v"])
        for base, tangent, outward, offset in sample_polyline(line, row["count"]):
            side = abs(offset)
            scale = 1.0 - row["taper"] * side**1.3
            inward = -outward
            axis = (toward_other_jaw * math.cos(row["tilt"]) + inward * math.sin(row["tilt"])).normalized()
            tan = (tangent - axis * tangent.dot(axis)).normalized()
            length = row["length"] * scale
            width = row["width"] * (0.75 + 0.25 * scale)
            outline = tooth_outline(length, width, row["lean"] * offset, width * 0.07)
            add_tooth(bm, base, tan, axis, outline, width * 0.2)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_object(name, bm, [TOOTH], smooth=False)


# --------------------------------------------------------------------------- #
# Eyes: eyeball + iris + slit pupil on a rotating pivot, socket rim, membrane
# --------------------------------------------------------------------------- #
def section_at_x(x):
    lo, hi = 0.0, 1.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if body_section(mid)[0] > x:
            lo = mid
        else:
            hi = mid
    return body_section((lo + hi) / 2)


def body_surface(x, angle, side):
    _, width, height, centre = section_at_x(x)
    sin_a = math.sin(angle)
    return Vector((x, side * width * math.cos(angle), centre + height * sin_a * (0.78 if sin_a < 0 else 1.0)))


def tangent_frame(normal):
    t1 = Vector((1, 0, 0))
    t1 = (t1 - normal * t1.dot(normal)).normalized()
    t2 = normal.cross(t1).normalized()
    if t2.z < 0:
        t2 = -t2
    return t1, t2


def add_cap(bm, centre, axis, radius, half_h, half_v, rings=6, segments=28):
    """Spherical cap around axis; elliptical outline with half-angles (half_h along X-ish, half_v up)."""
    t1, t2 = tangent_frame(axis)
    tip = bm.verts.new(centre + axis * radius)
    loops = []
    for ring in range(1, rings + 1):
        rho = ring / rings
        loop = []
        for seg in range(segments):
            phi = 2 * math.pi * seg / segments
            beta = rho * half_h * half_v / math.hypot(half_v * math.cos(phi), half_h * math.sin(phi))
            direction = axis * math.cos(beta) + (t1 * math.cos(phi) + t2 * math.sin(phi)) * math.sin(beta)
            loop.append(bm.verts.new(centre + direction * radius))
        loops.append(loop)
    faces = []
    for seg in range(segments):
        n = (seg + 1) % segments
        faces.append(bm.faces.new((tip, loops[0][seg], loops[0][n])))
        for ring in range(rings - 1):
            faces.append(bm.faces.new((loops[ring][seg], loops[ring + 1][seg], loops[ring + 1][n], loops[ring][n])))
    return faces


EYE_X, EYE_ANGLE, EYE_RADIUS = 1.13, 0.42, 0.036
LID_REST = 2.8  # radians the membrane sits rotated away (below/behind) the eye


def eye_placement(side):
    surface = body_surface(EYE_X, EYE_ANGLE, side)
    du = body_surface(EYE_X + 0.002, EYE_ANGLE, side) - body_surface(EYE_X - 0.002, EYE_ANGLE, side)
    dv = body_surface(EYE_X, EYE_ANGLE + 0.002, side) - body_surface(EYE_X, EYE_ANGLE - 0.002, side)
    normal = du.cross(dv).normalized()
    if normal.y * side < 0:
        normal = -normal
    return surface - normal * 0.30 * EYE_RADIUS, normal


def build_eye(name, centre, normal):
    bm = bmesh.new()
    sphere = bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=18, radius=EYE_RADIUS)
    bmesh.ops.translate(bm, vec=centre, verts=sphere["verts"])
    for face in add_cap(bm, centre, normal, EYE_RADIUS * 1.006, math.radians(50), math.radians(50)):
        face.material_index = 1
    for face in add_cap(bm, centre, normal, EYE_RADIUS * 1.013, math.radians(10), math.radians(27), rings=3):
        face.material_index = 2
    return mesh_object(name, bm, [EYEBALL, IRIS, PUPIL])


def build_eye_socket(name, centre, normal, segments=36, tube=10):
    """Raised rim around the eye, heavier on top like a brow."""
    bm = bmesh.new()
    t1, t2 = tangent_frame(normal)
    ring_centre = centre + normal * 0.25 * EYE_RADIUS
    major = 0.99 * EYE_RADIUS
    grid = []
    for i in range(segments):
        phi = 2 * math.pi * i / segments
        direction = t1 * math.cos(phi) + t2 * math.sin(phi)
        minor = EYE_RADIUS * (0.24 + 0.14 * max(math.sin(phi), 0) + 0.04 * max(-math.cos(phi), 0))
        row = []
        for j in range(tube):
            theta = 2 * math.pi * j / tube
            row.append(bm.verts.new(ring_centre + direction * (major + minor * math.cos(theta)) + normal * minor * math.sin(theta)))
        grid.append(row)
    for i in range(segments):
        for j in range(tube):
            a, b = grid[i], grid[(i + 1) % segments]
            bm.faces.new((a[j], b[j], b[(j + 1) % tube], a[(j + 1) % tube]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_object(name, bm, [EYE_SOCKET])


def build_membrane(name, centre, normal, side):
    bm = bmesh.new()
    rest = (Matrix.Rotation(-side * LID_REST, 3, "X") @ normal).normalized()
    add_cap(bm, centre, rest, EYE_RADIUS * 1.05, math.radians(72), math.radians(72), rings=8, segments=32)
    return mesh_object(name, bm, [MEMBRANE])


body = build_body()

dorsal = build_fin(
    "Dorsal Fin",
    [(0.52, 0, 0.30), (0.06, 0, 0.86), (-0.02, 0, 0.80), (0.02, 0, 0.42), (-0.12, 0, 0.28)],
    0.028,
    [FIN, FIN_TIP],
    tip_from=(2, 0.72),
)
second_dorsal = build_fin(
    "Second Dorsal Fin",
    [(-0.70, 0, 0.17), (-0.88, 0, 0.36), (-0.92, 0, 0.32), (-0.88, 0, 0.14)],
    0.016,
    [FIN],
)
anal = build_fin(
    "Anal Fin",
    [(-0.68, 0, 0.0), (-0.92, 0, -0.17), (-0.95, 0, -0.13), (-0.90, 0, 0.02)],
    0.016,
    [FIN],
)
caudal = build_fin(
    "Caudal Fin",
    [
        (-1.10, 0, 0.15),
        (-1.78, 0, 0.82),
        (-1.84, 0, 0.76),
        (-1.56, 0, 0.12),
        (-1.70, 0, -0.38),
        (-1.62, 0, -0.40),
        (-1.10, 0, 0.02),
    ],
    0.026,
    [FIN, FIN_TIP],
    tip_from=(0, -1.66),
)

pectorals = []
for side in (-1, 1):
    pectorals.append(
        build_fin(
            f"Pectoral Fin {'L' if side > 0 else 'R'}",
            [
                (0.72, side * 0.22, -0.10),
                (0.12, side * 0.92, -0.42),
                (0.06, side * 0.86, -0.44),
                (0.38, side * 0.22, -0.14),
            ],
            0.024,
            [FIN, FIN_TIP],
            tip_from=(1, 0.78) if side > 0 else (1, -0.78),
        )
    )
pelvics = []
for side in (-1, 1):
    pelvics.append(
        build_fin(
            f"Pelvic Fin {'L' if side > 0 else 'R'}",
            [
                (-0.30, side * 0.12, -0.10),
                (-0.56, side * 0.34, -0.25),
                (-0.60, side * 0.30, -0.24),
                (-0.50, side * 0.10, -0.08),
            ],
            0.014,
            [FIN],
        )
    )

EYES = {}  # side -> (centre, outward normal)
eyes, eye_sockets, membranes = [], [], []
for side in (-1, 1):
    tag = "L" if side > 0 else "R"
    centre, normal = eye_placement(side)
    EYES[side] = (centre, normal)
    eyes.append(build_eye(f"Eye {tag}", centre, normal))
    eye_sockets.append(build_eye_socket(f"Eye Socket {tag}", centre, normal))
    membranes.append(build_membrane(f"Nictitating Membrane {tag}", centre, normal, side))

# Upper jaw hangs under the snout (its top is buried in the head), palate faces down.
UPPER_JAW = Jaw(cx=0.95, depth=0.35, half_width=0.17, back_x=0.74, rim_z=-0.125, height=0.11, facing=1)
# Lower jaw sits just inside the upper one so the upper teeth overlap its lip.
LOWER_JAW = Jaw(cx=0.94, depth=0.30, half_width=0.14, back_x=0.72, rim_z=-0.145, height=0.075, facing=-1)

upper_jaw = UPPER_JAW.build("Upper Jaw")
lower_jaw = LOWER_JAW.build("Lower Jaw")
throat = build_ellipsoid("Throat", (0.80, 0, -0.140), (0.11, 0.125, 0.036), THROAT)
tongue = build_ellipsoid("Tongue", (0.95, 0, -0.164), (0.16, 0.058, 0.017), TONGUE)

# Upper teeth: broad, serrated triangles leaning toward the mouth corners.
upper_teeth = build_teeth(
    "Upper Teeth",
    UPPER_JAW,
    [
        dict(rho=RIDGE[0], v=RIDGE[1], count=19, length=0.058, width=0.0165, lean=0.014, tilt=0.22, taper=0.5),
        dict(rho=RESERVE[0], v=RESERVE[1], count=15, length=0.034, width=0.0125, lean=0.008, tilt=0.7, taper=0.5),
    ],
)
# Lower teeth: narrower, more upright, needle-like grasping teeth.
lower_teeth = build_teeth(
    "Lower Teeth",
    LOWER_JAW,
    [
        dict(rho=RIDGE[0], v=RIDGE[1], count=19, length=0.050, width=0.0105, lean=0.004, tilt=0.12, taper=0.45),
        dict(rho=RESERVE[0], v=RESERVE[1], count=15, length=0.028, width=0.0085, lean=0.003, tilt=0.65, taper=0.45),
    ],
)


# --------------------------------------------------------------------------- #
# Armature
# --------------------------------------------------------------------------- #
arm_data = bpy.data.armatures.new("Reef Shark Rig")
rig = bpy.data.objects.new("Reef Shark Rig", arm_data)
collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")

BONES = [
    # name, head, tail, parent
    ("Spine", (0.20, 0, 0.05), (1.40, 0, 0.05), None),
    ("Tail1", (0.20, 0, 0.055), (-0.35, 0, 0.06), "Spine"),
    ("Tail2", (-0.35, 0, 0.06), (-0.85, 0, 0.075), "Tail1"),
    ("Tail3", (-0.85, 0, 0.075), (-1.25, 0, 0.09), "Tail2"),
    ("Caudal", (-1.25, 0, 0.09), (-1.75, 0, 0.12), "Tail3"),
    ("Jaw", (0.70, 0, -0.13), (1.36, 0, -0.18), "Spine"),
]
for _side in (-1, 1):
    _tag = "L" if _side > 0 else "R"
    _centre, _normal = EYES[_side]
    BONES.append((f"Eye.{_tag}", tuple(_centre), tuple(_centre + _normal * 0.08), "Spine"))
    BONES.append((f"Lid.{_tag}", tuple(_centre), tuple(_centre + _normal * 0.06), "Spine"))
for name, head, tail, parent in BONES:
    bone = arm_data.edit_bones.new(name)
    bone.head = head
    bone.tail = tail
    bone.roll = 0
    if parent:
        bone.parent = arm_data.edit_bones[parent]
        bone.use_connect = name.startswith("Tail") and parent.startswith("Tail") or name == "Caudal"
bpy.ops.object.mode_set(mode="OBJECT")

# Spine-chain skinning: blend between bone midpoints along X.
CHAIN = [("Spine", 0.55), ("Tail1", -0.075), ("Tail2", -0.60), ("Tail3", -1.05), ("Caudal", -1.50)]


def chain_weights(x):
    if x >= CHAIN[0][1]:
        return {CHAIN[0][0]: 1.0}
    if x <= CHAIN[-1][1]:
        return {CHAIN[-1][0]: 1.0}
    for (name_a, x_a), (name_b, x_b) in zip(CHAIN, CHAIN[1:]):
        if x_b <= x <= x_a:
            blend = (x_a - x) / (x_a - x_b)
            blend = blend * blend * (3 - 2 * blend)  # smoothstep
            return {name_a: 1.0 - blend, name_b: blend}
    return {CHAIN[0][0]: 1.0}


def skin(obj, rigid_bone=None):
    groups = {name: obj.vertex_groups.new(name=name) for name, *_ in BONES}
    for vert in obj.data.vertices:
        weights = {rigid_bone: 1.0} if rigid_bone else chain_weights(vert.co.x)
        for name, weight in weights.items():
            if weight > 0.0001:
                groups[name].add([vert.index], weight, "REPLACE")
    obj.parent = rig
    modifier = obj.modifiers.new("Armature", "ARMATURE")
    modifier.object = rig


for obj in [body, dorsal, second_dorsal, anal, caudal, *pectorals, *pelvics, *eye_sockets, upper_jaw, throat, upper_teeth]:
    skin(obj)
for obj in [lower_jaw, tongue, lower_teeth]:
    skin(obj, rigid_bone="Jaw")
for side, eye, membrane in zip((-1, 1), eyes, membranes):
    tag = "L" if side > 0 else "R"
    skin(eye, rigid_bone=f"Eye.{tag}")
    skin(membrane, rigid_bone=f"Lid.{tag}")


# --------------------------------------------------------------------------- #
# Animation
# --------------------------------------------------------------------------- #
def local_axis(bone_name, world_axis):
    rest = arm_data.bones[bone_name].matrix_local.to_3x3()
    return (rest.inverted() @ Vector(world_axis)).normalized()


SWISH = [  # bone, amplitude (radians), phase lag
    ("Spine", 0.035, math.pi),
    ("Tail1", 0.10, 0.0),
    ("Tail2", 0.17, -0.65),
    ("Tail3", 0.24, -1.30),
    ("Caudal", 0.30, -1.95),
]
JAW_OPEN = 0.45  # radians; positive rotation about world +Y lowers the jaw tip


def smoothstep(edge0, edge1, x):
    t = min(max((x - edge0) / (edge1 - edge0), 0.0), 1.0)
    return t * t * (3 - 2 * t)


def eye_pose(phase, side):
    """Eyes counter the head sway, lock forward on 'prey', roll back during the bite."""
    sway = 0.18 * math.sin(2 * math.pi * 2 * phase)  # conjugate gaze, opposite the head yaw
    glance = smoothstep(0.10, 0.16, phase) * (1 - smoothstep(0.66, 0.76, phase))
    bite = smoothstep(0.36, 0.48, phase) * (1 - smoothstep(0.56, 0.68, phase))
    flick = 0.06 * smoothstep(0.80, 0.83, phase) * (1 - smoothstep(0.90, 0.95, phase))
    yaw = sway - side * (0.30 * glance - 0.12 * bite) + flick
    pitch = side * (0.06 * math.sin(2 * math.pi * 2 * phase + 0.6) - 0.22 * bite)
    return yaw, pitch


def lid_pose(phase):
    """Nictitating membrane sweeps over the eye while the jaw is at full gape."""
    return LID_REST * smoothstep(0.38, 0.47, phase) * (1 - smoothstep(0.56, 0.66, phase))


rig.animation_data_create()
for frame in range(1, CLIP_FRAMES + 2):
    phase = (frame - 1) / CLIP_FRAMES
    for bone_name, amplitude, lag in SWISH:
        pose_bone = rig.pose.bones[bone_name]
        pose_bone.rotation_mode = "QUATERNION"
        angle = amplitude * math.sin(2 * math.pi * 2 * phase + lag)
        pose_bone.rotation_quaternion = Quaternion(local_axis(bone_name, (0, 0, 1)), angle)
        pose_bone.keyframe_insert("rotation_quaternion", frame=frame)
    jaw = rig.pose.bones["Jaw"]
    jaw.rotation_mode = "QUATERNION"
    opening = JAW_OPEN * (0.5 - 0.5 * math.cos(2 * math.pi * phase)) ** 1.4
    jaw.rotation_quaternion = Quaternion(local_axis("Jaw", (0, 1, 0)), opening)
    jaw.keyframe_insert("rotation_quaternion", frame=frame)
    for side in (-1, 1):
        tag = "L" if side > 0 else "R"
        yaw, pitch = eye_pose(phase, side)
        eye = rig.pose.bones[f"Eye.{tag}"]
        eye.rotation_mode = "QUATERNION"
        eye.rotation_quaternion = Quaternion(local_axis(eye.name, (0, 0, 1)), yaw) @ Quaternion(
            local_axis(eye.name, (1, 0, 0)), pitch
        )
        eye.keyframe_insert("rotation_quaternion", frame=frame)
        lid = rig.pose.bones[f"Lid.{tag}"]
        lid.rotation_mode = "QUATERNION"
        lid.rotation_quaternion = Quaternion(local_axis(lid.name, (1, 0, 0)), side * lid_pose(phase))
        lid.keyframe_insert("rotation_quaternion", frame=frame)

action = rig.animation_data.action
action.name = ACTION_NAME
action.use_fake_user = True

scene.frame_set(1)


# --------------------------------------------------------------------------- #
# Save + export
# --------------------------------------------------------------------------- #
bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)

bpy.ops.object.select_all(action="DESELECT")
for obj in collection.objects:
    obj.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.gltf(
    filepath=GLB_PATH,
    export_format="GLB",
    use_selection=True,
    export_materials="EXPORT",
    export_animations=True,
    export_skins=True,
    export_cameras=False,
    export_lights=False,
)
print("Saved Blender scene:", BLEND_PATH)
print("Exported GLB:", GLB_PATH)
print("Shark mesh objects:", sum(1 for obj in collection.objects if obj.type == "MESH"))
print("Action:", action.name, "frames", tuple(action.frame_range))
