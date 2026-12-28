# Arena Split

Jogo de tiro 3D em primeira pessoa no navegador, online, para até 6 jogadores por sala, cada um no próprio computador ou celular. O antigo modo TV (tela dividida com celulares como controle) foi retirado na v18; o último commit com ele é `684bca1`.

Ao vivo: https://arena-split.pages.dev

## Fronteira Norte (demonstração, pasta `fronteira/`)
- A raiz continua sendo a versão clássica. O botão **Trocar versão** do menu leva de uma para a outra; a conta e o progresso são os mesmos, modo e mapa escolhidos são guardados à parte (`fn-set`, `fn-mode`).
- `fronteira/` tem código próprio e usa `../assets`, `../lib` e `../config.js`. Mudança na raiz não entra na demo sozinha, e vice-versa. Não apagar de `assets/` algo que só a demo usa (`emblemas/`, `chars/tex/ID.<farda>_a*.webp`).
- Salas separadas: o código da demo sempre começa com 1. Digitar ou abrir o link de uma sala da outra versão leva para a versão certa.
- Vestiário: `P.fn = { cab, f }` (cabeça e farda), em `data.js` (`AS.CAB`, `AS.FARDAS`, `AS.vestUI`); `gfx-chapeu.js` faz gorro, capacete e boné; `tools/personagens/fardas.py` gera os tecidos.

## v19: menus novos e partida independente da tela
- `index.html` + `hub.js` + `cena.js`: hub com cenário 3D ao vivo (operador e arma da conta), arsenal com a arma girando. `ui.css` é a base visual do hub e da sala.
- Sala (`online.html`, `FILA` em `game.js`): os jogadores aparecem lado a lado no mapa escolhido. Fotos dos mapas em `assets/mapas/`.
- Rede: um relógio à parte (`batida`, `anfitriao` em `game.js`) mantém 30 envios por segundo mesmo com a tela do criador lenta ou a aba escondida; só viaja o que mudou (`enxuga`/`snapJunta`). Anfitrião e convidados precisam estar na mesma versão.
- `gfx-modelos.js`: modelos das armas, usados pelo jogo e pelo menu.

## Contas (v10)
- Login com e-mail e senha (Supabase). Sem conta, joga como convidado e o progresso fica no aparelho; com conta, dinheiro, compras, kits, patente, missões e estatísticas ficam salvos na nuvem e aparecem em qualquer aparelho. Ranking dos jogadores por XP.
- Para ativar: criar um projeto no Supabase, rodar `supabase/001_perfis.sql` no SQL Editor e preencher `AS_SUPA` em `config.js` com a URL do projeto e a chave pública "anon".

## Revisão v9
- Replay do abate removido.
- Bots com mapa de caminhos: contornam paredes, usam rampas, escadarias e escadas, sobem muretas e descem de lajes; nos modos com objetivo eles chegam aos pontos, bandeiras, caminhão e refém.
- Favela: fechada a fresta entre o 1º e o 2º nível do morro, onde dava para ficar preso.
- Celular: telas do controle da TV e do jogo online rolam desde o topo; a fileira de escolha de modo do dono da sala não fica mais espremida.

## Novidades v8
- **Rede mais rápida para quem entra na sala**: o celular do convidado prevê o próprio movimento e corrige só o erro real (antes ele era puxado para trás o tempo todo); os outros jogadores são desenhados à frente pela velocidade; 20 atualizações por segundo; o anfitrião confere o tiro do convidado onde ele viu o alvo; ping e tipo de conexão (direto ou via servidor) no canto da tela; `?lag=200` na URL simula atraso para testes.
- **TURN da Cloudflare** (opcional, recomendado): `functions/api/turn.js` gera credenciais de retransmissão perto dos jogadores. No Cloudflare: Realtime → TURN Server → criar chave; no projeto Pages, Settings → Variables and Secrets: `TURN_KEY_ID` e `TURN_KEY_API_TOKEN`.
- **Modos novos**: Rei do morro, Busca e destruição, Resgate de refém, Comboio, Infecção e Battle royale (salto de paraquedas, só faca, gás fechando).
- **Dia e noite**: noite a cada 5 minutos, com lanterna e feixe de luz dos outros (desligável em Configurações).
- **Cão de guerra**: 4 abates seguidos soltam um cão que caça o inimigo mais próximo por 40 s.
- **Missões diárias e patentes**: 3 missões por dia com prêmio em dinheiro; XP por partida sobe de Recruta a General; cores Neon e Ouro exigem patente.

