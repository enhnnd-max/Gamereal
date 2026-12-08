#!/usr/bin/env python3
"""Allège le modèle du personnage pour web-new : retire les UV inutilisés, indices en 16 bits,
normales et poids sur un octet par composante. Les positions et le squelette ne changent pas.

Usage : python3 tools/optimize_web_glb.py assets/models/player_rigged.glb web-new/assets/models/player_rigged.glb
"""
import json
import struct
import sys

SIZES = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
FORMATS = {5120: 'b', 5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}


def main(src, dst):
    data = open(src, 'rb').read()
    json_len = struct.unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20:20 + json_len])
    binary = data[20 + json_len + 8:]

    def read(index):
        acc = gltf['accessors'][index]
        view = gltf['bufferViews'][acc['bufferView']]
        fmt = '<%d%s' % (SIZES[acc['type']], FORMATS[acc['componentType']])
        stride = view.get('byteStride', struct.calcsize(fmt))
        start = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
        return [struct.unpack_from(fmt, binary, start + i * stride) for i in range(acc['count'])]

    out = bytearray()
    views, accessors = [], []

    def write(old_index, rows, component, normalized=False, target=None):
        old = gltf['accessors'][old_index]
        fmt = '<%d%s' % (SIZES[old['type']], FORMATS[component])
        size = struct.calcsize(fmt)
        stride = (size + 3) // 4 * 4 if target == 34962 else size  # sommets alignés sur 4 octets
        while len(out) % 4:
            out.append(0)
        view = {'buffer': 0, 'byteOffset': len(out), 'byteLength': stride * len(rows)}
        if target:
            view['target'] = target
        if target == 34962:
            view['byteStride'] = stride
        for row in rows:
            out.extend(struct.pack(fmt, *row).ljust(stride, b'\0'))
        views.append(view)
        acc = {'bufferView': len(views) - 1, 'componentType': component, 'count': len(rows), 'type': old['type']}
        if normalized:
            acc['normalized'] = True
        elif 'min' in old and component == old['componentType']:
            acc['min'], acc['max'] = old['min'], old['max']
        accessors.append(acc)
        return len(accessors) - 1

    def weights_to_bytes(row):
        values = [round(w * 255) for w in row]
        values[values.index(max(values))] += 255 - sum(values)  # la somme doit rester exactement 1
        return values

    for mesh in gltf['meshes']:
        for prim in mesh['primitives']:
            attrs = prim['attributes']
            attrs.pop('TEXCOORD_0', None)  # aucune texture sur ce modèle
            for name, index in list(attrs.items()):
                rows = read(index)
                if name == 'NORMAL':
                    rows = [[max(-127, min(127, round(v * 127))) for v in r] for r in rows]
                    attrs[name] = write(index, rows, 5120, True, 34962)
                elif name == 'WEIGHTS_0':
                    attrs[name] = write(index, [weights_to_bytes(r) for r in rows], 5121, True, 34962)
                else:
                    attrs[name] = write(index, rows, gltf['accessors'][index]['componentType'], False, 34962)
            indices = read(prim['indices'])
            component = 5123 if max(r[0] for r in indices) < 65535 else 5125
            prim['indices'] = write(prim['indices'], indices, component, False, 34963)

    for skin in gltf.get('skins', []):
        index = skin['inverseBindMatrices']
        skin['inverseBindMatrices'] = write(index, read(index), 5126)

    gltf['accessors'], gltf['bufferViews'] = accessors, views
    while len(out) % 4:
        out.append(0)
    gltf['buffers'] = [{'byteLength': len(out)}]
    for key in ('extensionsUsed', 'extensionsRequired'):
        gltf[key] = sorted(set(gltf.get(key, [])) | {'KHR_mesh_quantization'})

    head = json.dumps(gltf, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    with open(dst, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(head) + 8 + len(out)))
        f.write(struct.pack('<I4s', len(head), b'JSON') + head)
        f.write(struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))
    print(f'{len(data)} -> {12 + 16 + len(head) + len(out)} octets')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
