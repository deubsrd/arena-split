# Arena Split v4 - monta os 6 personagens
import bpy, sys, importlib, math
from mathutils import Vector
BASE = r"C:\Users\kamil\Documents\ArenaSplit-Personagens"
sys.path.insert(0, BASE + r"\scripts")
import arena_lib as L; importlib.reload(L)
from arena_lib import PAL, mat

def limpar():
    for ob in list(bpy.data.objects): bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0: bpy.data.meshes.remove(me)

def M(pele, camisa, calca, cabelo, luva=None, bota="bota", cinto="preto"):
    return dict(pele=mat("Pele_" + pele[0], pele[1]), camisa=mat("Tecido_" + camisa, PAL[camisa]),
                calca=mat("Tecido_" + calca, PAL[calca]), cabelo=mat("Cabelo_" + cabelo[0], cabelo[1]),
                luva=mat("Tecido_" + luva, PAL[luva]) if luva else mat("Pele_" + pele[0], pele[1]),
                bota=mat("Bota", PAL[bota]), cinto=mat("Cinto", PAL[cinto]),
                branco=mat("Olho", PAL["branco"], 0.4), lente=mat("Lente", PAL["lente"], 0.2),
                labio=mat("Labio_" + pele[0], tuple(c * 0.75 for c in pele[1])))

EQUIPE = mat("EQUIPE", PAL["equipe"], 0.6)
OURO = mat("Ouro", PAL["ouro"], 0.35, 0.8)
PRETO = mat("Equip_preto", PAL["preto"], 0.6)
COURO = mat("Couro", PAL["couro"], 0.7)

def head_of(J, k, r=(0.108, 0.118, 0.132)):
    return (0, -0.005, 1.665 * k), r

# ---------------- RAINHA ----------------
def rainha(x):
    ch = L.Char("Rainha")
    m = M(("negra", (0.30, 0.18, 0.11)), "oliva", "areia_esc", ("crespo", (0.07, 0.05, 0.04)), luva="preto")
    P = dict(H=1.72, sw=0.185, hw=0.085, pelvis=(0.155, 0.11), spine=(0.12, 0.085), chest=(0.15, 0.115),
             chest_y=-0.008, neck=0.048, arm=0.046, fore=0.037, thigh=0.086, calf=0.056, sleeve=0.55)
    J, k = L.body(ch, P, m)
    hc, hr = head_of(J, k, (0.104, 0.114, 0.128))
    L.face(ch, hc, hr, m)
    L.hair_cap(ch, hc, hr, m["cabelo"], front=0.5)
    x0, y0, z0 = hc
    ch.ico((x0, y0 + 0.05, z0 + 0.16), 0.15, m["cabelo"], sub=2)          # coque volumoso
    for dx, dy, dz, r in ((0.10, 0.04, 0.13, 0.08), (-0.10, 0.04, 0.13, 0.08), (0, 0.13, 0.13, 0.085),
                          (0.06, -0.04, 0.22, 0.07), (-0.06, -0.04, 0.22, 0.07), (0, 0.06, 0.29, 0.075),
                          (0.11, 0.08, 0.04, 0.06), (-0.11, 0.08, 0.04, 0.06)):
        ch.ico((x0 + dx, y0 + dy, z0 + dz), r, m["cabelo"], sub=1)
    # tiara tatica: faixa + oculos de protecao + ponta dourada
    ch.cyl((x0, y0 + 0.005, z0 + 0.045), (x0, y0 + 0.005, z0 + 0.075), hr[0] * 1.07, PRETO, seg=12,
           caps=False, sy=hr[1] / hr[0])
    ch.cyl((x0, y0 - hr[1] * 1.04, z0 + 0.075), (x0, y0 - hr[1] * 1.04, z0 + 0.13), 0.018, OURO, r2=0.0, seg=4)
    for sg in (1, -1):
        ch.cyl((x0 + sg * 0.045, y0 - hr[1] * 1.0, z0 + 0.07), (x0 + sg * 0.045, y0 - hr[1] * 1.13, z0 + 0.07),
               0.03, m["lente"], seg=8)
        ch.ico((x0 + sg * hr[0] * 1.0, y0 - 0.005, z0 - 0.05), 0.013, OURO, sub=1)      # brincos
    L.vest(ch, J, k, P, mat("Tecido_oliva_esc", PAL["oliva_esc"]), COURO, EQUIPE)
    for i in range(3): ch.box((0.0, -P["chest"][1] * 1.2, (1.25 + i * 0.05) * k), (0.018, 0.012, 0.018), OURO)
    return ch.finish((0, 0, 0))

