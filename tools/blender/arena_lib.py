# Arena Split v4 - biblioteca de modelagem procedural low-poly dos personagens
import bpy, bmesh, math
from mathutils import Vector, Matrix

def srgb(c): return tuple((x ** 2.2) for x in c) + (1.0,)

def mat(name, rgb, rough=0.8, metal=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    col = srgb(rgb)
    b = m.node_tree.nodes.get("Principled BSDF")
    if b:
        b.inputs["Base Color"].default_value = col
        b.inputs["Roughness"].default_value = rough
        b.inputs["Metallic"].default_value = metal
    m.diffuse_color = col
    m.roughness = rough; m.metallic = metal
    return m

PAL = dict(
    oliva=(0.36, 0.39, 0.24), oliva_esc=(0.26, 0.29, 0.17), areia=(0.74, 0.64, 0.46),
    areia_esc=(0.58, 0.49, 0.34), cinza=(0.24, 0.25, 0.25), preto=(0.07, 0.07, 0.08),
    bota=(0.22, 0.15, 0.09), couro=(0.38, 0.25, 0.14), ouro=(0.80, 0.62, 0.25),
    branco=(0.93, 0.93, 0.90), lente=(0.05, 0.06, 0.08), labio=(0.45, 0.22, 0.20),
    ferrugem=(0.55, 0.27, 0.18), equipe=(0.85, 0.85, 0.85), radio=(0.20, 0.22, 0.18),
)

RIG = {}
class Char:
    def __init__(s, name):
        s.name = name; s.bm = bmesh.new(); s.mats = []
    def mi(s, m):
        if m not in s.mats: s.mats.append(m)
        return s.mats.index(m)
    def _assign(s, verts, m):
        idx = s.mi(m)
        fs = {f for v in verts for f in v.link_faces}
        for f in fs: f.material_index = idx
        return fs
    # --- primitivas ---
    def ellip(s, c, r, m, seg=(10, 7), keep=None):
        res = bmesh.ops.create_uvsphere(s.bm, u_segments=seg[0], v_segments=seg[1], radius=1.0,
                                        matrix=Matrix.Identity(4), calc_uvs=False)
        vs = res["verts"]
        if keep:
            dead = [v for v in vs if not keep(v.co)]
            bmesh.ops.delete(s.bm, geom=dead, context="VERTS")
            vs = [v for v in vs if v.is_valid]
        for v in vs:
            v.co = Vector((c[0] + v.co.x * r[0], c[1] + v.co.y * r[1], c[2] + v.co.z * r[2]))
        return s._assign(vs, m)
    def ico(s, c, rad, m, sub=1):
        res = bmesh.ops.create_icosphere(s.bm, subdivisions=sub, radius=rad,
                                         matrix=Matrix.Translation(c), calc_uvs=False)
        return s._assign(res["verts"], m)
    def box(s, c, d, m, rot=None):
        M = Matrix.Translation(c) @ (rot or Matrix.Identity(4)) @ Matrix.Diagonal((d[0], d[1], d[2], 1))
        res = bmesh.ops.create_cube(s.bm, size=1.0, matrix=M, calc_uvs=False)
        return s._assign(res["verts"], m)
    def cyl(s, a, b, r1, m, r2=None, seg=8, caps=True, sy=1.0):
        a, b = Vector(a), Vector(b); d = b - a
        rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
        M = Matrix.Translation((a + b) / 2) @ rot @ Matrix.Diagonal((1, sy, 1, 1))
        res = bmesh.ops.create_cone(s.bm, cap_ends=caps, cap_tris=False, segments=seg,
                                    radius1=r1, radius2=(r2 if r2 is not None else r1),
                                    depth=d.length, matrix=M, calc_uvs=False)
        return s._assign(res["verts"], m)
    def finish(s, loc):
        me = bpy.data.meshes.new(s.name)
        s.bm.normal_update(); s.bm.to_mesh(me); s.bm.free()
        for m in s.mats: me.materials.append(m)
        for p in me.polygons: p.use_smooth = False
        me.validate(clean_customdata=False)
        ob = bpy.data.objects.new(s.name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.location = loc
        return ob

def body(ch, P, M):
    """Corpo pelo modificador Skin + 1 nivel de subdivisao; P = parametros, M = materiais"""
    k = P["H"] / 1.8
    P = dict(P); P["arm"] *= 1.35; P["fore"] *= 1.3; P["thigh"] *= 1.15; P["calf"] *= 1.25; P["neck"] *= 1.2
    sw, hw = P["sw"], P["hw"]
    J = {
        "pelvis": (0, 0, 0.98 * k), "spine": (0, P.get("belly_y", 0), 1.15 * k),
        "chest": (0, P.get("chest_y", 0), 1.33 * k), "neck0": (0, 0, 1.49 * k), "neck1": (0, 0, 1.57 * k),
    }
    for sg, sd in ((1, "L"), (-1, "R")):
        J["sh" + sd] = (sg * sw, 0, 1.45 * k)
        J["el" + sd] = (sg * (sw + 0.17 * k), 0.02, 1.23 * k)
        J["wr" + sd] = (sg * (sw + 0.31 * k), 0.0, 1.03 * k)
        J["ha" + sd] = (sg * (sw + 0.36 * k), -0.01, 0.95 * k)
        J["hip" + sd] = (sg * hw, 0, 0.92 * k)
        J["kn" + sd] = (sg * (hw + 0.01), -0.01, 0.52 * k)
        J["an" + sd] = (sg * (hw + 0.015), 0.01, 0.09 * k)
        J["to" + sd] = (sg * (hw + 0.02), -0.14 * k, 0.035)
    R = {"pelvis": P["pelvis"], "spine": P["spine"], "chest": P["chest"],
         "neck0": (P["neck"], P["neck"]), "neck1": (P["neck"] * 0.92, P["neck"] * 0.92)}
    for sd in "LR":
        R["sh" + sd] = (P["arm"] * 1.15, P["arm"] * 1.1); R["el" + sd] = (P["fore"], P["fore"])
        R["wr" + sd] = (P["fore"] * 0.8, P["fore"] * 0.7); R["ha" + sd] = (P["fore"] * 0.95, P["fore"] * 0.6)
        R["hip" + sd] = (P["thigh"], P["thigh"]); R["kn" + sd] = (P["calf"], P["calf"])
        R["an" + sd] = (0.05, 0.05); R["to" + sd] = (0.048, 0.035)
    names = list(J)
    E = [("pelvis", "spine"), ("spine", "chest"), ("chest", "neck0"), ("neck0", "neck1")]
    for sd in "LR":
        E += [("chest", "sh" + sd), ("sh" + sd, "el" + sd), ("el" + sd, "wr" + sd), ("wr" + sd, "ha" + sd),
              ("pelvis", "hip" + sd), ("hip" + sd, "kn" + sd), ("kn" + sd, "an" + sd), ("an" + sd, "to" + sd)]
    me = bpy.data.meshes.new("tmp_skin")
    me.from_pydata([J[n] for n in names], [(names.index(a), names.index(b)) for a, b in E], [])
    ob = bpy.data.objects.new("tmp_skin", me); bpy.context.scene.collection.objects.link(ob)
    sk = ob.modifiers.new("skin", "SKIN"); sk.use_smooth_shade = False; sk.branch_smoothing = 0.3
    sub = ob.modifiers.new("sub", "SUBSURF"); sub.levels = 1; sub.render_levels = 1
    for i, n in enumerate(names):
        d = me.skin_vertices[0].data[i]; d.radius = R[n]
        if n == "pelvis": d.use_root = True
    dg = bpy.context.evaluated_depsgraph_get()
    em = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ch.bm.from_mesh(em)
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); bpy.data.meshes.remove(em)
    # materiais por regiao
    sleeve = P.get("sleeve", 1.0)
    for f in ch.bm.faces:
        c = f.calc_center_median()
        sg = 1 if c.x >= 0 else -1; sd = "L" if sg > 0 else "R"
        S, W = Vector(J["sh" + sd]), Vector(J["wr" + sd])
        u = W - S; t = (c - S).dot(u) / u.length_squared
        dist = (c - (S + u * max(0, min(1, t)))).length
        arm = c.z > 0.85 * k and t > -0.15 and dist < P["arm"] * 2.4 and abs(c.x) > sw * 0.7
        if arm:
            if t > 1.02: m = M["luva"]
            elif t < sleeve: m = M["camisa"]
            else: m = M["pele"]
        elif c.z < 0.15 * k: m = M["bota"]
        elif c.z < 0.94 * k: m = M["calca"]
        elif c.z < 1.0 * k: m = M["cinto"]
        elif c.z > 1.50 * k: m = M["pele"]
        else: m = M["camisa"]
        f.material_index = ch.mi(m)
    RIG.setdefault(ch.name, {}).update(J=J, k=k)
    for sd in "LR":   # maos
        W, Hh = Vector(J["wr" + sd]), Vector(J["ha" + sd])
        ch.ellip(tuple(W + (Hh - W) * 0.9), (P["fore"] * 0.85, P["fore"] * 0.6, P["fore"] * 1.15), M["luva"], seg=(8, 6))
    return J, k

def face(ch, hc, hr, M, brow=None):
    x, y, z = hc; rx, ry, rz = hr
    RIG.setdefault(ch.name, {}).update(hc=hc, hr=hr)
    ch.ellip(hc, hr, M["pele"], seg=(12, 9))
    for sg in (1, -1):
        ch.ellip((x + sg * 0.040, y - ry * 0.90, z + 0.012), (0.021, 0.010, 0.016), M["branco"], seg=(8, 5))
        ch.ellip((x + sg * 0.040, y - ry * 0.97, z + 0.010), (0.011, 0.006, 0.012), M["lente"], seg=(6, 4))
        ch.box((x + sg * 0.040, y - ry * 0.93, z + 0.042), (0.040, 0.012, 0.010), brow or M["cabelo"])
        ch.ellip((x + sg * rx * 0.97, y + 0.005, z - 0.005), (0.016, 0.030, 0.036), M["pele"], seg=(6, 5))
    ch.box((x, y - ry * 1.0, z - 0.020), (0.024, 0.035, 0.040), M["pele"])
    ch.box((x, y - ry * 0.88, z - 0.068), (0.042, 0.012, 0.010), M["labio"])

def vest(ch, J, k, P, m, pouch, team, open_sides=False):
    cx, cy = P["chest"]
    if open_sides:
        for sgy in (-1, 1):
            ch.box((0, sgy * (cy * 1.05), 1.24 * k), (cx * 1.7, 0.035, 0.36 * k), m)
    else:
        ch.cyl((0, 0, 1.05 * k), (0, 0, 1.43 * k), cx * 1.13, m, r2=cx * 1.05, seg=8, sy=cy / cx * 1.12)
    for i, px in enumerate((-0.07, 0, 0.07)):
        ch.box((px * cx / 0.17, -cy * 1.22, 1.13 * k), (0.055, 0.035, 0.075), pouch)
    for sg in (1, -1):
        ch.box((sg * cx * 0.55, 0, 1.47 * k), (0.06, cy * 2.1, 0.03), m)
    # faixa de equipe nos dois bracos
    for sd in "LR":
        S, E = Vector(J["sh" + sd]), Vector(J["el" + sd]); u = E - S
        ch.cyl(S + u * 0.38, S + u * 0.52, P["arm"] * 1.22, team, seg=8)

def helmet(ch, hc, hr, m, scale=1.12, tilt=0.0):
    x, y, z = hc
    r = (hr[0] * scale, hr[1] * scale, hr[2] * scale * 0.95)
    ch.ellip((x, y + 0.005, z + 0.02 + tilt), r, m, seg=(12, 8), keep=lambda co: co.z > -0.05)
    ch.cyl((x, y + 0.005, z + 0.015 + tilt), (x, y + 0.005, z + 0.035 + tilt), r[0] * 1.04, m, seg=12, sy=r[1] / r[0])

def hair_cap(ch, hc, hr, m, front=0.45, back_low=-0.55, scale=1.06):
    x, y, z = hc
    def keep(co):
        if co.y < -0.35: return co.z > front
        return co.z > back_low
    ch.ellip((x, y + 0.005, z + 0.01), (hr[0] * scale, hr[1] * scale, hr[2] * scale), m, seg=(12, 9), keep=keep)

def chain(ch, pts, radii, m, sub=1):
    for p, r in zip(pts, radii): ch.ico(p, r, m, sub)

def setup_render(path_noext, xs, k_h=1.9):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sh = sc.display.shading
    sh.light = "STUDIO"; sh.color_type = "MATERIAL"; sh.show_cavity = True
    sh.show_shadows = True
    if sc.world is None: sc.world = bpy.data.worlds.new("World")
    sc.world.color = (0.32, 0.33, 0.30)
    sc.render.resolution_x, sc.render.resolution_y = 1800, 760
    sc.render.film_transparent = False
    cam = bpy.data.objects.get("CamPrev")
    if not cam:
        cd = bpy.data.cameras.new("CamPrev"); cam = bpy.data.objects.new("CamPrev", cd)
        sc.collection.objects.link(cam)
    cam.data.type = "ORTHO"; sc.camera = cam
    mid = (min(xs) + max(xs)) / 2; w = (max(xs) - min(xs)) + 1.2
    cam.data.ortho_scale = w
    shots = {"frente": (0, 0), "34": (35, 0), "costas": (180, 0)}
    out = []
    for nm, (az, _) in shots.items():
        a = math.radians(az)
        cam.location = (mid + 12 * math.sin(a), -12 * math.cos(a), k_h / 2 + 0.05)
        cam.rotation_euler = (math.radians(90), 0, a)
        sc.render.filepath = f"{path_noext}_{nm}.png"
        bpy.ops.render.render(write_still=True); out.append(sc.render.filepath)
    return out
