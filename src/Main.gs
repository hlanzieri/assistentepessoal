/** Orquestra uma execução serializada. Trigger instalável deve executar como o proprietário. */
function executarAssistenteMatinal() {
  const inicioExecucao = Date.now();
  Logger.log('Assistente: início da execução.');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) { Logger.log('Outra execução está em andamento.'); return; }
  try {
    const c = obterCredenciais_();
    if (!c.GEMINI_API_KEY) throw new Error('Configure GEMINI_API_KEY.');
    const usuario = Session.getActiveUser().getEmail();
    if (!usuario) throw new Error('Email do usuário ativo indisponível. Execute e autorize como proprietário.');
    const dia = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');
    const envioAnterior = PropertiesService.getScriptProperties().getProperty('briefing:' + dia);
    if (envioAnterior) {
      Logger.log('Briefing do dia já concluído ou pendente. Confira o journal antes de reexecutar.');
      return;
    }
    const avisos = [];
    Logger.log('Assistente: lendo Agenda e Trello.');
    let agenda = { eventos: [], indisponivel: true };
    try { agenda = lerAgendaHoje_(); } catch (e) { avisos.push('Agenda indisponível.'); Logger.log(e.message); }
    let trello = { cards: [], indisponivel: true };
    let trelloPronto = false;
    if (trelloConfigurado_(c)) {
      try { trello = lerCardsAtivos_(c); validarListaTrello_(c); trelloPronto = true; }
      catch (e) { avisos.push('Trello indisponível; sugestões de tarefas precisam de revisão manual.'); Logger.log(e.message); }
    } else avisos.push('Trello desativado; sugestões de tarefas precisam de revisão manual.');
    Logger.log('Assistente: lendo Gmail.');
    const lote = lerEmailsRecentes_();
    if (lote.limitado || agenda.limitado || trello.limitado) avisos.push('Amostragem limitada: consulte também as fontes originais.');
    Logger.log('Assistente: fontes coletadas em ' + (Date.now() - inicioExecucao) + ' ms; ' + lote.emails.length + ' threads. Enviando ao Gemini.');
    const analise = analisarComGemini_(c, {
      data: Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd'), fuso: CONFIG.TIMEZONE,
      agenda: agenda, trello: trello, avisos: avisos,
      emails: lote.emails.map(e => ({ id: e.id, assunto: e.assunto, remetente: e.remetente, corpo: e.corpo }))
    });
    Logger.log('Assistente: análise validada; iniciando ações.');
    const label = lote.emails.length ? obterEtiqueta_() : null;
    const rascunhos = [], cards = [], informativos = [];
    analise.emails.forEach(item => {
      const email = lote.emails.find(e => e.id === item.thread_id);
      try {
        if (item.classificacao === 'responder') {
          const thread = adaptarThread_(email);
          acaoUnica_('acao:rascunho:' + email.id, () => thread.createDraftReply(item.rascunho));
          rascunhos.push({ assunto: email.assunto, url: 'https://mail.google.com/mail/u/0/#inbox/' + email.id });
        }
        if (item.classificacao === 'informacao') informativos.push(item.resumo);
        if (item.criar_card_trello) {
          if (trelloPronto) cards.push(acaoUnica_('acao:trello:' + email.id, () => criarCardTrello_(c, email, item)));
          else avisos.push('Tarefa sugerida (criação manual): ' + item.titulo_card);
        }
        marcarProcessado_(email.id, label);
        // A etiqueta já protege a thread: journal concluído pode ser compactado.
        const props = PropertiesService.getScriptProperties();
        ['rascunho', 'trello'].forEach(tipo => props.deleteProperty('acao:' + tipo + ':' + email.id));
      } catch (e) { avisos.push('Thread ' + email.id + ': processamento incompleto; consulte os logs.'); Logger.log(e.message); }
    });
    const relatorio = { prioridades: analise.prioridades, preparo: analise.agenda_preparo, agenda: agenda,
      rascunhos: rascunhos, cards: cards, informativos: informativos, avisos: avisos };
    const texto = analise.prioridades.map((p, i) => (i + 1) + '. ' + p).join('\n') + '\n' + avisos.join('\n');
    Logger.log('Assistente: enviando briefing após ' + (Date.now() - inicioExecucao) + ' ms.');
    acaoUnica_('briefing:' + dia, () => enviarBriefing_(gerarRelatorioHtml_(relatorio), texto, usuario));
    try { acaoUnica_('telegram:' + dia, () => enviarTelegram_(c, analise.prioridades, cards)); }
    catch (e) { Logger.log(e.message); }
    Logger.log('Execução concluída: ' + lote.emails.length + ' threads analisadas, ' + rascunhos.length + ' rascunhos, ' + cards.length + ' cards.');
  } catch (e) { Logger.log('Execução interrompida: ' + e.message); throw e; }
  finally { lock.releaseLock(); }
}

