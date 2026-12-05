# Arena Split

Jogo de tiro 3D em primeira pessoa que roda no navegador. Ao abrir, o menu oferece duas formas de jogar:

- **Jogar na TV** — **tela dividida** (P1 em cima, P2 embaixo) no navegador da TV ou de um PC ligado na TV. Cada jogador usa o **celular como controle**, entrando pelo QR code que aparece na tela.
- **Jogar online** — cada jogador joga no **próprio celular ou computador**, de onde estiver. Um cria a sala e manda o link (ou o código de 5 letras); o outro entra pela tela "Entrar numa sala".

Ao vivo: https://arena-split.pages.dev (para abrir direto no modo TV: `?tv`; para entrar numa sala online: `?sala=CÓDIGO`)

## Modos
- **1 contra 1** — mata-mata: primeiro a 10 abates ou mais abates em 6 minutos.
- **Nós × Zumbis** — cooperativo em ondas; dá para jogar sozinho e o 2º jogador entra no meio (pelo QR na TV, ou pelo link no online).

## Controles no modo online
- **Computador:** clique na tela para travar o mouse. WASD anda, Shift corre, mouse mira, clique atira, botão direito mira com zoom (E liga/desliga), Espaço pula/tirolesa, C agacha (correndo = desliza), R recarrega, Q ou rodinha troca arma, G granada, Esc solta o mouse.
- **Celular (deitado):** joystick no polegar esquerdo (empurre até o topo para correr), arraste do lado direito para mirar e botões na tela. Usa o mesmo layout e a mesma sensibilidade do controle da TV; dá para mudar em ⚙ Ajustes → Posição dos botões.
- No iPhone, para tela cheia: Compartilhar → Adicionar à Tela de Início e abrir pelo ícone.

## Gráficos
- Qualidade automática pelo aparelho: **baixa** na TV, **média** no celular e **alta** no PC (dá para trocar no lobby da TV ou em ⚙ Ajustes no online).
- Céu com luz do sol de verdade (modelo de Preetham), neblina que emenda com o horizonte, árvores e morros em volta do mapa.
- Texturas com relevo geradas no próprio navegador (concreto, reboco, madeira, chapa de contêiner, sacos de areia, terra, asfalto, farda camuflada). Nada é baixado.
- Média e alta: materiais com brilho e reflexo do céu (PBR). Alta: sombras do sol em tempo real.
- Efeitos: clarão em estrela, luz do tiro, cápsulas, buracos de bala, poeira e sangue no impacto, explosão com fogo, fumaça e mancha queimada.
- Som: tiros em camadas com eco, som abafado de longe, lado certo no fone (online) e passos que mudam com o chão.

## Mapas
Escolha no lobby da TV (botões ou ▲ ▼ no controle remoto) ou na sala online (quem criou a sala decide; o convidado pode pedir outro).
- **Campo de Treino**: pátio com sacos de areia, pátio de contêineres, colina com torre e tirolesa, pista de obstáculos e vila.
- **Porto** (fim de tarde): cais com dois pórticos e navio atracado, pilhas de contêineres com escadas, pontes e tirolesas, armazém com estantes, cobertura de carga, tanques e vagões.
- **Galpão** (noite): armazém com estantes cheias de caixas que caem, mezanino com escada, escritório, pátio com caminhões, tanques cercados e postes acesos.
- **Selva**: base avançada com sacos de areia, casamata e torre, igarapé raso com duas pontes, palafitas, heliponto e mata fechada (as folhas não seguram tiro, os troncos sim).

## Armas e personagens
- Recuo com padrão por arma: o fuzil sobe e depois desvia para os lados; agachado e mirando o recuo cai.
- Dano por parte do corpo (cabeça ×2, pernas ×0,72) e dano que cai com a distância (fuzil, SMG e pistola).
- Quem leva tiro sente um tranco na mira.
- Arma na mão com mais vida: balança quando a mira vira, respira parada, afunda ao cair no chão; pente sai e volta na recarga; ferrolho, corrediça da pistola e bomba da escopeta correm depois do tiro.
- Soldado novo: membros arredondados com joelho e cotovelo, capacete, colete com porta-carregadores e mochila; segura a arma com as duas mãos, mira para cima e para baixo, agacha dobrando as pernas, abaixa a arma correndo e inclina a arma na recarga. O corpo caído usa as mesmas peças.
- Zumbis com os braços esticados para a frente (estavam para trás).

## Extras
- Tiro atravessa parede fina (madeira, chapa de contêiner e de galpão, lataria, vidro) e perde dano; concreto e tronco seguram. Sniper atravessa duas e perde menos; escopeta não atravessa.
- Modo realista (botão no lobby e na sala): dano 1,6×, sem mira na tela, sem minimapa e sem números de dano, renasce em 5 s.

## Física
- Motor de física cannon-es: objetos soltos pelo mapa (cones, baldes, caixas de papelão, galões, tambores, paletes, pneus, sacos de areia) que caem, rolam e se empilham.
- Barris e caixotes também são soltos: dá para empurrar (devagar, porque são pesados), derrubar com tiro e jogar longe com explosão.
- Tiro empurra o objeto no ponto atingido; explosão joga tudo para longe, conforme a distância e o peso.
- Granada quica, rola e bate em objetos e corpos.
- Destroços de madeira e metal batem nas paredes e ficam no chão por alguns segundos.
- Quem morre cai de verdade (ragdoll): soldados e zumbis, com a arma caindo da mão. A câmera de quem morreu mostra o próprio corpo de cima.
- No online, quem criou a sala simula os objetos e manda as posições; corpos e destroços são simulados em cada aparelho.

## Arquivos
| Arquivo | O que é |
|---|---|
| `index.html` | Tela do jogo: menu, salas, lobby da TV, HUD e estilos |
| `host.js` | Motor do jogo: mapa, física, armas, zumbis e rede (TV e online) |
| `gfx.js` | Qualidade por aparelho, texturas com relevo, céu e imagens dos efeitos |
| `touch.js` | Controles de toque na própria tela do jogo (online no celular) |
| `c.html` | Controle do celular no modo TV: joystick, botões, editor de HUD, ajustes, conexão |
| `manifest.webmanifest`, `game.webmanifest`, `icon-*.png` | Para instalar o controle ou o jogo na tela inicial (tela cheia) |
| `lib/` | Three.js r147 (+ Sky.js), cannon-es 0.20 (física), PeerJS 1.5.4 e qrcode-generator (cópias locais) |

## Como rodar
Site estático, sem build. Publique a pasta em qualquer hospedagem **HTTPS** (Cloudflare Pages, GitHub Pages, Netlify).
Para testar localmente: `python3 -m http.server` e abra `http://localhost:8000` (os celulares só entram por um endereço publicado).

Teste sem celular no modo TV: no lobby, **Shift+T** — WASD anda, setas miram, J atira, Espaço pula, C agacha, E mira, G granada, Q troca, Shift corre.

## Conexão
Tudo por WebRTC (PeerJS), aparelho com aparelho, sem servidor de jogo. O pareamento usa o servidor público do PeerJS; há STUN do Cloudflare/Google e TURN públicos como reserva. Reconexão automática e indicador de ping.

- **TV:** celular ↔ TV.
- **Online:** quem cria a sala roda a partida (vida, dano, zumbis, itens, placar) e manda o estado do mundo ~30 vezes por segundo. O convidado mexe o próprio boneco, mira e atira no aparelho dele, sem esperar a rede; quem criou a sala confere cada tiro e aplica o dano. Por enquanto a sala online é para 2 jogadores.
