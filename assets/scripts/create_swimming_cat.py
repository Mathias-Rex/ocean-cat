import bpy
import math
import os
from mathutils import Vector


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ASSET_DIR = os.path.join(ROOT, "assets")
BLEND_PATH = os.path.join(ASSET_DIR, "swimming-cat.blend")
GLB_PATH = os.path.join(ASSET_DIR, "swimming-cat.glb")
PREVIEW_PATH = os.path.join(ASSET_DIR, "swimming-cat-preview.png")


def make_material(name, color, roughness=0.65, metallic=0.0, subsurface=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    if "Subsurface Weight" in shader.inputs:
        shader.inputs["Subsurface Weight"].default_value = subsurface
    return mat


def make_glass(name, color, alpha, transmission):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, alpha)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = 0.045
    shader.inputs["Metallic"].default_value = 0.04
    shader.inputs["Alpha"].default_value = alpha
    shader.inputs["Transmission Weight"].default_value = transmission
    shader.inputs["IOR"].default_value = 1.33
    mat.surface_render_method = "DITHERED"
    return mat


def move_to_collection(obj, collection):
    for old_collection in list(obj.users_collection):
        old_collection.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def smooth(obj, mat, collection):
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = True
    return move_to_collection(obj, collection)


def ellipsoid(name, position, scale, mat, collection, segments=40, rings=28):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments, ring_count=rings, location=position
    )
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    return smooth(obj, mat, collection)


def capsule(name, start, end, radius, mat, collection, width=None):
    start = Vector(start)
    end = Vector(end)
    delta = end - start
    obj = ellipsoid(
        name,
        (start + end) / 2,
        (width or radius, radius, delta.length / 2 + radius * 0.45),
        mat,
        collection,
        segments=32,
        rings=24,
    )
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = delta.to_track_quat("Z", "Y")
    return obj


def tube(name, points, radius, mat, collection, cyclic=False):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.resolution_u = 18
    data.bevel_depth = radius
    data.bevel_resolution = 4
    spline = data.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for point, co in zip(spline.bezier_points, points):
        point.co = co
        point.handle_left_type = "AUTO"
        point.handle_right_type = "AUTO"
    spline.use_cyclic_u = cyclic
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def triangle(name, points, mat, collection):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], [(0, 1, 2)])
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    bevel = obj.modifiers.new("Soft ear edges", "BEVEL")
    bevel.width = 0.045
    bevel.segments = 3
    obj.modifiers.new("Soft normals", "WEIGHTED_NORMAL")
    return obj


