# Referência técnica

Para instalação, autorização, escolha de funções e diagnóstico de erros, siga o [README](../README.md). Esta página complementa o guia, sem repetir a sequência de configuração.

O padrão atual é `gemini-3.8-flash`. O uso de geração estruturada e o envio real precisam ser confirmados na conta de destino. Em 27/11/2026, o usuário confirmou o fluxo completo após falhas transitórias e apresentou o briefing recebido no Gmail. A versão atual tenta novamente apenas a geração em HTTP 502/503/504, até três chamadas no total, uma por modelo configurado; a nova apresentação por tabelas ainda precisa de conferência no cliente Gmail.

## Arquitetura

```text
Trigger diário (proprietário)
            |
            v
Main.gs -- LockService + journal (Script Properties)
   |
   +-- GoogleServices.gs --> Gmail REST + Calendar REST
   +-- TrelloService.gs ----> cartões abertos [opcional]
   |             |
   +-------------+--> GeminiService.gs --> JSON + validação
                                          |
                +-------------------------+
                v
      Rascunhos + cards + etiqueta Processado
                |
                +--> MailApp --> briefing para o próprio usuário
                +--> TelegramService.gs [opcional]

Config.gs: configuração, segredos, cliente HTTP e journal
```

## Estrutura

| Arquivo | Responsabilidade |
| --- | --- |
| `src/Config.gs` | Tom de voz, limites, propriedades, HTTP e journal |
| `src/GoogleServices.gs` | Agenda, triagem, rascunhos, etiquetas, briefing |
| `src/TrelloService.gs` | Leitura do quadro e criação na lista autorizada |
| `src/TelegramService.gs` | Notificação resumida opcional |
| `src/GeminiService.gs` | Structured Outputs e validação semântica |
| `src/Setup.gs` | Listagem de quadros/modelos e teste isolado do Gemini |
| `src/Main.gs` | Orquestração e HTML responsivo com escape |
| `appsscript.json` | V8, fuso e cinco escopos OAuth |
| `tests/run.cjs` | Testes locais com serviços simulados |

## Princípios de design

- **Human-in-the-Loop:** mensagens de resposta ficam em rascunhos. O único envio de email usa `MailApp` com o endereço retornado por `Session.getActiveUser().getEmail()`. Não existe chamada de envio do Gmail. Revise destinatário, conteúdo e compromissos antes de enviar manualmente.
- **Idempotência:** a busca é `in:inbox newer_than:1d -label:AssistenteIA/Processado`. A etiqueta é aplicada após as ações da thread. Um lock impede execuções simultâneas e um journal por thread permite reutilizar resultados concluídos após falhas parciais. Uma thread etiquetada permanece excluída mesmo se receber novas respostas; remova a etiqueta manualmente caso queira reanalisá-la.
- **Falhas ambíguas:** antes de criar rascunho ou card, grava-se `pendente`. Se uma requisição falhar após chegar ao destino, não há repetição automática. Isso privilegia evitar duplicações; não oferece transação distribuída nem garantia de exatamente uma execução.
- **Segurança:** nenhum segredo no código; propriedades acessíveis somente aos editores do projeto. Não registre tokens, corpos ou respostas completas. Todo conteúdo externo é tratado como não confiável no prompt. A saída é validada e o HTML é escapado. A IA nunca escolhe destinatário do briefing, quadro ou lista.
- **Degradação controlada:** falhas de Agenda, Trello e Telegram são isoladas. Falhas de Gmail ou Gemini interrompem o fluxo principal. Somente a geração Gemini repete HTTP 502/503/504, até três chamadas no total, uma por modelo configurado. POSTs de rascunhos, cards e notificações não são repetidos automaticamente. Avisos informam fontes indisponíveis e amostras incompletas.

### Compatibilidade dos escopos

O método nativo `GmailApp`/`GmailThread.createDraftReply()` exige `https://mail.google.com/`, mais amplo que os escopos solicitados. Este projeto usa um adaptador `thread.createDraftReply(...)` sobre **Gmail REST**, incluindo `threadId`, assunto e cabeçalhos de resposta. Isso preserva a conversa original e os escopos definidos no manifesto, incluindo userinfo.email para identificar o destinatário. Não é uma instância nativa de `GmailThread`. Calendar também usa REST para manter `calendar.readonly`. O código não chama serviços avançados, mas adicioná-los pelo editor habilita as APIs no projeto Cloud padrão. Siga o README para a ordem de ativação e preserve dependencies no manifesto.

| Escopo | Uso |
| --- | --- |
| `userinfo.email` | Obter o endereço do próprio usuário para o briefing |
| `gmail.modify` | Ler mensagens, criar rascunhos e aplicar etiquetas |
| `calendar.readonly` | Ler eventos do calendário principal |
| `script.external_request` | Consumir APIs REST |
| `script.send_mail` | Enviar o briefing ao proprietário |

## Implantação com clasp (alternativa avançada)

