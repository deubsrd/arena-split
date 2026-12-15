# Arena Split - personagem exclusivo "Ten Albuquerque": cabeça escaneada + corpo no estilo do jogo
# Roda sem interface:  python3.11 albuquerque.py <bust.obj> <pasta de saída>
# (precisa do módulo bpy: pip install bpy, Python 3.11)
import bpy, bmesh, sys, os, math, importlib
from mathutils import Vector, Matrix
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
OBJ = sys.argv[-2]; OUT = sys.argv[-1]; os.makedirs(OUT, exist_ok=True)

# a cena precisa existir antes de importar os módulos
bpy.ops.wm.read_factory_settings(use_empty=True)
import arena_lib as L
from arena_lib import PAL, mat
import anim_lib as A
sc = bpy.context.scene; sc.render.fps = A.FPS
vl = bpy.context.view_layer

def ativo(ob, *sel):
    for o in bpy.context.view_layer.objects:
        if o: o.select_set(False)
    for o in (ob,) + sel: o.select_set(True)
    bpy.context.view_layer.objects.active = ob

ATLAS = 1024
# ------------------------------------------------------------ 1. cabeça escaneada
bpy.ops.wm.obj_import(filepath=OBJ)
alta = bpy.context.selected_objects[0]; alta.name = "Scan"
ativo(alta); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bm = bmesh.new(); bm.from_mesh(alta.data)
print("scan verts", len(bm.verts)); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); print("depois de soldar", len(bm.verts))
bm.to_mesh(alta.data); bm.free()
d = alta.modifiers.new("d", "DECIMATE"); d.ratio = 0.12; bpy.ops.object.modifier_apply(modifier="d")
CUT = 0.305          # altura do pescoço no scan (o resto é camiseta/ombros)
bm = bmesh.new(); bm.from_mesh(alta.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < CUT], context="VERTS")
# só a maior peça (tira farelos do escaneamento)
bm.verts.ensure_lookup_table()
vis = set(); ilhas = []
for v in bm.verts:
    if v in vis: continue
    st = [v]; vis.add(v); g = []
    while st:
        a = st.pop(); g.append(a)
        for e in a.link_edges:
            b = e.other_vert(a)
            if b not in vis: vis.add(b); st.append(b)
    ilhas.append(g)
ilhas.sort(key=len, reverse=True)
bmesh.ops.delete(bm, geom=[v for g in ilhas[1:] for v in g], context="VERTS")
bm.to_mesh(alta.data); bm.free()
# escala e posição no corpo do jogo: topo da cabeça a 1,80 m, centro no eixo
zs = [v.co.z for v in alta.data.vertices]; ztop = max(zs)
cab = [v.co for v in alta.data.vertices if v.co.z > ztop - 0.30]
cx = sum(c.x for c in cab) / len(cab); cy = sum(c.y for c in cab) / len(cab)
S = 0.235 / (ztop - 0.44)          # queixo ~0,44 no scan -> cabeça de 23,5 cm
TOP = 1.80
alta.data.transform(Matrix.Translation((0, -0.004, TOP)) @ Matrix.Diagonal((S, S, S, 1)) @ Matrix.Translation((-cx, -cy, -ztop)))
alta.data.update()
# versão leve (a que vai para o jogo)
baixa = alta.copy(); baixa.data = alta.data.copy(); baixa.name = "Cabeca"; sc.collection.objects.link(baixa)
ativo(baixa)
d = baixa.modifiers.new("d", "DECIMATE"); d.ratio = 4200 / max(1, len(baixa.data.polygons)); bpy.ops.object.modifier_apply(modifier="d")
print("cabeca tris", sum(len(p.vertices) - 2 for p in baixa.data.polygons))
# UV nova só na metade de cima do atlas
for uvl in list(baixa.data.uv_layers): baixa.data.uv_layers.remove(uvl)
baixa.data.uv_layers.new(name="UVMap")
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(48), island_margin=0.003)
bpy.ops.object.mode_set(mode="OBJECT")
uv = baixa.data.uv_layers["UVMap"].data
for l in uv: l.uv = Vector((l.uv.x, 0.5 + l.uv.y * 0.5))

