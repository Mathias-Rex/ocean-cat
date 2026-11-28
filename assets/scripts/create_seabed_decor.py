"""Build seabed decoration props: stones, rock, cliff and a coral reef.

Run headless from the repository root:

    blender --background --python assets/scripts/create_seabed_decor.py

Outputs an editable .blend and a static .glb per prop in assets/:
    seabed-stones   pebble cluster      longest side 0.45 x cat (-> 0.495 m)
    seabed-rock     mossy boulder       longest side 1.1  x cat (-> 1.21 m)
    seabed-cliff    layered rock spire  longest side 2.0  x cat (-> 2.2 m)
    coral-reef      reef patch          longest side 2.0  x cat (-> 2.2 m)

Cat = 1.1 m (study/all-assets/src/assets.js). Blender +Z is up, each prop's
underside is roughly flat so it can sit on the seabed.
"""

import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ASSET_DIR = os.path.join(ROOT, "assets")
CAT_LENGTH = 1.1
TARGETS = {
    "seabed-stones": 0.45 * CAT_LENGTH,
    "seabed-rock": 1.1 * CAT_LENGTH,
    "seabed-cliff": 2.0 * CAT_LENGTH,
    "coral-reef": 2.0 * CAT_LENGTH,
}


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def reset_scene(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def make_material(name, color, roughness=0.8, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return mat


def palette():
    return {
        "rock": make_material("Rock", (0.16, 0.17, 0.19), 0.9),
        "rock_dark": make_material("Rock Dark", (0.08, 0.09, 0.10), 0.9),
        "rock_warm": make_material("Rock Warm", (0.26, 0.21, 0.16), 0.9),
        "moss": make_material("Algae Moss", (0.10, 0.26, 0.09), 0.95),
        "sand": make_material("Sand Dust", (0.48, 0.40, 0.26), 0.95),
        "staghorn": make_material("Coral Staghorn", (0.92, 0.30, 0.22), 0.6),
        "coralline": make_material("Coralline Rock", (0.42, 0.18, 0.28), 0.9),
        "brain": make_material("Coral Brain", (0.62, 0.58, 0.14), 0.7),
        "fan": make_material("Coral Fan", (0.60, 0.18, 0.62), 0.6),
        "tube": make_material("Coral Tube", (0.98, 0.62, 0.10), 0.55),
        "tube_in": make_material("Coral Tube Inner", (0.55, 0.12, 0.10), 0.7),
        "kelp": make_material("Kelp", (0.25, 0.48, 0.14), 0.7),
        "anemone": make_material("Anemone", (0.30, 0.85, 0.80), 0.5),
    }


class Builder:
    """Collects geometry into one bmesh with named materials."""

    def __init__(self, collection, mats):
        self.collection = collection
        self.mats = mats
        self.order = []
        self.bm = bmesh.new()

    def idx(self, key):
        if key not in self.order:
            self.order.append(key)
        return self.order.index(key)

    def faces_of(self, verts):
        return {f for v in verts for f in v.link_faces}

    def paint(self, faces, key):
        i = self.idx(key)
        for f in faces:
            f.material_index = i

    def finish(self, stem, flat_shade=False):
        bm = self.bm
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        coords = [v.co for v in bm.verts]
        lo = Vector((min(c.x for c in coords), min(c.y for c in coords), min(c.z for c in coords)))
        hi = Vector((max(c.x for c in coords), max(c.y for c in coords), max(c.z for c in coords)))
        factor = TARGETS[stem] / max(hi - lo)
        centre = (lo + hi) / 2
        for v in bm.verts:
            v.co = (v.co - centre) * factor
        mesh = bpy.data.meshes.new(stem)
        bm.to_mesh(mesh)
        bm.free()
        for key in self.order:
            mesh.materials.append(self.mats[key])
        smooth_keys = {"staghorn", "fan", "tube", "tube_in", "kelp", "anemone", "brain"}
        for poly in mesh.polygons:
            poly.use_smooth = (not flat_shade) or self.order[poly.material_index] in smooth_keys
        obj = bpy.data.objects.new(stem, mesh)
        self.collection.objects.link(obj)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ASSET_DIR, f"{stem}.blend"))
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.export_scene.gltf(
            filepath=os.path.join(ASSET_DIR, f"{stem}.glb"), export_format="GLB",
            use_selection=True, export_materials="EXPORT", export_animations=False,
            export_cameras=False, export_lights=False,
        )
        tris = sum(len(p.vertices) - 2 for p in mesh.polygons)
        print(f"[{stem}] dims {tuple(round(d, 3) for d in obj.dimensions)} m, "
              f"target longest {TARGETS[stem]:.3f} m, tris {tris}")

    # ---- primitives -------------------------------------------------------
    def rock(self, centre, size, seed, subdiv=3, rough=0.28, strata=0.0, sink=0.25,
             top="moss", body="rock", top_threshold=0.72):
        """Noisy icosphere boulder with a flattened underside."""
        geom = bmesh.ops.create_icosphere(self.bm, subdivisions=subdiv, radius=1.0)
        verts = geom["verts"]
        off = Vector((seed * 7.31, seed * 3.17, seed * 5.53))
        for v in verts:
            n = v.co.normalized()
            d = 1 + rough * noise.fractal(n * 1.7 + off, 0.6, 2.0, 4)
            d += 0.025 * noise.noise(n * 4.0 + off)
            if strata:
                # Horizontal layering: steps in radius depending on height.
                d += strata * math.sin(n.z * 14 + seed) * 0.5
            co = Vector((n.x * size[0], n.y * size[1], n.z * size[2])) * d
            floor = -size[2] * sink
            if co.z < floor:
                co.z = floor + (co.z - floor) * 0.08
            v.co = co + Vector(centre)
        faces = self.faces_of(verts)
        self.bm.normal_update()
        for f in faces:
            if f.normal.z > top_threshold:
                f.material_index = self.idx(top)
            elif f.normal.z < -0.5:
                f.material_index = self.idx("rock_dark")
            else:
                f.material_index = self.idx(body)
        return faces

    def tube(self, points, radii, key, seg=6, cap_end=True):
        rings = []
        for i, p in enumerate(points):
            a = points[max(i - 1, 0)]
            b = points[min(i + 1, len(points) - 1)]
            t = (b - a).normalized()
            ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            u = t.cross(ref).normalized()
            w = t.cross(u)
            r = radii[i]
            rings.append([self.bm.verts.new(p + (u * math.cos(k * 2 * math.pi / seg) +
                                                 w * math.sin(k * 2 * math.pi / seg)) * r)
                          for k in range(seg)])
        faces = []
        for j in range(len(rings) - 1):
            for k in range(seg):
                n = (k + 1) % seg
                faces.append(self.bm.faces.new((rings[j][k], rings[j][n], rings[j + 1][n], rings[j + 1][k])))
        faces.append(self.bm.faces.new(list(reversed(rings[0]))))
        if cap_end:
            faces.append(self.bm.faces.new(rings[-1]))
        self.paint(faces, key)
        return rings

    def branch(self, rng, start, direction, length, radius, depth, key, planar=None, spread=0.55):
        """Recursive coral branch. `planar` restricts children to a plane normal."""
        steps = 4
        pts, radii = [start], [radius]
        d = direction.normalized()
        for s in range(1, steps + 1):
            jitter = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.3, 0.6))) * 0.18
            if planar is not None:
                jitter -= planar * jitter.dot(planar)
            d = (d + jitter).normalized()
            pts.append(pts[-1] + d * (length / steps))
            radii.append(radius * (1 - 0.55 * s / steps))
        self.tube(pts, radii, key, seg=6 if radius > 0.012 else 5)
        if depth <= 0:
            return
        children = rng.randint(2, 3)
        for c in range(children):
            at = rng.choice([2, 3, 4])
            axis = planar if planar is not None else Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)).normalized()
            if axis.length == 0:
                axis = Vector((1, 0, 0))
            sign = 1 if c % 2 == 0 else -1
            new_dir = Matrix.Rotation(sign * spread * rng.uniform(0.6, 1.2), 3, axis) @ d
            new_dir.z = max(new_dir.z, 0.15)
            self.branch(rng, pts[at], new_dir, length * rng.uniform(0.55, 0.75),
                        radii[at] * 0.85, depth - 1, key, planar, spread)

    def brain(self, centre, radius, seed):
        geom = bmesh.ops.create_uvsphere(self.bm, u_segments=40, v_segments=20, radius=1.0)
        verts = geom["verts"]
        off = Vector((seed, seed * 2.1, seed * 0.7))
        for v in verts:
            n = v.co.normalized()
            groove = abs(math.sin(noise.noise(n * 2.5 + off) * 9 + n.z * 4))
            d = 1 - 0.07 * (1 - groove)
            co = n * radius * d
            co.z = max(co.z * 0.75, -radius * 0.15)
            v.co = co + Vector(centre)
        self.paint(self.faces_of(verts), "brain")

    def tube_cluster(self, rng, centre, count, height):
        for _ in range(count):
            a = rng.uniform(0, 2 * math.pi)
            r = rng.uniform(0, 0.08)
            base = Vector(centre) + Vector((math.cos(a) * r, math.sin(a) * r, -0.02))
            h = height * rng.uniform(0.6, 1.1)
            lean = Vector((rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), 1)).normalized()
            rad = rng.uniform(0.032, 0.045)
            rings = self.tube([base, base + lean * h * 0.5, base + lean * h], [rad * 0.8, rad, rad * 1.1],
                              "tube", seg=10, cap_end=False)
            # Hollow opening: inner ring sunk into the tube.
            top = rings[-1]
            inner = [self.bm.verts.new(base + lean * (h - 0.015) + (v.co - (base + lean * h)) * 0.7) for v in top]
            faces = []
            for k in range(len(top)):
                n = (k + 1) % len(top)
                faces.append(self.bm.faces.new((top[k], top[n], inner[n], inner[k])))
            faces.append(self.bm.faces.new(list(reversed(inner))))
            self.paint(faces, "tube_in")

    def kelp(self, rng, base, height, seed):
        pts, radii = [], []
        for s in range(9):
            t = s / 8
            sway = Vector((math.sin(t * 3 + seed) * 0.06, math.cos(t * 2.3 + seed) * 0.04, 0)) * t
            pts.append(Vector(base) + Vector((0, 0, height * t)) + sway)
            radii.append(0.022 * (1 - 0.7 * t) + 0.005)
        self.tube(pts, radii, "kelp", seg=5)
        # Leaf blades along the stem.
        for s in range(2, 8, 2):
            p = pts[s]
            side = 1 if s % 4 else -1
            tip = p + Vector((side * 0.08, rng.uniform(-0.03, 0.03), 0.07))
            q = [self.bm.verts.new(p), self.bm.verts.new(p + Vector((side * 0.03, 0.012, 0.05))),
                 self.bm.verts.new(tip), self.bm.verts.new(p + Vector((side * 0.03, -0.012, 0.02)))]
            self.paint([self.bm.faces.new(q)], "kelp")

    def anemone(self, rng, centre, radius):
        c = Vector(centre)
        self.tube([c - Vector((0, 0, 0.02)), c + Vector((0, 0, radius * 0.6))], [radius * 0.7, radius * 0.6],
                  "anemone", seg=10)
        for k in range(14):
            a = 2 * math.pi * k / 14
            out = Vector((math.cos(a), math.sin(a), 0))
            p0 = c + Vector((0, 0, radius * 0.6)) + out * radius * 0.45
            self.tube([p0, p0 + out * radius * 0.5 + Vector((0, 0, radius * 0.6)),
                       p0 + out * radius * 0.9 + Vector((0, 0, radius * 0.8))],
                      [radius * 0.09, radius * 0.07, radius * 0.03], "anemone", seg=4)


