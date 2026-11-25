const GMAIL_BASE_ = 'https://gmail.googleapis.com/gmail/v1/users/me/';

/** Retorna eventos do calendário principal no dia local, incluindo eventos de dia inteiro. */
function lerAgendaHoje_() {
  const hoje = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');
  // São Paulo usa UTC-03; limites explícitos evitam depender do fuso da máquina.
  const inicio = new Date(hoje + 'T00:00:00-03:00');
  const fim = new Date(inicio.getTime() + 86400000);
  let token; const eventos = [];
  do {
    const url = 'https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=100&timeMin=' +
      encodeURIComponent(inicio.toISOString()) + '&timeMax=' + encodeURIComponent(fim.toISOString()) +
      (token ? '&pageToken=' + encodeURIComponent(token) : '');
    const pagina = googleJson_(url);
    (pagina.items || []).forEach(e => { if (e.status !== 'cancelled') eventos.push({ id: e.id, titulo: e.summary || 'Sem título', inicio: e.start, fim: e.end, local: e.location || '' }); });
    token = pagina.nextPageToken;
  } while (token && eventos.length < CONFIG.MAX_EVENTOS);
  return { eventos: eventos.slice(0, CONFIG.MAX_EVENTOS), limitado: !!token || eventos.length > CONFIG.MAX_EVENTOS };
}

/** Extrai apenas text/plain; anexos e HTML não são encaminhados à IA. */
function textoMensagem_(payload) {
  if (payload.mimeType === 'text/plain' && payload.body && payload.body.data) {
    return Utilities.newBlob(Utilities.base64DecodeWebSafe(payload.body.data)).getDataAsString('UTF-8');
  }
  return (payload.parts || []).map(textoMensagem_).filter(Boolean).join('\n');
}

/** Cabeçalho sem CR/LF para montagem segura do MIME. */
function cabecalho_(message, nome) {
  const h = (message.payload.headers || []).find(x => x.name.toLowerCase() === nome.toLowerCase());
  return h ? h.value.replace(/[\r\n]/g, ' ').slice(0, 2000) : '';
}

/** Lista uma amostra limitada, mantendo apenas a última mensagem recebida nas últimas 24h. */
function lerEmailsRecentes_() {
  const pagina = googleJson_(GMAIL_BASE_ + 'threads?maxResults=' + CONFIG.MAX_THREADS + '&q=' + encodeURIComponent(CONFIG.QUERY));
  const emails = [];
  (pagina.threads || []).forEach(ref => {
    const thread = googleJson_(GMAIL_BASE_ + 'threads/' + ref.id + '?format=full');
    const recebidas = (thread.messages || []).filter(m => !(m.labelIds || []).some(l => l === 'DRAFT' || l === 'SENT') && Number(m.internalDate) >= Date.now() - 86400000);
    if (!recebidas.length) return;
    const mensagem = recebidas.sort((a, b) => Number(b.internalDate) - Number(a.internalDate))[0];
    emails.push({ id: thread.id, assunto: cabecalho_(mensagem, 'Subject'), remetente: cabecalho_(mensagem, 'From'),
      corpo: textoMensagem_(mensagem.payload).slice(0, CONFIG.MAX_CORPO), mensagem: mensagem });
  });
  return { emails: emails, limitado: !!pagina.nextPageToken };
}

/** Adaptador REST: equivalente a thread.createDraftReply, sem exigir mail.google.com. */
function adaptarThread_(email) {
  return { createDraftReply: function(texto) {
    const m = email.mensagem;
    const referencia = cabecalho_(m, 'Message-ID');
    const destinatario = cabecalho_(m, 'Reply-To') || cabecalho_(m, 'From');
    if (!referencia || !destinatario) throw new Error('Mensagem sem cabeçalhos necessários para resposta.');
    const assunto = /^re:/i.test(email.assunto) ? email.assunto : 'Re: ' + email.assunto;
    const corpo = Utilities.base64Encode(texto, Utilities.Charset.UTF_8).match(/.{1,76}/g).join('\r\n');
    const mime = ['To: ' + destinatario, 'Subject: =?UTF-8?B?' + Utilities.base64Encode(assunto, Utilities.Charset.UTF_8) + '?=',
      'In-Reply-To: ' + referencia, 'References: ' + referencia, 'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', corpo].join('\r\n');
    const draft = googleJson_(GMAIL_BASE_ + 'drafts', 'post', { message: { threadId: email.id, raw: Utilities.base64EncodeWebSafe(mime, Utilities.Charset.UTF_8) } });
    if (!draft.id) throw new Error('Gmail não confirmou o rascunho.');
    return { id: draft.id, threadId: email.id };
  } };
}

/** Obtém ou cria a etiqueta de processamento. */
function obterEtiqueta_() {
  const labels = googleJson_(GMAIL_BASE_ + 'labels').labels || [];
  const existente = labels.find(l => l.name === CONFIG.LABEL);
  return existente ? existente.id : googleJson_(GMAIL_BASE_ + 'labels', 'post', { name: CONFIG.LABEL }).id;
}

/** Etiqueta somente após concluir as ações obrigatórias da thread. */
function marcarProcessado_(id, labelId) {
  googleJson_(GMAIL_BASE_ + 'threads/' + id + '/modify', 'post', { addLabelIds: [labelId] });
}

/** Envia exclusivamente para o usuário autenticado, sem destinatário controlado pela IA. */
function enviarBriefing_(html, texto, destinatario) {
  if (!destinatario || destinatario !== Session.getActiveUser().getEmail()) throw new Error('Identidade ativa indisponível; briefing não enviado.');
  MailApp.sendEmail({ to: destinatario, subject: 'Seu briefing executivo — ' + Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd/MM/yyyy'), body: texto, htmlBody: html });
  return { enviado: true };
}