def point_camera(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def area_light(name, location, energy, color, size, collection):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.color = color
    data.shape = "DISK"
    data.size = size
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    obj.location = location
    point_camera(obj, (0, 0, 1.2))


# Fresh scene: the earlier helmeted diver model is saved separately and untouched.
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for collection in list(bpy.data.collections):
    if collection.name != "Collection":
        bpy.data.collections.remove(collection)

scene = bpy.context.scene
cat = bpy.data.collections.new("Swimming Cat - export")
scene.collection.children.link(cat)
studio = bpy.data.collections.new("Studio - render only")
scene.collection.children.link(studio)

ginger = make_material("Soft marmalade fur", (0.79, 0.265, 0.075), subsurface=0.055)
stripe = make_material("Deep russet tabby markings", (0.29, 0.075, 0.035), roughness=0.78)
cream = make_material("Warm ivory muzzle and chest", (1.0, 0.79, 0.52), subsurface=0.025)
inner_ear = make_material("Soft rose inner ears", (0.86, 0.24, 0.26))
pink = make_material("Rosy little nose", (0.95, 0.28, 0.38), roughness=0.34)
eye = make_material("Jade green eyes", (0.22, 0.75, 0.43), roughness=0.18)
black = make_material("Deep pupils and smile", (0.025, 0.018, 0.02), roughness=0.25)
glint = make_material("Eye catchlights", (1.0, 0.98, 0.85), roughness=0.14)
claw = make_material("Tiny warm claws", (0.93, 0.77, 0.61), roughness=0.42)
aquarium_glass = make_glass("Clear spherical aquarium", (0.43, 0.86, 0.97), 0.15, 0.9)
aquarium_water = make_glass("Aquarium water", (0.035, 0.57, 0.78), 0.27, 0.58)
aquarium_glint = make_material("Aquarium glass glints", (0.55, 0.95, 1.0), roughness=0.12, metallic=0.1)
aquarium_trim = make_material("Aquarium base trim", (0.08, 0.68, 0.73), roughness=0.25, metallic=0.32)

# Long, soft feline torso, chest and haunches; all four legs belong to the same cat.
ellipsoid("Long streamlined torso", (0, 0.02, 1.05), (0.61, 1.14, 0.53), ginger, cat)
ellipsoid("Rounded hindquarters", (0, 0.62, 1.04), (0.62, 0.57, 0.52), ginger, cat)
ellipsoid("Shoulder and neck ruff", (0, -0.78, 1.16), (0.62, 0.46, 0.52), ginger, cat)
ellipsoid("Soft cream belly", (0, -0.02, 0.78), (0.49, 0.93, 0.22), cream, cat)

# Full, tapered tail curves away from the back and floats gently upward.
tail_points = [
    (0.03, 1.00, 1.13),
    (0.10, 1.36, 1.24),
    (0.28, 1.66, 1.48),
    (0.54, 1.90, 1.69),
    (0.70, 2.17, 1.68),
    (0.65, 2.38, 1.53),
]
tail = tube("Long curled floating tail", tail_points, 0.16, ginger, cat)
tail.data.bevel_depth = 0.145
tail.data.bevel_resolution = 6
tail.data.splines[0].bezier_points[-1].radius = 0.28
for index, point in enumerate(tail_points[1:5], start=1):
    if index in (2, 4):
        p = Vector(point)
        p.z += 0.015
        tube(
            "Tail tabby ring",
            [
                (p.x - 0.115, p.y - 0.07, p.z + 0.055),
                (p.x, p.y, p.z + 0.14),
                (p.x + 0.115, p.y + 0.07, p.z + 0.055),
            ],
            0.035,
            stripe,
            cat,
        )

# Four swimming legs reach out in an easy, paddling pose rather than standing upright.
legs = [
    ("Left front", (-0.42, -0.76, 1.15), (-0.88, -1.12, 1.12), (-1.20, -1.65, 1.02)),
    ("Right front", (0.42, -0.76, 1.15), (0.91, -1.12, 1.25), (1.23, -1.65, 1.28)),
    ("Left hind", (-0.42, 0.63, 1.08), (-0.72, 0.93, 0.99), (-0.89, 1.22, 0.88)),
    ("Right hind", (0.42, 0.63, 1.08), (0.74, 0.89, 1.16), (0.93, 1.18, 1.23)),
]
for name, hip, elbow, paw_pos in legs:
    capsule(name + " upper leg", hip, elbow, 0.23, ginger, cat, width=0.22)
    capsule(name + " lower leg", elbow, paw_pos, 0.155, ginger, cat, width=0.17)
    paw = ellipsoid(
        name + " soft paw",
        paw_pos,
        (0.235, 0.255, 0.20),
        ginger,
        cat,
    )
    paw.rotation_euler[2] = -0.3 if paw_pos[0] < 0 else 0.3
    for toe_index in (-1, 0, 1):
        toe_x = paw_pos[0] + toe_index * 0.112
        toe_y = paw_pos[1] - 0.16
        toe_z = paw_pos[2] - 0.012
        ellipsoid(
            name + " toe",
            (toe_x, toe_y, toe_z),
            (0.09, 0.11, 0.105),
            ginger,
            cat,
            segments=24,
            rings=16,
        )
        ellipsoid(
            name + " tiny claw",
            (toe_x, toe_y - 0.082, toe_z - 0.005),
            (0.027, 0.045, 0.027),
            claw,
            cat,
            segments=16,
            rings=12,
        )
    for toe_index in (-1, 0, 1):
        ellipsoid(
            name + " paw pad",
            (paw_pos[0] + toe_index * 0.108, paw_pos[1] - 0.16, paw_pos[2] - 0.17),
            (0.057, 0.065, 0.018),
            pink,
            cat,
            segments=20,
            rings=12,
        )
    ellipsoid(
        name + " central paw pad",
        (paw_pos[0], paw_pos[1] - 0.03, paw_pos[2] - 0.19),
        (0.105, 0.105, 0.02),
        pink,
        cat,
        segments=24,
        rings=16,
    )

# Head faces the direction the cat is swimming: toward negative Y.
ellipsoid("Round cat head", (0, -1.31, 1.42), (0.58, 0.48, 0.54), ginger, cat, 48, 32)
triangle(
    "Left pointed ear",
    [(-0.49, -1.39, 1.68), (-0.55, -1.30, 2.30), (-0.12, -1.43, 1.91)],
    ginger,
    cat,
)
triangle(
    "Right pointed ear",
    [(0.12, -1.43, 1.91), (0.55, -1.30, 2.30), (0.49, -1.39, 1.68)],
    ginger,
    cat,
)
triangle(
    "Left pink inner ear",
    [(-0.43, -1.455, 1.78), (-0.48, -1.38, 2.15), (-0.22, -1.485, 1.94)],
    inner_ear,
    cat,
)
triangle(
    "Right pink inner ear",
    [(0.22, -1.485, 1.94), (0.48, -1.38, 2.15), (0.43, -1.455, 1.78)],
    inner_ear,
    cat,
)

# expressive eyes, shaped cheek tufts, muzzle, nose and curved smile
for side in (-1, 1):
    ellipsoid("Cream eye patch", (side * 0.205, -1.692, 1.51), (0.19, 0.075, 0.22), cream, cat)
    ellipsoid("Bright jade eye", (side * 0.205, -1.753, 1.52), (0.105, 0.047, 0.145), eye, cat)
    ellipsoid("Vertical pupil", (side * 0.205, -1.791, 1.525), (0.035, 0.022, 0.105), black, cat)
    ellipsoid(
        "Eye catchlight",
        (side * 0.235, -1.812, 1.58),
        (0.026, 0.016, 0.034),
        glint,
        cat,
        segments=16,
        rings=12,
    )
    ellipsoid("Rosy cheek", (side * 0.34, -1.65, 1.25), (0.16, 0.06, 0.105), inner_ear, cat)
    for whisker_index in range(3):
        z = 1.25 + (whisker_index - 1) * 0.075
        tube(
            "Fine whisker",
            [
                (side * 0.33, -1.69, z),
                (side * 0.55, -1.67, z + (whisker_index - 1) * 0.018),
                (side * 0.79, -1.56, z + (whisker_index - 1) * 0.058),
            ],
            0.009,
            cream,
            cat,
        )
ellipsoid("Cream muzzle left", (-0.115, -1.745, 1.29), (0.17, 0.12, 0.115), cream, cat)
ellipsoid("Cream muzzle right", (0.115, -1.745, 1.29), (0.17, 0.12, 0.115), cream, cat)
ellipsoid("Pink triangle nose", (0, -1.865, 1.345), (0.075, 0.045, 0.052), pink, cat, 24, 16)
tube("Short nose bridge", [(0, -1.858, 1.32), (0, -1.86, 1.255)], 0.014, stripe, cat)
tube(
    "Curved cat smile",
    [(0, -1.858, 1.255), (0, -1.87, 1.215), (-0.09, -1.85, 1.205), (-0.14, -1.82, 1.23)],
    0.013,
    stripe,
    cat,
)
tube(
    "Curved cat smile",
    [(0, -1.858, 1.215), (0.09, -1.85, 1.205), (0.14, -1.82, 1.23)],
    0.013,
    stripe,
    cat,
)

# Tabby forehead 'M' and soft curved body stripes add detail without gear or clothing.
for side in (-1, 1):
    tube(
        "Forehead tabby mark",
        [
            (side * 0.035, -1.77, 1.72),
            (side * 0.11, -1.78, 1.82),
            (side * 0.19, -1.74, 1.76),
            (side * 0.27, -1.69, 1.81),
        ],
        0.028,
        stripe,
        cat,
    )
    tube(
        "Shoulder tabby stripe",
        [
            (side * 0.18, -0.91, 1.56),
            (side * 0.31, -0.80, 1.62),
            (side * 0.46, -0.65, 1.54),
        ],
        0.038,
        stripe,
        cat,
    )
    tube(
        "Back tabby stripe",
        [
            (side * 0.20, -0.12, 1.55),
            (side * 0.32, 0.00, 1.59),
            (side * 0.43, 0.15, 1.51),
        ],
        0.04,
        stripe,
        cat,
    )
    tube(
        "Haunch tabby stripe",
        [
            (side * 0.20, 0.58, 1.50),
            (side * 0.32, 0.70, 1.56),
            (side * 0.44, 0.83, 1.45),
        ],
        0.04,
        stripe,
        cat,
    )

# Small tufts decorate the chest and make the silhouette more organic.
for offset in (-0.19, 0.0, 0.19):
    ellipsoid(
        "Chest fluff",
        (offset, -1.05, 0.91),
        (0.14, 0.15, 0.2),
        cream,
        cat,
        segments=24,
        rings=16,
    )

# A clear spherical aquarium encloses the cat's head and pointed ears.
globe_center = (0, -1.40, 1.62)
globe_radius = (0.93, 0.93, 0.93)
ellipsoid(
    "Spherical aquarium around head",
    globe_center,
    globe_radius,
    aquarium_glass,
    cat,
    segments=64,
    rings=48,
)

# A shallow translucent pool, waterline and bubbles make the globe read as an aquarium.
ellipsoid(
    "Water inside head aquarium",
    (0, -1.40, 1.01),
    (0.78, 0.76, 0.31),
    aquarium_water,
    cat,
    segments=48,
    rings=32,
)
bpy.ops.mesh.primitive_torus_add(
    major_radius=0.79,
    minor_radius=0.018,
    major_segments=64,
    minor_segments=12,
    location=(0, -1.40, 1.29),
)
waterline = bpy.context.object
waterline.name = "Aquarium waterline"
smooth(waterline, aquarium_glint, cat)
bpy.ops.mesh.primitive_torus_add(
    major_radius=0.48,
    minor_radius=0.045,
    major_segments=64,
    minor_segments=12,
    location=(0, -1.40, 0.83),
)
base_ring = bpy.context.object
base_ring.name = "Spherical aquarium lower rim"
smooth(base_ring, aquarium_trim, cat)

for x, z, size in [(-0.49, 1.69, 0.045), (0.50, 1.85, 0.035), (0.40, 1.55, 0.025)]:
    ellipsoid(
        "Bubble inside aquarium",
        (x, -1.69, z),
        (size, size, size),
        aquarium_glint,
        cat,
        segments=20,
        rings=12,
    )

# Fine white arcs emphasize the round glass without hiding the cat's face.
tube(
    "Aquarium curved highlight",
    [(-0.67, -1.96, 1.95), (-0.76, -1.92, 1.77), (-0.78, -1.91, 1.57)],
    0.022,
    aquarium_glint,
    cat,
)
tube(
    "Aquarium curved highlight",
    [(0.73, -1.90, 1.91), (0.79, -1.87, 1.76)],
    0.015,
    aquarium_glint,
    cat,
)

# Studio backdrop, camera and soft cool/warm lights are kept out of the game export.
floor_mat = make_material("Deep blue studio backdrop", (0.025, 0.12, 0.18), roughness=0.83)
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.13))
ground = bpy.context.object
ground.name = "Studio ground"
ground.data.materials.append(floor_mat)
move_to_collection(ground, studio)

