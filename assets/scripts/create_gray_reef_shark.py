"""Build a more realistic grey reef shark (variant of create_reef_shark.py).

The original stylized shark (assets/reef-shark.*, study/shark-reef/) is left
untouched; this script only writes the gray-reef-shark files.

Run headless from the repository root:

    blender --background --python assets/scripts/create_gray_reef_shark.py

Outputs assets/gray-reef-shark.blend (editable) and assets/gray-reef-shark.glb
(animated). Compared with the stylized shark it has a denser body mesh, soft
vertex-colour countershading (bronze-grey back, wavy pale belly line), falcate
fins with dark tips and the grey reef shark's black caudal margin, five gill
slits per side and nostrils. Axes, rig, bone names and the animation clip match
the original so the game can swap the model without code changes.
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
from mathutils import Matrix, Quaternion, Vector, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ASSET_DIR = os.path.join(ROOT, "assets")
BLEND_PATH = os.path.join(ASSET_DIR, "gray-reef-shark.blend")
GLB_PATH = os.path.join(ASSET_DIR, "gray-reef-shark.glb")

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


def srgb(c):
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


COLOR_ATTRIBUTE = "Col"


def make_painted(name, roughness=0.42):
    """Material whose base colour comes from the mesh's vertex colours."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    node = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    node.layer_name = COLOR_ATTRIBUTE
    mat.node_tree.links.new(node.outputs["Color"], shader.inputs["Base Color"])
    shader.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in shader.inputs:  # wet sheen
        shader.inputs["Coat Weight"].default_value = 0.1
        shader.inputs["Coat Roughness"].default_value = 0.35
    return mat


# Countershading palette (sRGB): bronze-grey back, lighter flank, white belly.
BACK_C = Vector(srgb((0.19, 0.22, 0.23)))
FLANK_C = Vector(srgb((0.34, 0.38, 0.39)))
BELLY_C = Vector(srgb((0.90, 0.90, 0.87)))
DARK_C = Vector(srgb((0.05, 0.06, 0.07)))

SKIN = make_material("Shark Skin", srgb((0.30, 0.34, 0.35)), roughness=0.45)
BELLY = make_material("Shark Belly", srgb((0.90, 0.90, 0.87)), roughness=0.5)
SKIN_PAINTED = make_painted("Shark Skin Countershaded")
FIN_PAINTED = make_painted("Shark Fin Painted", roughness=0.45)
FIN = FIN_PAINTED
FIN_TIP = FIN_PAINTED
MOUTH = make_material("Shark Mouth", (0.16, 0.035, 0.04), roughness=0.6)
GUM = make_material("Shark Gum", (0.42, 0.11, 0.12), roughness=0.5)
TONGUE = make_material("Shark Tongue", (0.36, 0.12, 0.12), roughness=0.55)
THROAT = make_material("Shark Throat", (0.08, 0.015, 0.02), roughness=0.9)
TOOTH = make_material("Shark Tooth", (0.96, 0.95, 0.89), roughness=0.25)
EYEBALL = make_material("Shark Eyeball", (0.012, 0.014, 0.016), roughness=0.05)
IRIS = make_material("Shark Iris", srgb((0.22, 0.24, 0.16)), roughness=0.06)
PUPIL = make_material("Shark Pupil", (0.004, 0.004, 0.005), roughness=0.05)
EYE_SOCKET = make_material("Shark Eye Socket", srgb((0.22, 0.25, 0.26)), roughness=0.5)
MEMBRANE = make_material("Shark Nictitating Membrane", srgb((0.62, 0.64, 0.64)), roughness=0.35)
LIP = make_material("Shark Lip Crease", srgb((0.32, 0.33, 0.33)), roughness=0.5)
GILL = make_material("Shark Gill Slit", srgb((0.15, 0.17, 0.18)), roughness=0.7)


def paint(obj, color_fn):
    """Write per-vertex colours (linear RGB Vector from color_fn(co)) into COLOR_ATTRIBUTE."""
    mesh = obj.data
    attr = mesh.color_attributes.new(COLOR_ATTRIBUTE, "FLOAT_COLOR", "POINT")
    mesh.color_attributes.active_color = attr
    mesh.color_attributes.render_color_index = mesh.color_attributes.find(COLOR_ATTRIBUTE)
    for vert in mesh.vertices:
        c = color_fn(vert)
        attr.data[vert.index].color = (c.x, c.y, c.z, 1.0)


def smooth01(e0, e1, x):
    t = min(max((x - e0) / (e1 - e0), 0.0), 1.0)
    return t * t * (3 - 2 * t)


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