# --------------------------------------------------------------------------- #
# Props
# --------------------------------------------------------------------------- #
def build_stones():
    b = Builder(reset_scene("Seabed Stones - export"), palette())
    rng = random.Random(3)
    layout = [((0, 0, 0.05), (0.16, 0.12, 0.09)), ((0.2, 0.06, 0.03), (0.09, 0.08, 0.06)),
              ((-0.17, 0.1, 0.03), (0.1, 0.07, 0.05)), ((0.05, -0.17, 0.025), (0.08, 0.07, 0.045)),
              ((-0.1, -0.12, 0.02), (0.06, 0.05, 0.035)), ((0.13, 0.17, 0.018), (0.05, 0.04, 0.03)),
              ((-0.24, -0.04, 0.015), (0.045, 0.04, 0.025)), ((0.25, -0.12, 0.015), (0.04, 0.035, 0.025))]
    for i, (c, s) in enumerate(layout):
        body = rng.choice(["rock", "rock_warm", "rock"])
        b.rock(c, s, seed=i + 1, subdiv=2, rough=0.22, sink=0.4, top="sand", body=body, top_threshold=0.85)
    b.finish("seabed-stones")


def build_rock():
    b = Builder(reset_scene("Seabed Rock - export"), palette())
    rng = random.Random(9)
    b.rock((0, 0, 0.32), (0.55, 0.42, 0.42), seed=11, subdiv=4, rough=0.3)
    b.rock((0.48, 0.18, 0.12), (0.22, 0.18, 0.16), seed=12, subdiv=3)
    b.rock((-0.45, -0.2, 0.1), (0.18, 0.15, 0.13), seed=13, subdiv=3, body="rock_warm")
    b.rock((0.2, -0.42, 0.06), (0.1, 0.09, 0.07), seed=14, subdiv=2, top="sand")
    b.kelp(rng, (-0.35, 0.3, 0.0), 0.55, seed=1.0)
    b.kelp(rng, (-0.28, 0.36, 0.0), 0.4, seed=2.4)
    b.anemone(rng, (0.1, 0.1, 0.68), 0.06)
    b.finish("seabed-rock")


