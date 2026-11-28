import bpy
import math
import os
from mathutils import Vector


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BLEND_PATH = ROOT + r"\assets\diver-cat.blend"
GLB_PATH = ROOT + r"\assets\diver-cat.glb"


def material(name, color, metallic=0.0, roughness=0.4, alpha=1.0, transmission=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, alpha)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1.0)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Alpha"].default_value = alpha
    shader.inputs["Transmission Weight"].default_value = transmission
    if alpha < 1:
        mat.surface_render_method = "DITHERED"
    return mat


def assign(obj, mat):
    obj.data.materials.append(mat)
    return obj


def smooth(obj):
    if obj.type == "MESH":
        for face in obj.data.polygons:
            face.use_smooth = True
    return obj


def sphere(name, location, scale, mat, collection, segments=32, rings=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    assign(obj, mat)
    smooth(obj)
    for coll in list(obj.users_collection):
        coll.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def cylinder(name, start, end, radius, mat, collection, vertices=24, radius2=None):
    start, end = Vector(start), Vector(end)
    delta = end - start
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices,
        radius1=radius,
        radius2=radius if radius2 is None else radius2,
        depth=delta.length,
        location=(start + end) / 2,
    )
    obj = bpy.context.object
    obj.name = name
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = delta.to_track_quat("Z", "Y")
    assign(obj, mat)
    smooth(obj)
    bevel = obj.modifiers.new("Soft edges", "BEVEL")
    bevel.width = min(radius * 0.18, 0.06)
    bevel.segments = 3
    obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
    for coll in list(obj.users_collection):
        coll.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def torus(name, location, major, minor, mat, collection, rotation=None):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major, minor_radius=minor, major_segments=64, minor_segments=12,
        location=location, rotation=rotation or (0, 0, 0),
    )
    obj = bpy.context.object
    obj.name = name
    assign(obj, mat)
    smooth(obj)
    for coll in list(obj.users_collection):
        coll.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def rounded_box(name, location, scale, mat, collection, bevel=0.12):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    assign(obj, mat)
    modifier = obj.modifiers.new("Rounded corners", "BEVEL")
    modifier.width = bevel
    modifier.segments = 4
    obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
    for coll in list(obj.users_collection):
        coll.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def curve(name, points, radius, mat, collection):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.resolution_u = 16
    data.bevel_depth = radius
    data.bevel_resolution = 4
    spline = data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for point, co in zip(spline.points, points):
        point.co = (*co, 1)
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    assign(obj, mat)
    return obj


def triangle(name, vertices, mat, collection):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], [(0, 1, 2)])
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    bevel = obj.modifiers.new("Rounded ear edges", "BEVEL")
    bevel.width = 0.06
    bevel.segments = 3
    obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    return obj