- Sequências: 3 radar · 4 cão · 5 drone · 7 ataque aéreo · 9 RPG.

## Novidades v7
- **Loja em todo lugar**: botão 🛒 LOJA com o saldo no menu, na sala, na pausa e no fim da partida (online), e no lobby, fim e tela de renascer (controle da TV).
- **Captura de bandeira**: pegue a bandeira inimiga e leve até a sua base (a sua precisa estar em casa). Quem carrega anda 10% mais devagar. Bandeira caída volta sozinha em 25 s ou quando um aliado encosta. 3 capturas vencem.
- **Conquista**: pontos A, B e C. Fique dentro do círculo para tomar; cada ponto seu soma 1 ponto a cada 1,5 s. 150 vence. Captura e conquista pagam R$ 150.
- **Drone**: 5 abates sem morrer liberam o drone. Aperte MONTAR (V) para lançar: você pilota (anda para onde olha, pular sobe, agachar desce) e atira. Depois de 1 abate ele volta; também volta em 30 s, se for derrubado (40 de vida) ou se apertar MONTAR de novo. Seu corpo fica parado e pode ser morto.
- Sequências agora: 3 radar · 5 drone · 7 ataque aéreo · 9 caixa com RPG.

## Novidades v6
- **TV + online juntos**: o lobby da TV mostra o código da sala e um QR "Jogar de longe". Quem está em outro lugar abre `online.html`, toca em ENTRAR e digita o código: joga na tela do próprio celular, na mesma partida de quem está na TV.
- **Favela maior**: topo do morro com prédios de 3 andares (rampa por dentro), baixada com prédio em obra, casas quebradas com laje caída e entulho, bandeirinhas do Brasil.
- **Moradores e bonde** (só na Favela): moradores andam e fogem do tiroteio (matar um custa R$ 50). O bonde, uma facção fictícia de colete e bandana laranja, patrulha e atira em quem aparece (abater vale R$ 70). Oponente continua valendo R$ 100.
- **Mapa Trincheira**: front de inverno com linhas de trincheira em zigue-zague, degraus de tiro, abrigos cobertos, bunker, terra de ninguém com tanque queimado, ouriços, arame farpado, árvores mortas e neve caindo ao norte.

## Novidades v5
- **Mapa Favela**: combate em localidade, vielas, becos, lajes em 3 níveis, escadarias, casas com porta e janela, prédio de 3 andares com laje de sniper, birosca, campinho e rua com motos.
- **Dinheiro e loja**: cada partida paga R$ 50 + R$ 100 por abate + R$ 30 por tiro na cabeça + R$ 400 pela vitória + bônus de sequência (no coop: por abate e por onda). Com o dinheiro se compra capacete, colete, mochila, bolsa médica, botas, armas e camuflagens (loja no celular e no Meu Soldado).
- **Armas novas**: AK, M16 rajada (3 tiros), lança-granadas, pistola automática e RPG (só na caixa de suprimentos). Balas atravessam paredes finas.
- **Sequências**: 3 abates = radar, 5 = ataque aéreo, 7 = caixa com RPG. Caixa de suprimentos cai no mapa de tempos em tempos.
- **Motos**: suba com V (ou MONTAR); atropelar causa dano.
- **Gráficos**: céu com nuvens, sombras reais, vinheta e cor. Botão 🎨 GRÁFICOS (auto, baixo, médio, alto, ultra). Na TV o automático usa “baixo” para não travar.

## Modos
- **1 contra 1** — mata-mata: primeiro a 10 abates ou mais abates em 6 minutos.
- **Nós × Zumbis** — cooperativo em ondas; dá para jogar sozinho e o 2º jogador entra no meio pelo QR.

## Online (até 6 jogadores, cada um no seu aparelho)
`online.html`: um jogador cria a sala e vira o anfitrião (o jogo roda no aparelho dele); os outros entram pelo código ou pelo link.
PC joga com teclado e mouse; celular joga com o toque na tela. Modos: Todos contra todos, Equipes, Nós × Zumbis e Sozinho contra bots.
Personagens 3D em `assets/chars/` (feitos no Blender, scripts em `tools/blender/`).

