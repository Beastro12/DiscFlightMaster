"""Photographs one tree model from all sides with light that is followed ray by ray. See README.md in this folder.

python scripts/pictures/bake.py <raw folder> <tree> [samples] [first view] [views]

Two pictures come out of each side: what the sun alone makes of the tree, and what the open sky alone does, each with
all the light that goes on from leaf to leaf and up from the grass. The page adds them up, each as strong as it is
where the tree stands. Needs Blender as a Python module (`pip install bpy`).
"""

import json
import math
import os
import re
import sys

import bpy
import numpy as np

RAW, NAME = os.path.abspath(sys.argv[1]), sys.argv[2]
SAMPLES = int(sys.argv[3]) if len(sys.argv) > 3 else 96
VIEWS = 16
FIRST = int(sys.argv[4]) if len(sys.argv) > 4 else 0
COUNT = int(sys.argv[5]) if len(sys.argv) > 5 else VIEWS
# the same numbers as SUN, SUN_LIGHT and SKY_LIGHT in src/render3d/light.ts
SUN = (-0.3, -0.64, 0.707)
SUN_LIGHT = (2.5, 2.36, 2.08)
SKY_LIGHT = (0.9, 1.07, 1.36)
# what the grass round the tree throws back
GRASS = (0.085, 0.11, 0.034)
# a broad leaf lets through about as much light as it throws back, a needle is thicker. It comes out yellower.
THROUGH = (1.12, 1.18, 0.62)
TREES = {
    "fir_a": dict(model="fir_tree_01", node="fir_tree_01_a_LOD0", cw=560, ch=1400, cols=8, leaf="twig", through=0.55),
    "fir_b": dict(model="fir_tree_01", node="fir_tree_01_b_LOD0", cw=560, ch=1260, cols=8, leaf="twig", through=0.55),
    "broad": dict(model="jacaranda_tree", node=None, cw=1232, ch=952, cols=4, leaf="leaves|leaf", through=0.95),
    "small": dict(model="tree_small_02", node=None, cw=936, ch=728, cols=4, leaf="leaves", through=0.95),
}
o = TREES[NAME]
folder = os.path.join(RAW, o["model"])

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(folder, o["model"] + ".gltf"))
tree = []
for ob in list(scene.objects):
    if ob.type == "MESH" and (o["node"] is None or ob.name == o["node"] or (ob.parent and ob.parent.name == o["node"])):
        tree.append(ob)
    elif ob.type == "MESH":
        bpy.data.objects.remove(ob)
for ob in tree:
    ob.parent = None
    ob.location = (0, 0, 0)
bpy.context.view_layer.update()

# the foot of the trunk stands in the middle of the picture
points = []
for ob in tree:
    p = np.empty(len(ob.data.vertices) * 3, np.float32)
    ob.data.vertices.foreach_get("co", p)
    m = np.array(ob.matrix_world)
    points.append(p.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3])
points = np.concatenate(points)
low, high = points.min(0), points.max(0)
h = high[2] - low[2]
foot = points[points[:, 2] < low[2] + 0.06 * h].mean(0)
rad = max(high[0] - foot[0], foot[0] - low[0], high[1] - foot[1], foot[1] - low[1])
wide = min(2 * rad, h * o["cw"] / o["ch"])
cell = max(wide * o["ch"] / o["cw"], h * 1.01)
width = cell * o["cw"] / o["ch"]
for ob in tree:
    ob.location = (-foot[0], -foot[1], -low[2])

