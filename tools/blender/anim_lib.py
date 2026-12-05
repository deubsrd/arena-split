# Arena Split v4 - animacoes procedurais no esqueleto padrao (Mixamo)
import bpy, math
from mathutils import Vector, Quaternion, Matrix
FPS = 30
P_ = "mixamorig:"
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
def r(axis, deg): return Quaternion(axis, math.radians(deg))
def S(x): return math.sin(2 * math.pi * x)
def ease(t): t = max(0.0, min(1.0, t)); return t * t * (3 - 2 * t)
def lerp(a, b, t): return a + (b - a) * t

class Poser:
    def __init__(s, arm):
        s.arm = arm; s.B = arm.data.bones
        s.M = {b.name: b.matrix_local.to_3x3() for b in s.B}
    def L(s, n): return s.B[P_ + n].length
    def rest_dir(s, n): b = s.B[P_ + n]; return (b.tail_local - b.head_local).normalized()
    def aim_arm(s, side, up_dir, fore_dir, out):
        """direcoes no espaco do personagem (frente = -Y, esquerda = +X)"""
        qa = s.rest_dir(side + "Arm").rotation_difference(Vector(up_dir).normalized())
        out[side + "Arm"] = qa
        df = qa.inverted() @ Vector(fore_dir).normalized()
        out[side + "ForeArm"] = s.rest_dir(side + "ForeArm").rotation_difference(df)
    def key(s, frame, rots, hips=Vector()):
        pb = s.arm.pose.bones
        for b in pb:
            b.rotation_mode = "QUATERNION"
            n = b.name[len(P_):]
            q = rots.get(n, Quaternion())
            M = s.M[b.name]
            b.rotation_quaternion = (M.inverted() @ q.to_matrix() @ M).to_quaternion()
            b.keyframe_insert("rotation_quaternion", frame=frame)
        h = pb[P_ + "Hips"]
        h.location = s.M[h.name].inverted() @ Vector(hips)
        h.keyframe_insert("location", frame=frame)

# ---------- poses base ----------
def low_ready(p, o, sway=0.0):
    p.aim_arm("Right", (0.25, -0.45, -0.85), (0.55, -0.75, 0.1 + sway), o)
    p.aim_arm("Left", (-0.15, -0.6, -0.75), (-0.35, -0.9, 0.15 + sway), o)
def aim(p, o):
    p.aim_arm("Right", (0.3, -0.55, -0.6), (0.45, -0.85, 0.25), o)
    p.aim_arm("Left", (-0.1, -0.85, -0.45), (-0.3, -0.95, 0.1), o)
def crouch_legs(p, o, a=55, b=100):
    for sd in ("Left", "Right"):
        o[sd + "UpLeg"] = r(X, -a); o[sd + "Leg"] = r(X, b); o[sd + "Foot"] = r(X, -(b - a))
    Lt, Ls = p.L("LeftUpLeg"), p.L("LeftLeg")
    return -((Lt + Ls) - (Lt * math.cos(math.radians(a)) + Ls * math.cos(math.radians(b - a))))

def legs_cycle(o, ph, amp, knee):
    for sd, off in (("Left", 0.0), ("Right", 0.5)):
        x = ph + off; sw = S(x)
        o[sd + "UpLeg"] = r(X, -amp * sw)
        o[sd + "Leg"] = r(X, knee * max(0.0, S(x + 0.25)) + 5)
        o[sd + "Foot"] = r(X, -0.4 * knee * max(0.0, S(x + 0.25)))

# ---------- cada animacao: (duracao s, loop, funcao(t 0..1) -> rots, hips) ----------
def A_parado(p, t):
    o = {}; low_ready(p, o, 0.03 * S(t)); o["Spine1"] = r(X, 1.5 * S(t)); o["Head"] = r(Z, 4 * S(t * 0.5 + 0.1))
    return o, Vector((0, 0, 0.006 * S(t)))