def point_camera(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


# Start with a clean scene and keep the exported character separate from its studio.
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for collection in list(bpy.data.collections):
    if collection.name != "Collection":
        bpy.data.collections.remove(collection)

scene = bpy.context.scene
character = bpy.data.collections.new("Diver Cat - export")
scene.collection.children.link(character)
studio = bpy.data.collections.new("Studio - render only")
scene.collection.children.link(studio)

fur = material("Warm ginger fur", (0.92, 0.38, 0.12), roughness=0.78)
fur_light = material("Cream muzzle and belly", (1.0, 0.79, 0.52), roughness=0.82)
ear_inner = material("Coral pink ear interiors", (0.96, 0.32, 0.34), roughness=0.6)
navy = material("Deep ocean blue suit", (0.035, 0.19, 0.35), metallic=0.12, roughness=0.38)
blue = material("Bright teal suit panels", (0.06, 0.62, 0.68), metallic=0.08, roughness=0.32)
yellow = material("Golden safety details", (1.0, 0.61, 0.08), metallic=0.15, roughness=0.3)
rubber = material("Dark rubber", (0.025, 0.055, 0.075), roughness=0.5)
white = material("Eye whites", (1.0, 0.96, 0.83), roughness=0.24)
black = material("Pupils and mouth", (0.025, 0.018, 0.02), roughness=0.2)
pink = material("Nose", (1.0, 0.31, 0.43), roughness=0.28)
glass = material("Clear aquarium glass", (0.47, 0.85, 0.94), roughness=0.045, alpha=0.12, transmission=0.92)
glass_glint = material("Glass highlights", (0.57, 0.96, 1.0), metallic=0.1, roughness=0.16, alpha=0.75)
water = material("Aquarium water", (0.035, 0.58, 0.77), roughness=0.16, alpha=0.68, transmission=0.25)
bubble_mat = material("Air bubbles", (0.63, 0.96, 1.0), metallic=0.08, roughness=0.12, alpha=0.82)

# Compact, toy-like pressure suit.
sphere("Suit torso", (0, 0, 1.82), (0.66, 0.43, 0.83), navy, character)
sphere("Cream chest bib", (0, -0.365, 1.99), (0.39, 0.09, 0.43), fur_light, character)
rounded_box("Chest control panel", (0, -0.463, 2.15), (0.33, 0.075, 0.21), blue, character, 0.07)
for x, mat in [(-0.09, yellow), (0, pink), (0.09, white)]:
    sphere("Control button", (x, -0.51, 2.18), (0.035, 0.022, 0.035), mat, character, 16, 12)
sphere("Utility belt", (0, 0, 1.22), (0.63, 0.43, 0.16), blue, character)
rounded_box("Belt buckle", (0, -0.421, 1.22), (0.2, 0.07, 0.13), yellow, character, 0.035)

# Backpack and paired oxygen cylinders.
rounded_box("Life support pack", (0, 0.43, 1.92), (0.77, 0.36, 0.8), rubber, character, 0.16)
for x in (-0.25, 0.25):
    cylinder("Oxygen tank", (x, 0.54, 1.48), (x, 0.54, 2.47), 0.16, yellow, character, radius2=0.13)
    cylinder("Tank cap", (x, 0.54, 2.43), (x, 0.54, 2.57), 0.075, rubber, character)
    torus("Tank band", (x, 0.54, 1.72), 0.145, 0.025, blue, character, (math.pi / 2, 0, 0))

# Arms, padded gloves, legs and broad little swim fins.
for side in (-1, 1):
    x = side
    sphere("Shoulder", (x * 0.57, 0, 2.34), (0.27, 0.32, 0.29), blue, character)
    cylinder("Sleeve", (x * 0.61, 0, 2.32), (x * 0.84, -0.01, 1.83), 0.205, navy, character)
    torus("Wrist cuff", (x * 0.84, -0.01, 1.84), 0.165, 0.035, yellow, character, (0, math.pi / 2, 0))
    sphere("Mittens", (x * 0.87, -0.035, 1.68), (0.2, 0.21, 0.2), yellow, character)
    sphere("Leg", (x * 0.3, 0.015, 0.73), (0.25, 0.31, 0.54), navy, character)
    sphere("Boot", (x * 0.31, -0.04, 0.34), (0.27, 0.36, 0.2), yellow, character)
    rounded_box("Swim fin", (x * 0.31, -0.38, 0.29), (0.36, 0.72, 0.12), blue, character, 0.1)
    cylinder("Boot trim", (x * 0.31, -0.02, 0.48), (x * 0.31, -0.02, 0.55), 0.23, rubber, character)

# Oversized transparent aquarium dome; the glass surface remains see-through in Blender and glTF.
sphere("Spherical aquarium dome", (0, 0, 3.78), (1.03, 1.03, 1.03), glass, character, 48, 32)
torus("Helmet neck seal", (0, 0, 2.94), 0.73, 0.13, rubber, character)
torus("Golden helmet locking ring", (0, 0, 3.055), 0.77, 0.075, yellow, character)
torus("Inner seal ring", (0, 0, 3.14), 0.72, 0.035, blue, character)

# A shallow pool at the bottom of the aquarium, with a bright waterline and bubbles.
sphere("Water pool", (0, 0, 3.14), (0.72, 0.72, 0.22), water, character)
torus("Water surface line", (0, 0, 3.34), 0.65, 0.022, glass_glint, character)
for x, z, size in [(-0.57, 3.58, 0.055), (0.58, 3.77, 0.04), (0.51, 3.47, 0.028), (-0.46, 4.13, 0.035)]:
    sphere("Floating bubble", (x, -0.28, z), (size, size, size), bubble_mat, character, 16, 12)

# Cat head and face, arranged to be clearly visible through the glass.
sphere("Cat head", (0, -0.055, 3.91), (0.59, 0.49, 0.59), fur, character)
triangle("Left cat ear", [(-0.53, -0.05, 4.18), (-0.52, -0.04, 4.79), (-0.13, -0.06, 4.38)], fur, character)
triangle("Right cat ear", [(0.13, -0.06, 4.38), (0.52, -0.04, 4.79), (0.53, -0.05, 4.18)], fur, character)
triangle("Left inner ear", [(-0.45, -0.112, 4.3), (-0.48, -0.11, 4.64), (-0.25, -0.12, 4.39)], ear_inner, character)
triangle("Right inner ear", [(0.25, -0.12, 4.39), (0.48, -0.11, 4.64), (0.45, -0.112, 4.3)], ear_inner, character)
for x in (-0.22, 0.22):
    sphere("Eye white", (x, -0.492, 3.99), (0.145, 0.075, 0.18), white, character)
    sphere("Eye pupil", (x, -0.555, 3.985), (0.075, 0.045, 0.113), black, character)
    sphere("Eye sparkle", (x - 0.025, -0.593, 4.035), (0.027, 0.018, 0.035), white, character, 16, 12)
    sphere("Freckle", (x * 1.58, -0.5, 3.82), (0.025, 0.018, 0.025), ear_inner, character, 16, 12)
sphere("Left muzzle", (-0.12, -0.49, 3.78), (0.17, 0.12, 0.12), fur_light, character)
sphere("Right muzzle", (0.12, -0.49, 3.78), (0.17, 0.12, 0.12), fur_light, character)
sphere("Tiny pink nose", (0, -0.609, 3.82), (0.075, 0.045, 0.055), pink, character, 20, 12)
curve("Smile", [(0, -0.61, 3.78), (0, -0.62, 3.73), (-0.07, -0.61, 3.70)], 0.012, black, character)
curve("Smile", [(0, -0.61, 3.73), (0.07, -0.61, 3.70)], 0.012, black, character)
for side in (-1, 1):
    for dz in (-0.025, 0.015, 0.055):
        curve(
            "Whisker",
            [(side * 0.25, -0.51, 3.79 + dz), (side * 0.47, -0.48, 3.81 + dz), (side * 0.65, -0.42, 3.83 + dz * 1.7)],
            0.009, fur_light, character,
        )

# Distinct glass reflections make the spherical aquarium legible from the camera.
curve("Dome reflection", [(-0.76, -0.64, 4.46), (-0.64, -0.77, 4.68), (-0.39, -0.82, 4.82)], 0.027, glass_glint, character)
curve("Dome reflection", [(0.72, -0.68, 4.32), (0.81, -0.64, 4.52), (0.77, -0.61, 4.65)], 0.018, glass_glint, character)

# Studio ground and lighting are intentionally excluded from the runtime GLB.
ground_mat = material("Studio floor", (0.035, 0.12, 0.19), roughness=0.65)
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, 0.12))
ground = bpy.context.object
ground.name = "Studio ground"
assign(ground, ground_mat)
for coll in list(ground.users_collection):
    coll.objects.unlink(ground)
