# Arena Split v13 — briefing para quem vai construir

O dono (Deubson, fala português) pediu uma reformulação grande: "quero estilo Valorant, mais possibilidades, bem mais
complexo mas rodando leve e sem bugs, toda a mecânica reavaliada, jogo irreconhecível, mundo totalmente interativo,
mapas maiores, mais armas, mais configurações de armas, habilidades de operador, ideias de outros jogos para ficar
viciante e não enjoar". Ele quer "o melhor possível".

## Regras que não podem ser quebradas
- Trabalhe só em `/home/claude/arena-split`, branch `v13`. **Nunca** faça push para `main` nem troque de branch. Faça
  commits pequenos na `v13` (não faça push; quem coordena faz). Termine cada mensagem de commit com:
  `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>` e
  `Claude-Session: https://claude.ai/code/session_01XTHB8ceSAihPh4BVmjcY6t`
- Sem etapa de build: JS puro, scripts globais, Three.js **r147** em `lib/` (não é módulo ES). Não troque a versão do
  Three nem adicione dependências por CDN.
- Tem que continuar leve: celular comum e TV em tela dividida (até 4 câmeras). Respeite `LOWGFX`, `isTV` e os níveis
  `gfxLevel()` (`baixo|medio|alto|ultra`). Nada de luz dinâmica nova no celular; efeitos pesados só em `alto/ultra`.
  Reaproveite geometria/material (pools), nada de alocar por quadro.
- "Estilo Valorant" = direção de arte (formas limpas, cores chapadas e saturadas, leitura clara de inimigo, habilidades
  com silhueta forte). **Não** copie nomes, agentes, mapas, logotipos, sons ou textos de Valorant nem de outro jogo.
  Tudo original. Nada de partidos/pessoas reais (os inimigos NPC são a gangue fictícia "bonde").
- Interface e textos em português do Brasil.
- Anfitrião é a autoridade: toda regra de jogo roda no `host`/`tv`; o `client` só prevê o próprio movimento e desenha.
  Qualquer estado novo precisa ir no snapshot (`snapFor`/`applySnap`) ou em eventos (`EV`, `PEV`, `runEvent`) e
  funcionar nos três papéis: `tv` (tv.html + celulares em c.html como controle), `host` e `client` (online.html).
- Perfil do jogador é um JSON (`AS.defProfile`/`AS.fixProfile` em data.js) salvo no aparelho e no Supabase
  (coluna `perfil` jsonb, nada a mudar no banco para campos novos do perfil). Perfis antigos têm que continuar
  carregando (`fixProfile` completa o que falta).
- Não mexa em: conta.js (login), supabase/, functions/, o fluxo do hub de amigos — só acrescente abas/itens se a fase
  pedir.

## Mapa do código
- `game.js` (~5 mil linhas, motor inteiro): cena/render, construção de mapas (`box`, `house`, `prop`, `mergeStatic`,
  `MAPS`, `loadMap`), agentes (`newAgent`, `AG`, `H`, `BOTS`), armas (`fire`, `firing`, `damage`, `explode`), IA
  (`updateBot`, navegação A* `nav*`), modos (`objBuild/updObj`, `mx*`: ctf, dom, rei, sd, ref, cmb, inf, br, coop com
  zumbis, solo), rede (`hostNet`, `snapFor`, `applySnap`, `clientData`, `predictMe`, `interpRemote`), HUD (`mkHUD`,
  `drawHUD`), controles (`KMAP`, `TBTN`, `localInput`), menu Soldado/Loja (`ms*`), TV (`tv*`), gráficos (`applyGfx`).
- `data.js`: catálogo `AS.*` — personagens, armas (`AS.WEAP`), peças (`AS.PARTS`, `AS.stats`), loja, patentes, missões,
  recompensas (`AS.applyResult`).
- `c.html`: controle no celular para o modo TV (botões e telas próprias). `online.html`/`tv.html`: páginas do jogo.
- `index.html` + `hub.js`: login e hub. `chars.js`: personagens .glb (animações, LOD).
- Controles: entrada do convidado é um array `[seq,mx,my,flags,yaw,pitch,j,r,s,c,a,g,h,t,m,delay]` com contadores
  (`LOCAL.ctr`) — botão novo = contador novo no fim do array, lido em `onData`/`tvData`.
- `window.__AS` expõe o estado para testes.

## Como testar (obrigatório antes de dizer que terminou)
- Servidores (suba se não responderem): `cd /home/claude/arena-split && nohup python3 -m http.server 8766 &` e
  `cd /home/claude/peersrv && nohup node srv.js &` (PeerJS local na porta 9000; os testes injetam `window.AS_PEER`).
- Scripts em `/home/claude/test` (Playwright + Chrome headless com swiftshader, é lento: ~10 fps):
  - `python3 sweep.py 12 campo:ffa favela:teams trincheira:ctf` — modo TV com bots, por mapa:modo.
  - `python3 csweep.py` — controle do celular (c.html).
  - `python3 t24.py 100` — anfitrião + convidado com 100 ms de atraso (movimento e reconciliação).
  - `python3 thub.py` — login/hub/amigos/convite com Supabase simulado.
  - `python3 tperf.py favela` — FPS e perfil de CPU anfitrião × convidado. `python3 tleak.py favela` — draw calls,
    triângulos, vazamento.
  - `python3 tmaps.py <tag> [mapas]` — capturas de cada mapa em `/home/claude/shots/<tag>_<mapa>.jpg`
    (há `velho_*.jpg` = antes da v13). **Olhe as imagens** (ferramenta Read) para julgar o visual.
- `node --check` em todo .js alterado. Zero erro de página nos testes. Meça draw calls/triângulos antes e depois: não
  pode piorar de forma relevante em `baixo`/`medio`.
- A rede externa é bloqueada (supabase.co, peerjs.com dão 403): ignore esses avisos.

## Entregue no fim
Resumo curto: o que mudou (arquivos/funções), o que testou e os números, o que ficou de fora ou com risco. Seja
honesto sobre o que não foi verificado.
