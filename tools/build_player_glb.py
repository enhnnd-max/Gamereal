#!/usr/bin/env python3
# Prépare le modèle du joueur pour Godot à partir du GLB brut (Tripo / Mixamo-like).
#
#   python3 tools/build_player_glb.py assets/models/source/player_rigged_tripo.glb assets/models/player_rigged.glb
#   python3 tools/build_player_glb.py assets/models/source/player_male_tripo.glb assets/models/player_male_rigged.glb
#
# Deux squelettes d'entrée sont reconnus automatiquement : « mixamorig:* » (femme) et
# « Pelvis / L_Thigh / ... » (homme, avec os de torsion fusionnés dans l'os parent).
#
# Ce que fait le script :
#   1. Remet le personnage dans le repère du jeu : regarde vers +Z, pieds à y = 0,
#      hauteur 1,2 m (le GLB brut regarde vers +X et mesure 1,0).
#   2. Reconstruit un squelette propre : mêmes articulations, mêmes poids de peau, mais
#      toutes les orientations de repos sont NULLES. Ainsi une rotation d'os autour de
#      X / Y / Z dans le jeu tourne exactement autour de l'axe X / Y / Z du personnage
#      (le squelette d'origine avait des os orientés au hasard, ce qui déformait tout).
#   3. Découpe le maillage en surfaces (Skin, Top, SleeveShort, SleeveLong, Pants, Shoes)
#      pour que le jeu colore chaque vêtement séparément, sans capsules collées dessus.
#      Les textures d'origine ne sont pas reprises (peau et vêtements sont colorés en code).
import json, struct, sys
import numpy as np

SCALE = 1.2
# --- Découpes (repère du jeu, mètres) ---------------------------------------------
#   y_shoe   : sous cette hauteur : chaussures
#   y_waist  : entre chaussures et ceinture : pantalon
#   y_neck   : au-dessus (au centre du buste) : cou et tête = peau
#   x_shoulder : |x| au-delà : bras (manches)
#   x_sleeve_short : fin de la manche courte (T-shirt)
#   x_wrist  : fin de la manche longue (pull) : après, la main
CUTS = {
    "female": dict(y_shoe=0.080, y_waist=0.600, y_neck=0.906, x_shoulder=0.135, x_sleeve_short=0.225, x_wrist=0.405),
    "male":   dict(y_shoe=0.080, y_waist=0.680, y_neck=0.910, x_shoulder=0.135, x_sleeve_short=0.225, x_wrist=0.335),
}

SURFACES = ["Skin", "Top", "SleeveShort", "SleeveLong", "Pants", "Shoes"]


def read_glb(path):
    d = open(path, "rb").read()
    jl = struct.unpack("<I", d[12:16])[0]
    j = json.loads(d[20:20 + jl])
    off = 20 + jl
    bl = struct.unpack("<I", d[off:off + 4])[0]
    return j, d[off + 8:off + 8 + bl]


def make_reader(j, b):
    def acc(i):
        a = j["accessors"][i]
        bv = j["bufferViews"][a["bufferView"]]
        n = {"VEC3": 3, "VEC2": 2, "SCALAR": 1, "VEC4": 4, "MAT4": 16}[a["type"]]
        dt = {5126: "<f4", 5123: "<u2", 5125: "<u4", 5121: "u1"}[a["componentType"]]
        s = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(b, dt, a["count"] * n, s).reshape(-1, n).copy()
    return acc


def node_matrix(n):
    t = np.array(n.get("translation", [0, 0, 0]), dtype=np.float64)
    x, y, z, w = n.get("rotation", [0, 0, 0, 1])
    s = np.array(n.get("scale", [1, 1, 1]), dtype=np.float64)
    r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    m = np.eye(4)
    m[:3, :3] = r * s
    m[:3, 3] = t
    return m


def to_game(v):
    """Repère du GLB brut -> repère du jeu : (x, y, z) -> (-z, y, x), puis échelle."""
    return np.stack([-v[..., 2], v[..., 1], v[..., 0]], -1) * SCALE


# --- Squelette --------------------------------------------------------------------
BONES = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head",
         "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand",
         "RightShoulder", "RightArm", "RightForeArm", "RightHand",
         "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase",
         "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"]

# Squelette « homme » : chaque os d'origine -> os du squelette propre. Les os de torsion sont
# fusionnés dans leur parent ; Spine1 n'a pas d'équivalent (os synthétisé, sans poids).
MALE_MAP = {"Root": "Hips", "Hip": "Hips", "Pelvis": "Hips", "Waist": "Hips",
            "Spine01": "Spine", "Spine02": "Spine2",
            "NeckTwist01": "Neck", "NeckTwist02": "Neck", "Head": "Head"}
