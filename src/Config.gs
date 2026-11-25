/** Configuração pública. Credenciais vivem exclusivamente nas Script Properties. */
const TOM_DE_VOZ = 'Português brasileiro, cordial, objetivo e profissional. Não invente fatos, compromissos ou prazos. Sinalize dúvidas para revisão humana.';
const CONFIG = Object.freeze({
  TIMEZONE: 'America/Sao_Paulo', MODELO: 'gemini-3.8-flash',
  LABEL: 'AssistenteIA/Processado', QUERY: 'in:inbox newer_than:1d -label:AssistenteIA/Processado',
  MAX_THREADS: 15, MAX_CORPO: 5000, MAX_CARDS: 100, MAX_EVENTOS: 100
});

/** @return {Object} Configuração privada; nunca registrar este objeto. */
function obterCredenciais_() {
  return PropertiesService.getScriptProperties().getProperties();
}

/** Execute somente após cadastrar as propriedades no editor. Não contém segredos. */
function setupInicialCredenciais() {
  // Editor > Configurações do projeto > Propriedades do script:
  // GEMINI_API_KEY, TRELLO_KEY, TRELLO_TOKEN, TRELLO_BOARD_ID,
  // TRELLO_TODO_LIST_ID; opcionais: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID.
  if (!obterCredenciais_().GEMINI_API_KEY) throw new Error('Configure GEMINI_API_KEY nas propriedades do script.');
  Logger.log('Configuração obrigatória presente. Integrações opcionais serão verificadas na execução.');
}

/** HTTP JSON centralizado. Não expõe URLs, tokens ou respostas nos erros/logs. */
function httpJson_(servico, url, options) {
  let response;
  try { response = UrlFetchApp.fetch(url, Object.assign({}, options, { muteHttpExceptions: true })); }
  catch (_) { throw new Error(servico + ': falha de transporte; resultado remoto pode ser incerto.'); }
  const status = response.getResponseCode();
  if (status < 200 || status >= 300) {
    let motivos = [];
    // Somente códigos conhecidos; nunca registrar corpo completo ou mensagem remota.
    const permitidos = ['SERVICE_DISABLED', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT',
      'accessNotConfigured', 'insufficientPermissions', 'domainPolicy',
      'rateLimitExceeded', 'userRateLimitExceeded', 'dailyLimitExceeded'];
    try {
      const erro = JSON.parse(response.getContentText()).error || {};
      motivos = (erro.errors || []).concat(erro.details || []).map(x => x.reason)
        .filter(x => permitidos.includes(x));
    } catch (_) { /* resposta não JSON: manter apenas o status */ }
    throw new Error(servico + ': HTTP ' + status + (motivos.length ? ' [' + [...new Set(motivos)].join(', ') + ']' : ''));
  }
  const body = response.getContentText();
  try { return body ? JSON.parse(body) : {}; }
  catch (_) { throw new Error(servico + ': JSON inválido.'); }
}

/** Chamada Google REST com token OAuth do próprio usuário. */
function googleJson_(url, method, body) {
  const servico = url.indexOf('https://gmail.googleapis.com/') === 0 ? 'Gmail API' :
    url.indexOf('https://www.googleapis.com/calendar/') === 0 ? 'Calendar API' : 'Google API';
  return httpJson_(servico, url, {
    method: method || 'get', headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    contentType: 'application/json', ...(body ? { payload: JSON.stringify(body) } : {})
  });
}

/** Journal durável: resultados incertos bloqueiam repetição automática (at-most-once). */
function acaoUnica_(chave, executar) {
  const props = PropertiesService.getScriptProperties();
  const existente = props.getProperty(chave);
  if (existente) {
    const estado = JSON.parse(existente);
    if (estado.status === 'concluido') return estado.resultado;
    throw new Error('Ação pendente: ' + chave + '. Confira o serviço antes de liberar o journal.');
  }
  props.setProperty(chave, JSON.stringify({ status: 'pendente', data: new Date().toISOString() }));
  const resultado = executar();
  props.setProperty(chave, JSON.stringify({ status: 'concluido', resultado: resultado }));
  return resultado;
}
