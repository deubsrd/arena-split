# Arena Split

Jogo de tiro 3D em primeira pessoa com **tela dividida para até 6 jogadores**, feito para rodar no navegador da TV ou de um PC ligado na TV. Cada jogador usa o **celular como controle**, entrando pelo QR code que aparece na tela.

Ao vivo: https://arena-split.pages.dev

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
| `index.html` | Tela principal (TV/PC): lobby, QR codes, HUD e estilos |
| `game.js` | Motor do jogo (TV e online): mapa, física, armas, bots, zumbis, rede |
| `online.html` | Online: cada jogador no seu aparelho |
| `data.js`, `chars.js` | Catálogo de armas/peças/kits e personagens 3D |
| `c.html` | Controle do celular: joystick, botões, editor de HUD, ajustes, conexão |
| `manifest.webmanifest`, `icon-*.png` | Para instalar o controle na tela inicial (tela cheia) |
| `lib/` | Three.js r147, PeerJS 1.5.4 e qrcode-generator (cópias locais) |

## Como rodar
Site estático, sem build. Publique a pasta em qualquer hospedagem **HTTPS** (Cloudflare Pages, GitHub Pages, Netlify).
Para testar localmente: `python3 -m http.server` e abra `http://localhost:8000` (os celulares só entram por um endereço publicado).

Teste sem celular: no lobby, **Shift+T** — WASD anda, setas miram, J atira, Espaço pula, C agacha, E mira, G granada, Q troca, Shift corre.

## Conexão
Celular ↔ TV por WebRTC (PeerJS). O pareamento usa o servidor público do PeerJS; há STUN do Cloudflare/Google e TURN públicos como reserva. Reconexão automática e indicador de ping nos dois lados.
