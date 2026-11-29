# Assistente Pessoal Workspace IA

Receba no seu **Gmail**, todas as manhãs, três prioridades, sua agenda, rascunhos para revisar e links de tarefas do Trello. A automação roda no Google Apps Script e utiliza o Gemini.

**Este guia usa Gmail para notificações. Não precisa configurar Telegram, instalar programas ou publicar no GitHub para começar.**

## Como será o email

Assunto: **Seu briefing executivo — DD/MM/AAAA**.

![Exemplo do briefing diário com dados fictícios](docs/briefing-diario.png)

A imagem usa o mesmo HTML do envio real, com dados fictícios. A aparência pode variar conforme seu aplicativo de email. [Abrir HTML demonstrativo](docs/briefing-exemplo.html).

## Antes de começar

Separe uma conta Google com Gmail e Agenda, uma chave da API Gemini e, se quiser integrar tarefas, uma conta Trello com um quadro e uma lista chamada, por exemplo, **A fazer**.

Use a mesma conta Google durante toda a configuração. O código está preparado, mas suas contas só ficam conectadas depois das autorizações e dos testes abaixo.

### Situação da validação em 27/11/2026

| Etapa | Evidência obtida nesta implantação |
| --- | --- |
| Trello: autenticação e leitura | Confirmadas: quadros e listas retornados pela API |
| Gemini: listagem de modelos | Confirmada; a listagem sozinha não garante que a geração seja permitida |
| Gemini 2.5 Flash | API recusou geração para novo usuário com HTTP 404 e recomendou `gemini-3.8-flash` |
| Gemini 3.8 Flash: geração | Confirmada no fluxo completo em 27/11, após falhas transitórias |
| Briefing completo e Trello | Usuário confirmou funcionamento; print mostrou email recebido e link de card. Criação de rascunhos ainda sem evidência específica |
| Acionador diário | Pendente de teste completo bem-sucedido |

Os testes locais usam serviços simulados e não comprovam entrega no Gmail. A prévia acima é demonstrativa. Atualize este quadro quando os testes reais forem concluídos.

## 1. Criar o projeto