camera_data = bpy.data.cameras.new("Swimming Cat Portrait Camera")
camera = bpy.data.objects.new("Swimming Cat Portrait Camera", camera_data)
studio.objects.link(camera)
camera.location = (4.8, -8.7, 5.2)
camera.data.type = "ORTHO"
camera.data.ortho_scale = 5.2
point_camera(camera, (0, 0.05, 1.22))
scene.camera = camera
area_light("Large cool softbox", (1.7, -4.5, 6.5), 950, (0.66, 0.86, 1.0), 5, studio)
area_light("Warm fur fill", (-4, -2.4, 3.2), 700, (1.0, 0.56, 0.31), 4, studio)
area_light("Blue tail rim", (1, 3.2, 4.7), 1200, (0.18, 0.67, 1.0), 3.5, studio)

scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 1100
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = False
scene.render.filepath = PREVIEW_PATH
scene.world.color = (0.015, 0.04, 0.07)
scene.view_settings.view_transform = "AgX"

# Save the editable source first; export only the cat as a portable binary glTF.
bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
bpy.ops.object.select_all(action="DESELECT")
for obj in list(cat.objects):
    if obj.type == "CURVE":
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.convert(target="MESH")
        obj.select_set(False)
for obj in cat.objects:
    if obj.type == "MESH":
        obj.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=GLB_PATH,
    export_format="GLB",
    use_selection=True,
    export_materials="EXPORT",
    export_cameras=False,
    export_lights=False,
)
print("Saved Blender scene:", BLEND_PATH)
print("Exported GLB:", GLB_PATH)
print("Character mesh objects:", sum(1 for obj in cat.objects if obj.type == "MESH"))