## Arquivos
| Arquivo | O que é |
|---|---|
| `index.html` | Login e hub |
| `game.js` | Motor do jogo: mapa, física, armas, bots, zumbis, rede |
| `online.html` | Online: cada jogador no seu aparelho |
| `data.js`, `chars.js` | Catálogo de armas/peças/kits e personagens 3D |
| `manifest.webmanifest`, `icon-*.png` | Para instalar o controle na tela inicial (tela cheia) |
| `lib/` | Three.js r147, PeerJS 1.5.4 e qrcode-generator (cópias locais) |

## Como rodar
Site estático, sem build. Publique a pasta em qualquer hospedagem **HTTPS** (Cloudflare Pages, GitHub Pages, Netlify).
Para testar localmente: `python3 -m http.server` e abra `http://localhost:8000` (os celulares só entram por um endereço publicado).

Teste sem celular: no lobby, **Shift+T** — WASD anda, setas miram, J atira, Espaço pula, C agacha, E mira, G granada, Q troca, Shift corre.

## Conexão
Celular ↔ TV por WebRTC (PeerJS). O pareamento usa o servidor público do PeerJS; há STUN do Cloudflare/Google e TURN públicos como reserva. Reconexão automática e indicador de ping nos dois lados.


## Hub, amigos e convites (v11)
- `index.html` agora é a página inicial: login (ou convidado) e hub com JOGAR, SOLDADO, LOJA, RANKING e o painel de AMIGOS.
- O modo TV mudou para `tv.html`.
- Amigos por @usuário ou link `?amigo=usuario`; convites para a sala aparecem no hub e em qualquer tela do jogo.
- Atalhos do hub para `online.html`: `?criar=1`, `?criar=1&solo=1`, `?sala=XXXXX&entrar=1`, `?soldado=1`, `?criar=1&convidar=<id>`.
- Banco: `supabase/002_arena_amigos.sql` e `supabase/003_arena_exclusivos.sql`.

## Personagens exclusivos
- `arena_exclusivos (email, personagem)` define quem pode escolher cada personagem exclusivo (`exclusivo: true` em `AS.CHARS`).
- Ten Albuquerque (`assets/chars/albuquerque.glb`): cabeça escaneada + corpo no estilo do jogo, gerado por
  `tools/blender/albuquerque.py` (roda sem interface: `python3.11 albuquerque.py <scan.obj> <saída>` com `pip install bpy`).


## v13 — reformulação
- **Visual estilizado**: texturas chapadas e saturadas (`vivid`, `noise`), luz "assada" por vértice no mapa mesclado
  (`mergeStatic`), céu e luz mais limpos, contorno vermelho nos inimigos (`setOutline` em chars.js; médio/alto/ultra, fora da TV).
- **Operadores** (`AS.OPS` em data.js, bloco OPERADORES em game.js): cada personagem tem papel, 2 habilidades com recarga
  (Q e E) e uma suprema com carga (X). Paredes, zonas, anéis e estados vão no snapshot (`op`, bits do agente, `me.ab`).
  Bots usam (`opsBot`). No celular: botões ①, ② e ★ (online e controle da TV).
- **Arsenal**: 23 armas (`AS.WEAP`), peças novas (munição, coronha, acessório, lunetas, canos, pentes, bipé — `AS.WPARTS`),
  maestria por arma (`AS.mastery`) que libera cores só daquela arma.
- **Mundo interativo**: portas que abrem (V / MONTAR), vidros e tábuas quebráveis (`brk`, uma malha instanciada por tipo),
  teleportes (`teleport`), postos de munição (`station`). Bots abrem portas e quebram o que estiver no caminho.
- **Mapa novo**: CIDADELA (`buildCidadela`, 120 × 120 m): 3 corredores, pontos A e B, praça, passarelas.
- **Modo novo**: CORRIDA ARMADA (`gg`): cada abate troca de arma; vence quem matar com o facão.
- **Progressão**: passe de temporada mensal com 30 níveis (`AS.pass*`), desafios da semana (`AS.weekly`), bônus de
  entrada diária (`AS.daily`), destaque da partida e medalhas no fim, abates múltiplos.