def counter_shade(x, v, y):
    """Colour for a body point; v is -1 (belly) .. 1 (back) within its section."""
    line = -0.22 + 0.07 * math.sin(x * 6.0 + 0.5) + 0.035 * math.sin(x * 14.0 + 1.3)
    line += 0.08 * smooth01(0.9, 1.5, x)  # pale underside reaches higher on the snout
    belly = 1.0 - smooth01(line - 0.06, line + 0.08, v)
    top = smooth01(-0.1, 0.9, v)
    col = FLANK_C.lerp(BACK_C, top)
    mottling = noise.noise(Vector((x * 5.0, y * 5.0, v * 3.0))) * 0.06
    col = col * (1.0 + mottling)
    return col.lerp(BELLY_C, belly)


def build_body():
    bm = bmesh.new()
    rings, segments = 90, 48
    grid = []
    shade = {}
    for ring in range(rings):
        x, width, height, centre = body_section(ring / (rings - 1))
        row = []
        for segment in range(segments):
            angle = 2 * math.pi * segment / segments
            sin_a = math.sin(angle)
            # Flattened belly, fuller back that narrows slightly toward the dorsal ridge.
            z = centre + height * sin_a * (0.78 if sin_a < 0 else 1.0)
            y = width * math.cos(angle) * (1.0 - 0.1 * max(sin_a, 0.0) ** 2)
            vert = bm.verts.new((x, y, z))
            shade[vert] = counter_shade(x, sin_a, y)
            row.append(vert)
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
    shade[nose] = counter_shade(nose.co.x, 0.0, 0.0)
    shade[tail] = counter_shade(tail.co.x, 0.3, 0.0)
    for segment in range(segments):
        nxt = (segment + 1) % segments
        bm.faces.new((nose, grid[0][segment], grid[0][nxt]))
        bm.faces.new((tail, grid[-1][nxt], grid[-1][segment]))
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mouth = [f for f in bm.faces if f.normal.z < -0.15 and f.calc_center_median().z < -0.02
             and in_mouth_opening(f.calc_center_median().x, f.calc_center_median().y)]
    bmesh.ops.delete(bm, geom=mouth, context="FACES")
    bm.verts.index_update()
    colors = {vert.index: shade[vert] for vert in bm.verts}
    obj = mesh_object("Shark Body", bm, [SKIN_PAINTED])
    paint(obj, lambda vert: colors[vert.index])
    return obj


def closed_spline(points, steps=6):
    """Closed Catmull-Rom resampling of (x, y, z, dark) control points."""
    out = []
    n = len(points)
    for i in range(n):
        p0, p1, p2, p3 = (points[(i + k) % n] for k in (-1, 0, 1, 2))
        for s in range(steps):
            t = s / steps
            out.append(tuple(
                0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3)
                for a, b, c, d in zip(p0, p1, p2, p3)
            ))
    return out


def build_fin(name, outline, thickness, materials=None, tip_from=None, steps=6, layers=3):
    """Smooth, tapered fin from (x, y, z, dark) control points.

    The fin is several concentric rings from the sharp rim to a thicker core; the
    rim's `dark` value (0..1) fades inward so dark tips and margins stay crisp.
    """
    samples = closed_spline(outline, steps)
    rim_pts = [Vector(s[:3]) for s in samples]
    dark = [min(max(s[3], 0.0), 1.0) for s in samples]
    normal = Vector((0, 0, 0))
    for index, current in enumerate(rim_pts):
        nxt = rim_pts[(index + 1) % len(rim_pts)]
        normal += (current - rim_pts[0]).cross(nxt - rim_pts[0])
    normal.normalize()
    centre = sum(rim_pts, Vector()) / len(rim_pts)
    bm = bmesh.new()
    colours = {}
    count = len(rim_pts)
    fin_base = FLANK_C.lerp(BACK_C, 0.55)

    def colour(d):
        return fin_base.lerp(DARK_C, d)

    rim = []
    for p, d in zip(rim_pts, dark):
        v = bm.verts.new(p)
        colours[v] = colour(d)
        rim.append(v)
    fronts, backs = [rim], [rim]
    for layer in range(1, layers + 1):
        f = layer / layers
        inset = 0.10 + 0.25 * f
        bulge = thickness * math.sin(f * math.pi / 2)
        fr, bk = [], []
        for p, d in zip(rim_pts, dark):
            q = p.lerp(centre, inset)
            fade = d * max(0.0, 1.0 - f * 1.6)
            a = bm.verts.new(q + normal * bulge)
            b = bm.verts.new(q - normal * bulge)
            colours[a] = colours[b] = colour(fade)
            fr.append(a)
            bk.append(b)
        fronts.append(fr)
        backs.append(bk)
    for rings, flip in ((fronts, False), (backs, True)):
        for layer in range(layers):
            outer, inner = rings[layer], rings[layer + 1]
            for i in range(count):
                n = (i + 1) % count
                quad = (outer[i], outer[n], inner[n], inner[i])
                bm.faces.new(tuple(reversed(quad)) if flip else quad)
        cap = rings[-1]
        bm.faces.new(tuple(reversed(cap)) if flip else tuple(cap))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.verts.index_update()
    by_index = {v.index: c for v, c in colours.items()}
    obj = mesh_object(name, bm, [FIN_PAINTED])
    paint(obj, lambda vert: by_index[vert.index])
    return obj


