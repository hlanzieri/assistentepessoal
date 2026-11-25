/** Notificação opcional, sem corpo de e-mails ou respostas propostas. */
function enviarTelegram_(c, prioridades, cards) {
  if (!c.TELEGRAM_BOT_TOKEN || !c.TELEGRAM_CHAT_ID) {
    Logger.log('Telegram desativado: credenciais ausentes ou incompletas.');
    return { desativado: true };
  }
  const texto = 'Prioridades do dia\n' + prioridades.map((p, i) => (i + 1) + '. ' + p).join('\n') +
    '\n\nTrello\n' + (cards.length ? cards.map(x => x.url).join('\n') : 'Nenhum card novo.');
  const result = httpJson_('Telegram', 'https://api.telegram.org/bot' + c.TELEGRAM_BOT_TOKEN + '/sendMessage', {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ chat_id: c.TELEGRAM_CHAT_ID, text: texto.slice(0, 4000), disable_web_page_preview: true })
  });
  if (!result.ok) throw new Error('Telegram: envio não confirmado.');
  return { enviado: true };
}
