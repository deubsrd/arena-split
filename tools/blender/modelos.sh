#!/bin/sh
# Gera assets/modelos/modelos.glb (armas, mãos, acessórios e objetos de cenário).
# Precisa de: python3.11 com o pacote bpy (pip install bpy) e do gltf-transform (npm i -g @gltf-transform/cli).
set -e
cd "$(dirname "$0")/../.."
python3.11 tools/blender/modelos.py /tmp/modelos_bruto.glb
gltf-transform weld /tmp/modelos_bruto.glb /tmp/modelos_w.glb
gltf-transform quantize /tmp/modelos_w.glb assets/modelos/modelos.glb --quantize-position 14 --quantize-normal 8 --quantize-color 8
ls -la assets/modelos/modelos.glb