def build_fin_flat(name, outline, thickness, materials, tip_from=None):
    """Original flat fin builder (unused; kept for reference)."""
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
        return mesh_object(name, bm, [LIP, BELLY, GUM, MOUTH])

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
        minor = EYE_RADIUS * (0.11 + 0.09 * max(math.sin(phi), 0) + 0.02 * max(-math.cos(phi), 0))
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


# Realistic underslung mouth: a wide, shallow crescent set well behind the snout tip.
# The upper jaw sits inside the head (the body gets a matching mouth opening);
# the lower jaw closes flush with the belly line.
UPPER_JAW = Jaw(cx=0.95, depth=0.27, half_width=0.205, back_x=0.74, rim_z=-0.11, height=0.10, facing=1)
LOWER_JAW = Jaw(cx=0.94, depth=0.24, half_width=0.18, back_x=0.73, rim_z=-0.122, height=0.06, facing=-1)


def in_mouth_opening(x, y, shrink=0.9):
    """True if (x, y) lies inside the upper jaw's crescent footprint (scaled by shrink)."""
    j = UPPER_JAW
    if x >= j.cx:
        return ((x - j.cx) / (j.depth * shrink)) ** 2 + (y / (j.half_width * shrink)) ** 2 < 1.0
    if j.back_x + 0.03 < x < j.cx:
        f = (x - j.back_x) / (j.cx - j.back_x)
        return abs(y) < j.half_width * shrink * (0.82 + 0.18 * f * f * (3 - 2 * f))
    return False


body = build_body()

# Control points: (x, y, z, dark). Bases sit inside the body; falcate (sickle)
# trailing edges are concave; dark values mark tips and the black caudal margin.
dorsal = build_fin(
    "Dorsal Fin",
    [
        (0.50, 0, 0.26, 0.0), (0.38, 0, 0.44, 0.0), (0.22, 0, 0.64, 0.0), (0.07, 0, 0.80, 0.15),
        (-0.02, 0, 0.82, 0.3), (-0.02, 0, 0.66, 0.15), (-0.07, 0, 0.47, 0.1), (-0.22, 0, 0.33, 0.25),
        (-0.12, 0, 0.29, 0.0), (0.15, 0, 0.24, 0.0),
    ],
    0.03,
)
second_dorsal = build_fin(
    "Second Dorsal Fin",
    [(-0.68, 0, 0.13, 0.0), (-0.78, 0, 0.27, 0.2), (-0.84, 0, 0.32, 0.6), (-0.86, 0, 0.25, 0.5),
     (-0.96, 0, 0.17, 0.6), (-0.86, 0, 0.13, 0.0)],
    0.014,
)
anal = build_fin(
    "Anal Fin",
    [(-0.68, 0, 0.0, 0.0), (-0.80, 0, -0.12, 0.3), (-0.86, 0, -0.17, 0.7), (-0.89, 0, -0.12, 0.6),
     (-0.98, 0, -0.06, 0.6), (-0.88, 0, 0.01, 0.0)],
    0.014,
)
caudal = build_fin(
    "Caudal Fin",
    [
        (-1.06, 0, 0.16, 0.0), (-1.30, 0, 0.30, 0.0), (-1.52, 0, 0.52, 0.1), (-1.72, 0, 0.78, 0.7),
        (-1.81, 0, 0.82, 1.0), (-1.77, 0, 0.62, 1.0), (-1.68, 0, 0.40, 1.0), (-1.64, 0, 0.24, 1.0),
        (-1.69, 0, 0.14, 1.0), (-1.65, 0, 0.04, 1.0), (-1.69, 0, -0.18, 1.0), (-1.73, 0, -0.36, 1.0),
        (-1.62, 0, -0.33, 0.7), (-1.46, 0, -0.18, 0.15), (-1.26, 0, -0.04, 0.0), (-1.06, 0, 0.03, 0.0),
    ],
    0.026,
    steps=5,
)

pectorals = []
for side in (-1, 1):
    pectorals.append(
        build_fin(
            f"Pectoral Fin {'L' if side > 0 else 'R'}",
            [
                (0.70, side * 0.20, -0.09, 0.0), (0.56, side * 0.42, -0.20, 0.0), (0.36, side * 0.68, -0.34, 0.15),
                (0.14, side * 0.88, -0.45, 0.8), (0.06, side * 0.89, -0.47, 1.0), (0.14, side * 0.70, -0.38, 0.55),
                (0.24, side * 0.50, -0.28, 0.25), (0.30, side * 0.30, -0.17, 0.15), (0.42, side * 0.20, -0.12, 0.0),
            ],
            0.026,
        )
    )
