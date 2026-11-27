/* Testes de contratos e efeitos colaterais sem chamadas externas. */
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const properties = new Map();
let envios = 0;
const context = vm.createContext({
  Logger: { log() {} },
  PropertiesService: { getScriptProperties: () => ({
    getProperty: k => properties.get(k) || null,
    setProperty: (k, v) => properties.set(k, v),
    deleteProperty: k => properties.delete(k),
    getProperties: () => Object.fromEntries(properties)
  }) },
  Session: { getActiveUser: () => ({ getEmail: () => 'dono@example.com' }) },
  MailApp: { sendEmail: () => { envios++; } },
  Utilities: { formatDate: () => '2026-11-25' },
  UrlFetchApp: { fetch: () => { throw Error('simulated secret URL must not leak'); } }
});
for (const file of fs.readdirSync(path.join(root, 'src')).filter(f => f.endsWith('.gs'))) {
  const source = fs.readFileSync(path.join(root, 'src', file), 'utf8');
  new vm.Script(source, { filename: file }).runInContext(context);
}
const item = { thread_id: 'abc', classificacao: 'responder', resumo: 'Demanda', rascunho: 'Olá', criar_card_trello: false, titulo_card: '', descricao_card: '' };
const valid = () => ({ prioridades: ['Revisar', 'Preparar', 'Planejar'], agenda_preparo: '', emails: [{ ...item }] });
context.validarAnalise_(valid(), [{ id: 'abc' }]);
for (const change of [a => a.emails[0].thread_id = 'inventado', a => a.emails = [], a => a.prioridades.pop(), a => a.emails[0].rascunho = '', a => a.emails[0].criar_card_trello = 'true']) {
  const a = valid(); change(a);
  assert.throws(() => context.validarAnalise_(a, [{ id: 'abc' }]));
}
let chamadas = 0;
assert.equal(context.acaoUnica_('teste', () => { chamadas++; return 7; }), 7);
assert.equal(context.acaoUnica_('teste', () => { chamadas++; return 8; }), 7);
assert.equal(chamadas, 1);
assert.throws(() => context.acaoUnica_('incerto', () => { throw Error('network'); }));
assert.throws(() => context.acaoUnica_('incerto', () => { chamadas++; }), /pendente/);
assert.equal(chamadas, 1);
assert.equal(context.escaparHtml_('<script>"&'), '&lt;script&gt;&quot;&amp;');
const html = context.gerarRelatorioHtml_({ prioridades: ['<img src=x>', 'B', 'C'], preparo: '<script>', agenda: { eventos: [] }, rascunhos: [], cards: [], informativos: [], avisos: [] });
assert.ok(!html.includes('<script>') && !html.includes('<img src=x>'));
assert.ok(html.includes('role="presentation"') && html.includes('max-width:680px'));
assert.ok(!html.includes('<main') && !html.includes('<section'));
assert.ok(html.includes('Não foram encontrados compromissos nos eventos consultados.'));
const semAgenda = context.gerarRelatorioHtml_({ prioridades: ['A', 'B', 'C'], preparo: '', agenda: { eventos: [], indisponivel: true }, rascunhos: [], cards: [], informativos: [], avisos: [] });
assert.ok(semAgenda.includes('Agenda indisponível'));
assert.ok(!semAgenda.includes('Não foram encontrados compromissos'));
assert.throws(() => context.enviarBriefing_('', '', 'terceiro@example.com'));
assert.equal(envios, 0);
context.enviarBriefing_('html', 'texto', 'dono@example.com');
assert.equal(envios, 1);
assert.equal(context.trelloConfigurado_({}), false);
assert.equal(context.enviarTelegram_({}, [], []).desativado, true);
assert.throws(() => context.httpJson_('Teste', 'secret', {}), e => !e.message.includes('secret'));
context.UrlFetchApp.fetch = () => ({ getResponseCode: () => 403, getContentText: () => JSON.stringify({ error: {
  message: 'SEGREDO_NAO_REGISTRAR', details: [{ reason: 'SERVICE_DISABLED' }]
} }) });
assert.throws(() => context.httpJson_('Gmail API', 'secret', {}), e =>
  e.message.includes('SERVICE_DISABLED') && !e.message.includes('SEGREDO_NAO_REGISTRAR'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'appsscript.json'), 'utf8'));
let tentativas = 0;
const esperas = [];
context.Utilities.sleep = ms => esperas.push(ms);
context.UrlFetchApp.fetch = () => ({
  getResponseCode: () => ++tentativas < 3 ? 503 : 200,
  getContentText: () => '{}'
});
context.chamarGeminiComRetentativa_('url', {});
assert.equal(tentativas, 3);
assert.equal(esperas.length, 2);
assert.ok(esperas[0] >= 2000 && esperas[0] < 3000);
tentativas = 0;
context.UrlFetchApp.fetch = () => ({ getResponseCode: () => { tentativas++; return 503; }, getContentText: () => '{}' });
assert.throws(() => context.chamarGeminiComRetentativa_('url', {}), /503/);
assert.equal(tentativas, 4);
tentativas = 0;
context.UrlFetchApp.fetch = () => ({ getResponseCode: () => { tentativas++; return 400; }, getContentText: () => '{}' });
assert.throws(() => context.chamarGeminiComRetentativa_('url', {}), /400/);
assert.equal(tentativas, 1);
assert.equal(manifest.oauthScopes.length, 5);
assert.ok(manifest.oauthScopes.includes('https://www.googleapis.com/auth/userinfo.email'));
assert.equal(manifest.runtimeVersion, 'V8');
console.log('OK: sintaxe dos módulos e contratos de validação, journal, HTML, destinatário e integrações opcionais.');