# ---------------- NORDICA ----------------
def nordica(x):
    ch = L.Char("Nordica")
    m = M(("clara", (0.95, 0.78, 0.68)), "areia", "oliva", ("loiro", (0.92, 0.78, 0.45)), luva="preto")
    P = dict(H=1.80, sw=0.185, hw=0.083, pelvis=(0.148, 0.105), spine=(0.115, 0.08), chest=(0.145, 0.108),
             chest_y=-0.006, neck=0.046, arm=0.043, fore=0.035, thigh=0.08, calf=0.052, sleeve=1.0)
    J, k = L.body(ch, P, m)
    hc, hr = head_of(J, k, (0.102, 0.112, 0.128))
    L.face(ch, hc, hr, m, brow=mat("Cabelo_loiro_esc", (0.70, 0.55, 0.30)))
    L.hair_cap(ch, hc, hr, m["cabelo"], front=0.4)
    x0, y0, z0 = hc
    pts = [(x0 + 0.06, y0 + 0.10, z0 - 0.08), (x0 + 0.11, y0 + 0.05, z0 - 0.15), (x0 + 0.14, y0 - 0.02, z0 - 0.21),
           (x0 + 0.14, y0 - 0.08, z0 - 0.28), (x0 + 0.13, y0 - 0.11, z0 - 0.35), (x0 + 0.12, y0 - 0.12, z0 - 0.42),
           (x0 + 0.115, y0 - 0.125, z0 - 0.48)]
    for p_, r_ in zip(pts, (0.045, 0.042, 0.040, 0.037, 0.034, 0.030, 0.024)):
        ch.ellip(p_, (r_, r_, r_ * 1.35), m["cabelo"], seg=(8, 6))
    ch.ico((x0 + 0.115, y0 - 0.125, z0 - 0.52), 0.018, PRETO)   # elastico
    L.helmet(ch, hc, hr, mat("Tecido_oliva", PAL["oliva"]), scale=1.13)
    for sg in (1, -1):   # headset
        ch.cyl((x0 + sg * hr[0] * 1.05, y0, z0), (x0 + sg * hr[0] * 1.22, y0, z0), 0.04, PRETO, seg=8)
        ch.box((x0 + sg * 0.04, y0 - hr[1] * 0.98, z0 - 0.012), (0.035, 0.008, 0.008),
               mat("Pintura", (0.25, 0.28, 0.17)))                          # pintura no rosto
    ch.cyl((x0 - hr[0] * 1.15, y0, z0), (x0 - 0.05, y0 - hr[1] * 1.05, z0 - 0.06), 0.006, PRETO, seg=4)  # microfone
    for sd in "LR":      # joelheiras
        K = Vector(J["kn" + sd]); ch.ellip((K.x, K.y - 0.04, K.z), (0.06, 0.035, 0.07), PRETO, seg=(8, 5))
    L.vest(ch, J, k, P, mat("Tecido_oliva_esc", PAL["oliva_esc"]), mat("Tecido_areia_esc", PAL["areia_esc"]), EQUIPE)
    return ch.finish((0, 0, 0))