for _s, _n in (("L", "Left"), ("R", "Right")):
    MALE_MAP.update({
        f"{_s}_Clavicle": f"{_n}Shoulder",
        f"{_s}_Upperarm": f"{_n}Arm", f"{_s}_UpperarmTwist01": f"{_n}Arm", f"{_s}_UpperarmTwist02": f"{_n}Arm",
        f"{_s}_Forearm": f"{_n}ForeArm", f"{_s}_ForearmTwist01": f"{_n}ForeArm", f"{_s}_ForearmTwist02": f"{_n}ForeArm",
        f"{_s}_Hand": f"{_n}Hand",
        f"{_s}_Thigh": f"{_n}UpLeg", f"{_s}_ThighTwist01": f"{_n}UpLeg", f"{_s}_ThighTwist02": f"{_n}UpLeg",
        f"{_s}_Calf": f"{_n}Leg", f"{_s}_CalfTwist01": f"{_n}Leg", f"{_s}_CalfTwist02": f"{_n}Leg",
        f"{_s}_Foot": f"{_n}Foot", f"{_s}_ToeBase": f"{_n}ToeBase",
    })

PARENT = {"Hips": None, "Spine": "Hips", "Spine1": "Spine", "Spine2": "Spine1", "Neck": "Spine2", "Head": "Neck",
          "LeftShoulder": "Spine2", "LeftArm": "LeftShoulder", "LeftForeArm": "LeftArm", "LeftHand": "LeftForeArm",
          "RightShoulder": "Spine2", "RightArm": "RightShoulder", "RightForeArm": "RightArm", "RightHand": "RightForeArm",
          "LeftUpLeg": "Hips", "LeftLeg": "LeftUpLeg", "LeftFoot": "LeftLeg", "LeftToeBase": "LeftFoot",
          "RightUpLeg": "Hips", "RightLeg": "RightUpLeg", "RightFoot": "RightLeg", "RightToeBase": "RightFoot"}


class Soup:
    """Sommets partagés + découpe de triangles par un plan (avec interpolation des poids)."""

    def __init__(self, pos, nrm, jidx, jw):
        self.pos = [p for p in pos]
        self.nrm = [n for n in nrm]
        self.infl = []
        for k in range(len(pos)):
            d = {}
            for a, w in zip(jidx[k], jw[k]):
                if w > 0:
                    d[int(a)] = d.get(int(a), 0.0) + float(w)
            self.infl.append(d)

    def lerp_vertex(self, a, b, t):
        p = self.pos[a] * (1 - t) + self.pos[b] * t
        n = self.nrm[a] * (1 - t) + self.nrm[b] * t
        n = n / max(np.linalg.norm(n), 1e-9)
        d = {}
        for k, w in self.infl[a].items():
            d[k] = d.get(k, 0.0) + w * (1 - t)
        for k, w in self.infl[b].items():
            d[k] = d.get(k, 0.0) + w * t
        self.pos.append(p)
        self.nrm.append(n)
        self.infl.append(d)
        return len(self.pos) - 1

    def split(self, tris, axis, value):
        """Coupe selon le plan coord[axis] = value. Renvoie (côté >= value, côté <= value)."""
        hi, lo, cache = [], [], {}

        def sd(i):
            return float(self.pos[i][axis]) - value

        def cut(a, b):
            key = (min(a, b), max(a, b))
            if key not in cache:
                sa, sb = sd(a), sd(b)
                t = sa / (sa - sb)
                cache[key] = self.lerp_vertex(a, b, t)
            return cache[key]

        for tri in tris:
            s = [sd(i) for i in tri]
            if all(v >= 0 for v in s):
                hi.append(tri)
                continue
            if all(v <= 0 for v in s):
                lo.append(tri)
                continue
            poly_hi, poly_lo = [], []
            for k in range(3):
                a, b = tri[k], tri[(k + 1) % 3]
                sa, sb = s[k], s[(k + 1) % 3]
                if sa >= 0:
                    poly_hi.append(a)
                if sa <= 0:
                    poly_lo.append(a)
                if (sa > 0 and sb < 0) or (sa < 0 and sb > 0):
                    c = cut(a, b)
                    poly_hi.append(c)
                    poly_lo.append(c)
            for poly, out in ((poly_hi, hi), (poly_lo, lo)):
                for k in range(1, len(poly) - 1):
                    t3 = (poly[0], poly[k], poly[k + 1])
                    if len(set(t3)) == 3:
                        out.append(t3)
        return hi, lo