def build_cliff():
    b = Builder(reset_scene("Seabed Cliff - export"), palette())
    rng = random.Random(21)
    # Stacked, layered slabs forming a spire with a ledge.
    b.rock((0, 0, 0.35), (1.0, 0.75, 0.5), seed=31, subdiv=4, rough=0.3, strata=0.06)
    b.rock((0.1, 0.05, 1.0), (0.7, 0.55, 0.55), seed=32, subdiv=4, rough=0.32, strata=0.07, sink=0.0)
    b.rock((-0.05, 0.1, 1.6), (0.48, 0.42, 0.5), seed=33, subdiv=4, rough=0.35, strata=0.07, sink=0.0)
    b.rock((0.05, 0.0, 2.1), (0.3, 0.27, 0.35), seed=34, subdiv=3, rough=0.35, sink=0.0, body="rock_warm")
    b.rock((0.55, -0.25, 1.2), (0.35, 0.3, 0.12), seed=35, subdiv=3, rough=0.2, sink=0.0)  # ledge
    b.rock((-0.95, 0.4, 0.15), (0.3, 0.25, 0.2), seed=36, subdiv=3)
    b.rock((0.9, 0.55, 0.12), (0.25, 0.2, 0.16), seed=37, subdiv=3, top="sand")
    # Life on the ledges.
    b.brain((0.62, -0.28, 1.3), 0.12, seed=4)
    b.tube_cluster(rng, (-0.55, -0.45, 0.62), 5, 0.22)
    for i, (x, y) in enumerate([(-0.8, -0.3), (-0.7, -0.45), (0.85, 0.2)]):
        b.kelp(rng, (x, y, 0.0), rng.uniform(0.7, 1.0), seed=i * 1.7)
    b.finish("seabed-cliff")