leafy = re.compile(o["leaf"], re.I)
mask = bpy.data.images.load(os.path.join(folder, "alpha.png"))
mask.colorspace_settings.name = "Non-Color"
for m in {s.material for ob in tree for s in ob.material_slots}:
    n, links = m.node_tree.nodes, m.node_tree.links
    old = next(x for x in n if x.type == "BSDF_PRINCIPLED")
    out = next(x for x in n if x.type == "OUTPUT_MATERIAL")
    source = {k: old.inputs[k].links[0].from_socket if old.inputs[k].links else None for k in ("Base Color", "Normal")}
    leaf = bool(leafy.search(m.name))
    # leaves and needles are waxed: part of the sun comes back white
    front = n.new("ShaderNodeBsdfPrincipled")
    front.inputs["Roughness"].default_value = 0.45 if leaf else 0.9
    front.inputs["Specular IOR Level"].default_value = 0.5 if leaf else 0.2
    for to, k in (("Base Color", "Base Color"), ("Normal", "Normal")):
        if source[k]:
            links.new(source[k], front.inputs[to])
    last = front.outputs[0]
    if leaf:
        tint = n.new("ShaderNodeMix")
        tint.data_type, tint.blend_type = "RGBA", "MULTIPLY"
        tint.inputs["Factor"].default_value = 1
        tint.inputs[7].default_value = (*(c * o["through"] for c in THROUGH), 1)
        links.new(source["Base Color"], tint.inputs[6])
        back = n.new("ShaderNodeBsdfTranslucent")
        links.new(tint.outputs[2], back.inputs["Color"])
        both = n.new("ShaderNodeAddShader")
        links.new(last, both.inputs[0])
        links.new(back.outputs[0], both.inputs[1])
        clear = n.new("ShaderNodeBsdfTransparent")
        cut = n.new("ShaderNodeTexImage")
        cut.image = mask
        mix = n.new("ShaderNodeMixShader")
        links.new(cut.outputs["Color"], mix.inputs[0])
        links.new(clear.outputs[0], mix.inputs[1])
        links.new(both.outputs[0], mix.inputs[2])
        last = mix.outputs[0]
    links.new(last, out.inputs["Surface"])

# the grass is not in the picture, its light is
bpy.ops.mesh.primitive_plane_add(size=600)
grass = bpy.context.object
m = bpy.data.materials.new("grass")
m.use_nodes = True
b = m.node_tree.nodes["Principled BSDF"]
b.inputs["Base Color"].default_value = (*GRASS, 1)
b.inputs["Roughness"].default_value = 1
b.inputs["Specular IOR Level"].default_value = 0
grass.data.materials.append(m)
grass.visible_camera = False

lamp = bpy.data.lights.new("sun", "SUN")
lamp.angle = math.radians(0.53)
lamp.energy = math.pi
lamp.color = SUN_LIGHT
sun = bpy.data.objects.new("sun", lamp)
scene.collection.objects.link(sun)
from mathutils import Vector  # noqa: E402 - only there once bpy is

sun.rotation_euler = Vector(SUN).to_track_quat("Z", "Y").to_euler()
world = bpy.data.worlds.new("sky")
scene.world = world
world.use_nodes = True
open_sky = world.node_tree.nodes["Background"]
open_sky.inputs["Color"].default_value = (*SKY_LIGHT, 1)

r = scene.render
r.engine = "CYCLES"
r.film_transparent = True
r.use_persistent_data = True
r.resolution_x, r.resolution_y = o["cw"], o["ch"]
r.image_settings.file_format = "OPEN_EXR"
r.image_settings.color_mode = "RGBA"
r.image_settings.color_depth = "16"
c = scene.cycles
c.device = "CPU"
c.samples = SAMPLES
c.use_adaptive_sampling = False
c.max_bounces = 10
c.diffuse_bounces = 8
c.transmission_bounces = 8
c.transparent_max_bounces = 48
c.sample_clamp_indirect = 8
c.use_denoising = False
camera = bpy.data.cameras.new("camera")
camera.type = "ORTHO"
camera.ortho_scale = max(width, cell)
camera.clip_end = 1000
eye = bpy.data.objects.new("camera", camera)
scene.collection.objects.link(eye)
scene.camera = eye

made = os.path.join(RAW, "rays", NAME)
os.makedirs(made, exist_ok=True)
json.dump(
    dict(height=float(h), width=float(width), cell=float(cell), rad=float(rad), views=VIEWS)
    | {k: o[k] for k in ("cols", "cw", "ch")},
    open(os.path.join(made, "info.json"), "w"),
)
for v in range(FIRST, FIRST + COUNT):
    a = 2 * math.pi * v / VIEWS
    away = 3 * (cell + rad)
    eye.location = (math.cos(a) * away, math.sin(a) * away, cell / 2)
    eye.rotation_euler = (math.pi / 2, 0, a + math.pi / 2)
    for light in ("sun", "sky"):
        lamp.energy = math.pi if light == "sun" else 0
        open_sky.inputs["Strength"].default_value = 0 if light == "sun" else 1
        r.filepath = os.path.join(made, f"{light}_{v:02d}.exr")
        bpy.ops.render.render(write_still=True)
    print("DONE", NAME, v, flush=True)
