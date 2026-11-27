/** Prévia gerada pelo mesmo renderer do Apps Script, com dados fictícios. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const ctx = vm.createContext({
  CONFIG: { TIMEZONE: 'America/Sao_Paulo' },
  Utilities: { formatDate: (date, zone, fmt) => fmt === 'HH:mm'
    ? new Intl.DateTimeFormat('pt-BR', { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format(date)
    : '27/11/2026' }
});
vm.runInContext(fs.readFileSync(path.join(root, 'src/Main.gs'), 'utf8'), ctx);
const exemplo = {
  prioridades: ['Revisar a proposta do Projeto Aurora antes da reunião das 10h.',
    'Conferir o rascunho de resposta sobre o cronograma.', 'Preparar os indicadores para o alinhamento da tarde.'],
  preparo: 'Reserve um período para revisar a proposta antes da reunião. Confira os indicadores para o alinhamento da tarde. Estas recomendações consideram apenas os eventos consultados.',
  agenda: { eventos: [
    { titulo: 'Revisão da proposta — Projeto Aurora', inicio: { dateTime: '2026-11-27T10:00:00-03:00' }, local: 'Google Meet' },
    { titulo: 'Alinhamento da equipe', inicio: { dateTime: '2026-11-27T14:00:00-03:00' }, local: 'Google Meet' }
  ] },
  rascunhos: [{ assunto: 'Re: Validação do cronograma — revisar resposta', url: 'https://mail.google.com/mail/u/0/#drafts' }],
  cards: [{ nome: 'Revisar proposta do Projeto Aurora', url: 'https://trello.com/' }],
  informativos: ['Relatório semanal disponibilizado pela equipe. Nenhuma resposta necessária.'],
  avisos: ['PRÉVIA DEMONSTRATIVA: dados fictícios. Os links abrem os serviços, não itens reais.']
};
fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
fs.writeFileSync(path.join(root, 'docs/briefing-exemplo.html'), ctx.gerarRelatorioHtml_(exemplo));
console.log('Prévia atualizada em docs/briefing-exemplo.html');