def build_regions(soup, tris, cut):
    """Découpe tous les triangles en surfaces nommées."""
    out = {k: [] for k in SURFACES}
    above, shoes = soup.split(tris, 1, cut["y_shoe"])
    out["Shoes"] = shoes
    upper, pants = soup.split(above, 1, cut["y_waist"])
    out["Pants"] = pants
    # split() renvoie (côté >= valeur, côté <= valeur).
    # Colonne centrale (|x| < cut["x_shoulder"]) = buste + tête ; de chaque côté = un bras.
    not_right, right_arm = soup.split(upper, 0, -cut["x_shoulder"])   # x >= -X | x <= -X
    left_arm, column = soup.split(not_right, 0, cut["x_shoulder"])    # x >= X  | -X <= x <= X
    head, torso = soup.split(column, 1, cut["y_neck"])
    out["Skin"] += head
    out["Top"] += torso
    for arm, sign in ((left_arm, 1), (right_arm, -1)):
        if sign > 0:
            outer, short = soup.split(arm, 0, cut["x_sleeve_short"])        # outer: x >= X_SS
            hand, long_ = soup.split(outer, 0, cut["x_wrist"])              # hand: x >= cut["x_wrist"]
        else:
            short, outer = soup.split(arm, 0, -cut["x_sleeve_short"])       # outer: x <= -X_SS
            long_, hand = soup.split(outer, 0, -cut["x_wrist"])             # hand: x <= -cut["x_wrist"]
        out["SleeveShort"] += short
        out["SleeveLong"] += long_
        out["Skin"] += hand
    return out