def A_andar(p, t):
    o = {}; low_ready(p, o, 0.04 * S(t * 2)); legs_cycle(o, t, 26, 40)
    o["Spine"] = r(Z, 4 * S(t)); o["Spine1"] = r(X, 4)
    return o, Vector((0, 0, 0.018 * S(2 * t + 0.25) - 0.01))
def A_correr(p, t):
    o = {}; low_ready(p, o, 0.06 * S(t * 2)); legs_cycle(o, t, 45, 85)
    o["Spine"] = r(X, 12) @ r(Z, 6 * S(t)); o["Neck"] = r(X, -8)
    return o, Vector((0, 0, 0.04 * S(2 * t + 0.25) - 0.03))
def A_agachar(p, t):
    o = {}; h = crouch_legs(p, o); low_ready(p, o, 0.02 * S(t)); o["Spine"] = r(X, 20); o["Neck"] = r(X, -15)
    o["Spine1"] = r(X, 1.5 * S(t))
    return o, Vector((0, 0, h))
def A_agachar_andar(p, t):
    o = {}; h = crouch_legs(p, o, 50, 95)
    for sd, off in (("Left", 0), ("Right", 0.5)):
        o[sd + "UpLeg"] = r(X, -50 - 18 * S(t + off))
    low_ready(p, o); o["Spine"] = r(X, 22) @ r(Z, 3 * S(t)); o["Neck"] = r(X, -15)
    return o, Vector((0, 0, h + 0.015 * S(2 * t)))
def A_pular(p, t):
    o = {}; low_ready(p, o)
    if t < 0.2:      # impulso
        k = ease(t / 0.2); h = crouch_legs(p, o, 35 * k, 60 * k); return o, Vector((0, 0, h))
    if t < 0.8:      # no ar
        k = (t - 0.2) / 0.6; hz = 0.55 * math.sin(math.pi * k)
        for sd in ("Left", "Right"): o[sd + "UpLeg"] = r(X, -35 * math.sin(math.pi * k)); o[sd + "Leg"] = r(X, 60 * math.sin(math.pi * k))
        return o, Vector((0, 0, hz))
    k = math.sin(math.pi * (t - 0.8) / 0.2); h = crouch_legs(p, o, 40 * k, 70 * k); return o, Vector((0, 0, h))
def A_deslizar(p, t):
    o = {}; k = ease(min(1, t / 0.2))
    o["Hips"] = r(X, -35 * k); o["Spine"] = r(X, 15 * k)
    o["RightUpLeg"] = r(X, -40 * k); o["RightLeg"] = r(X, 5)
    o["LeftUpLeg"] = r(X, -10 * k); o["LeftLeg"] = r(X, 110 * k)
    low_ready(p, o)
    return o, Vector((0, 0.05 * k, -0.55 * k))
def A_mirar(p, t):
    o = {}; aim(p, o); o["Spine1"] = r(X, 3 + 0.8 * S(t)); o["Neck"] = r(X, 4); o["Head"] = r(Z, -6)
    o["LeftUpLeg"] = r(X, -8); o["RightUpLeg"] = r(X, 6)
    return o, Vector((0, 0, -0.01))
def A_atirar(p, t):
    o, h = A_mirar(p, 0); k = math.exp(-12 * t) * math.sin(math.pi * min(1, t * 6))
    o["Spine2"] = r(X, -6 * k); o["RightArm"] = r(X, 6 * k) @ o["RightArm"]
    return o, h
def A_recarregar(p, t):
    o = {}; aim(p, o)
    k = math.sin(math.pi * min(1, t / 0.85))
    p.aim_arm("Left", (lerp(-0.1, -0.2, k), lerp(-0.85, -0.3, k), lerp(-0.45, -0.9, k)),
              (lerp(-0.3, 0.6, k), lerp(-0.95, -0.6, k), lerp(0.1, 0.4, k)), o)
    o["Head"] = r(X, 18 * k); o["Spine1"] = r(X, 6 * k); o["RightArm"] = r(X, 10 * k) @ o["RightArm"]
    return o, Vector()
