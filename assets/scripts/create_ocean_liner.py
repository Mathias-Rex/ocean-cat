import bpy
import math
import os
from mathutils import Vector


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ASSET_DIR = os.path.join(ROOT, "assets")
BLEND_PATH = os.path.join(ASSET_DIR, "ocean-liner.blend")
GLB_PATH = os.path.join(ASSET_DIR, "ocean-liner.glb")


def make_material(name, color, roughness=0.48, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return mat


def move_to_collection(obj, collection):
    for old_collection in list(obj.users_collection):
        old_collection.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def assign(obj, mat, collection):
    obj.data.materials.append(mat)
    return move_to_collection(obj, collection)


def rounded_box(name, location, dimensions, mat, collection, bevel=0.08):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    assign(obj, mat, collection)
    edge = obj.modifiers.new("Soft deck edges", "BEVEL")
    edge.width = bevel
    edge.segments = 3
    obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    return obj


def ellipsoid(name, location, scale, mat, collection, segments=20, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments, ring_count=rings, location=location
    )
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    assign(obj, mat, collection)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def cylinder(name, location, radius, depth, mat, collection, radius_top=None, vertices=24):
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices,
        radius1=radius,
        radius2=radius if radius_top is None else radius_top,
        depth=depth,
        location=location,
    )
    obj = bpy.context.object
    obj.name = name
    assign(obj, mat, collection)
    for face in obj.data.polygons:
        face.use_smooth = True
    bevel = obj.modifiers.new("Rounded cylinder edges", "BEVEL")
    bevel.width = min(radius * 0.06, 0.025)
    bevel.segments = 2
    obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    return obj


def rod_between(name, start, end, radius, mat, collection, vertices=12):
    start = Vector(start)
    end = Vector(end)
    delta = end - start
    obj = cylinder(
        name,
        (start + end) / 2,
        radius,
        delta.length,
        mat,
        collection,
        vertices=vertices,
    )
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = delta.to_track_quat("Z", "Y")
    return obj


def torus(name, location, major_radius, minor_radius, mat, collection, rotation=None):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_radius,
        minor_radius=minor_radius,
        major_segments=24,
        minor_segments=8,
        location=location,
        rotation=rotation or (0, 0, 0),
    )
    obj = bpy.context.object
    obj.name = name
    assign(obj, mat, collection)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def tube(name, points, radius, mat, collection):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.resolution_u = 1
    data.bevel_depth = radius
    data.bevel_resolution = 2
    spline = data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for point, co in zip(spline.points, points):
        point.co = (*co, 1)
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def deck_house(name, center_x, length, width, z_bottom, height, mat, collection):
    bevel = min(0.11, height * 0.25, width * 0.08)
    return rounded_box(
        name,
        (center_x, 0, z_bottom + height / 2),
        (length, width, height),
        mat,
        collection,
        bevel,
    )


