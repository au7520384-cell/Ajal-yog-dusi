#!/usr/bin/env python3
"""Builds the table tennis 3D assets  tt3d/paddle.glb, tt3d/ball.glb  (and, only if asked, tt3d/table.glb)  from the owner's GLB files (Nov 28):

    python3 tools/build_tt3d.py --paddle <tennis_racket_01__photogrammetry_3d_scan.glb> --ball <table_tennis_rackets_ping_pong.glb> [--out tt3d] [--table <ping_pong.glb>]

 paddle.glb  "Tennis Racket 01 - Photogrammetry 3D Scan" (ScanWOW, CC-BY-4.0): a real table tennis bat scanned (red rubber on one side, black on the other).
             Turned so that the blade's middle is the origin, the handle points to -Y, the RED face looks to +Z (the black one to -Z).  (metres: 25 x 15 cm)
 ball.glb    "Table Tennis Rackets (Ping Pong)" (AndrewHunt95, CC-BY-4.0): its ball, 40 mm, orange.  (metres)
 table.glb   NOT USED since Nov 29 (the owner: "put my picture in place of the 3D pub look, exactly like that": the table and the room are the picture art/tt_hall.webp, three.js draws only the bats, the ball
             and their shadows) and not shipped; only built with --table. It was "ping pong" (alixor22, CC-BY-4.0): the table with its legs and the net; the model has TWO racquets and a ball lying on it (they are
             part of its mesh), their triangles were cut out; moved so that the playing surface is y = 0 and the middle of the table is x = z = 0; stretched by +-1 % to the exact 274 x 152.5 cm of the game.  (metres)
The textures are re-encoded (JPEG, 512 - 1024 px) so that the files are small (< 0.3 MB together without three.js); the geometry is kept. The models' licence asks for the author's name: tt3d/CREDITS.txt, the game's credits.
"""
import argparse, collections, io, json, os, struct, sys
import numpy as np
from PIL import Image

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}

def parse(fn):
    b = open(fn, "rb").read(); off = 12; js = bn = None
    while off < len(b):
        cl, ct = struct.unpack("<II", b[off:off + 8]); d = b[off + 8:off + 8 + cl]
        if ct == 0x4E4F534A: js = json.loads(d)
        elif ct == 0x004E4942: bn = d
        off += 8 + cl
    return js, bn

def acc(js, bn, i):
    a = js["accessors"][i]; v = js["bufferViews"][a["bufferView"]]; T = CT[a["componentType"]]; n = NC[a["type"]]
    es = np.dtype(T).itemsize * n; stride = v.get("byteStride") or es; base = v.get("byteOffset", 0) + a.get("byteOffset", 0)
    if stride == es: return np.frombuffer(bn, dtype=T, count=a["count"] * n, offset=base).reshape(a["count"], n).copy()
    out = np.empty((a["count"], n), T)
    for k in range(a["count"]): out[k] = np.frombuffer(bn, dtype=T, count=n, offset=base + k * stride)
    return out

def node_world(js):
    nodes = js["nodes"]; par = {}
    for i, n in enumerate(nodes):
        for c in n.get("children", []): par[c] = i
    def local(n):
        if "matrix" in n: return np.array(n["matrix"], float).reshape(4, 4).T
        M = np.eye(4)
        if "scale" in n: M = np.diag(list(n["scale"]) + [1]) @ M
        if "rotation" in n:
            x, y, z, w = n["rotation"]; R4 = np.eye(4); R4[:3, :3] = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]; M = R4 @ M
        if "translation" in n: T = np.eye(4); T[:3, 3] = n["translation"]; M = T @ M
        return M
    W = {}
    def world(i):
        if i not in W: W[i] = (world(par[i]) if i in par else np.eye(4)) @ local(nodes[i])
        return W[i]
    return [world(i) for i in range(len(nodes))]