def A_arremessar(p, t):
    o = {}; low_ready(p, o)
    if t < 0.45:
        k = ease(t / 0.45); p.aim_arm("Right", (lerp(0.25, -0.4, k), lerp(-0.45, 0.5, k), lerp(-0.85, 0.6, k)),
                                       (lerp(0.55, -0.1, k), lerp(-0.75, 0.2, k), lerp(0.1, 1.0, k)), o)
        o["Spine"] = r(Z, -25 * k) @ r(X, -8 * k)
    else:
        k = ease((t - 0.45) / 0.35); p.aim_arm("Right", (lerp(-0.4, 0.2, k), lerp(0.5, -0.9, k), lerp(0.6, -0.2, k)),
                                                (lerp(-0.1, 0.1, k), lerp(0.2, -0.9, k), lerp(1.0, -0.3, k)), o)
        o["Spine"] = r(Z, lerp(-25, 20, k)) @ r(X, lerp(-8, 15, k))
    o["LeftUpLeg"] = r(X, -15); o["RightUpLeg"] = r(X, 10)
    return o, Vector()
def A_curar(p, t):
    o = {}; k = ease(min(1, t / 0.2)) * ease(min(1, (1 - t) / 0.12))
    p.aim_arm("Left", (lerp(-0.15, -0.3, k), lerp(-0.6, -0.5, k), -0.8), (lerp(-0.35, 0.2, k), -0.9, lerp(0.15, 0.4, k)), o)
    p.aim_arm("Right", (lerp(0.25, 0.3, k), lerp(-0.45, -0.5, k), -0.8),
              (lerp(0.55, -0.1, k), -0.9, lerp(0.1, 0.45 + 0.08 * S(t * 4), k)), o)
    o["Head"] = r(X, 25 * k); o["Spine1"] = r(X, 8 * k)
    return o, Vector((0, 0, -0.03 * k))
def A_dano(p, t):
    o = {}; low_ready(p, o); k = math.sin(math.pi * min(1, t / 0.6)) * (1 - t)
    o["Spine1"] = r(X, -14 * k); o["Head"] = r(X, -20 * k) @ r(Z, 10 * k)
    return o, Vector((0, 0.04 * k, -0.02 * k))
def A_morrer_1(p, t):
    o = {}; k = ease(t / 0.8); f = min(1, t / 0.8)
    o["Hips"] = r(X, -88 * k); o["Spine"] = r(X, 5 * k)
    for sd, sg in (("Left", 1), ("Right", -1)):
        p.aim_arm(sd, (sg * lerp(0.3, 0.8, k), lerp(0, -0.2, k), lerp(-0.9, 0.3, k)), (sg * 0.6, -0.2, lerp(-0.6, 0.5, k)), o)
    o["LeftLeg"] = r(X, 30 * k)
    top = 0.98 * p.arm.data.bones[P_ + "Hips"].head_local.z / 0.98
    return o, Vector((0, 0.3 * k, -(top - 0.14) * (f * f)))
def A_morrer_2(p, t):
    o = {}
    if t < 0.4:
        k = ease(t / 0.4); h = crouch_legs(p, o, 0, 90 * k); o["Spine"] = r(X, 15 * k); low_ready(p, o)
        return o, Vector((0, 0, h * 1.0))
    k = ease((t - 0.4) / 0.45); crouch_legs(p, o, 0, 90 * (1 - k))
    o["Hips"] = r(X, 85 * k)
    for sd, sg in (("Left", 1), ("Right", -1)):
        p.aim_arm(sd, (sg * 0.6, lerp(-0.4, -0.1, k), lerp(-0.7, 0.75, k)), (sg * 0.3, -0.3, lerp(-0.6, 0.9, k)), o)
    Ls = p.L("LeftLeg") + p.L("LeftUpLeg")
    top = p.arm.data.bones[P_ + "Hips"].head_local.z
    return o, Vector((0, -0.25 * k, lerp(-(Ls - p.L("LeftUpLeg")), -(top - 0.13), k)))