# atlas: metade de cima = cabeça (assada do scan), metade de baixo = camuflado
img = bpy.data.images.new("Atlas_Albuquerque", ATLAS, ATLAS)
TEX = bpy.data.materials.new("Textura"); TEX.use_nodes = True
nt = TEX.node_tree; bsdf = nt.nodes["Principled BSDF"]
tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = img
nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"]); bsdf.inputs["Roughness"].default_value = 0.85
nt.nodes.active = tn
baixa.data.materials.clear(); baixa.data.materials.append(TEX)
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 4
sc.render.bake.use_selected_to_active = True; sc.render.bake.cage_extrusion = 0.012; sc.render.bake.margin = 6
ativo(baixa, alta)
bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"}, use_selected_to_active=True, cage_extrusion=0.012, margin=6)
print("bake ok")
bpy.data.objects.remove(alta)

# camuflado (padrão do uniforme do scan): manchas de ruído em 4 cores, na metade de baixo
import numpy as np
px = np.array(img.pixels[:], dtype=np.float32).reshape(ATLAS, ATLAS, 4)
h = ATLAS // 2
rng = np.random.default_rng(7)
def ruido(n, esc):
    g = rng.random((n // esc + 2, n // esc + 2)).astype(np.float32)
    yy, xx = np.mgrid[0:n, 0:n] / esc
    x0 = xx.astype(int); y0 = yy.astype(int); fx = xx - x0; fy = yy - y0
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
    a = g[y0, x0] * (1 - fx) + g[y0, x0 + 1] * fx; b = g[y0 + 1, x0] * (1 - fx) + g[y0 + 1, x0 + 1] * fx
    return a * (1 - fy) + b * fy
def mancha(seed_esc):
    return sum(ruido(h, e) * w for e, w in seed_esc)
lin = lambda c: [x / 255 for x in c]
cam = np.zeros((h, h, 3), np.float32); cam[:] = lin((52, 62, 38))           # verde
n1 = mancha([(46, .6), (14, .3), (5, .1)]); cam[n1 > 0.56] = lin((74, 58, 36))   # marrom
n2 = mancha([(34, .6), (11, .3), (4, .1)]); cam[n2 > 0.62] = lin((22, 22, 17))   # preto
n3 = mancha([(22, .6), (8, .3), (3, .1)]); cam[n3 > 0.66] = lin((128, 136, 104))  # verde claro
px[:h, :h, :3] = cam; px[:h, :h, 3] = 1
# canto (h..1, 0..h) branco: usado por quem não tem textura
px[:h, h:, :3] = 1; px[:h, h:, 3] = 1
img.pixels[:] = px.ravel()
img.filepath_raw = os.path.join(OUT, "atlas_albuquerque.png"); img.file_format = "PNG"; img.save()

# ------------------------------------------------------------ 2. corpo no estilo do jogo
def M_(pele, camisa, calca, cabelo, luva=None, bota="bota", cinto="preto"):
    return dict(pele=mat("Pele_" + pele[0], pele[1]), camisa=camisa, calca=calca, cabelo=mat("Cabelo_" + cabelo[0], cabelo[1]),
                luva=mat("Tecido_" + luva, PAL[luva]) if luva else mat("Pele_" + pele[0], pele[1]),
                bota=mat("Bota", PAL[bota]), cinto=mat("Cinto", PAL[cinto]))
CAMU = mat("Camuflado", (0.30, 0.32, 0.22))
EQUIPE = mat("EQUIPE", PAL["equipe"], 0.6)
ch = L.Char("Albuquerque")
m = M_(("albuquerque", (0.80, 0.58, 0.45)), CAMU, CAMU, ("preto", (0.08, 0.06, 0.05)), bota="preto")
P = dict(H=1.80, sw=0.205, hw=0.095, pelvis=(0.165, 0.12), spine=(0.15, 0.10), chest=(0.18, 0.125),
         chest_y=-0.008, neck=0.06, arm=0.06, fore=0.047, thigh=0.098, calf=0.064, sleeve=1.0)
J, k = L.body(ch, P, m)
hc = (0, -0.004, TOP - 0.125); hr = (0.105, 0.115, 0.125)
L.RIG["Albuquerque"].update(hc=hc, hr=hr)
# faixa da equipe nos braços, cinto com fivela e bolsos laterais da calça
for sd in "LR":
    Sx, Ex = Vector(J["sh" + sd]), Vector(J["el" + sd]); u = Ex - Sx
    ch.cyl(Sx + u * 0.30, Sx + u * 0.44, P["arm"] * 1.42, EQUIPE, seg=8)
for sg in (1, -1):
    ch.box((sg * (P["hw"] + P["thigh"] * 0.95), -0.01, 0.70), (0.035, 0.10, 0.12), CAMU)       # bolso da coxa
ch.box((0, -P["pelvis"][1] * 1.02, 0.975), (0.06, 0.02, 0.04), mat("Fivela", (0.55, 0.55, 0.5), 0.4, 0.8))
ch.cyl((0, 0, 0.955), (0, 0, 1.005), P["pelvis"][0] * 1.08, m["cinto"], seg=10, caps=False, sy=P["pelvis"][1] / P["pelvis"][0] * 1.05)
# gola da gandola
ch.cyl((0, 0.004, 1.45), (0, 0.004, 1.51), 0.075, CAMU, r2=0.068, seg=10, caps=False)
corpo = ch.finish((0, 0, 0))
# UV do camuflado: projeção lateral/frontal na metade de baixo do atlas
me = corpo.data; me.uv_layers.new(name="UVMap"); uvd = me.uv_layers["UVMap"].data
ic = [i for i, mt in enumerate(me.materials) if mt.name == "Camuflado"]
for p in me.polygons:
    for li in p.loop_indices:
        if p.material_index in ic:
            co = me.vertices[me.loops[li].vertex_index].co; n = p.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            # sem repetir (o atlas não repete): o corpo inteiro cabe no quadrado do camuflado
            if az > max(ax, ay): u_, v_ = co.x, (co.y + 0.35) * 2.6     # faces de cima/baixo
            elif ax > ay: u_, v_ = co.y * 1.4, co.z
            else: u_, v_ = co.x, co.z
            uvd[li].uv = Vector((min(0.496, max(0.004, (u_ + 0.62) / 1.24 * 0.5)), min(0.496, max(0.004, v_ / 1.9 * 0.5))))
        else:
            uvd[li].uv = Vector((0.75, 0.25))           # branco
# junta cabeça + corpo
cab = baixa
cab.data.materials.clear(); cab.data.materials.append(TEX)
for p_ in cab.data.polygons: p_.use_smooth = True
ativo(corpo, cab)
bpy.ops.object.join()
ob = corpo; ob.name = "Albuquerque"
print("total tris", sum(len(p.vertices) - 2 for p in ob.data.polygons))

# ------------------------------------------------------------ 3. rig, pesos, LOD, cores, animações (igual aos outros)
def _seg_dist(p, a, b):
    u = b - a; t = max(0.0, min(1.0, (p - a).dot(u) / u.length_squared)); return (p - (a + u * t)).length

def pesos(ob, arm):
    me = ob.data
    bones = [(b.name, b.head_local.copy(), b.tail_local.copy()) for b in arm.data.bones if not b.name.endswith("HeadTop_End")]
    vg = {n: ob.vertex_groups.new(name=n) for n, _, _ in bones}
    nb = [[] for _ in me.vertices]
    for e in me.edges:
        a, b = e.vertices; nb[a].append(b); nb[b].append(a)
    ilha = [-1] * len(me.vertices); ilhas = []
    for i in range(len(me.vertices)):
        if ilha[i] >= 0: continue
        st = [i]; ilha[i] = len(ilhas); grp = []
        while st:
            v = st.pop(); grp.append(v)
            for w_ in nb[v]:
                if ilha[w_] < 0: ilha[w_] = len(ilhas); st.append(w_)
        ilhas.append(grp)
    baixo = min(range(len(me.vertices)), key=lambda i: me.vertices[i].co.z)
    corpo = ilha[baixo]                                   # o corpo é a peça que encosta no chão
    head = next(bb for bb in bones if bb[0].endswith(":Head"))
    for gi, grp in enumerate(ilhas):
        c = sum((me.vertices[v].co for v in grp), Vector()) / len(grp)
        if gi == corpo:
            for v in grp:
                p = me.vertices[v].co
                ds = sorted((_seg_dist(p, a, b), n) for n, a, b in bones)[:2]
                ws = [1.0 / (d ** 4 + 1e-9) for d, _ in ds]; t = sum(ws)
                for (d, n), w_ in zip(ds, ws):
                    if w_ / t > 0.02: vg[n].add([v], w_ / t, "REPLACE")
        elif c.z > 1.52:                                  # cabeça escaneada: cabeça + base do pescoço
            for v in grp:
                z = me.vertices[v].co.z
                t = max(0.0, min(1.0, (z - 1.50) / 0.08))
                vg["mixamorig:Head"].add([v], t, "REPLACE")
                if t < 1: vg["mixamorig:Neck"].add([v], 1 - t, "REPLACE")
        else:
            n = min(bones, key=lambda bb: _seg_dist(c, bb[1], bb[2]))[0]
            if n.split(":")[1] in ("Spine", "Spine1", "Spine2", "Hips"):
                tb = [bb for bb in bones if bb[0].split(":")[1] in ("Hips", "Spine", "Spine1", "Spine2")]
                for v in grp:
                    pp = me.vertices[v].co
                    ds = sorted((_seg_dist(pp, a, b), nn) for nn, a, b in tb)[:2]
                    ws = [1.0 / (d ** 4 + 1e-9) for d, _ in ds]; t = sum(ws)
                    for (d, nn), w_ in zip(ds, ws): vg[nn].add([v], w_ / t, "REPLACE")
            else:
                vg[n].add(grp, 1.0, "REPLACE")
    mod = ob.modifiers.new("Armature", "ARMATURE"); mod.object = arm
    ob.parent = arm
    print("ilhas", len(ilhas))

def rig(ob):
    d = L.RIG[ob.name]; J = {n: Vector(v) for n, v in d["J"].items()}; hc = Vector(d["hc"])
    ad = bpy.data.armatures.new(ob.name + "_Rig"); arm = bpy.data.objects.new(ob.name + "_Rig", ad)
    sc.collection.objects.link(arm)
    ativo(arm); bpy.ops.object.mode_set(mode="EDIT")
    eb = ad.edit_bones
    def B(n, h, t, par=None):
        b = eb.new("mixamorig:" + n); b.head, b.tail = Vector(h), Vector(t)
        if par: b.parent = eb["mixamorig:" + par]; b.use_connect = False
        return b
    mid = (J["spine"] + J["chest"]) / 2
    B("Hips", J["pelvis"], J["spine"])
    B("Spine", J["spine"], mid, "Hips"); B("Spine1", mid, J["chest"], "Spine")
    B("Spine2", J["chest"], J["neck0"], "Spine1"); B("Neck", J["neck0"], J["neck1"], "Spine2")
    B("Head", J["neck1"], hc + Vector((0, 0, 0.12)), "Neck")
    B("HeadTop_End", hc + Vector((0, 0, 0.12)), hc + Vector((0, 0, 0.2)), "Head")
    for sd, nm in (("L", "Left"), ("R", "Right")):
        sg = 1 if sd == "L" else -1
        B(nm + "Shoulder", Vector((sg * 0.04, 0, J["sh" + sd].z - 0.02)), J["sh" + sd], "Spine2")
        B(nm + "Arm", J["sh" + sd], J["el" + sd], nm + "Shoulder")
        B(nm + "ForeArm", J["el" + sd], J["wr" + sd], nm + "Arm")
        B(nm + "Hand", J["wr" + sd], J["ha" + sd] + (J["ha" + sd] - J["wr" + sd]) * 0.6, nm + "ForeArm")
        B(nm + "UpLeg", J["hip" + sd], J["kn" + sd], "Hips")
        B(nm + "Leg", J["kn" + sd], J["an" + sd], nm + "UpLeg")
        B(nm + "Foot", J["an" + sd], J["to" + sd], nm + "Leg")
        B(nm + "ToeBase", J["to" + sd], J["to" + sd] + Vector((0, -0.06, 0)), nm + "Foot")
    bpy.ops.object.mode_set(mode="OBJECT")
    pesos(ob, arm)
    for nome, bone in (("mao_direita_arma", "RightHand"), ("mao_esquerda_apoio", "LeftHand"), ("cabeca_capacete", "Head"),
                       ("costas_mochila", "Spine2"), ("cintura_secundaria", "Hips")):
        e = bpy.data.objects.new(f"{ob.name}_{nome}", None); e.empty_display_size = 0.05
        sc.collection.objects.link(e)
        e.parent = arm; e.parent_type = "BONE"; e.parent_bone = "mixamorig:" + bone
    return arm

def lods(ob, arm):
    am = ob.modifiers["Armature"]; am.show_viewport = False
    for ratio, suf in ((0.5, "LOD1"), (0.2, "LOD2")):
        d = ob.modifiers.new("dec", "DECIMATE"); d.ratio = ratio
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        ob.modifiers.remove(d)
        me.name = f"{ob.name}_{suf}"
        lo = bpy.data.objects.new(me.name, me); sc.collection.objects.link(lo)
        for g in ob.vertex_groups:
            if g.name not in lo.vertex_groups: lo.vertex_groups.new(name=g.name)
        lo.parent = arm; m2 = lo.modifiers.new("Armature", "ARMATURE"); m2.object = arm
        print(me.name, "tris", sum(len(pp.vertices) - 2 for pp in me.polygons))
    am.show_viewport = True

def cores_por_vertice(ob):
    """materiais lisos viram cor por vértice; ficam 3 materiais: Base (cores), Textura (cabeça/camuflado) e EQUIPE"""
    me = ob.data
    base = bpy.data.materials.get("Base") or bpy.data.materials.new("Base")
    base.use_nodes = True
    nt = base.node_tree; b = nt.nodes.get("Principled BSDF")
    if not nt.nodes.get("VC"):
        vc = nt.nodes.new("ShaderNodeVertexColor"); vc.name = "VC"; vc.layer_name = "Col"
        nt.links.new(vc.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.8
    tipo = []
    for mt in me.materials:
        nmx = mt.name if mt else ""
        tipo.append(2 if nmx == "EQUIPE" else 1 if nmx in ("Textura", "Camuflado") else 0)
    cols = [tuple(mt.diffuse_color) if mt else (1, 1, 1, 1) for mt in me.materials]
    if "Col" in me.color_attributes: me.color_attributes.remove(me.color_attributes["Col"])
    ca = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    for p in me.polygons:
        c = cols[p.material_index] if tipo[p.material_index] == 0 else (1, 1, 1, 1)
        for li in p.loop_indices: ca.data[li].color = c
    flags = [tipo[p.material_index] for p in me.polygons]
    me.materials.clear(); me.materials.append(base); me.materials.append(TEX); me.materials.append(EQUIPE)
    for p, f in zip(me.polygons, flags): p.material_index = f

arm = rig(ob)
lods(ob, arm)
for m_ in [ob] + [c for c in arm.children if "_LOD" in c.name]: cores_por_vertice(m_)
acts = A.criar(arm, "morena")          # comemoração: continência
print("animacoes", len(acts))
ativo(arm, *arm.children_recursive)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "albuquerque.glb"), export_format="GLB", use_selection=True,
                          export_yup=True, export_apply=False, export_animations=True, export_animation_mode="ACTIONS",
                          export_vertex_color="ACTIVE", export_image_format="JPEG", export_jpeg_quality=86)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "albuquerque.blend"))
print("FIM")