def main(src, dst):
    j, b = read_glb(src)
    acc = make_reader(j, b)
    prim = j["meshes"][0]["primitives"][0]
    P = acc(prim["attributes"]["POSITION"]).astype(np.float64)
    N = acc(prim["attributes"]["NORMAL"]).astype(np.float64)
    J = acc(prim["attributes"]["JOINTS_0"]).astype(np.int64)
    W = acc(prim["attributes"]["WEIGHTS_0"]).astype(np.float64)
    I = acc(prim["indices"]).reshape(-1, 3).astype(np.int64)

    # Positions des articulations (repère brut) via les transforms globales des nodes.
    nodes = j["nodes"]
    parent = {}
    for i, n in enumerate(nodes):
        for c in n.get("children", []):
            parent[c] = i

    def glob(i):
        m = node_matrix(nodes[i])
        while i in parent:
            i = parent[i]
            m = node_matrix(nodes[i]) @ m
        return m

    skin = j["skins"][0]
    names = [nodes[ni]["name"].replace("mixamorig:", "") for ni in skin["joints"]]
    profile = "male" if "Pelvis" in names and "L_Thigh" in names else "female"
    print("profil :", profile)
    raw_all = {nm: glob(ni)[:3, 3] for nm, ni in zip(names, skin["joints"])}
    if profile == "female":
        raw_pos = dict(raw_all)
        raw_pos["Root"] = raw_pos.get("Root", raw_pos["Hips"])
        # Ancien indice de joint -> nouvel indice (Root est fusionné dans Hips).
        remap = np.zeros(len(names), dtype=np.int64)
        for k, name in enumerate(names):
            remap[k] = BONES.index("Hips" if name == "Root" else name)
    else:
        raw_pos = {tgt: raw_all[src] for src, tgt in MALE_MAP.items()
                   if src in raw_all and src not in ("Root", "Hip", "Waist")
                   and ("Twist" not in src or src == "NeckTwist01")}
        raw_pos["Spine1"] = (raw_pos["Spine"] + raw_pos["Spine2"]) / 2.0
        remap = np.zeros(len(names), dtype=np.int64)
        for k, name in enumerate(names):
            remap[k] = BONES.index(MALE_MAP[name])

    P = to_game(P)
    N = np.stack([-N[:, 2], N[:, 1], N[:, 0]], 1)
    pos = {nm: to_game(raw_pos[nm]) for nm in BONES}

    # Poids : remappés, fusionnés, 4 influences max.
    J2 = remap[J]
    soup = Soup(P, N, J2, W)
    # Découpe
    regions = build_regions(soup, [tuple(t) for t in I], CUTS[profile])

    # Sommets finaux par surface
    attrs = {"POSITION": [], "NORMAL": [], "JOINTS_0": [], "WEIGHTS_0": [], "TEXCOORD_0": []}
    prims = []
    for name in SURFACES:
        tris = regions[name]
        if not tris:
            continue
        used = sorted({v for t in tris for v in t})
        loc = {v: k for k, v in enumerate(used)}
        base = sum(len(a) for a in attrs["POSITION"])
        ps = np.array([soup.pos[v] for v in used], dtype=np.float32)
        ns = np.array([soup.nrm[v] for v in used], dtype=np.float32)
        js = np.zeros((len(used), 4), dtype=np.uint8)
        ws = np.zeros((len(used), 4), dtype=np.float32)
        for k, v in enumerate(used):
            items = sorted(soup.infl[v].items(), key=lambda kv: -kv[1])[:4]
            tot = sum(w for _, w in items) or 1.0
            for m, (jid, w) in enumerate(items):
                js[k, m] = jid
                ws[k, m] = w / tot
        uv = np.stack([ps[:, 0] * 0.5 + 0.5, 1.0 - ps[:, 1] / 1.3], 1).astype(np.float32)
        attrs["POSITION"].append(ps); attrs["NORMAL"].append(ns)
        attrs["JOINTS_0"].append(js); attrs["WEIGHTS_0"].append(ws); attrs["TEXCOORD_0"].append(uv)
        idx = np.array([[loc[v] for v in t] for t in tris], dtype=np.uint32).reshape(-1)
        prims.append((name, idx, len(used)))
        print(f"{name:12s} {len(tris):6d} triangles  {len(used):6d} sommets")

    # --- Écriture du GLB ---
    blob = bytearray()
    views, accessors = [], []

    def add(data, ctype, atype, target=None, minmax=False):
        while len(blob) % 4:
            blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": data.nbytes,
                      **({"target": target} if target else {})})
        blob.extend(data.tobytes())
        a = {"bufferView": len(views) - 1, "componentType": ctype, "count": int(len(data)), "type": atype}
        if minmax:
            a["min"] = [float(x) for x in data.min(0)]
            a["max"] = [float(x) for x in data.max(0)]
        accessors.append(a)
        return len(accessors) - 1

    mesh_prims, materials = [], []
    voff = 0
    for k, (name, idx, count) in enumerate(prims):
        sl = slice(voff, voff + count)
        pa = add(attrs["POSITION"][k], 5126, "VEC3", 34962, True)
        na = add(attrs["NORMAL"][k], 5126, "VEC3", 34962)
        ua = add(attrs["TEXCOORD_0"][k], 5126, "VEC2", 34962)
        ja = add(attrs["JOINTS_0"][k], 5121, "VEC4", 34962)
        wa = add(attrs["WEIGHTS_0"][k], 5126, "VEC4", 34962)
        ia = add(idx.astype(np.uint32), 5125, "SCALAR", 34963)
        accessors[ia]["count"] = int(len(idx))
        mesh_prims.append({"attributes": {"POSITION": pa, "NORMAL": na, "TEXCOORD_0": ua, "JOINTS_0": ja, "WEIGHTS_0": wa},
                           "indices": ia, "material": len(materials)})
        materials.append({"name": name, "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0.0, "roughnessFactor": 0.9}})

    # Nodes : 0 = racine « Rig », 1.. = os, dernier = maillage
    jnodes = []
    for nm in BONES:
        p = PARENT[nm]
        local = pos[nm] if p is None else pos[nm] - pos[p]
        jnodes.append({"name": nm, "translation": [float(x) for x in local]})
    for i, nm in enumerate(BONES):
        kids = [1 + BONES.index(c) for c in BONES if PARENT[c] == nm]
        if kids:
            jnodes[i]["children"] = kids
    mesh_node = {"name": "Body", "mesh": 0, "skin": 0}
    nodes_out = [{"name": "Rig", "children": [1, 1 + len(BONES)]}] + jnodes + [mesh_node]
    ibm = np.zeros((len(BONES), 4, 4), dtype=np.float32)
    for i, nm in enumerate(BONES):
        m = np.eye(4); m[:3, 3] = -pos[nm]
        ibm[i] = m.T  # glTF : colonnes majeures
    ibm_acc = add(ibm.reshape(-1, 16), 5126, "MAT4")
    out = {
        "asset": {"version": "2.0", "generator": "tools/build_player_glb.py"},
        "scene": 0, "scenes": [{"name": "Scene", "nodes": [0]}],
        "nodes": nodes_out,
        "meshes": [{"name": "Body", "primitives": mesh_prims}],
        "materials": materials,
        "skins": [{"name": "Armature", "joints": list(range(1, 1 + len(BONES))), "skeleton": 1, "inverseBindMatrices": ibm_acc}],
        "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(blob)}],
    }
    js = json.dumps(out, separators=(",", ":")).encode()
    while len(js) % 4:
        js += b" "
    while len(blob) % 4:
        blob.append(0)
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(dst, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, total))
        f.write(struct.pack("<I4s", len(js), b"JSON")); f.write(js)
        f.write(struct.pack("<I4s", len(blob), b"BIN\x00")); f.write(bytes(blob))
    print("écrit", dst, total, "octets")
    print("articulations (repère du jeu) :")
    for nm in BONES:
        print(f"  {nm:14s} {np.round(pos[nm], 4).tolist()}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__ or "usage: build_player_glb.py SRC.glb DST.glb")
    main(sys.argv[1], sys.argv[2])
