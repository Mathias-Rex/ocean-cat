import bpy
import math
import os


SCRIPT_PATH = globals().get("__file__")
if SCRIPT_PATH:
    ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT_PATH), "..", ".."))
    OUTPUT_DIR = os.path.dirname(os.path.abspath(SCRIPT_PATH))
else:
    ROOT = os.path.dirname(os.path.dirname(os.path.abspath(bpy.data.filepath)))
    OUTPUT_DIR = os.path.join(ROOT, "study", "cat-anim")
SOURCE_BLEND = os.path.join(ROOT, "assets", "swimming-cat.blend")
OUTPUT_BLEND = os.path.join(OUTPUT_DIR, "cat-swim-rigged.blend")
OUTPUT_GLB = os.path.join(OUTPUT_DIR, "cat-swim-rigged.glb")
CAT_COLLECTION_NAME = "Swimming Cat - export"


def bone_pose(armature, name):
    return armature.pose.bones[name]


def add_bone(edit_bones, name, head, tail, parent):
    bone = edit_bones.new(name)
    bone.head = head
    bone.tail = tail
    if parent:
        bone.parent = edit_bones[parent]
        bone.use_connect = False
    return bone


def find_bone_for_object(name):
    lower_name = name.lower()

    for side, prefix in (("Left", "L"), ("Right", "R")):
        for limb in ("front", "hind"):
            stem = side + " " + limb
            bone_stem = ("Front" if limb == "front" else "Hind") + "." + prefix
            if name.startswith(stem + " upper leg"):
                return bone_stem + ".Upper"
            if name.startswith(stem + " lower leg"):
                return bone_stem + ".Lower"
            if name.startswith(stem + " soft paw"):
                return bone_stem + ".Paw"
            if name.startswith(stem + " ") and any(
                detail in lower_name for detail in ("toe", "claw", "paw pad")
            ):
                return bone_stem + ".Paw"

    if lower_name.startswith("long curled floating tail") or lower_name.startswith(
        "tail tabby ring"
    ):
        return "Tail"

    head_parts = (
        "head",
        "ear",
        "eye",
        "muzzle",
        "nose",
        "smile",
        "whisker",
        "cheek",
        "forehead",
        "aquarium",
        "bubble inside",
    )
    if any(part in lower_name for part in head_parts):
        return "Head"

    return "Body"


def make_armature(collection):
    data = bpy.data.armatures.new("Swimming Cat Skeleton")
    rig = bpy.data.objects.new("Swimming Cat Rig", data)
    collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bones = data.edit_bones

    add_bone(bones, "Root", (0, 0.35, 0.15), (0, 0.35, 0.75), None)
    add_bone(bones, "Body", (0, 0.72, 1.05), (0, -0.72, 1.05), "Root")
    add_bone(bones, "Head", (0, -0.73, 1.12), (0, -1.32, 1.58), "Body")

    leg_bones = {
        "Front.L": (
            (-0.42, -0.76, 1.15),
            (-0.88, -1.12, 1.12),
            (-1.20, -1.65, 1.02),
            (-1.22, -1.91, 1.02),
        ),
        "Front.R": (
            (0.42, -0.76, 1.15),
            (0.91, -1.12, 1.25),
            (1.23, -1.65, 1.28),
            (1.25, -1.91, 1.28),
        ),
        "Hind.L": (
            (-0.42, 0.63, 1.08),
            (-0.72, 0.93, 0.99),
            (-0.89, 1.22, 0.88),
            (-0.91, 1.48, 0.88),
        ),
        "Hind.R": (
            (0.42, 0.63, 1.08),
            (0.74, 0.89, 1.16),
            (0.93, 1.18, 1.23),
            (0.95, 1.44, 1.23),
        ),
    }

    for stem, points in leg_bones.items():
        hip, elbow, paw, toe = points
        upper = stem + ".Upper"
        lower = stem + ".Lower"
        paw_bone = stem + ".Paw"
        add_bone(bones, upper, hip, elbow, "Body")
        add_bone(bones, lower, elbow, paw, upper)
        add_bone(bones, paw_bone, paw, toe, lower)

    add_bone(
        bones,
        "Tail",
        (0.03, 1.0, 1.13),
        (0.65, 2.38, 1.53),
        "Body",
    )
    bpy.ops.object.mode_set(mode="OBJECT")
    rig.show_in_front = True
    rig.display_type = "WIRE"
    return rig


BODY_MESH_NAME = "Swimming cat body"
# Approximate half-thickness of each body part around its bone, for smooth weights.
BONE_THICKNESS = {"Body": 0.5, "Head": 0.45, "Tail": 0.13, "Upper": 0.2, "Lower": 0.145, "Paw": 0.2}