# ---------------- MORENA ----------------
def morena(x):
    ch = L.Char("Morena")
    m = M(("parda", (0.68, 0.47, 0.33)), "oliva", "cinza", ("preto", (0.06, 0.05, 0.05)))
    P = dict(H=1.76, sw=0.188, hw=0.085, pelvis=(0.152, 0.108), spine=(0.118, 0.082), chest=(0.148, 0.11),
             chest_y=-0.007, neck=0.047, arm=0.044, fore=0.036, thigh=0.083, calf=0.054, sleeve=0.45)
    J, k = L.body(ch, P, m)
    hc, hr = head_of(J, k, (0.103, 0.113, 0.128))
    L.face(ch, hc, hr, m)
    L.hair_cap(ch, hc, hr, m["cabelo"], front=0.42)
    x0, y0, z0 = hc
    pts = [(x0, y0 + 0.13, z0 + 0.02), (x0, y0 + 0.16, z0 - 0.05), (x0, y0 + 0.17, z0 - 0.13),
           (x0, y0 + 0.165, z0 - 0.21), (x0, y0 + 0.155, z0 - 0.29), (x0, y0 + 0.145, z0 - 0.36)]
    L.chain(ch, pts, (0.04, 0.045, 0.043, 0.038, 0.032, 0.024), m["cabelo"])
    bone = mat("Tecido_areia", PAL["areia"])
    ch.ellip((x0, y0 + 0.005, z0 + 0.03), (hr[0] * 1.1, hr[1] * 1.1, hr[2] * 1.0), bone, seg=(12, 8),
             keep=lambda co: co.z > 0.1)
    ch.box((x0, y0 - hr[1] * 1.45, z0 + 0.045), (0.13, 0.10, 0.014), bone,
           rot=__import__("mathutils").Matrix.Rotation(math.radians(-8), 4, "X"))      # aba do bone
    for sg in (1, -1):   # oculos escuros na aba
        ch.ellip((x0 + sg * 0.035, y0 - hr[1] * 1.3, z0 + 0.065), (0.03, 0.012, 0.018), m["lente"], seg=(8, 5))
    ch.cyl((0, 0, 1.50 * (1.76 / 1.8)), (0, 0, 1.56 * (1.76 / 1.8)), 0.07, mat("Bandana", PAL["ferrugem"]),
           seg=8, caps=False)
    L.vest(ch, J, k, P, mat("Tecido_areia_esc", PAL["areia_esc"]), mat("Tecido_oliva_esc", PAL["oliva_esc"]), EQUIPE)
    return ch.finish((0, 0, 0))

# ---------------- TANQUE ----------------
def tanque(x):
    ch = L.Char("Tanque")
    m = M(("morena", (0.47, 0.31, 0.21)), "cinza", "oliva", ("barba", (0.10, 0.07, 0.05)), luva="preto")
    P = dict(H=1.86, sw=0.255, hw=0.10, pelvis=(0.17, 0.12), spine=(0.165, 0.115), chest=(0.235, 0.145),
             chest_y=-0.01, neck=0.082, arm=0.084, fore=0.064, thigh=0.105, calf=0.07, sleeve=0.05)
    J, k = L.body(ch, P, m)
    hc, hr = head_of(J, k, (0.112, 0.122, 0.132))
    L.face(ch, hc, hr, m)
    x0, y0, z0 = hc
    ch.ellip((x0, y0 - 0.006, z0 - 0.01), (hr[0] * 1.04, hr[1] * 1.05, hr[2] * 1.03), m["cabelo"], seg=(12, 9),
             keep=lambda co: co.z < -0.25 and co.y < 0.35)                    # barba curta
    ch.ellip((x0, y0, z0 + 0.005), (hr[0] * 1.015, hr[1] * 1.015, hr[2] * 1.015), mat("Cabelo_raspado", (0.16, 0.11, 0.08)),
             seg=(12, 9), keep=lambda co: co.z > 0.45 or (co.y > 0.2 and co.z > -0.1))
    oliva = mat("Tecido_oliva", PAL["oliva"])
    L.vest(ch, J, k, P, mat("Tecido_oliva_esc", PAL["oliva_esc"]), PRETO, EQUIPE)
    ch.box((0, -P["chest"][1] * 1.25, 1.30 * k), (0.26, 0.03, 0.20), oliva)   # placa frontal
    ch.box((0, P["chest"][1] * 1.25, 1.28 * k), (0.28, 0.03, 0.24), oliva)    # placa traseira
    return ch.finish((0, 0, 0))

