// Credenciais temporárias do TURN da Cloudflare (servidores no Brasil, perto dos jogadores).
// Configure no painel do Cloudflare Pages (Settings → Variables and Secrets):
//   TURN_KEY_ID        = ID da chave TURN (Realtime → TURN Server)
//   TURN_KEY_API_TOKEN = token da chave TURN
// Sem essas variáveis, responde lista vazia e o jogo usa os servidores públicos.
export async function onRequest({ env }) {
  const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return json({ iceServers: [] });
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: 86400 })
    });
    const d = await r.json();
    let list = d.iceServers || [];
    if (!Array.isArray(list)) list = [list];
    // portas 53 às vezes são bloqueadas no navegador; o jogo usa as demais
    list = list.map(s => ({ ...s, urls: [].concat(s.urls).filter(u => !/:53(\?|$)/.test(u)) }));
    return json({ iceServers: list });
  } catch (e) { return json({ iceServers: [], erro: String(e) }); }
}