- Teclas: Q/E habilidades, X suprema, Z alterna mira, 3 ou roda do mouse troca de arma.
- Testes novos em `/home/claude/test`: `tops.py` (habilidades), `tbrk.py` (portas/vidros), `tarsenal.py`, `tgg.py`,
  `tdraw.py` (chamadas de desenho antes × depois).

## Modelos (armas, mãos, veículos e objetos)

As armas, as mãos em 1ª pessoa, os acessórios e os objetos de cenário (carros, caminhão, contêiner, barril, caixote,
saco de areia, pneu, cavalo...) são modelados por código no Blender e ficam num arquivo só: `assets/modelos/modelos.glb`.

- `tools/blender/modelos.py` descreve cada peça (perfis arredondados, chanfros, sombra assada por vértice);
  `tools/blender/modelos_lib.py` é a biblioteca de modelagem.
- `sh tools/blender/modelos.sh` gera o arquivo (precisa de `python3.11` com `bpy` e do `gltf-transform`).
- Cada peça sai em duas versões: detalhada (`g_`, `a_`, `h_`, `p_`) e leve (prefixo `L`), usada no celular, na TV e em 3ª pessoa.
- No jogo (`game.js`, bloco "modelos feitos no Blender"): `gunMdl` monta a arma com acessórios e mãos; `mdl()` coloca um
  objeto no mapa. A colisão continua sendo as mesmas caixas de antes e os tiros testam caixas simples (`rayBox`), não a malha.
- Se o arquivo não carregar, o jogo cai de volta nas formas antigas de caixa.
- `tools/ver-modelos.html?so=g_` (ou `p_`, `a_`, `h_`) mostra as peças fora do jogo.

### Armas em 1ª pessoa (v16)
`gfx-armas.js` tem o material único das armas, luvas e miras (`GFX.arma`) e o vidro com ponto colimado (`GFX.vidroMira`). A classe
de cada peça (aço, polímero, madeira, luva...) e o desgaste da aresta vão no alfa da cor do vértice, gravados por
`tools/blender/modelos_lib.py`; a tabela de rugosidade e metal fica em `gfx-armas.js`, na mesma ordem. As miras de ferro são peças
à parte (`i_<arma>`), que somem quando há óptica; a altura da linha de visada é o extra `za` da arma.

## Personagens (v16)
- `tools/personagens/`: gerador em Python, sem Blender (`sdf.py` motor, `corpos.py` formas, `cores.py` cores, `assar.py` atlas e pesos). `gerar.py [id]` refaz os seis comuns, `albuquerque.py` o corpo do personagem exclusivo (a cabeça escaneada vem intacta de `fonte/`), `corpo1p.py` as pernas e braços da 1ª pessoa, `npcs.py` zumbis, moradores, bonde, refém e cão. Esqueleto, encaixes e animações são copiados do `.glb` existente.
- `gfx-corpo.js` (`window.CORPO`): material dos personagens, mãos na arma, na escada e na roldana (cinemática inversa) e corpo em 1ª pessoa. As funções estão descritas no topo do arquivo.
- `tools/personagens/olhar.py`: prévia rápida de um `.glb` sem navegador.
- `tools/testes/chars.html`: vitrine para fotografar personagens e animações fora do jogo.

## Desempenho (v16)
- `gfx-perf.js`: recorte do mapa por quadra (WEBGL_multi_draw), sombra única, lotes instanciados, folhagem recortada e o controlador automático de qualidade. Prova do controlador: `node tools/desempenho/controle.mjs`.
- Modelos: depois de gerar qualquer `.glb`, rode `GT=/pasta/node_modules node tools/desempenho/comprime.mjs assets` (comprime e gera `modelos_leve.glb`). Cada `assets/chars/tex/ID_a.webp` precisa da cópia de 512 px `ID_a_m.webp`.
- Celular e TV baixam só o conjunto leve (`GFX.leve`); no PC as texturas grandes entram na fila depois que a partida já pode ser jogada (`GFX.libera`).
- O relógio do jogo (`passos` em game.js) anda em passos de até 50 ms e acompanha o tempo real em aparelho lento, no anfitrião e no convidado.
