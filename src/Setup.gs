/**
 * Lista IDs de quadros abertos e listas para facilitar a configuração.
 * Requer apenas TRELLO_KEY e TRELLO_TOKEN; não cria nem altera cartões.
 */
function listarQuadrosEListasTrello() {
  const c = obterCredenciais_();
  if (!c.TRELLO_KEY || !c.TRELLO_TOKEN) {
    throw new Error('Cadastre TRELLO_KEY e TRELLO_TOKEN nas propriedades do script.');
  }
  const quadros = trelloJson_(c, 'members/me/boards?filter=open&fields=id,name');
  quadros.forEach(quadro => {
    Logger.log('QUADRO: ' + quadro.name + ' | TRELLO_BOARD_ID = ' + quadro.id);
    const listas = trelloJson_(c, 'boards/' + encodeURIComponent(quadro.id) + '/lists/open?fields=id,name');
    listas.forEach(lista => Logger.log('  LISTA: ' + lista.name + ' | TRELLO_TODO_LIST_ID = ' + lista.id));
  });
  if (!quadros.length) Logger.log('Nenhum quadro aberto encontrado para este token.');
}

/** Lista modelos acessíveis à chave com suporte a generateContent, sem enviar dados pessoais. */
function listarModelosGemini() {
  const c = obterCredenciais_();
  if (!c.GEMINI_API_KEY) throw new Error('Configure GEMINI_API_KEY.');
  let token;
  let total = 0;
  do {
    const pagina = httpJson_('Gemini: listar modelos',
      'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100' +
      (token ? '&pageToken=' + encodeURIComponent(token) : ''),
      { headers: { 'x-goog-api-key': c.GEMINI_API_KEY } });
    (pagina.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .forEach(m => { Logger.log(m.name); total++; });
    token = pagina.nextPageToken;
  } while (token);
  Logger.log('Modelos com generateContent: ' + total + '. A listagem não garante suporte a Structured Outputs ou quota disponível.');
}

/** Diagnóstico isolado: envia apenas uma frase fixa, nunca emails ou agenda. */
function testarConexaoGemini() {
  const c = obterCredenciais_();
  if (!c.GEMINI_API_KEY) throw new Error('Configure GEMINI_API_KEY.');
  const modelo = (c.GEMINI_MODEL || CONFIG.MODELO).trim().replace(/^models\//, '');
  if (!/^[a-zA-Z0-9._-]+$/.test(modelo)) throw new Error('GEMINI_MODEL inválido.');
  let resposta;
  try {
    resposta = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-goog-api-key': c.GEMINI_API_KEY },
      payload: JSON.stringify({ contents: [{ parts: [{ text: 'Responda apenas OK.' }] }] })
    });
  } catch (_) { throw new Error('Gemini: falha de transporte no teste isolado.'); }
  Logger.log('Teste isolado | modelo=' + modelo + ' | HTTP ' + resposta.getResponseCode());
  let json;
  try { json = JSON.parse(resposta.getContentText()); }
  catch (_) { Logger.log('Resposta não JSON; conteúdo omitido.'); return; }
  if (json.error) {
    // Diagnóstico de solicitação fixa, com remoção de chave e URLs da mensagem.
    const mensagem = String(json.error.message || '').split(c.GEMINI_API_KEY).join('[CHAVE OCULTA]')
      .replace(/AIza[A-Za-z0-9_-]+/g, '[CHAVE OCULTA]').replace(/https?:\/\/\S+/g, '[URL OMITIDA]').slice(0, 2000);
    Logger.log('Mensagem da API: ' + mensagem);
  } else {
    Logger.log('Chamada mínima aceita. O próximo diagnóstico é a configuração de geração estruturada.');
  }
}