# ---------------- VARETA ----------------
def vareta(x):
    ch = L.Char("Vareta")
    m = M(("clara2", (0.86, 0.66, 0.52)), "areia", "areia_esc", ("castanho", (0.30, 0.20, 0.12)), luva="oliva_esc")
    P = dict(H=1.95, sw=0.18, hw=0.078, pelvis=(0.12, 0.088), spine=(0.105, 0.075), chest=(0.135, 0.09),
             neck=0.042, arm=0.038, fore=0.031, thigh=0.062, calf=0.043, sleeve=1.0)
    J, k = L.body(ch, P, m)
    hc, hr = head_of(J, k, (0.098, 0.11, 0.13))
    L.face(ch, hc, hr, m)
    L.hair_cap(ch, hc, hr, m["cabelo"], front=0.5, back_low=-0.3)
    L.helmet(ch, hc, hr, mat("Tecido_oliva", PAL["oliva"]), scale=1.3, tilt=0.02)
    x0, y0, z0 = hc
    for sg in (1, -1):   # oculos de grau
        ch.cyl((x0 + sg * 0.04, y0 - hr[1] * 0.98, z0 + 0.012), (x0 + sg * 0.04, y0 - hr[1] * 1.04, z0 + 0.012),
               0.027, PRETO, seg=8, caps=False)
        ch.box((x0 + sg * hr[0] * 1.0, y0 - 0.04, z0 + 0.012), (0.006, 0.09, 0.006), PRETO)
    ch.box((x0, y0 - hr[1] * 1.0, z0 + 0.018), (0.03, 0.006, 0.006), PRETO)
    radio = mat("Radio", PAL["radio"], 0.5)
    ch.box((0, P["chest"][1] + 0.08, 1.24 * k), (0.24, 0.12, 0.34), radio)   # radio nas costas
    ch.box((0.06, P["chest"][1] + 0.145, 1.30 * k), (0.06, 0.01, 0.04), mat("Painel", (0.55, 0.60, 0.35)))
    ch.cyl((0.09, P["chest"][1] + 0.1, 1.40 * k), (0.11, P["chest"][1] + 0.12, 2.15), 0.006, PRETO, seg=4)
    L.vest(ch, J, k, P, mat("Tecido_oliva_esc", PAL["oliva_esc"]), COURO, EQUIPE)
    return ch.finish((0, 0, 0))

# ---------------- BIGODE ----------------
def bigode(x):
    ch = L.Char("Bigode")
    m = M(("media", (0.78, 0.57, 0.42)), "oliva", "oliva_esc", ("escuro", (0.13, 0.09, 0.07)))
    P = dict(H=1.72, sw=0.225, hw=0.105, pelvis=(0.205, 0.165), spine=(0.25, 0.225), belly_y=-0.05,
             chest=(0.215, 0.165), neck=0.08, arm=0.07, fore=0.056, thigh=0.11, calf=0.075, sleeve=0.5)
    J, k = L.body(ch, P, m)
    hc, hr = head_of(J, k, (0.115, 0.12, 0.13))
    L.face(ch, hc, hr, m)
    L.hair_cap(ch, hc, hr, m["cabelo"], front=0.5, back_low=-0.4)
    x0, y0, z0 = hc
    ch.box((x0, y0 - hr[1] * 0.98, z0 - 0.045), (0.085, 0.03, 0.025), m["cabelo"])      # bigode
    bone = mat("Tecido_oliva", PAL["oliva"])
    ch.ellip((x0, y0 + 0.005, z0 + 0.03), (hr[0] * 1.1, hr[1] * 1.1, hr[2]), bone, seg=(12, 8),
             keep=lambda co: co.z > 0.1)
    ch.box((x0, y0 + hr[1] * 1.4, z0 + 0.05), (0.13, 0.10, 0.014), bone)                # aba para tras
    L.vest(ch, J, k, P, mat("Tecido_areia_esc", PAL["areia_esc"]), COURO, EQUIPE, open_sides=True)
    mo = mat("Tecido_areia", PAL["areia"])
    ch.box((0, 0.26, 1.18 * k), (0.32, 0.16, 0.36), mo)                                   # mochila
    ch.cyl((-0.18, 0.27, 1.40 * k), (0.18, 0.27, 1.40 * k), 0.06, mat("Tecido_oliva_esc", PAL["oliva_esc"]), seg=8)
    ch.box((0, 0.345, 1.18 * k), (0.12, 0.01, 0.12), mat("Cruz", (0.80, 0.15, 0.12)))   # simbolo de saude
    return ch.finish((0, 0, 0))