def mesh_prims(js, bn):   # every primitive in WORLD space (the node transforms applied): positions, normals, uvs, indices, material
    W = node_world(js); out = []
    for ni, n in enumerate(js["nodes"]):
        if "mesh" not in n: continue
        M = W[ni]; R = np.linalg.inv(M[:3, :3]).T
        for pr in js["meshes"][n["mesh"]]["primitives"]:
            at = pr["attributes"]; P = acc(js, bn, at["POSITION"]).astype(np.float64); P = (np.c_[P, np.ones(len(P))] @ M.T)[:, :3]
            N = acc(js, bn, at["NORMAL"]).astype(np.float64) @ R.T; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
            UV = acc(js, bn, at["TEXCOORD_0"]).astype(np.float64)
            I = acc(js, bn, pr["indices"]).reshape(-1).astype(np.int64)
            out.append(dict(name=n.get("name"), P=P, N=N, UV=UV, I=I, mat=pr.get("material")))
    return out

def image(js, bn, i):
    v = js["bufferViews"][js["images"][i]["bufferView"]]; return Image.open(io.BytesIO(bn[v.get("byteOffset", 0): v.get("byteOffset", 0) + v["byteLength"]]))

def enc(im, size, kind):   # kind: "jpg" (colour / data) or "png" (needs alpha)
    im = im.copy()
    if im.size[0] > size: im = im.resize((size, size), Image.LANCZOS)
    b = io.BytesIO()
    if kind == "png": im.convert("RGBA").save(b, "PNG", optimize=True); return b.getvalue(), "image/png"
    im.convert("RGB").save(b, "JPEG", quality=86, optimize=True, progressive=True); return b.getvalue(), "image/jpeg"

def write_glb(path, prims, mats, imgs):
    """prims: [{name, P, N, UV, I, mat}], mats: [{name, base, mr, normal, metal, rough, blend, double, color}] (image indices), imgs: [(bytes, mime)]"""
    buf = bytearray(); views = []; accs = []
    def view(data, target=None):
        while len(buf) % 4: buf.append(0)
        views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(data), **({"target": target} if target else {})}); buf.extend(data); return len(views) - 1
    def accessor(arr, ct, typ, target, mm=False):
        a = {"bufferView": view(arr.tobytes(), target), "componentType": ct, "count": int(len(arr)), "type": typ}
        if mm: a["min"] = arr.min(axis=0).astype(float).tolist(); a["max"] = arr.max(axis=0).astype(float).tolist()
        accs.append(a); return len(accs) - 1
    meshes = []; nodes = []
    for p in prims:
        P = p["P"].astype(np.float32); N = p["N"].astype(np.float32); UV = p["UV"].astype(np.float32); I = p["I"].astype(np.uint16 if len(P) < 65535 else np.uint32)
        at = {"POSITION": accessor(P, 5126, "VEC3", 34962, True), "NORMAL": accessor(N, 5126, "VEC3", 34962), "TEXCOORD_0": accessor(UV, 5126, "VEC2", 34962)}
        meshes.append({"name": p["name"], "primitives": [{"attributes": at, "indices": accessor(I.reshape(-1, 1), 5123 if I.dtype == np.uint16 else 5125, "SCALAR", 34963), "material": p["mat"]}]}); nodes.append({"name": p["name"], "mesh": len(meshes) - 1})
    images = [{"bufferView": view(b), "mimeType": m} for b, m in imgs]; textures = [{"sampler": 0, "source": i} for i in range(len(imgs))]; materials = []
    for m in mats:
        pbr = {"metallicFactor": m.get("metal", 0.0), "roughnessFactor": m.get("rough", 0.8)}
        if m.get("base") is not None: pbr["baseColorTexture"] = {"index": m["base"]}
        if m.get("mr") is not None: pbr["metallicRoughnessTexture"] = {"index": m["mr"]}
        if m.get("color"): pbr["baseColorFactor"] = m["color"]
        mm = {"name": m["name"], "pbrMetallicRoughness": pbr, "doubleSided": bool(m.get("double", True))}
        if m.get("normal") is not None: mm["normalTexture"] = {"index": m["normal"]}
        if m.get("blend"): mm["alphaMode"] = "BLEND"
        materials.append(mm)
    js = {"asset": {"version": "2.0", "generator": "tools/build_tt3d.py"}, "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes, "meshes": meshes, "materials": materials, "textures": textures, "images": images,
          "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}], "accessors": accs, "bufferViews": views, "buffers": [{"byteLength": len(buf)}]}
    j = json.dumps(js, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4)
    while len(buf) % 4: buf.append(0)
    out = struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(j) + 8 + len(buf)) + struct.pack("<II", len(j), 0x4E4F534A) + j + struct.pack("<II", len(buf), 0x004E4942) + bytes(buf)
    open(path, "wb").write(out); return len(out)

