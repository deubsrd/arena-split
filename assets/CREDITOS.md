# Créditos e licenças dos arquivos de assets/

## Texturas (assets/tex/)
Todas geradas por código neste repositório, em `tools/texturas/` (C, numpy e OpenCV). Nenhuma foto, textura, fonte ou arte de terceiros foi usada.
As pichações são traços inventados no próprio código, sem marca, nome ou assinatura real.

| Arquivos | Origem | Licença |
|---|---|---|
| `TIPO_a`, `TIPO_n`, `TIPO_r`, `TIPO_a_m` (24 tipos) | `tools/texturas/gerar.py` | do projeto |
| `modelos/cenario*.glb`, `modelos/cen_A|B|C_*` | `tools/blender/cenario.py` (cenario.sh) | do projeto |
| `modelos/cen_folhas*` | `tools/blender/folhas.py` + `pos_folhas.py` | do projeto |
| `decais_a`, `decais_n`, `decais_a_m`, `macro` | `tools/texturas/decalques.py` | do projeto |

Quem acrescentar material externo: só CC0 conferida, com nome, endereço de origem, autor, licença e data nesta página.

## Código de terceiros
| Trecho | Origem | Licença |
|---|---|---|
| Curva de filme em `gfx-core.js` (`gfxCurve`): polinômio e matriz da AgX, modificados aqui | aproximação mínima da AgX publicada por Benjamin Wrensch, a partir da AgX de Troy Sobotka | MIT |

## Personagens (assets/chars/)
| Arquivos | Origem | Licença |
|---|---|---|
| `rainha`, `nordica`, `morena`, `tanque`, `vareta`, `bigode` (malha, texturas e retratos), `corpo1p`, `npc` | gerados por código em `tools/personagens/` | do projeto |
| `albuquerque.glb` | corpo gerado em `tools/personagens/`; cabeça: escaneamento do próprio dono (`tools/personagens/fonte/`), só com escala | do projeto |

- `lib/meshopt_decoder.js`: meshoptimizer 1.2, de Arseny Kapoulkine, licença MIT (só o descompressor de malhas; nenhum modelo ou arte veio dele).