/** Escapa todo conteúdo externo antes de inserir no HTML. */
function escaparHtml_(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Gera email com tabelas de apresentação e estilos inline para clientes como Gmail. */
function gerarRelatorioHtml_(r) {
  const esc = escaparHtml_;
  const paragrafo = texto => '<p style="margin:0 0 12px;font-size:15px;line-height:24px;color:#475569">' + esc(texto).replace(/\r?\n/g, '<br>') + '</p>';
  const lista = itens => itens.length ? '<ul style="margin:0;padding:0 0 0 22px">' + itens.map(x => '<li style="padding:0 0 10px;font-size:15px;line-height:24px;color:#334155">' + esc(x) + '</li>').join('') + '</ul>' : paragrafo('Nenhum nesta execução.');
  const links = itens => itens.length ? '<ul style="margin:0;padding:0 0 0 22px">' + itens.map(x => '<li style="padding:0 0 12px;font-size:15px;line-height:24px"><a href="' + esc(x.url) + '" style="color:#2563eb;text-decoration:underline;word-break:break-word">' + esc(x.assunto || x.nome || 'Abrir card') + '</a></li>').join('') + '</ul>' : paragrafo('Nenhum nesta execução.');
  const secao = (titulo, corpo) => '<tr><td style="padding:22px 24px 0;font-family:Arial,sans-serif"><h2 style="margin:0 0 14px;font-size:18px;line-height:25px;color:#0f172a">' + titulo + '</h2>' + corpo + '</td></tr>';
  const eventos = r.agenda.eventos.map(e => {
    const hora = e.inicio.date ? 'Dia inteiro' : Utilities.formatDate(new Date(e.inicio.dateTime), CONFIG.TIMEZONE, 'HH:mm');
    return hora + ' — ' + e.titulo + (e.local ? ' | ' + e.local : '');
  });
  const estadoAgenda = r.agenda.indisponivel ? 'Agenda indisponível: não foi possível verificar seus compromissos.' :
    !eventos.length ? 'Não foram encontrados compromissos nos eventos consultados.' : '';
  const prioridades = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + r.prioridades.map((p, i) =>
    '<tr><td width="34" valign="top" style="padding:0 8px 16px 0;font-family:Arial,sans-serif;font-size:19px;font-weight:bold;line-height:25px;color:#2563eb">0' + (i + 1) + '</td>' +
    '<td valign="top" style="padding:0 0 16px;font-family:Arial,sans-serif;font-size:16px;line-height:25px;color:#0f172a">' + esc(p) + '</td></tr>').join('') + '</table>';
  return '<!doctype html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0;padding:0;background-color:#f1f5f9"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f1f5f9"><tr><td align="center" style="padding:20px 8px">' +
    '<!--[if mso]><table role="presentation" width="680" align="center"><tr><td><![endif]-->' +
    '<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:680px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;table-layout:fixed">' +
    '<tr><td style="padding:28px 24px 18px;border-bottom:1px solid #e2e8f0;font-family:Arial,sans-serif">' +
    '<p style="margin:0 0 12px;font-size:11px;line-height:17px;font-weight:bold;letter-spacing:2px;color:#2563eb">ASSISTENTE EXECUTIVO IA</p>' +
    '<h1 style="margin:0 0 12px;font-size:28px;line-height:35px;color:#0f172a">Seu dia, com clareza</h1>' +
    '<p style="margin:0;font-size:13px;line-height:21px;color:#64748b">' + Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd/MM/yyyy') + ' · Revise os rascunhos antes de enviar.</p></td></tr>' +
    secao('3 prioridades', prioridades) + secao('Agenda &amp; Preparo', (estadoAgenda ? paragrafo(estadoAgenda) : lista(eventos)) + (r.preparo ? paragrafo(r.preparo) : '')) +
    secao('E-mails com rascunhos criados', links(r.rascunhos)) + secao('Novos cards no Trello', links(r.cards)) +
    secao('Informativos', lista(r.informativos)) + (r.avisos.length ? secao('Avisos operacionais', lista(r.avisos)) : '') +
    '<tr><td style="padding:24px;font-family:Arial,sans-serif"><p style="margin:0;padding-top:16px;border-top:1px solid #e2e8f0;font-size:12px;line-height:19px;color:#64748b">Sugestões geradas por IA com base nas fontes consultadas. Confirme fatos, destinatários e prazos.</p></td></tr>' +
    '</table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>';
}

