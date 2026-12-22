# Texturas do Arena Split
`python3 gerar.py` refaz tudo (cerca de 2 min); `python3 gerar.py osb tijolo` refaz só esses. `decalques.py` faz o atlas e a `macro`. Precisa de gcc, numpy, opencv e pillow.
Conferir: `emenda.py` (depois de gerar), `folha.py saida.jpg [tipos]`, `folha.py perto saida.jpg [tipos]` e `ver-texturas.html` (Three.js; `?modo=galpao|esferas`, `&cel=1`).

## Uso
- `TIPO_a` sRGB; `TIPO_n` normal OpenGL (linear, `flipY` padrão, `normalScale` 1); `TIPO_r` linear, R oclusão, G rugosidade, B metal: o mesmo arquivo em `aoMap`, `roughnessMap` e `metalnessMap`, com `roughness: 1` e `metalness: 1`. `aoMap` no r147 pede `uv2`.
- UV em metros: `repeat = 1 / tex.json.tipos[TIPO].metros`. `sentido` diz a direção de veio, onda ou escorrido (o alto da imagem é o alto da parede).
- Cor pedida pelo jogo: NÃO multiplique direto, escurece. Use `cor linear / tex.json.linear` por canal, com teto perto de 1,6. `chapa`, `metal_pintado`, `tecido` e `polimero` são claros e neutros de propósito. A ferrugem das lascas também recebe a cor.
- `TIPO_a_m` (512) já traz um pouco da oclusão, e, nos tipos de relevo forte (chapa, bloco, telha, areia e outros em `CELREL`), uma sombra suave do relevo, para Lambert sem normal. Não use `_a_m` junto com a normal.
- `vidro` não tem alfa: a transparência é do material.
- `decais.json`: retângulos em fração da imagem, origem no canto superior esquerdo, e tamanho em metros.
- `macro.webp`: três variações largas (média 0,5) para multiplicar o albedo em outra escala, por exemplo a cada 17 m, e esconder repetição em chão grande.
