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
const chamadasModelos = [];
context.UrlFetchApp.fetch = (url, options) => {
  assert.equal(options.timeoutSeconds, 45);
  chamadasModelos.push(url);
  return { getResponseCode: () => chamadasModelos.length === 1 ? 503 : 200, getContentText: () => '{}' };
};
context.chamarGeminiComAlternativas_({ GEMINI_MODEL: 'gemini-3.8-flash' }, {});
assert.equal(chamadasModelos.length, 2);
assert.ok(chamadasModelos[1].includes('gemini-3.1-flash-lite:generateContent'));
assert.equal(context.obterModelosGemini_({ GEMINI_MODEL: 'x', GEMINI_FALLBACK_MODELS: '' }).length, 1);
assert.throws(() => context.obterModelosGemini_({ GEMINI_MODEL: 'x', GEMINI_FALLBACK_MODELS: 'a,b,c' }), /máximo/);
for (const status of [400, 401, 403, 429]) {
  let chamadas = 0;
  context.UrlFetchApp.fetch = () => { chamadas++; return { getResponseCode: () => status, getContentText: () => '{}' }; };
  assert.throws(() => context.chamarGeminiComAlternativas_({}, {}));
  assert.equal(chamadas, 1);
}
let transportes = 0;
context.UrlFetchApp.fetch = () => { transportes++; throw Error('secret'); };
assert.throws(() => context.chamarGeminiComAlternativas_({}, {}), /todos os modelos/);
assert.equal(transportes, 2);
assert.equal(manifest.oauthScopes.length, 5);
assert.ok(manifest.oauthScopes.includes('https://www.googleapis.com/auth/userinfo.email'));
assert.equal(manifest.runtimeVersion, 'V8');
console.log('OK: sintaxe dos módulos e contratos de validação, journal, HTML, destinatário e integrações opcionais.');

