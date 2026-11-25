/** Orquestra uma execução serializada. Trigger instalável deve executar como o proprietário. */
function executarAssistenteMatinal() {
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
    let agenda = { eventos: [], indisponivel: true };
    try { agenda = lerAgendaHoje_(); } catch (e) { avisos.push('Agenda indisponível.'); Logger.log(e.message); }
    let trello = { cards: [], indisponivel: true };
    let trelloPronto = false;
    if (trelloConfigurado_(c)) {
      try { trello = lerCardsAtivos_(c); validarListaTrello_(c); trelloPronto = true; }
      catch (e) { avisos.push('Trello indisponível; sugestões de tarefas precisam de revisão manual.'); Logger.log(e.message); }
    } else avisos.push('Trello desativado; sugestões de tarefas precisam de revisão manual.');
    const lote = lerEmailsRecentes_();
    if (lote.limitado || agenda.limitado || trello.limitado) avisos.push('Amostragem limitada: consulte também as fontes originais.');
    const analise = analisarComGemini_(c, {
      data: Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd'), fuso: CONFIG.TIMEZONE,
      agenda: agenda, trello: trello, avisos: avisos,
      emails: lote.emails.map(e => ({ id: e.id, assunto: e.assunto, remetente: e.remetente, corpo: e.corpo }))
    });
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

/** Relatório responsivo com estilos inline compatíveis com clientes de email. */
function gerarRelatorioHtml_(r) {
  const esc = escaparHtml_;
  const lista = itens => '<ul style="padding-left:22px;line-height:1.7">' + itens.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>';
  const links = itens => itens.length ? '<ul>' + itens.map(x => '<li style="padding:8px 0"><a href="' + esc(x.url) + '" style="color:#2563eb">' + esc(x.assunto || x.nome || 'Abrir card') + '</a></li>').join('') + '</ul>' : '<p>Nenhum nesta execução.</p>';
  const secao = (titulo, corpo) => '<section style="margin-top:24px"><h2 style="font-size:19px;color:#0f172a">' + titulo + '</h2>' + corpo + '</section>';
  const eventos = r.agenda.eventos.map(e => {
    const hora = e.inicio.date ? 'Dia inteiro' : Utilities.formatDate(new Date(e.inicio.dateTime), CONFIG.TIMEZONE, 'HH:mm');
    return hora + ' — ' + e.titulo + (e.local ? ' | ' + e.local : '');
  });
  return '<!doctype html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#334155"><main style="max-width:680px;margin:20px auto;padding:24px;background:white;border-radius:16px">' +
    '<p style="color:#2563eb;font-size:12px;letter-spacing:2px">ASSISTENTE EXECUTIVO IA</p><h1 style="color:#0f172a;font-size:28px">Seu dia, com clareza</h1>' +
    '<p>' + Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd/MM/yyyy') + ' · Revise os rascunhos antes de enviar.</p>' +
    secao('3 prioridades', lista(r.prioridades)) + secao('Agenda &amp; Preparo', lista(eventos) + '<p style="white-space:pre-wrap">' + esc(r.preparo) + '</p>') +
    secao('E-mails com rascunhos criados', links(r.rascunhos)) + secao('Novos cards no Trello', links(r.cards)) +
    secao('Informativos', lista(r.informativos)) + (r.avisos.length ? secao('Avisos operacionais', lista(r.avisos)) : '') +
    '<p style="border-top:1px solid #e2e8f0;padding-top:16px;font-size:12px">Sugestões geradas por IA. Confirme fatos, destinatários e prazos.</p></main></body></html>';
}