# ---------------- PESOS: corpo suave (2 ossos), acessorios rigidos ----------------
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
    corpo = max(range(len(ilhas)), key=lambda i: len(ilhas[i]))
    for gi, grp in enumerate(ilhas):
        if gi == corpo:
            for v in grp:
                p = me.vertices[v].co
                ds = sorted((_seg_dist(p, a, b), n) for n, a, b in bones)[:2]
                ws = [1.0 / (d ** 4 + 1e-9) for d, _ in ds]; t = sum(ws)
                for (d, n), w_ in zip(ds, ws):
                    if w_ / t > 0.02: vg[n].add([v], w_ / t, "REPLACE")
        else:
            c = sum((me.vertices[v].co for v in grp), Vector()) / len(grp)
            n = min(bones, key=lambda bb: _seg_dist(c, bb[1], bb[2]))[0]
            if "Neck" in n and c.z > bones[0][1].z: n = "mixamorig:Head"
            if n.split(":")[1] in ("Spine", "Spine1", "Spine2", "Hips"):   # equipamento do tronco acompanha o tronco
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
    print(ob.name, "ilhas:", len(ilhas))

# ---------------- RIG (padrao Mixamo) + ENCAIXES ----------------
def rig(ob, x):
    d = L.RIG[ob.name]; J = {n: Vector(v) for n, v in d["J"].items()}; k = d["k"]; hc = Vector(d["hc"])
    ad = bpy.data.armatures.new(ob.name + "_Rig"); arm = bpy.data.objects.new(ob.name + "_Rig", ad)
    bpy.context.scene.collection.objects.link(arm)
    vl = bpy.context.view_layer
    for o in vl.objects: o.select_set(False)
    vl.objects.active = arm
    w = bpy.context.window_manager.windows[0]
    area = next(a for a in w.screen.areas if a.type == "VIEW_3D")
    with bpy.context.temp_override(window=w, area=area, region=area.regions[-1], active_object=arm, object=arm):
        bpy.ops.object.mode_set(mode="EDIT")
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
    # encaixes
    for nome, bone, off in (("mao_direita_arma", "RightHand", (0, 0, 0)), ("mao_esquerda_apoio", "LeftHand", (0, 0, 0)),
                            ("cabeca_capacete", "Head", (0, 0, 0)), ("costas_mochila", "Spine2", (0, 0, 0)),
                            ("cintura_secundaria", "Hips", (0, 0, 0))):
        e = bpy.data.objects.new(f"{ob.name}_{nome}", None); e.empty_display_size = 0.05
        bpy.context.scene.collection.objects.link(e)
        e.parent = arm; e.parent_type = "BONE"; e.parent_bone = "mixamorig:" + bone
        e.location = off
    arm.location.x = x
    return arm

def exportar(arm):
    vl = bpy.context.view_layer
    x = arm.location.x; arm.location.x = 0
    for o in vl.objects: o.select_set(False)
    arm.select_set(True)
    for c in arm.children_recursive: c.select_set(True)
    vl.objects.active = arm
    nome = arm.name.replace("_Rig", "").lower()
    w = bpy.context.window_manager.windows[0]
    area = next(a for a in w.screen.areas if a.type == "VIEW_3D")
    with bpy.context.temp_override(window=w, area=area, region=area.regions[-1]):
        bpy.ops.export_scene.gltf(filepath=BASE + rf"\export\{nome}.glb", export_format="GLB",
                                  use_selection=True, export_yup=True, export_apply=False,
                                  export_animations=True, export_animation_mode="ACTIONS",
                                  export_vertex_color="ACTIVE")
    arm.location.x = x