def segment_distance(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return (p - (a + ab * t)).length


def add_smooth_weights(obj, armature):
    """Weight the single blended body mesh by distance to each deforming bone."""
    bones = []
    for bone in armature.data.bones:
        if bone.name == "Root":
            continue
        thickness = BONE_THICKNESS.get(bone.name, BONE_THICKNESS.get(bone.name.split(".")[-1], 0.15))
        bones.append((bone.name, bone.head_local.copy(), bone.tail_local.copy(), thickness))
    groups = {name: obj.vertex_groups.new(name=name) for name, *_ in bones}
    to_world = obj.matrix_world
    for vert in obj.data.vertices:
        p = to_world @ vert.co
        scored = [(segment_distance(p, a, b) - r, name) for name, a, b, r in bones]
        best = min(score for score, _ in scored)
        weights = [(math.exp(-(score - best) / 0.05), name) for score, name in scored if score - best < 0.25]
        total = sum(w for w, _ in weights)
        for w, name in weights:
            if w / total > 0.02:
                groups[name].add([vert.index], w / total, "REPLACE")


def bind_mesh(obj, armature, bone_name):
    if obj.name.startswith(BODY_MESH_NAME):
        add_smooth_weights(obj, armature)
    else:
        group = obj.vertex_groups.new(name=bone_name)
        if obj.data.vertices:
            group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")

    world_matrix = obj.matrix_world.copy()
    obj.parent = armature
    obj.matrix_world = world_matrix

    modifier = obj.modifiers.new("Swimming cat skin", "ARMATURE")
    modifier.object = armature
    modifier.use_vertex_groups = True


def create_swim_action(armature, scene):
    armature.animation_data_create()
    action = bpy.data.actions.new("Swim Loop")
    armature.animation_data.action = action
    scene.frame_start = 1
    scene.frame_end = 31
    scene.render.fps = 30

    phases = {
        "Front.L": 0.0,
        "Front.R": math.pi,
        "Hind.L": math.pi,
        "Hind.R": 0.0,
    }
    key_frames = (1, 9, 17, 25, 31)

    for frame in key_frames:
        cycle = 2.0 * math.pi * (frame - 1) / 30.0
        body = bone_pose(armature, "Body")
        body.rotation_mode = "XYZ"
        body.rotation_euler = (
            0.035 * math.sin(cycle),
            0.0,
            0.025 * math.cos(cycle),
        )
        body.keyframe_insert(data_path="rotation_euler", frame=frame, group="Body")

        head = bone_pose(armature, "Head")
        head.rotation_mode = "XYZ"
        head.rotation_euler = (
            0.018 * math.sin(cycle + 0.4),
            0.0,
            0.025 * math.sin(cycle + 0.4),
        )
        head.keyframe_insert(data_path="rotation_euler", frame=frame, group="Head")

        tail = bone_pose(armature, "Tail")
        tail.rotation_mode = "XYZ"
        tail.rotation_euler = (
            0.12 * math.sin(cycle),
            0.08 * math.sin(cycle + 0.6),
            0.27 * math.sin(cycle + 0.8),
        )
        tail.keyframe_insert(data_path="rotation_euler", frame=frame, group="Tail")

        for stem, offset in phases.items():
            phase = cycle + offset
            upper = bone_pose(armature, stem + ".Upper")
            upper.rotation_mode = "XYZ"
            upper.rotation_euler = (
                0.34 * math.sin(phase),
                0.12 * math.sin(phase + 0.7),
                0.43 * math.sin(phase + 0.5),
            )
            upper.keyframe_insert(
                data_path="rotation_euler", frame=frame, group=stem + " upper"
            )

            lower = bone_pose(armature, stem + ".Lower")
            lower.rotation_mode = "XYZ"
            lower.rotation_euler = (
                0.42 * math.sin(phase + 1.1),
                0.06 * math.sin(phase),
                0.22 * math.sin(phase + 1.0),
            )
            lower.keyframe_insert(
                data_path="rotation_euler", frame=frame, group=stem + " lower"
            )

            paw = bone_pose(armature, stem + ".Paw")
            paw.rotation_mode = "XYZ"
            paw.rotation_euler = (
                0.16 * math.sin(phase + 1.5),
                0.05 * math.sin(phase),
                0.12 * math.sin(phase + 1.2),
            )
            paw.keyframe_insert(
                data_path="rotation_euler", frame=frame, group=stem + " paw"
            )

    for curve in getattr(action, "fcurves", []):
        for key in curve.keyframe_points:
            key.interpolation = "BEZIER"

    scene.frame_set(1)
    return action


def main():
    if not os.path.isfile(SOURCE_BLEND):
        raise FileNotFoundError("Base swimming cat scene not found: " + SOURCE_BLEND)

    if os.path.normcase(os.path.abspath(bpy.data.filepath)) != os.path.normcase(
        os.path.abspath(SOURCE_BLEND)
    ):
        bpy.ops.wm.open_mainfile(filepath=SOURCE_BLEND)

    collection = bpy.data.collections.get(CAT_COLLECTION_NAME)
    if collection is None:
        raise RuntimeError("Missing cat collection: " + CAT_COLLECTION_NAME)

    armatures = [obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE"]
    if armatures:
        raise RuntimeError(
            "The base scene already contains an armature; open the unrigged source scene."
        )

    for obj in list(collection.objects):
        if obj.type == "CURVE":
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.convert(target="MESH")

    rig = make_armature(collection)
    bound_count = 0
    for obj in list(collection.objects):
        if obj.type != "MESH":
            continue
        bind_mesh(obj, rig, find_bone_for_object(obj.name))
        bound_count += 1

    if bound_count == 0:
        raise RuntimeError("No character meshes were found to bind.")

    create_swim_action(rig, bpy.context.scene)
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    for obj in collection.objects:
        if obj.type == "MESH":
            obj.select_set(True)

    bpy.ops.wm.save_as_mainfile(filepath=OUTPUT_BLEND)
    bpy.ops.export_scene.gltf(
        filepath=OUTPUT_GLB,
        export_format="GLB",
        use_selection=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_skins=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
    )
    print("Saved rigged Blender scene:", OUTPUT_BLEND)
    print("Exported animated GLB:", OUTPUT_GLB)
    print("Bound character meshes:", bound_count)
    print("Animation:", rig.animation_data.action.name)


main()