def A_tirolesa(p, t):
    o = {}
    for sd, sg in (("Left", 1), ("Right", -1)):
        p.aim_arm(sd, (sg * 0.25, -0.1, 0.95), (sg * -0.05, 0, 1), o)
    for sd in ("Left", "Right"): o[sd + "UpLeg"] = r(X, -25 + 6 * S(t)); o[sd + "Leg"] = r(X, 40)
    o["Hips"] = r(X, 5 * S(t)); o["Head"] = r(X, -10)
    return o, Vector()

def A_comemorar(estilo):
    def f(p, t):
        o = {}; low_ready(p, o); hz = 0.0
        if estilo == "rainha":     # punho para o alto e giro de quadril
            p.aim_arm("Right", (-0.2, -0.1, 1), (0, -0.1, 1), o); o["Spine"] = r(Z, 15 * S(t)); hz = 0.02 * S(2 * t)
            o["Head"] = r(X, -12)
        elif estilo == "nordica":  # aceno
            p.aim_arm("Left", (0.6, -0.2, 0.75), (0.2 + 0.5 * S(t * 2), -0.2, 1), o)
        elif estilo == "morena":   # continencia
            k = ease(min(1, t * 4)); p.aim_arm("Right", (lerp(0.25, -0.75, k), lerp(-0.45, -0.45, k), lerp(-0.85, 0.2, k)),
                                                  (lerp(0.55, 0.55, k), lerp(-0.75, -0.3, k), lerp(0.1, 0.8, k)), o)
        elif estilo == "tanque":   # mostra os bracos
            k = ease(min(1, t * 3))
            for sd, sg in (("Left", 1), ("Right", -1)):
                p.aim_arm(sd, (sg * 1, 0, lerp(-0.8, 0.05, k)), (sg * lerp(0.6, 0.1, k), lerp(-0.6, -0.1, k), lerp(0.1, 1, k)), o)
            o["Spine1"] = r(X, -6 * k); hz = -0.02 * k
        elif estilo == "vareta":   # pula com os bracos para cima
            for sd, sg in (("Left", 1), ("Right", -1)): p.aim_arm(sd, (sg * 0.4, 0, 0.9), (sg * 0.3, 0, 1), o)
            hz = 0.18 * abs(math.sin(math.pi * 2 * t))
        elif estilo == "bigode":   # gargalhada balancando
            o["Spine"] = r(X, -10 + 4 * S(t * 4)); o["Head"] = r(X, -18); hz = 0.015 * S(t * 4)
            for sd, sg in (("Left", 1), ("Right", -1)): p.aim_arm(sd, (sg * 0.5, -0.3, -0.8), (sg * -0.4, -0.6, 0.2), o)
        return o, Vector((0, 0, hz))
    return f

LISTA = [("parado", 2.0, A_parado), ("andar", 1.0, A_andar), ("correr", 0.66, A_correr),
         ("agachar", 2.0, A_agachar), ("agachar_andar", 1.2, A_agachar_andar), ("pular", 0.9, A_pular),
         ("deslizar", 0.8, A_deslizar), ("mirar", 1.0, A_mirar), ("atirar", 0.3, A_atirar),
         ("recarregar", 2.0, A_recarregar), ("arremessar", 1.0, A_arremessar), ("curar", 2.5, A_curar),
         ("dano", 0.4, A_dano), ("morrer_1", 1.2, A_morrer_1), ("morrer_2", 1.4, A_morrer_2),
         ("tirolesa", 1.0, A_tirolesa)]

def criar(arm, estilo):
    p = Poser(arm); arm.animation_data_create(); acts = []
    for nome, dur, fn in LISTA + [("comemorar", 2.0, A_comemorar(estilo))]:
        act = bpy.data.actions.new(nome); act.use_fake_user = True
        arm.animation_data.action = act
        n = max(2, int(round(dur * FPS)))
        step = 2 if n > 12 else 1
        for fr in list(range(0, n + 1, step)) + ([n] if n % step else []):
            o, h = fn(p, fr / n); p.key(fr + 1, o, h)
        acts.append(act)
    arm.animation_data.action = None
    for b in arm.pose.bones:
        b.rotation_quaternion = Quaternion(); b.location = Vector()
    return acts
