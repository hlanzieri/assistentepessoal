/** Credenciais incompletas desativam toda a integração, sem impedir Gmail/Agenda. */
function trelloConfigurado_(c) {
  return ['TRELLO_KEY', 'TRELLO_TOKEN', 'TRELLO_BOARD_ID', 'TRELLO_TODO_LIST_ID'].every(k => !!c[k]);
}

/** Trello aceita OAuth no header; evita credenciais na URL. */
function trelloJson_(c, caminho, method, body) {
  return httpJson_('Trello', 'https://api.trello.com/1/' + caminho, {
    method: method || 'get', contentType: 'application/json',
    headers: { Authorization: 'OAuth oauth_consumer_key="' + encodeURIComponent(c.TRELLO_KEY) + '", oauth_token="' + encodeURIComponent(c.TRELLO_TOKEN) + '"' },
    ...(body ? { payload: JSON.stringify(body) } : {})
  });
}

/** Lê cartões abertos; não envia descrições extensas para o modelo. */
function lerCardsAtivos_(c) {
  const cards = trelloJson_(c, 'boards/' + encodeURIComponent(c.TRELLO_BOARD_ID) + '/cards/open?fields=id,name,due,url,idList');
  if (!Array.isArray(cards)) throw new Error('Trello: resposta inesperada.');
  return { cards: cards.slice(0, CONFIG.MAX_CARDS), limitado: cards.length > CONFIG.MAX_CARDS };
}

/** Valida a lista de destino antes de habilitar escritas. */
function validarListaTrello_(c) {
  const lista = trelloJson_(c, 'lists/' + encodeURIComponent(c.TRELLO_TODO_LIST_ID) + '?fields=idBoard,closed');
  if (lista.closed || lista.idBoard !== c.TRELLO_BOARD_ID) throw new Error('Trello: lista fechada ou fora do quadro configurado.');
}

/** Cria uma demanda com referência rastreável; nunca aceita destino escolhido pela IA. */
function criarCardTrello_(c, email, analise) {
  const card = trelloJson_(c, 'cards', 'post', {
    idList: c.TRELLO_TODO_LIST_ID, name: analise.titulo_card.slice(0, 160),
    desc: analise.descricao_card.slice(0, 4000) + '\n\nOrigem: https://mail.google.com/mail/u/0/#inbox/' + email.id + '\nAssistenteIA/thread/' + email.id
  });
  if (!card.id || !/^https:\/\/trello\.com\/c\//.test(card.url || '')) throw new Error('Trello: criação não confirmada.');
  return { id: card.id, nome: card.name, url: card.url };
}