studio.objects.link(ground)

camera_data = bpy.data.cameras.new("Portrait Camera")
camera = bpy.data.objects.new("Portrait Camera", camera_data)
studio.objects.link(camera)
camera.location = (5.8, -10.5, 5.3)
point_camera(camera, (0, 0, 2.56))
camera.data.type = "ORTHO"
camera.data.ortho_scale = 6.35
scene.camera = camera

def area_light(name, location, energy, color, size):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.color = color
    data.shape = "DISK"
    data.size = size
    obj = bpy.data.objects.new(name, data)
    studio.objects.link(obj)
    obj.location = location
    point_camera(obj, (0, 0, 2.4))

area_light("Large softbox", (2.5, -5.0, 8.0), 850, (0.68, 0.88, 1.0), 5.0)
area_light("Warm fill", (-4.0, -2.0, 4.5), 600, (1.0, 0.57, 0.31), 4.0)
area_light("Aquarium rim light", (1.0, 3.5, 6.0), 1100, (0.2, 0.72, 1.0), 3.0)

scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 1000
scene.render.resolution_y = 1000
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = False
scene.render.filepath = "//diver-cat-preview.png"
scene.world.color = (0.015, 0.045, 0.075)
scene.view_settings.view_transform = "AgX"
scene.render.engine = "BLENDER_EEVEE"

# Save a fully editable scene, then export only the character collection as a glTF binary.
bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
bpy.ops.object.select_all(action="DESELECT")
export_objects = [obj for obj in character.objects if obj.type in {"MESH", "CURVE"}]
for obj in export_objects:
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    if obj.type == "CURVE":
        bpy.ops.object.convert(target="MESH")
for obj in list(bpy.context.selected_objects):
    obj.select_set(False)
export_objects = [obj for obj in character.objects if obj.type == "MESH"]
for obj in export_objects:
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
print("Character mesh objects:", len(export_objects))