def make_hull(mat_red, mat_black, collection):
    stations = [
        (-7.5, 0.025),
        (-7.15, 0.20),
        (-6.5, 0.48),
        (-5.5, 0.76),
        (-3.8, 0.99),
        (-1.0, 1.08),
        (2.5, 1.06),
        (4.4, 0.99),
        (5.8, 0.78),
        (6.8, 0.48),
        (7.5, 0.08),
    ]
    profile = [
        (1.0, 1.67),
        (0.93, 1.16),
        (0.48, 0.61),
        (0.0, 0.37),
        (-0.48, 0.61),
        (-0.93, 1.16),
        (-1.0, 1.67),
    ]
    vertices = []
    for x, width in stations:
        vertices.extend((x, width * side, z) for side, z in profile)

    faces = []
    for section in range(len(stations) - 1):
        for side in range(len(profile) - 1):
            a = section * len(profile) + side
            b = a + len(profile)
            faces.append((a, b, b + 1, a + 1))
    faces.append(tuple(range(len(profile) - 1, -1, -1)))
    last_start = (len(stations) - 1) * len(profile)
    faces.append(tuple(last_start + index for index in range(len(profile))))

    mesh = bpy.data.meshes.new("Long ocean liner hull mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(mat_red)
    mesh.materials.append(mat_black)
    mesh.update()
    obj = bpy.data.objects.new("Red and black ocean liner hull", mesh)
    collection.objects.link(obj)

    for polygon in mesh.polygons:
        average_z = sum(mesh.vertices[index].co.z for index in polygon.vertices) / len(
            polygon.vertices
        )
        polygon.material_index = 0 if average_z < 0.86 else 1
        polygon.use_smooth = len(polygon.vertices) == 4
    bevel = obj.modifiers.new("Fine hull edge", "BEVEL")
    bevel.width = 0.018
    bevel.segments = 2
    obj.modifiers.new("Hull weighted normals", "WEIGHTED_NORMAL")
    return stations


def hull_width_at(x, stations):
    for index in range(len(stations) - 1):
        x0, width0 = stations[index]
        x1, width1 = stations[index + 1]
        if x0 <= x <= x1:
            t = (x - x0) / (x1 - x0)
            return width0 + (width1 - width0) * t
    return stations[-1][1]


def add_windows(prefix, center_x, count, length, side_y, z, mat, collection):
    for index in range(count):
        x = center_x - length / 2 + (index + 0.5) * length / count
        rounded_box(
            prefix + " window",
            (x, side_y, z),
            (0.105, 0.045, 0.105),
            mat,
            collection,
            0.018,
        )


def add_rail(name, x0, x1, side_y, z, mat, collection, post_count=24):
    tube(name + " upper rail", [(x0, side_y, z), (x1, side_y, z)], 0.018, mat, collection)
    lower_z = z - 0.27
    tube(
        name + " lower rail",
        [(x0, side_y, lower_z), (x1, side_y, lower_z)],
        0.012,
        mat,
        collection,
    )
    for index in range(post_count + 1):
        x = x0 + (x1 - x0) * index / post_count
        rod_between(
            name + " baluster",
            (x, side_y, lower_z),
            (x, side_y, z),
            0.012,
            mat,
            collection,
            vertices=8,
        )


def add_lifeboat(name, x, side, hull_mat, seat_mat, collection):
    y = side * 1.12
    ellipsoid(name + " hull", (x, y, 2.21), (0.48, 0.16, 0.13), hull_mat, collection)
    ellipsoid(name + " dark interior", (x, y - side * 0.01, 2.29), (0.35, 0.105, 0.035), seat_mat, collection)
    for offset in (-0.19, 0, 0.19):
        rounded_box(
            name + " bench",
            (x + offset, y, 2.32),
            (0.035, 0.16, 0.035),
            hull_mat,
            collection,
            0.008,
        )
    for offset in (-0.33, 0.33):
        rod_between(
            name + " davit",
            (x + offset, side * 0.84, 2.56),
            (x + offset, side * 1.22, 2.13),
            0.025,
            seat_mat,
            collection,
        )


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
    point_camera(obj, (0, 0, 2.2))


bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for old_collection in list(bpy.data.collections):
    if old_collection.name != "Collection":
        bpy.data.collections.remove(old_collection)

scene = bpy.context.scene
ship_collection = bpy.data.collections.new("Northstar Ocean Liner - export")
scene.collection.children.link(ship_collection)
studio_collection = bpy.data.collections.new("Studio - render only")
scene.collection.children.link(studio_collection)

hull_red = make_material("Deep vermilion lower hull", (0.64, 0.09, 0.055), roughness=0.38)
hull_black = make_material("Midnight navy hull", (0.025, 0.075, 0.11), roughness=0.32)
deck_white = make_material("Warm ivory superstructure", (0.88, 0.84, 0.70), roughness=0.55)
deck_roof = make_material("Light stone deck roofs", (0.78, 0.75, 0.64), roughness=0.62)
funnel_yellow = make_material("Golden ochre funnels", (0.92, 0.50, 0.12), roughness=0.4)
funnel_black = make_material("Soot black funnel caps", (0.045, 0.055, 0.06), roughness=0.45)
window_glass = make_material("Deep blue porthole glass", (0.025, 0.13, 0.19), roughness=0.2, metallic=0.12)
brass = make_material("Warm brass fittings", (0.72, 0.43, 0.16), roughness=0.32, metallic=0.72)
rail_metal = make_material("Painted white railings", (0.82, 0.81, 0.70), roughness=0.42, metallic=0.18)
lifeboat_wood = make_material("Lifeboat cream and varnish", (0.85, 0.64, 0.34), roughness=0.48)
lifeboat_inside = make_material("Lifeboat dark interior", (0.20, 0.12, 0.065), roughness=0.72)
mast_metal = make_material("Mast bronze", (0.43, 0.31, 0.18), roughness=0.34, metallic=0.58)
rope = make_material("Rigging lines", (0.62, 0.57, 0.44), roughness=0.72)

# Broad, tapered waterline hull: about 15 Blender units long for a substantial
# game-scale liner rather than a miniature boat.
stations = make_hull(hull_red, hull_black, ship_collection)

# Five stepped passenger decks and a tapered forward promenade.
deck_house("Main promenade deck", 0.0, 14.25, 2.02, 1.61, 0.22, deck_roof, ship_collection)
deck_house("Boat deck", 0.0, 12.35, 1.88, 1.83, 0.24, deck_white, ship_collection)
deck_house("A deck passenger cabins", 0.0, 10.55, 1.68, 2.07, 0.36, deck_white, ship_collection)
deck_house("B deck passenger cabins", 0.35, 8.7, 1.48, 2.43, 0.34, deck_white, ship_collection)
deck_house("C deck passenger cabins", 0.3, 8.6, 1.28, 2.77, 0.32, deck_white, ship_collection)
deck_house("Forward forecastle", -5.45, 3.2, 1.52, 1.83, 0.46, deck_white, ship_collection)
deck_house("Stern promenade", 5.25, 2.8, 1.48, 1.83, 0.48, deck_white, ship_collection)

# A dark boot stripe, white sheer line, and rows of small, warm-lit portholes.
for side in (-1, 1):
    waterline_points = [
        (x, side * width * 0.985, 0.89)
        for x, width in stations[2:-2]
    ]
    tube("Hull waterline stripe", waterline_points, 0.035, brass, ship_collection)
    sheer_points = [
        (x, side * width, 1.62)
        for x, width in stations[1:-1]
    ]
    tube("White sheer stripe", sheer_points, 0.032, deck_white, ship_collection)

    for index in range(25):
        x = -5.9 + index * 0.49
        width = hull_width_at(x, stations)
        y = side * (width * 0.91)
        ellipsoid(
            "Hull porthole glass",
            (x, y + side * 0.01, 1.34),
            (0.047, 0.018, 0.047),
            window_glass,
            ship_collection,
            segments=16,
            rings=10,
        )
        torus(
            "Brass porthole rim",
            (x, y + side * 0.026, 1.34),
            0.057,
            0.012,
            brass,
            ship_collection,
            (math.pi / 2, 0, 0),
        )

# Repeated cabin windows emphasize the long, tiered passenger decks.
for side in (-1, 1):
    add_windows("A deck", 0.0, 25, 9.9, side * 0.856, 2.29, window_glass, ship_collection)
    add_windows("B deck", 0.35, 21, 8.15, side * 0.756, 2.65, window_glass, ship_collection)
    add_windows("C deck", 0.9, 15, 6.0, side * 0.656, 2.98, window_glass, ship_collection)
    add_rail("Boat deck railing", -5.85, 5.85, side * 0.91, 2.12, rail_metal, ship_collection, 30)
    add_rail("B deck railing", -3.85, 4.55, side * 0.76, 2.88, rail_metal, ship_collection, 22)

# Bridge, wheelhouse, windows and forward wings.
deck_house("Navigation bridge", -4.25, 2.4, 1.63, 3.03, 0.43, deck_roof, ship_collection)
deck_house("Wheelhouse", -4.40, 1.28, 1.44, 3.46, 0.37, deck_white, ship_collection)
for side in (-1, 1):
    rounded_box(
        "Wheelhouse panoramic glazing",
        (-4.41, side * 0.734, 3.67),
        (1.0, 0.035, 0.15),
        window_glass,
        ship_collection,
        0.025,
    )
    rod_between(
        "Bridge wing support",
        (-4.4, side * 0.68, 3.09),
        (-4.4, side * 1.02, 3.44),
        0.035,
        rail_metal,
        ship_collection,
    )

# Four unmistakable ochre funnels with soot caps and thin pale bands.
for index, x in enumerate((-3.25, -1.12, 1.12, 3.25), start=1):
    base_z = 3.09
    cylinder(
        "Funnel %d ochre stack" % index,
        (x, 0, base_z + 0.58),
        0.39,
        1.16,
        funnel_yellow,
        ship_collection,
        radius_top=0.31,
        vertices=32,
    )
    cylinder(
        "Funnel %d black crown" % index,
        (x, 0, base_z + 1.17),
        0.32,
        0.18,
        funnel_black,
        ship_collection,
        radius_top=0.29,
        vertices=32,
    )
    torus(
        "Funnel %d ivory band" % index,
        (x, 0, base_z + 0.89),
        0.335,
        0.035,
        deck_roof,
        ship_collection,
    )
    cylinder(
        "Funnel %d lower footing" % index,
        (x, 0, base_z + 0.035),
        0.43,
        0.07,
        deck_roof,
        ship_collection,
        vertices=32,
    )

# Six lifeboats per side, each with a little interior, benches and davits.
for side in (-1, 1):
    for index, x in enumerate((-5.1, -3.35, -1.6, 0.15, 1.9, 3.65), start=1):
        add_lifeboat(
            "Lifeboat %s %02d" % ("port" if side < 0 else "starboard", index),
            x,
            side,
            lifeboat_wood,
            lifeboat_inside,
            ship_collection,
        )

# Twin masts, crow's nests, cross spars and light rigging.
for name, x in (("Foremast", -5.8), ("Mainmast", 5.7)):
    mast_base = 3.04
    rod_between(name + " lower mast", (x, 0, mast_base), (x, 0, 4.95), 0.055, mast_metal, ship_collection)
    rod_between(name + " upper mast", (x, 0, 4.95), (x, 0, 5.72), 0.034, mast_metal, ship_collection)
    torus(name + " crow's nest rim", (x, 0, 4.85), 0.16, 0.025, brass, ship_collection)
    rod_between(name + " cross spar", (x, -0.62, 4.42), (x, 0.62, 4.42), 0.025, mast_metal, ship_collection)
    for side in (-1, 1):
        tube(
            name + " rigging",
            [(x, side * 0.72, 2.86), (x, 0, 4.95), (x, side * 0.35, 5.70)],
            0.009,
            rope,
            ship_collection,
        )
    ellipsoid(name + " masthead lamp", (x, 0, 5.76), (0.075, 0.075, 0.075), brass, ship_collection)

# Bow anchor stocks and two streamlined stern propeller assemblies.
for side in (-1, 1):
    anchor_y = side * 0.73
    tube(
        "Bow anchor shank",
        [(-6.88, anchor_y, 1.11), (-6.82, anchor_y, 0.80), (-6.56, anchor_y, 0.80)],
        0.045,
        funnel_black,
        ship_collection,
    )
    rod_between(
        "Bow anchor fluke",
        (-6.63, anchor_y, 0.67),
        (-6.46, anchor_y, 0.91),
        0.055,
        funnel_black,
        ship_collection,
    )

for side in (-1, 0, 1):
    y = side * 0.40
    rod_between("Propeller shaft", (6.0, y, 0.55), (7.0, y, 0.48), 0.045, brass, ship_collection)
    torus(
        "Propeller hub",
        (7.03, y, 0.48),
        0.11,
        0.05,
        brass,
        ship_collection,
        (0, math.pi / 2, 0),
    )
    for blade_index in range(3):
        angle = blade_index * (2 * math.pi / 3)
        blade = ellipsoid(
            "Propeller blade",
            (7.07, y + math.cos(angle) * 0.18, 0.48 + math.sin(angle) * 0.18),
            (0.045, 0.10, 0.21),
            brass,
            ship_collection,
            segments=16,
            rings=10,
        )
        blade.rotation_euler.x = angle

# Thin ventilators, cargo booms and brass deck details.
for x in (-5.8, -4.6, 4.8, 5.8):
    cylinder("Deck ventilator", (x, 0, 2.62), 0.105, 0.45, deck_roof, ship_collection, radius_top=0.075)
    torus("Ventilator cap", (x, 0, 2.86), 0.085, 0.02, brass, ship_collection)

for side in (-1, 1):
    rod_between("Forward cargo boom", (-6.0, 0, 3.08), (-6.0, side * 0.82, 2.30), 0.035, mast_metal, ship_collection)
    tube(
        "Forward cargo boom cable",
        [(-6.0, 0, 3.12), (-6.0, side * 0.82, 2.23)],
        0.012,
        rope,
        ship_collection,
    )

# Studio ground and lighting stay out of the game-ready GLB.
floor_material = make_material("Studio ocean blue floor", (0.025, 0.10, 0.15), roughness=0.7)
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.02))
ground = bpy.context.object
ground.name = "Studio ground"
assign(ground, floor_material, studio_collection)