1. Acesse [Google Apps Script](https://script.google.com/).
2. Clique em **Novo projeto**.
3. Renomeie o projeto para **assistente-pessoal-workspace-ia**.
4. Apague o conteúdo do arquivo inicial `Código.gs` ou exclua esse arquivo.

## 2. Copiar os arquivos

Na lateral do editor, clique no **+** ao lado de **Arquivos** e escolha **Script**. Crie os arquivos abaixo e copie o conteúdo completo de cada um para seu correspondente no editor. Se o editor adicionar `.gs` automaticamente, digite só o nome sem extensão.

| Arquivo no editor | Conteúdo para copiar |
| --- | --- |
| Config.gs | [src/Config.gs](src/Config.gs) |
| GoogleServices.gs | [src/GoogleServices.gs](src/GoogleServices.gs) |
| TrelloService.gs | [src/TrelloService.gs](src/TrelloService.gs) |
| TelegramService.gs | [src/TelegramService.gs](src/TelegramService.gs) |
| GeminiService.gs | [src/GeminiService.gs](src/GeminiService.gs) |
| Main.gs | [src/Main.gs](src/Main.gs) |
| Setup.gs | [src/Setup.gs](src/Setup.gs) |

**Inclua TelegramService.gs mesmo usando somente Gmail:** o código atual faz referência a esse arquivo. Sem as credenciais do Telegram, ele não envia mensagens. `Setup.gs` é um auxiliar para descobrir os IDs do Trello sem criar cartões.

Não copie README, imagens, testes ou `.gitignore` para o Apps Script.

### Onde selecionar a função

Abra **Editor (`<>`) → Setup.gs**, salve com **Ctrl + S** e procure o seletor de funções na barra superior, perto de **Executar** e **Depurar**. Se não aparecer, maximize a janela e recarregue após salvar. Se aparecer “Nenhuma função”, confira se copiou o arquivo inteiro e se há erro de sintaxe. Abra `Main.gs` para selecionar o fluxo completo.

| Função selecionada | O que faz |
| --- | --- |
| `setupInicialCredenciais` | Confere se a propriedade da chave Gemini existe; não testa sua validade |
| `listarQuadrosEListasTrello` | Apenas lê quadros e listas; não envia briefing nem cria cartões |
| `listarModelosGemini` | Lista modelos; não testa geração |
| `testarConexaoGemini` | Envia uma frase fixa à IA, sem emails ou agenda; pode consumir tokens |
| `executarAssistenteMatinal` | Executa o fluxo completo, podendo criar rascunhos/cards e enviar o briefing |

## 3. Configurar o manifesto

1. Abra **Configurações do projeto**, no ícone de engrenagem da lateral.
2. Ative **Mostrar o arquivo de manifesto “appsscript.json” no editor**.
3. Volte ao editor e abra `appsscript.json`.
4. Substitua todo o conteúdo pelo [manifesto deste projeto](appsscript.json).
5. Salve. O arquivo já define o fuso `America/Sao_Paulo`, runtime V8 e as permissões necessárias.

O manifesto precisa dos **cinco escopos** presentes no arquivo, incluindo `userinfo.email`: sem ele, `Session.getActiveUser()` falha ao obter seu endereço. Se atualizar um projeto existente, salve e execute manualmente o assistente para revisar e conceder as novas permissões.

### Habilitar Gmail e Agenda antes do teste

No projeto Cloud padrão, criado automaticamente pelo Apps Script:

1. Volte ao editor e clique em **Serviços → +**.
2. Adicione **Gmail API** (v1).
3. Repita para **Google Calendar API** (v3).
4. Salve. Nesse tipo de projeto, adicionar os serviços habilita as APIs correspondentes automaticamente. O código continua usando REST.

Adicionar serviços altera a seção `dependencies` do manifesto. **Preserve essa seção ao atualizar `oauthScopes` depois.** Se já adicionou serviços, não substitua novamente o manifesto inteiro pelo arquivo básico do repositório. Para projeto Cloud próprio, habilite as duas APIs no Cloud Console do projeto associado; veja a seção de diagnóstico abaixo. [Documentação oficial](https://developers.google.com/apps-script/guides/services/advanced).

## 4. Cadastrar a chave do Gemini

1. Acesse [Google AI Studio — API keys](https://aistudio.google.com/apikey).
2. Crie uma chave de API, escolhendo ou criando um projeto quando solicitado.
3. Copie a chave.
4. No Apps Script, abra **Configurações do projeto → Propriedades do script**.
5. Clique em **Adicionar propriedade do script**.
6. No campo **Propriedade**, escreva `GEMINI_API_KEY`. No campo **Valor**, cole sua chave real.
7. Clique em **Salvar propriedades do script**.

Não use aspas em volta do valor. Não coloque a chave no código. Confira disponibilidade do modelo e quotas na sua conta do AI Studio.

Adicione também a propriedade **`GEMINI_MODEL`** com o valor **`gemini-3.8-flash`**. Esse é o padrão atual do código, mas defini-lo nas propriedades facilita a configuração sem editar scripts. Uma propriedade antiga prevalece sobre o padrão: se tiver `gemini-2.5-flash` cadastrado, altere seu valor.

O 2.5 Flash foi solicitado na versão inicial do projeto, mas a API recusou seu uso por um novo usuário durante esta implantação. O nome continuava aparecendo na listagem: **modelo listado não significa geração disponível**. A versão atual usa `generateContent` com JSON estruturado e não envia `temperature`; o uso da Interactions API sugerido pelo Google não foi implementado nem é necessário concluir essa migração para diagnosticar a chamada atual.

## 5. Conectar o Trello

Você pode pular esta etapa para testar primeiro Gmail e Agenda. Nesse caso, o briefing indicará Trello desativado. Configure o Trello antes do primeiro teste completo se quiser que as tarefas desse teste já sejam criadas.

### 5.1. Preparar quadro, chave e token

1. No Trello, crie ou escolha um quadro e uma lista aberta para receber as tarefas. Sua conta deve poder criar cartões nessa lista.
2. Acesse [Administração de integrações do Trello](https://trello.com/apps/admin).
3. Ao criar o aplicativo, selecione **“Meu aplicativo não usa recursos de Power-up”**. Nome sugerido: `Assistente Pessoal Workspace IA`. Escolha a área de trabalho do seu quadro e preencha seu nome nos dados de autor e seu email nos contatos. A integração não precisa modificar a interface do Trello.
4. Em **Trello Auth**, use **Generate a new API Key** para gerar a chave.
5. Use o link **Token** associado à chave para autorizar sua conta. A integração precisa de leitura e escrita.
6. No Apps Script, adicione estas duas **Propriedades do script** e salve:

| Propriedade | Valor |
| --- | --- |
| `TRELLO_KEY` | Chave da integração Trello |
| `TRELLO_TOKEN` | Token autorizado pelo Trello |

O token é o da **API Trello**, não um token genérico da conta Atlassian. Os nomes das opções podem variar. [Guia oficial de autorização](https://developer.atlassian.com/cloud/trello/guides/rest-api/authorization/).

**URL de retorno e OAuth 2.0:** esta implementação usa a seção **Trello Auth**, com API Key + token de usuário. Não configure a seção OAuth 2.0, ID do cliente ou URL de retorno. O campo **URL de conector Iframe** não é necessário ao selecionar que o aplicativo não usa recursos de Power-up. Não invente uma URL para preencher esse campo. [Cadastro oficial do aplicativo](https://developer.atlassian.com/cloud/trello/guides/power-ups/managing-apps/).

| Campo encontrado no Trello | Como usar |
| --- | --- |
| Chave de API | Valor de `TRELLO_KEY` |
| Segredo | Não usado por este código; não substitui o token |
| Token gerado pelo link Token | Valor de `TRELLO_TOKEN`, autorizando leitura e escrita |
| ID do cliente OAuth 2.0 | Não usado por este código |

Se aparecer HTTP 401, confira principalmente se colocou o **segredo** no lugar do **token**, se usou o ID OAuth no lugar da API Key e se chave/token pertencem à mesma integração. Copie os valores sem aspas, espaços extras ou quebras de linha.

### 5.2. Descobrir o ID do quadro e da lista

1. Volte ao editor do Apps Script.
2. Na lista de funções do topo, selecione **listarQuadrosEListasTrello**.
3. Clique em **Executar**. Autorize o projeto quando solicitado; veja a etapa 6 sobre permissões.
4. Abra o **Registro de execução**. Ele mostrará os nomes dos quadros e listas com seus IDs, sem exibir suas credenciais.
5. Copie o ID do quadro desejado e o ID de uma lista **desse mesmo quadro**.
6. Adicione e salve mais duas propriedades:

| Propriedade | Valor |
| --- | --- |
| `TRELLO_BOARD_ID` | ID do quadro escolhido |
| `TRELLO_TODO_LIST_ID` | ID da lista de destino |

Ao seguir este guia, você terá **seis propriedades**: `GEMINI_API_KEY`, `GEMINI_MODEL`, `TRELLO_KEY`, `TRELLO_TOKEN`, `TRELLO_BOARD_ID` e `TRELLO_TODO_LIST_ID`. `GEMINI_MODEL` é opcional no código, mas está explícito neste guia. Se optar por não integrar Trello, configure somente as duas do Gemini. Não cadastre `TELEGRAM_BOT_TOKEN` nem `TELEGRAM_CHAT_ID`; remova ambas se já existirem.

## 6. Autorizar e testar

1. No editor, selecione **setupInicialCredenciais** e clique em **Executar**. Ela verifica a existência da propriedade Gemini; não testa a chave na API.
2. Se aparecer consentimento, clique em **Revisar permissões**, escolha sua conta e confira os acessos solicitados. Se houver aviso de aplicativo não verificado, prossiga apenas se reconhecer este projeto que você mesmo criou e as permissões exibidas. Restrições da organização podem exigir ajuda do administrador.
3. Antes de testar dados reais, execute **testarConexaoGemini**. Só avance se retornar **HTTP 200** e não houver erro da API. Se falhar, use o diagnóstico abaixo. Uma chamada mínima aceita ainda não confirma a geração do JSON estruturado do briefing.
4. Para um teste visível, crie um compromisso para hoje na Agenda principal e peça a alguém para enviar um email simples com uma demanda, como “Você pode revisar a proposta e me retornar?”. Deixe-o na caixa de entrada. Emails enviados por você mesmo podem ser excluídos da triagem por terem a etiqueta de enviada. Use conteúdo fictício: o fluxo principal envia o contexto ao Gemini.
5. Selecione **executarAssistenteMatinal**, não a função de listagem, e clique em **Executar**.
6. Aguarde a conclusão e confira o **Registro de execução**. O histórico completo fica em **Execuções**, na lateral. Um log listando apenas quadros e listas indica que você executou o auxiliar do Trello, não o assistente.
7. No Gmail, procure o assunto **Seu briefing executivo**. Confira também **Enviados** e **Spam** se necessário.
8. Veja **Rascunhos**: se a IA classificou o email como algo a responder, haverá uma resposta na conversa original.
9. Confira a lista do Trello: cartões são criados somente quando a IA identifica uma demanda concreta ainda não representada nos cartões lidos.

**Não execute várias vezes para tentar reenviar.** Existe proteção de um briefing por dia. Depois de registrado o envio, novas execuções naquele dia são ignoradas; o próximo envio normal será no dia seguinte.

Considere o teste completo aprovado somente após conferir o email recebido, as três prioridades, os eventos de teste e, quando solicitadas pela análise, as ações no Gmail/Trello. “Execução concluída” sozinha não confirma todas as integrações: Agenda e Trello podem falhar sem interromper o briefing. Leia os avisos do email e os logs.

### Se o Google indicar API desativada

Se estiver usando o projeto Cloud padrão criado automaticamente pelo Apps Script, a maneira mais simples de habilitar as APIs é no **Editor → Serviços → +**: adicione **Gmail API** e depois **Google Calendar API**, e salve. Nesse tipo de projeto, adicionar os serviços avançados ativa as APIs correspondentes automaticamente. O código continua usando REST. Não substitua depois o manifesto por uma versão que remova essas dependências. [Documentação oficial](https://developers.google.com/apps-script/guides/services/advanced).

Gmail e Agenda são acessados por APIs REST. Se aparecer erro de API desativada:

1. Confira o projeto Google Cloud associado em **Configurações do projeto → Projeto do Google Cloud Platform (GCP)**.
2. Selecione o projeto correspondente no [Google Cloud Console](https://console.cloud.google.com/apis/library).
3. Em **APIs e serviços → Biblioteca**, habilite **Gmail API** e **Google Calendar API**.
4. Aguarde a ativação e tente novamente.

Se o projeto padrão do Apps Script não puder ser administrado no console, siga o [guia oficial para vincular um projeto Cloud gerenciável](https://developers.google.com/apps-script/guides/cloud-platform-projects#switching_to_a_different_standard_gcp_project). Essa alternativa envolve criar um projeto Cloud, configurar o consentimento OAuth para seu uso e informar o número do projeto no Apps Script. Este código não precisa de conta de serviço nem de um cliente OAuth criado manualmente. A chave do Gemini não substitui a autorização do Gmail e da Agenda.

Um erro HTTP 403 também pode ser falta de permissão ou política da organização. Confira a causa antes de alterar configurações.

## 7. Ativar o envio diário

Só faça esta etapa depois de confirmar que o teste manual funcionou.

1. Abra **Acionadores**, no ícone de relógio da lateral.
2. Clique em **Adicionar acionador**.
3. Preencha:

| Campo | Seleção |
| --- | --- |
| Função | `executarAssistenteMatinal` |
| Implantação | `Head` / principal, se o campo aparecer |
| Origem do evento | Baseado no tempo |
| Tipo | Contador de dias / acionador diário |
| Horário | Por exemplo, das 7h às 8h |
| Notificações de falha | Ativadas |

4. Salve com a mesma conta Google usada no teste.
5. Mantenha apenas **um** acionador diário dessa função.

O Google executará o projeto dentro da janela escolhida, mesmo com seu computador desligado. Não há garantia de minuto exato. **Não precisa clicar em “Implantar” nem publicar como aplicativo da web.** [Documentação dos acionadores](https://developers.google.com/apps-script/guides/triggers/installable).

## Problemas frequentes

### Gemini retorna HTTP 404

Se o modelo aparecer na listagem e o 404 persistir, execute `testarConexaoGemini` no `Setup.gs` atualizado. Ela envia somente uma frase fixa, sem dados pessoais, e registra o status e a mensagem de erro da API com chaves e URLs removidas. O teste pode consumir uma pequena quantidade de tokens. Uma resposta mínima aceita ainda não valida o schema do briefing.

O modelo configurado pode não estar disponível para a chave ou para a versão da API. Atualize `Setup.gs` e `GeminiService.gs` com os arquivos deste repositório. Execute `listarModelosGemini` e confira os IDs no registro. A consulta não envia emails ou dados de agenda. Cadastre a propriedade opcional `GEMINI_MODEL` com um identificador retornado que tenha suporte a texto e Structured Outputs (somente o nome, sem `models/`) e execute o assistente novamente. Sem essa propriedade, o padrão continua `gemini-3.8-flash`. A listagem confirma suporte a `generateContent`, não quota disponível nem compatibilidade com o schema; não escolha modelos de imagem, áudio ou embeddings para este fluxo.

### Gemini retorna HTTP 503: alta demanda

Se a mensagem do teste disser **“currently experiencing high demand”**, é uma indisponibilidade temporária do serviço, não evidência de chave inválida. Aguarde cerca de um minuto e repita **testarConexaoGemini**. Se persistir, aguarde mais e tente depois, sem executar em sequência rápida. O modelo aparecer na listagem ou retornar 503 ainda não confirma uma geração bem-sucedida.

**Atualize GeminiService.gs:** o fluxo principal faz até três chamadas por modelos distintos ao mesmo modelo em HTTP 502/503/504, com limite de 45 segundos por chamada e esperas de 2, 4 e 8 segundos mais pequena variação aleatória. Há verificação de orçamento de geração antes de iniciar cada tentativa. Apenas a geração da IA é repetida, antes de criar rascunhos/cards. A versão atual troca de modelo conforme a seção de alternativas. Se todos os modelos falharem, a execução é interrompida sem enviar o briefing. O teste isolado continua fazendo uma chamada. Erros 429, transporte, JSON ou validação não são repetidos; novas tentativas de geração podem consumir quota/tokens. Corrigida a indisponibilidade, reexecute manualmente; falhas no Gemini acontecem antes das escritas deste fluxo. Não apague propriedades/etiquetas para resolver 503. Se já houver uma chave diária de briefing de execução anterior, confira seu estado antes de qualquer liberação. [Orientação oficial sobre erros transitórios](https://ai.google.dev/gemini-api/docs/troubleshooting).

### Logs ainda mostram apenas “Google API: HTTP 403”

Atualize o conteúdo de `Config.gs` no editor com o arquivo atual deste repositório. Ele distingue **Gmail API** de **Calendar API** e inclui motivos conhecidos quando retornados: `SERVICE_DISABLED`/`accessNotConfigured` indicam API desativada; `ACCESS_TOKEN_SCOPE_INSUFFICIENT`/`insufficientPermissions` indicam autorização insuficiente. `domainPolicy` pode exigir ação do administrador. Nem todo 403 é API desativada. Não registre tokens nem respostas completas das chamadas com dados reais.

| Sintoma | O que conferir |
| --- | --- |
| Configure GEMINI_API_KEY | Nome exato da propriedade, valor preenchido e salvo |
| Gemini retorna 400/401/403 | Chave, restrições, acesso ao modelo e configuração do projeto |
| HTTP 429 | Quota ou limite do serviço indicado no log |
| Gemini HTTP 503 | Alta demanda: fluxo principal tenta modelos alternativos; se persistir, aguarde e tente depois |
| Falta userinfo.email | Atualize `oauthScopes` preservando `dependencies`, salve e autorize novamente |
| Trello desativado | As quatro propriedades Trello precisam estar preenchidas |
| Trello retorna 401/403 | Chave, token, validade e acesso ao quadro |
| Lista fora do quadro ou fechada | Execute `listarQuadrosEListasTrello` e confira os IDs |
| Não criou rascunho/card | A IA pode não ter identificado uma ação; confira se a thread já tem etiqueta ou está fora da janela de 24h |
| Não chega outro email no mesmo dia | A proteção diária bloqueia reenvios após o registro do briefing |
| Email do usuário ativo indisponível | Execute com a conta proprietária; alguns contextos e políticas não disponibilizam esse endereço |
| Ação pendente | Confira o serviço de destino antes de liberar a ação, como explicado abaixo |

### Recuperar uma ação pendente

Uma falha de conexão pode acontecer depois de o serviço receber a solicitação. Por isso, ações com resultado incerto não são repetidas automaticamente.

1. Abra **Execuções** e identifique a chave mencionada no erro.
2. Confira o destino: rascunho na conversa do Gmail, cartão no Trello ou pasta Enviados para o briefing.
3. Se confirmou que a ação **não ocorreu**, remova somente a propriedade pendente correspondente e tente novamente.
4. Se a ação **já ocorreu**, preserve o bloqueio até reconciliar seu registro. Para ações de thread, pode registrar `{"status":"concluido","resultado":{"id":"ID_REAL"}}`; para Trello, acrescente `nome` e `url` reais ao resultado. Não remova a chave apenas para forçar nova criação.

Não apague todas as propriedades nem remova etiquetas em massa. Um briefing já enviado deve manter sua chave de controle. Há detalhes de recuperação na [referência técnica](docs/REFERENCIA-TECNICA.md#operação-e-recuperação).

## Como funciona

```text
Acionador diário
       |
       v
Gmail + Agenda + Trello
       |
       v
Gemini: classifica emails e escolhe 3 prioridades
       |
       v
Validação + rascunhos + cards + etiqueta
       |
       v
Briefing HTML --> seu Gmail
```

- **Revisão humana:** respostas para terceiros ficam em rascunhos. O briefing vai para o próprio usuário.
- **Idempotência:** lock de execução, registros por ação e etiqueta `AssistenteIA/Processado` evitam repetição automática.
- **Segredos:** ficam nas Propriedades do script; editores do projeto podem acessá-las.
- **Trello opcional:** falhas não bloqueiam o briefing; tarefas sugeridas podem precisar de criação manual.
- **Privacidade:** textos de emails, dados de agenda e metadados dos cards são enviados ao Gemini. Cards novos recebem descrição e link da conversa. Revise as regras da sua organização antes de usar dados reais.
- **Limites:** até 8 threads, 100 eventos e 100 cards. A triagem usa a última mensagem recebida de cada thread nas últimas 24h, em texto simples e sem anexos. Threads etiquetadas ficam excluídas mesmo após novas respostas. Ativar Trello depois não recupera automaticamente tarefas já processadas.

O manifesto usa cinco escopos: `gmail.modify`, `calendar.readonly`, `script.external_request`, `script.send_mail` e `userinfo.email`. Este último permite obter o endereço do próprio usuário com `Session.getActiveUser().getEmail()`. Ao atualizar o manifesto de um projeto existente, salve e execute manualmente `executarAssistenteMatinal` para conceder a nova permissão. O método `thread.createDraftReply(...)` é um adaptador sobre Gmail REST; a classe GmailApp nativa exige um escopo mais amplo.

## Atualizar um projeto que já está no Apps Script

Editar os arquivos no computador ou no GitHub **não atualiza automaticamente** o projeto no navegador. Copie novamente o conteúdo dos sete scripts de `src/` para seus correspondentes no editor, sem criar cópias com nomes diferentes. Salve. No manifesto existente, atualize `oauthScopes`, fuso e runtime conforme o arquivo local, preservando `dependencies` dos serviços já adicionados. Revise as propriedades, principalmente `GEMINI_MODEL`, e faça novamente o teste isolado antes do fluxo completo. Nenhuma chave precisa ficar no código.

## Publicar no GitHub — opcional

GitHub apresenta e compartilha o código. A execução diária continua no Apps Script, e cada usuário configura a própria conta.

O remoto atual é `https://github.com/hlanzieri/assistentepessoal.git`. Para publicar com Git autenticado, execute na pasta do projeto:

```sh
node tests/run.cjs
git status
git add README.md appsscript.json .gitignore .claspignore src tests scripts docs
git commit -m "Adiciona assistente Workspace IA e guia de configuração"
git push -u origin HEAD
```

Confira `git remote -v` antes de enviar. Se estiver numa branch de trabalho, abra um pull request para a branch padrão. Não envie credenciais no commit.

## Para desenvolvimento

```sh
node tests/run.cjs
node scripts/gerar-previa.cjs
```

O primeiro comando executa testes locais com serviços simulados; o segundo regenera o HTML demonstrativo. Não são necessários para instalar pelo editor. Clasp, arquitetura detalhada e manutenção estão na [referência técnica](docs/REFERENCIA-TECNICA.md).

## Referências oficiais

- [Criar projeto no Apps Script](https://developers.google.com/apps-script/guides/standalone)
- [Propriedades do script](https://developers.google.com/apps-script/guides/properties)
- [Projetos Google Cloud](https://developers.google.com/apps-script/guides/cloud-platform-projects)
- [Chave da API Gemini](https://ai.google.dev/gemini-api/docs/api-key)
- [Autorização Trello](https://developer.atlassian.com/cloud/trello/guides/rest-api/authorization/)
- [Acionadores instaláveis](https://developers.google.com/apps-script/guides/triggers/installable)



## Ajustes de apresentação após o primeiro envio

O renderer atual usa tabelas de apresentação, largura máxima de 680 px e estilos inline com fontes e espaçamentos explícitos para o Gmail. Diferencia agenda indisponível de consulta sem eventos. O prompt limita as afirmações aos dados consultados, sem garantir ausência de conflitos ou disponibilidade do dia inteiro.

Para aplicar estes ajustes no projeto já instalado, substitua o conteúdo de **Main.gs** e **GeminiService.gs** pelos arquivos atuais e salve. Não altere credenciais, manifesto ou acionador. O próximo briefing usará o layout atualizado; o email já recebido não muda. A proteção de um briefing por dia continua ativa: não remova os registros apenas para testar o visual. Use o HTML demonstrativo ou aguarde o próximo envio.

A prévia local é gerada com dados fictícios pelo renderer real. A aparência final da nova versão ainda precisa ser conferida no Gmail e no celular após a atualização.

## Acionador atingiu o limite de seis minutos

O agendamento pode estar correto mesmo quando a execução falha por tempo limite. Em 28 e 29/11/2026, as execuções agendadas iniciaram às 08:59 e atingiram aproximadamente 360 segundos; o registro disponível indicou falha transitória do Gemini antes do encerramento. Isso não identifica sozinho toda a duração restante da execução.

Atualize **Config.gs**, **GeminiService.gs** e **Main.gs** no editor. A versão atual limita a espera de cada chamada Gemini a 45 segundos, faz uma chamada por modelo, até três modelos configurados e registra início de cada etapa. Falhas de transporte podem levar ao próximo modelo, mas não repetem ações no Gmail/Trello. O lote foi reduzido a 8 threads com até 3000 caracteres de corpo cada; a saída tem limite de 8000 tokens. Se a resposta vier truncada, a validação interrompe o fluxo antes das ações.

Uma alternativa para teste é definir GEMINI_MODEL como `gemini-3.1-flash-lite` nas propriedades. Não há garantia de disponibilidade ou tempo de resposta dos modelos. Após atualizar os arquivos, execute manualmente o fluxo e confira a duração e os avisos antes do próximo agendamento. O acionador existente não precisa ser recriado. Não remova registros pendentes sem conferir os destinos.

O limite de chamada reduz o risco de ficar preso no Gemini, mas não garante que toda a execução termine no prazo: outras APIs também consomem tempo. Os novos logs permitem localizar a etapa lenta. Essa correção foi testada localmente com mocks; o próximo teste na conta real ainda é necessário.


## Modelos alternativos automáticos

Atualize **GeminiService.gs** no Apps Script com a versão deste repositório. Nas Propriedades do script, use por exemplo:

| Propriedade | Valor |
| --- | --- |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` |
| `GEMINI_FALLBACK_MODELS` | `gemini-3.8-flash` |

O fluxo completo envia a solicitação real ao primeiro modelo. Se receber HTTP 404/502/503/504 ou falha de transporte, envia o mesmo contexto e schema ao próximo. Não faz um teste simples antes: sucesso no teste mínimo não garante sucesso no briefing. Apenas IDs explicitamente configurados são usados, nunca todo o catálogo de modelos.

Sem a propriedade de alternativas, a lista padrão usa `gemini-3.1-flash-lite` e `gemini-3.8-flash`, removendo duplicatas com o principal. Para desativar, defina `GEMINI_FALLBACK_MODELS` com valor vazio. Aceita até três modelos distintos no total, separados por vírgula; selecione modelos de texto com Structured Outputs. Os dois modelos padrão já foram listados na conta durante a implantação, mas podem ficar indisponíveis simultaneamente.

Há uma chamada por modelo, com limite de 45 segundos e verificação de orçamento antes de iniciar a próxima. HTTP 400/401/403/429, resposta bloqueada, incompleta, JSON inválido ou validação inconsistente interrompem o fluxo sem trocar de modelo. Nenhum rascunho/card é criado antes da análise validada. Somente o fluxo completo usa alternativas; `testarConexaoGemini` continua testando apenas o modelo principal.

As chamadas podem consumir tokens/quota, inclusive em resultados remotos incertos, e os modelos podem ter preços diferentes. Não há garantia de entrega se todos falharem. Para aplicar e testar, salve o arquivo atualizado e execute `executarAssistenteMatinal`; os logs mostram cada modelo tentado. Não é necessário recriar o acionador.