def build_reef():
    b = Builder(reset_scene("Coral Reef - export"), palette())
    rng = random.Random(42)
    # Mound of reef rock.
    b.rock((0, 0, 0.08), (1.0, 0.7, 0.28), seed=51, subdiv=4, rough=0.25, top="coralline")
    b.rock((0.55, 0.3, 0.12), (0.35, 0.3, 0.2), seed=52, subdiv=3, top="moss", body="rock_warm")
    b.rock((-0.6, -0.25, 0.1), (0.3, 0.25, 0.18), seed=53, subdiv=3)

    def mound_z(x, y):
        k = 1 - (x / 1.0) ** 2 - (y / 0.7) ** 2
        return 0.08 + 0.25 * math.sqrt(max(k, 0)) - 0.03

    # Staghorn coral clusters.
    for (x, y) in [(-0.25, 0.15), (0.35, -0.2), (-0.7, 0.3)]:
        base = Vector((x, y, mound_z(x, y)))
        for k in range(3):
            d = Vector((rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.4), 1))
            b.branch(rng, base + Vector((rng.uniform(-0.05, 0.05), rng.uniform(-0.05, 0.05), 0)),
                     d, 0.34, 0.036, depth=2, key="staghorn")
    # Brain corals.
    for (x, y, r) in [(0.1, 0.25, 0.22), (-0.5, -0.35, 0.17), (0.7, -0.05, 0.14)]:
        b.brain((x, y, mound_z(x, y)), r, seed=x * 10 + y)
    # Sea fans: flat branching in a vertical plane.
    for (x, y, yaw) in [(0.05, -0.4, 0.3), (0.55, 0.4, -0.6)]:
        normal = Vector((math.sin(yaw), math.cos(yaw), 0))
        b.branch(rng, Vector((x, y, mound_z(x, y))), Vector((0, 0, 1)), 0.45, 0.02, depth=3,
                 key="fan", planar=normal, spread=0.7)
    # Tube corals and anemones.
    b.tube_cluster(rng, (-0.05, -0.1, mound_z(-0.05, -0.1)), 8, 0.26)
    b.tube_cluster(rng, (0.75, 0.25, mound_z(0.75, 0.25) + 0.08), 5, 0.2)
    b.anemone(rng, (-0.35, -0.05, mound_z(-0.35, -0.05)), 0.11)
    b.anemone(rng, (0.4, 0.05, mound_z(0.4, 0.05)), 0.1)
    # Kelp at the edges.
    for i, (x, y) in enumerate([(-0.9, 0.05), (0.95, -0.25), (-0.15, 0.6)]):
        b.kelp(rng, (x, y, 0.0), rng.uniform(0.5, 0.75), seed=i * 2.1)
    b.finish("coral-reef")


build_stones()
build_rock()
build_cliff()
build_reef()