camera_data = bpy.data.cameras.new("Ocean Liner Portrait Camera")
camera = bpy.data.objects.new("Ocean Liner Portrait Camera", camera_data)
studio_collection.objects.link(camera)
camera.location = (13, -17, 10)
camera.data.type = "ORTHO"
camera.data.ortho_scale = 19.0
point_camera(camera, (0, 0, 2.7))
scene.camera = camera
area_light("Soft warm key", (-7, -9, 13), 1700, (1.0, 0.76, 0.51), 8, studio_collection)
area_light("Cool sea fill", (5, -2, 8), 1350, (0.37, 0.73, 1.0), 7, studio_collection)
area_light("Skyline rim", (0, 9, 11), 2000, (0.26, 0.65, 1.0), 6, studio_collection)

scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 1200
scene.render.resolution_y = 760
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "AgX"
scene.world.color = (0.025, 0.065, 0.10)

bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)

# Convert curves and export only the ship collection to a portable GLB.
bpy.ops.object.select_all(action="DESELECT")
for obj in list(ship_collection.objects):
    if obj.type == "CURVE":
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.convert(target="MESH")
        bpy.context.view_layer.objects.active.select_set(False)
for obj in ship_collection.objects:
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
print("Saved ocean liner scene:", BLEND_PATH)
print("Exported ocean liner GLB:", GLB_PATH)
print("Ship mesh objects:", sum(1 for obj in ship_collection.objects if obj.type == "MESH"))