def components(I, keep):   # connected groups (by shared vertices) of the triangles `keep` (indices of triangles)
    parent = {}
    def find(a):
        while parent.setdefault(a, a) != a: parent[a] = parent[parent[a]]; a = parent[a]
        return a
    vt = collections.defaultdict(list)
    for t in keep:
        for v in I[t]: vt[int(v)].append(int(t))
    for ts in vt.values():
        for t in ts[1:]: parent[find(t)] = find(ts[0])
    comps = collections.defaultdict(list)
    for t in keep: comps[find(int(t))].append(int(t))
    return list(comps.values())

def build_table(src, out):
    js, bn = parse(src); prims = mesh_prims(js, bn); top = prims[0]; net = prims[1]
    P = top["P"]; I = top["I"].reshape(-1, 3); tri = P[I]
    surf = 0.7599                                                                       # the playing surface (the only large upward-facing triangles)
    above = np.where(tri[:, :, 1].min(axis=1) > surf + 0.00015)[0]; kill = set()
    for c in components(I, above):
        t = tri[c]
        if t[:, :, 1].max() < 0.81 and t[:, :, 2].min() > -0.78 and t[:, :, 2].max() < 0.78: kill.update(c)   # a racquet / the ball lying on the table (not the net's tape or the posts, which are outside the table's width)
    cen = tri.mean(axis=1); area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1) / 2   # + the thin lower parts of them that touch the surface (a vertex at or under it)
    inreg = ((cen[:, 0] > 0.5) & (cen[:, 0] < 0.9) & (cen[:, 2] > -0.4) & (cen[:, 2] < 0.05)) | ((cen[:, 0] < -0.6) & (cen[:, 0] > -1.1) & (cen[:, 2] > 0.3) & (cen[:, 2] < 0.6)) | ((np.abs(cen[:, 0]) < 0.08) & (cen[:, 2] > 0.12) & (cen[:, 2] < 0.28))
    kill.update(np.where(inreg & (cen[:, 1] > surf - 0.0006) & (area < 0.05))[0].tolist())
    keepT = np.array([t for t in range(len(I)) if t not in kill]); I2 = I[keepT]
    used = np.unique(I2); remap = -np.ones(len(P), int); remap[used] = np.arange(len(used))
    # the table: surface -> y = 0, middle -> x = z = 0 (the model is 1.5 cm off in z), the exact size of the game's table
    cz = (-0.750 + 0.792) / 2; sx, sz = 2.74 / (1.358 + 1.357), 1.525 / (0.792 + 0.750)
    def fix(Q, netpart=False):
        Q = Q.copy(); Q[:, 1] -= surf; Q[:, 2] -= cz; Q[:, 0] *= sx; Q[:, 2] *= sz
        if netpart:
            up = Q[:, 1] > 0.0005; Q[up, 1] *= 0.1525 / 0.1425                         # the net 15.25 cm (the model: 14.3)
        return Q
    nt = np.abs(P[used, 0]) < 0.03                                                      # the net's own parts (posts, tape) are at x = 0
    Pt = fix(P[used]); up = nt & (P[used, 1] > surf + 0.0005); Pt[up, 1] *= 0.1525 / 0.1425
    Pn = fix(net["P"], True)
    mats = [dict(name="table", base=0, mr=1, normal=2, metal=0.0, rough=0.75), dict(name="net", base=3, metal=0.0, rough=0.9, blend=True)]
    imgs = [enc(image(js, bn, 0), 1024, "jpg"), enc(image(js, bn, 1), 512, "jpg"), enc(image(js, bn, 2), 512, "jpg"), enc(image(js, bn, 3), 512, "png")]
    prims_out = [dict(name="table", P=Pt, N=top["N"][used], UV=top["UV"][used], I=remap[I2.reshape(-1)], mat=0), dict(name="net", P=Pn, N=net["N"], UV=net["UV"], I=net["I"], mat=1)]
    n = write_glb(os.path.join(out, "table.glb"), prims_out, mats, imgs)
    print("table.glb %d bytes: %d triangles kept, %d removed (racquets + ball), size %.3f x %.3f m, net %.3f m" % (n, len(keepT), len(kill), Pt[:, 0].max() - Pt[:, 0].min(), Pt[:, 2].max() - Pt[:, 2].min(), Pt[:, 1].max()))