def retrato(arm):
    sc = bpy.context.scene; d = L.RIG[arm.name.replace("_Rig", "")]
    cam = bpy.data.objects["CamPrev"]; hc = Vector(d["hc"])
    sc.render.resolution_x = sc.render.resolution_y = 512; sc.render.film_transparent = True
    cam.data.ortho_scale = 0.62
    cam.location = (arm.location.x + 0.9 * 8 * 0.26, -8, hc.z - 0.06); cam.rotation_euler = (math.radians(90), 0, math.radians(15))
    cam.location = (arm.location.x + 8 * math.sin(math.radians(15)), -8 * math.cos(math.radians(15)), hc.z - 0.08)
    sc.render.filepath = BASE + rf"\export\retrato_{arm.name.replace('_Rig', '').lower()}.png"
    bpy.ops.render.render(write_still=True)
    sc.render.film_transparent = False

def lods(ob, arm):
    am = ob.modifiers["Armature"]; am.show_viewport = False
    for ratio, suf in ((0.5, "LOD1"), (0.2, "LOD2")):
        d = ob.modifiers.new("dec", "DECIMATE"); d.ratio = ratio
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        ob.modifiers.remove(d)
        me.name = f"{ob.name}_{suf}"
        lo = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(lo)
        for g in ob.vertex_groups:
            if g.name not in lo.vertex_groups: lo.vertex_groups.new(name=g.name)
        lo.parent = arm; m2 = lo.modifiers.new("Armature", "ARMATURE"); m2.object = arm
        LOGF.write(f"{me.name} tris: {sum(len(pp.vertices) - 2 for pp in me.polygons)}\n")
    am.show_viewport = True

def cores_por_vertice(ob):
    """troca os ~15 materiais por cor por vertice + material EQUIPE (2 chamadas de desenho por LOD)"""
    me = ob.data
    base = bpy.data.materials.get("Base") or bpy.data.materials.new("Base")
    base.use_nodes = True
    nt = base.node_tree; b = nt.nodes.get("Principled BSDF")
    if not nt.nodes.get("VC"):
        vc = nt.nodes.new("ShaderNodeVertexColor"); vc.name = "VC"; vc.layer_name = "Col"
        nt.links.new(vc.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.8
    eq = bpy.data.materials["EQUIPE"]
    cols = [tuple(m.diffuse_color) if m else (1, 1, 1, 1) for m in me.materials]
    is_eq = [bool(m and m.name == "EQUIPE") for m in me.materials]
    if "Col" in me.color_attributes: me.color_attributes.remove(me.color_attributes["Col"])
    ca = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    for p in me.polygons:
        c = (1, 1, 1, 1) if is_eq[p.material_index] else cols[p.material_index]
        for li in p.loop_indices: ca.data[li].color = c
    flags = [is_eq[p.material_index] for p in me.polygons]
    me.materials.clear(); me.materials.append(base); me.materials.append(eq)
    for p, f in zip(me.polygons, flags): p.material_index = 1 if f else 0

import anim_lib as A; importlib.reload(A)
LOGF = open(BASE + r"\scripts\resultado.txt", "w", encoding="utf-8")
limpar()
for a in list(bpy.data.armatures): bpy.data.armatures.remove(a)
for ac in list(bpy.data.actions): bpy.data.actions.remove(ac)
bpy.context.scene.render.fps = A.FPS
xs = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]
estilos = ["rainha", "nordica", "morena", "tanque", "vareta", "bigode"]
obs = [f(0) for f in (rainha, nordica, morena, tanque, vareta, bigode)]
arms = []
for o, x in zip(obs, xs):
    LOGF.write(f"{o.name} tris: {sum(len(pp.vertices) - 2 for pp in o.data.polygons)}\n")
    a = rig(o, x); arms.append(a); lods(o, a)
    for m_ in [o] + [c for c in a.children if "_LOD" in c.name]: cores_por_vertice(m_)
for a, e in zip(arms, estilos):
    acts = A.criar(a, e)
    exportar(a)
    LOGF.write(f"{a.name}: {len(acts)} animacoes exportadas\n")
    for ac in acts: bpy.data.actions.remove(ac)
    for lo in [c for c in a.children if "_LOD" in c.name]: lo.hide_render = True; lo.hide_set(True)
L.setup_render(BASE + r"\previews\v6", xs)
for a in arms: retrato(a)
bpy.ops.wm.save_as_mainfile(filepath=BASE + r"\export\personagens.blend")
LOGF.write("FIM\n"); LOGF.close()