Instale Node.js e o [clasp](https://github.com/google/clasp), habilite a API do Apps Script nas configurações da conta e execute na raiz:

```sh
npm install -g @google/clasp
clasp login
clasp create --type standalone --title assistente-pessoal-workspace-ia --rootDir .
clasp status
clasp push
clasp open
```

Se `clasp create` gerar um manifesto, use o `appsscript.json` deste repositório na instalação inicial. Ao atualizar um projeto que já tem serviços habilitados, preserve a seção dependencies e confira as diferenças antes do push. Depois do envio inicial, conclua a ativação das APIs e os testes descritos no README. Para projeto existente, utilize `clasp clone ID_DO_SCRIPT` numa pasta separada e configure o `.clasp.json` local para este projeto com `rootDir: "."`. O `.claspignore` permite somente os scripts e o manifesto; testes e README não são enviados. Confira `clasp status` antes do push. `.clasp.json` é local e ignorado pelo Git. Não use `clasp push --force` sem conferir o projeto de destino.

## Operação e recuperação

- Abra **Execuções** para investigar erros de autorização, quota, HTTP 401/403/429 ou fontes indisponíveis. Corrija a causa antes de repetir.
- Propriedades `acao:rascunho:THREAD_ID` e `acao:trello:THREAD_ID` com status `pendente` exigem inspeção manual. Procure o rascunho na conversa ou o marcador `AssistenteIA/thread/THREAD_ID` no card. Se existir, registre manualmente `{"status":"concluido","resultado":{"id":"ID_REAL"}}` no journal (para Trello, inclua também `nome` e `url`). Se tiver confirmado que a ação não ocorreu, remova somente essa propriedade para permitir nova tentativa. Não apague o journal indiscriminadamente.
- Journal concluído por thread é removido depois da etiqueta. Chaves `briefing:AAAA-MM-DD` e `telegram:AAAA-MM-DD` ficam como histórico. Remova chaves antigas já concluídas periodicamente para respeitar a capacidade de Script Properties; preserve pendências até reconciliá-las.
- Se o envio do briefing ficar pendente, confira a pasta Enviados antes de remover sua chave. O envio pode ter ocorrido mesmo com erro local. Não é possível garantir entrega na caixa de entrada.
- Não há transação entre processar threads e enviar o briefing: uma falha antes do envio pode deixar ações concluídas que não aparecerão no relatório da tentativa seguinte. Gmail e Trello são as fontes de auditoria; confira-os antes de liberar uma nova tentativa.
- Trello desativado/indisponível gera sugestões manuais no briefing e permite etiquetar a thread. A ativação posterior não cria retroativamente essas tarefas.
- Falha isolada por thread não impede as seguintes. Sem etiqueta, a thread pode voltar à busca somente enquanto estiver na janela de 24h e na caixa de entrada; depois disso, a recuperação precisa ser manual.
- O dia usa UTC-03, correspondente ao fuso atual de São Paulo; revise o cálculo caso a legislação de horário de verão mude.

## Limites, privacidade e personalização

O lote padrão limita 15 threads, 100 eventos e 100 cards. É processada a última mensagem recebida de cada conversa na janela; anexos, HTML e mensagens anteriores não são enviados à IA. Emails somente HTML podem produzir corpo vazio. O resumo não substitui a leitura das fontes originais. Ajuste limites e `TOM_DE_VOZ` em `Config.gs` considerando tempo de execução, tokens, quotas e custos das APIs.

Assuntos, remetentes, texto simples dos emails, títulos/locais dos eventos e metadados dos cards são enviados ao Gemini. Novas tarefas enviam descrição e link da conversa ao Trello. Telegram recebe prioridades e links de cards, que também podem conter informações sensíveis. Use dados adequados à política da sua organização e revise os termos dos serviços. A configuração do prompt reduz riscos de instruções maliciosas, mas não elimina erros de IA. Respostas propostas exigem revisão humana; cards são criados automaticamente quando a demanda é identificada.

## Validação local

```sh
node tests/run.cjs
```

Os testes usam apenas Node.js e mocks: validam rejeição de classificações perigosas, escape HTML, exclusividade do destinatário, journal de falhas ambíguas e isolamento de uma integração opcional. Não acessam contas nem comprovam autorização, entrega ou quotas reais. Após implantar, valide com mensagens e cartões de teste em uma conta/quadro apropriados.

## Referências oficiais

- [Structured Outputs do Gemini](https://ai.google.dev/gemini-api/docs/structured-output)
- [Criação de rascunhos na Gmail API](https://developers.google.com/workspace/gmail/api/guides/drafts)
- [Requisitos para respostas na mesma thread](https://developers.google.com/workspace/gmail/api/guides/threads)
- [Escopos exigidos pelo GmailApp](https://developers.google.com/apps-script/reference/gmail/gmail-app)
- [Trello REST: cards](https://developer.atlassian.com/cloud/trello/rest/api-group-cards/)
- [Acionadores instaláveis](https://developers.google.com/apps-script/guides/triggers/installable)
- [Telegram Bot API](https://core.telegram.org/bots/api#sendmessage)

Projeto preparado para publicação como `assistente-pessoal-workspace-ia`. A criação do repositório remoto e a conexão com contas são etapas de implantação do proprietário.







