#!/bin/sh
# Gera assets/modelos/cenario.glb e os atlas cen_A_* (itens) e cen_B_* (moto, empilhadeira). ~15 min em 2 núcleos.
# Precisa de python3.11 com bpy, python3 com opencv/numpy e gltf-transform. Uso: cenario.sh [tamanho do atlas]
set -e
cd "$(dirname "$0")/../.."
P=${TMPDIR:-/tmp}/cenario; mkdir -p "$P"; G=${GLTF:-gltf-transform}
python3.11 tools/blender/cenario.py tudo "$P/bruto.glb" "$P" "${1:-2048}"
python3 tools/blender/pos_cenario.py "$P" assets/modelos
"$G" weld "$P/bruto.glb" "$P/w.glb"
"$G" quantize "$P/w.glb" assets/modelos/cenario.glb --quantize-position 14 --quantize-normal 10 --quantize-texcoord 14
ls -la assets/modelos