pelvics = []
for side in (-1, 1):
    pelvics.append(
        build_fin(
            f"Pelvic Fin {'L' if side > 0 else 'R'}",
            [
                (-0.30, side * 0.11, -0.10, 0.0), (-0.44, side * 0.24, -0.19, 0.2), (-0.56, side * 0.33, -0.25, 0.7),
                (-0.60, side * 0.30, -0.24, 0.7), (-0.56, side * 0.18, -0.16, 0.3), (-0.50, side * 0.09, -0.08, 0.0),
            ],
            0.013,
        )
    )


def build_gill_slits(side):
    """Five curved, slightly recessed dark grooves on each side behind the head."""
    bm = bmesh.new()
    for i in range(5):
        x0 = 0.80 - i * 0.058
        a0, a1 = -0.62 + i * 0.02, 0.28 - i * 0.045
        steps = 10
        left, right = [], []
        for s in range(steps + 1):
            t = s / steps
            angle = a0 + (a1 - a0) * t
            x = x0 - 0.035 * math.sin(math.pi * t)  # gently curved backward
            p = body_surface(x, angle, side)
            q = body_surface(x - 0.002, angle, side)
            outward = Vector((0, side * math.cos(angle), math.sin(angle))).normalized()
            w = 0.0055 * math.sin(math.pi * (0.1 + 0.8 * t))
            left.append(bm.verts.new(p + outward * 0.006 + Vector((w, 0, 0))))
            right.append(bm.verts.new(q + outward * 0.006 - Vector((w, 0, 0))))
        for s in range(steps):
            bm.faces.new((left[s], left[s + 1], right[s + 1], right[s]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_object(f"Gill Slits {'L' if side > 0 else 'R'}", bm, [GILL])


gills = [build_gill_slits(side) for side in (-1, 1)]
nostrils = [
    build_ellipsoid(f"Nostril {'L' if side > 0 else 'R'}", (1.39, side * 0.07, -0.05), (0.028, 0.009, 0.006), GILL, 12, 8)
    for side in (-1, 1)
]

EYES = {}  # side -> (centre, outward normal)
eyes, eye_sockets, membranes = [], [], []
for side in (-1, 1):
    tag = "L" if side > 0 else "R"
    centre, normal = eye_placement(side)
    EYES[side] = (centre, normal)
    eyes.append(build_eye(f"Eye {tag}", centre, normal))
    eye_sockets.append(build_eye_socket(f"Eye Socket {tag}", centre, normal))
    membranes.append(build_membrane(f"Nictitating Membrane {tag}", centre, normal, side))


upper_jaw = UPPER_JAW.build("Upper Jaw")
lower_jaw = LOWER_JAW.build("Lower Jaw")
throat = build_ellipsoid("Throat", (0.82, 0, -0.10), (0.12, 0.15, 0.03), THROAT)
tongue = build_ellipsoid("Tongue", (0.93, 0, -0.136), (0.14, 0.075, 0.012), TONGUE)

# Upper teeth: broad, serrated triangles leaning toward the mouth corners.
upper_teeth = build_teeth(
    "Upper Teeth",
    UPPER_JAW,
    [
        dict(rho=RIDGE[0], v=RIDGE[1], count=27, length=0.036, width=0.0115, lean=0.012, tilt=0.3, taper=0.55),
        dict(rho=RESERVE[0], v=RESERVE[1], count=21, length=0.022, width=0.009, lean=0.006, tilt=0.8, taper=0.5),
    ],
)
# Lower teeth: narrower, more upright, needle-like grasping teeth.
lower_teeth = build_teeth(
    "Lower Teeth",
    LOWER_JAW,
    [
        dict(rho=RIDGE[0], v=RIDGE[1], count=25, length=0.03, width=0.0075, lean=0.003, tilt=0.15, taper=0.5),
        dict(rho=RESERVE[0], v=RESERVE[1], count=19, length=0.018, width=0.006, lean=0.002, tilt=0.75, taper=0.5),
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
    ("Jaw", (0.72, 0, -0.12), (1.22, 0, -0.15), "Spine"),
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


for obj in [body, dorsal, second_dorsal, anal, caudal, *pectorals, *pelvics, *eye_sockets, upper_jaw, throat, upper_teeth, *gills, *nostrils]:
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
    export_vertex_color="MATERIAL",
)
print("Saved Blender scene:", BLEND_PATH)
print("Exported GLB:", GLB_PATH)
print("Shark mesh objects:", sum(1 for obj in collection.objects if obj.type == "MESH"))
print("Action:", action.name, "frames", tuple(action.frame_range))
