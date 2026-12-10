"""Blender (background) script: builds a trading-card mesh and exports it as GLB.

Card is modelled in glTF space (Y up, front faces +Z), mapped into Blender space
(gx, gy, gz) -> (gx, -gz, gy) so the glTF exporter's Y-up conversion lands it back.
Real card ratio 63 x 88 mm -> 2.5 x 3.5 units, rounded corners, quarter-round rim.
Three materials: Front / Back / Edge (the web app swaps in its own shaders by name).

Run: blender --background --factory-startup --python apps/web/scripts/blender/make-card.py -- apps/web/public/models/card.glb
"""
import bpy, bmesh, math, sys

out = sys.argv[sys.argv.index('--') + 1]

W, H, T = 2.5, 3.5, 0.036      # width, height, thickness
R = 0.135                      # corner radius (~3.4 mm at card scale)
B = 0.013                      # rim bevel radius
SEG = 18                       # segments per corner
ARC = 4                        # segments per quarter-round rim

bpy.ops.wm.read_factory_settings(use_empty=True)

def bl(x, y, z):               # glTF space -> Blender space
    return (x, -z, y)

# outline points + outward 2D normals, CCW seen from +Z, starting at top-right corner
centers = [(W / 2 - R, H / 2 - R, 0), (-W / 2 + R, H / 2 - R, 90), (-W / 2 + R, -H / 2 + R, 180), (W / 2 - R, -H / 2 + R, 270)]
dirs = []
for cx, cy, a0 in centers:
    for i in range(SEG + 1):
        a = math.radians(a0 + 90 * i / SEG)
        dirs.append((cx, cy, math.cos(a), math.sin(a)))
N = len(dirs)

# rings across the rim: (inset, z, normal_out, normal_z)
rings = []
for k in range(ARC + 1):                       # front quarter-round: facing +Z -> facing out
    t = math.radians(90 * k / ARC)
    rings.append((B - B * math.sin(t), T / 2 - B + B * math.cos(t), math.sin(t), math.cos(t)))
for k in range(ARC + 1):                       # back quarter-round: facing out -> facing -Z
    t = math.radians(90 + 90 * k / ARC)
    rings.append((B - B * math.sin(t), -T / 2 + B + B * math.cos(t), math.sin(t), math.cos(t)))

bm = bmesh.new()
uv = bm.loops.layers.uv.new('UVMap')
grid, nrm = [], {}
for inset, z, no, nz in rings:
    row = []
    for cx, cy, dx, dy in dirs:
        r = R - inset
        v = bm.verts.new(bl(cx + r * dx, cy + r * dy, z))
        nrm[v] = bl(dx * no, dy * no, nz)
        row.append(v)
    grid.append(row)

def face_uv(f, back=False):
    for l in f.loops:
        gx, gz, gy = l.vert.co.x, -l.vert.co.y, l.vert.co.z
        u = gx / W + 0.5
        l[uv].uv = ((1 - u) if back else u, gy / H + 0.5)

front = bm.faces.new(grid[0]); front.material_index = 0; front.smooth = False; face_uv(front)
back = bm.faces.new(list(reversed(grid[-1]))); back.material_index = 1; back.smooth = False; face_uv(back, True)

# rim quads; u runs along the perimeter, v across the thickness
for j in range(len(grid) - 1):
    a, b = grid[j], grid[j + 1]
    for i in range(N):
        i2 = (i + 1) % N
        f = bm.faces.new((a[i], b[i], b[i2], a[i2]))
        f.material_index = 2; f.smooth = True
        for l in f.loops:
            col = (grid[j].index(l.vert) if l.vert in a else b.index(l.vert))
            row = j if l.vert in a else j + 1
            u = col / N if not (i2 == 0 and col == 0) else 1.0
            l[uv].uv = (u, row / (len(grid) - 1))

bm.normal_update()
mesh = bpy.data.meshes.new('Card')
bm.to_mesh(mesh)

# exact per-corner normals: flat front/back, rounded rim
loop_normals = []
vert_normal = {v.index: nrm[v] for v in bm.verts}
for poly in mesh.polygons:
    for li in poly.loop_indices:
        vi = mesh.loops[li].vertex_index
        if poly.material_index == 0:
            loop_normals.append(bl(0, 0, 1))
        elif poly.material_index == 1:
            loop_normals.append(bl(0, 0, -1))
        else:
            loop_normals.append(vert_normal[vi])
mesh.normals_split_custom_set(loop_normals)
bm.free()

for name, rgb in (('Front', (0.95, 0.92, 0.85, 1)), ('Back', (0.13, 0.25, 0.48, 1)), ('Edge', (0.96, 0.95, 0.92, 1))):
    m = bpy.data.materials.new(name)
    m.diffuse_color = rgb
    mesh.materials.append(m)

obj = bpy.data.objects.new('Card', mesh)
bpy.context.scene.collection.objects.link(obj)

bpy.ops.export_scene.gltf(
    filepath=out, export_format='GLB', export_normals=True, export_texcoords=True,
    export_materials='EXPORT', export_cameras=False, export_lights=False, export_yup=True,
)
print('EXPORTED', out, 'verts', len(mesh.vertices), 'faces', len(mesh.polygons))