def build_paddle(src, out):
    js, bn = parse(src); pr = mesh_prims(js, bn)[0]; P = pr["P"]; cx = (P[:, 0].min() + 0.0495) / 2   # the blade is x = -0.1056 .. +0.05 (the neck): its middle
    R = np.array([[0, 0, -1], [-1, 0, 0], [0, 1, 0]], float)                           # old (x handle, y red face, z across) -> new (x across, y up the blade, z red face)
    Q = (P - np.array([cx, 0, 0])) @ R.T; Nn = pr["N"] @ R.T
    mats = [dict(name="bat", base=0, mr=1, normal=2, metal=0.0, rough=0.7)]
    base = image(js, bn, 0).convert("RGB"); hsv = np.array(base.convert("HSV")).astype(np.float32)   # the scan's red rubber is a dull brick: make it a clean racket red (only the red hues; the wood, the black rubber and the blue stripes stay)
    red = ((hsv[:, :, 0] < 14) | (hsv[:, :, 0] > 240)) & (hsv[:, :, 1] > 90)
    hsv[:, :, 1] = np.where(red, np.minimum(255, hsv[:, :, 1] * 1.28), hsv[:, :, 1]); hsv[:, :, 2] = np.where(red, np.minimum(255, hsv[:, :, 2] * 1.3), hsv[:, :, 2])
    base = Image.fromarray(hsv.astype(np.uint8), "HSV").convert("RGB")
    imgs = [enc(base, 512, "jpg"), enc(image(js, bn, 1), 512, "jpg"), enc(image(js, bn, 2), 512, "jpg")]
    n = write_glb(os.path.join(out, "paddle.glb"), [dict(name="bat", P=Q, N=Nn, UV=pr["UV"], I=pr["I"], mat=0)], mats, imgs)
    print("paddle.glb %d bytes: blade middle at the origin, x %.3f..%.3f (across), y %.3f..%.3f (handle down), z %.3f..%.3f (red face +z)" % (n, Q[:, 0].min(), Q[:, 0].max(), Q[:, 1].min(), Q[:, 1].max(), Q[:, 2].min(), Q[:, 2].max()))

def build_ball(src, out):
    js, bn = parse(src); prims = [p for p in mesh_prims(js, bn) if p["name"] == "SM_PingPongBall_M_PingPongBall_0"]; pr = prims[0]; P = pr["P"]
    mats = [dict(name="ball", base=0, mr=1, normal=2, metal=0.0, rough=0.45)]
    imgs = [enc(image(js, bn, 3), 512, "jpg"), enc(image(js, bn, 4), 256, "jpg"), enc(image(js, bn, 5), 512, "jpg")]
    n = write_glb(os.path.join(out, "ball.glb"), [dict(name="ball", P=P, N=pr["N"], UV=pr["UV"], I=pr["I"], mat=0)], mats, imgs)
    print("ball.glb %d bytes: radius %.4f m" % (n, np.abs(P).max()))

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--table", default=None); ap.add_argument("--paddle", required=True); ap.add_argument("--ball", required=True); ap.add_argument("--out", default="tt3d"); a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    if a.table: build_table(a.table, a.out)
    build_paddle(a.paddle, a.out); build_ball(a.ball, a.out)
