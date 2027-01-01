# Próximos contatos — entrega e continuidade

## Comportamento e critérios de aceitação
- Campo opcional `proximoContato` em formato AAAA-MM-DD no registro existente do lead. Criar/editar grava somente o lead escolhido e a atividade normal já existente.
- Leads sem o campo aparecem sem agendamento. A tabela mostra a data completa com Hoje, Atrasado ou Agendado; o funil mostra a mesma informação quando há data válida.
- Hoje usa o calendário local do navegador. Datas anteriores são atrasadas; posteriores são futuras. Não altera a data do último contato nem aplica restrição implícita por status: um lead Fechado também pode ter um próximo contato.
- Filtros Hoje ou atrasados, Futuros e Sem próximo contato combinam com status, segmento e busca. Consultar não faz gravações.
- Ordenação opcional por próximo contato: datas válidas crescentes, sem agenda válida ao final, desempate por nome e id. Atualizados recentemente permanece como padrão. A seleção se mantém ao voltar do funil e ao editar; reagendar reposiciona o lead sem mudar os demais.
- Cancelar a edição preserva a agenda; limpar e salvar remove somente a data. Novo lead abre com o campo vazio.
- Registrar Contato feito hoje exige confirmação e altera apenas data/updatedAt do lead escolhido; preserva proximoContato, owner, status, notas, campos desconhecidos e demais leads. Cancelar não grava; erro no update libera nova tentativa. O botão bloqueia submissões locais durante o envio e quando o último contato já é hoje, sem garantir deduplicação entre clientes concorrentes.
- Editar um lead com segmento legado fora das opções fixas preserva esse valor. Voltar à tabela após editar no funil mostra o valor atualizado.

## Como testar
`cd qa && npm install && npm test` com Node.js 22+ e Chrome. 36 cenários Selenium, mantendo os 33 anteriores. Resultado e logs finais no PR da funcionalidade. Verificações locais: sintaxe do script, sintaxe dos testes, diff --check e helpers reais de validação de calendário.

## Dependência e limites
Parte da branch `qa/test-automation`, do PR #1 ainda aberto. Revisar/integrar a suíte antes de retargetar a funcionalidade para main, sem duplicar commits, merge automático ou force-push. Não há AGENTS.md no checkout nem nos diretórios ancestrais consultados.
Interface real com Firebase em memória e dados fictícios. Não executa autenticação, regras, concorrência ou durabilidade reais. Não existe back-end Java neste produto; não foi criado um serviço artificial. O agendamento organiza o trabalho da equipe, sem notificações ou mensagens externas. Datas inválidas já presentes no campo são tratadas como sem agendamento na consulta; não há migração de registros.

## Próximos passos
1. Fila, registro realizado e conclusão explícita de agenda vencida entregues. Reagendamento continua disponível no editor, sem apagar datas silenciosamente.
2. Validar persistência e regras com Firebase Emulator antes de afirmar integração real; conferir o controle de data em outros navegadores.

## QA-CRM-001 — Data alterada quando a atividade falha
Na versão 0d7108f, a atualização do lead era concluída antes da atividade. A reprodução da função real isolada com adaptadores confirmou a data alterada mesmo quando o log falhava; não era uma integração de navegador/Firebase.

Correção: a ação usa uma única atualização multipath com data/updatedAt do lead e o registro da atividade. A chave da atividade é reservada antes, sem gravação. Critérios: rejeição de qualquer parte preserva todo o estado no adaptador; a UI informa erro, libera o botão e permite nova tentativa; sucesso envia exatamente três caminhos sem substituir outros campos ou leads; os bloqueios/cancelamentos anteriores permanecem.

O contrato multipath é documentado pelo Firebase (https://firebase.google.com/docs/database/web/read-and-write). A suíte verifica a ação real com um adaptador que simula esse contrato, incluindo falha exclusiva da atividade. Não executa SDK, regras, eventos otimistas ou persistência reais. O bloqueio continua local à página e não deduplica clientes concorrentes. A correção se limita ao registro de contato: criação/edição/exclusão mantêm os fluxos anteriores. Próxima validação necessária: permissões e rejeição do lote com Firebase Emulator.

## Concluir agendamento após o contato
Na tabela, Concluir agendamento aparece somente quando o último contato é hoje e o próximo contato é hoje ou atrasado. A confirmação informa que apenas a agenda será removida; não altera data do contato, responsável, status, notas, campos desconhecidos ou outros leads. Agenda futura, inválida ou ausente não oferece a ação; registrar contato continua preservando a agenda por padrão.

Aceitação: cancelar não grava; envio bloqueia repetição local; sucesso limpa proximoContato e envia updatedAt/atividade na mesma atualização multipath, sem substituir o lead. Rejeição de lead ou atividade mantém todo o estado e libera nova tentativa no adaptador. Três cenários Selenium adicionais cobrem elegibilidade, confirmação/cancelamento, espera, preservação, falhas e recuperação. Usam os hooks existentes, sem modificar o adaptador ou relaxar as 21 regressões anteriores. Resultado final no PR #2/Actions.

Limites: a atomicidade é o contrato simulado do Firebase em memória; não valida SDK, regras, concorrência ou durabilidade reais. A condição usa o dia local e o estado observado na página; não há deduplicação entre clientes nem transação condicional no servidor. Não remove agenda automaticamente nem realiza contato externo. Próxima validação: Firebase Emulator para regras e rejeições do lote; reagendamento permanece pelo editor.

## QA-CRM-002 — Texto do lead era interpretado como HTML
Inspeção em 9a066a3: tabela/funil interpolam nome, interesse, notas, segmento e outros textos diretamente em innerHTML; o filtro cria opções por HTML; atividades interpolam autor e ação sem separar texto da formatação. Um nome como <span id="qa-name-mark">Ana & QA</span> cria um elemento em vez de mostrar o valor literal, e aspas no segmento podem alterar o valor do filtro.

Entregue: escape dos campos apresentados, incluindo rótulos/atributos dos links; opções de segmento criadas com Option para preservar valor/seleção. Atividades novas escapam nomes/status interpolados; na apresentação do histórico, somente strong é reconstruído, sem atributos. Outros elementos são mostrados como texto, e o autor é texto. Não migra nem regrava leads/atividades antigos para consultar. Valores dos campos do lead continuam originais no formulário e no adaptador.

Critérios: dois cenários Selenium adicionais preservam a marcação como texto na tabela/funil/filtro/atividade, mantêm valores ao reabrir editor, não criam os elementos/atributos fornecidos e preservam outro lead; atividade legada mantém negrito sem atributos nem inserir outros elementos. Consultar não grava e não altera dados. Mantém os 24 cenários anteriores e o adaptador de Firebase. Total: 26 Selenium, resultado final no PR #2/Actions.

Limites: correção de apresentação dos textos e formato de atividade, não auditoria completa ou validação de URLs/identificadores externos. O parse do histórico usa template inerte e reconstrói apenas strong/texto; não reutiliza os elementos recebidos. Persistência/regras reais continuam fora da suíte; validar no Emulator antes de afirmar integração. Executar: cd qa && npm install && npm test, com Node 22 e Chrome.

## QA-CRM-003 — Salvamento de lead sem atividade e sem tratamento de erro
Reconfirmado em cf555ea: saveLead grava o lead, chama logActivity sem aguardar o resultado e fecha o modal. Uma falha de atividade deixa criação/edição sem histórico. A função anterior isolada com adaptador mínimo que não persiste a atividade confirmou lead alterado e modal fechado; não foi integração Firebase real.

Entregue: criação/edição e atividade em uma única atualização multipath. Criação reserva chave sem escrita e envia o novo lead/atividade; edição envia os doze campos existentes por caminho, preservando campos desconhecidos e createdAt. Nomes/status continuam escapados nas atividades. Falha mantém modal aberto, rascunho intacto e apresenta erro; nova tentativa é liberada. Enquanto salva, campos e botões do modal ficam desabilitados, com Salvando...; fechamento/troca de lead são bloqueados e só sucesso fecha o formulário.

Aceitação: dois cenários Selenium novos (total 28) cobrem rejeição da atividade no cadastro sem criar lead parcial, preservação do rascunho, espera/repetição/cancelamento bloqueados, retry criando exatamente um lead/atividade; edição com falhas de lead/atividade conserva todo o estado e rascunho, depois salva campos específicos e mantém campo legado/createdAt/outro lead. O adaptador de Firebase não foi alterado. As 26 regressões anteriores continuam; quatro asserções de caminhos/contagem passam a medir os campos e o lote próprios da ação, sem remover verificações de dados.

Limites: contrato atômico simulado em memória, não valida regras/SDK/eventos otimistas/concorrência reais. Não deduplica clientes e não oferece transação condicional em servidor. A exclusão foi tratada separadamente em QA-CRM-004 abaixo. Próxima validação: Firebase Emulator para permissões e rejeições do lote. Executar cd qa && npm install && npm test, com Node 22 e Chrome; resultado final no PR #2/Actions.

## QA-CRM-004 — Exclusão parcial sem atividade e sem tratamento de falha
Reconfirmado por inspeção em 425ada3: deleteLead aguarda remove do lead, depois chama o histórico sem aguardar; falha de atividade pode deixar o lead removido sem registro, e rejeição da remoção não apresenta recuperação na UI. Exclusão passa a enviar leads/id=null e atividade na mesma atualização multipath, reservando a chave antes de gravar.

Aceitação: manter confirmação/cancelamento existente; rejeição de lead ou atividade preserva todos os dados e permite nova tentativa. Durante espera, Removendo... bloqueia repetição e ações sobre o mesmo lead; funil não abre editor desse lead. Outros leads/atividades permanecem iguais. Sucesso remove exatamente o escolhido e acrescenta uma atividade no mesmo lote de dois caminhos. Dois novos cenários Selenium, total vigente 30, com hooks existentes e adaptador inalterado. As 28 regressões anteriores permanecem sem alteração. Erro apresenta mensagem e reabilita ações.

Limites: atomização do contrato simulado em memória, não teste de Firebase real, regras, concorrência entre clientes ou exclusão condicional em servidor. O bloqueio é local. Não apaga histórico anterior nem realiza mensagens externas. Próxima validação continua sendo Firebase Emulator para regras/rejeições do lote e persistência real. Como testar: cd qa && npm install && npm test (Node 22 e Chrome); evidência final no PR #2/Actions.


## QA-CRM-005 — Datas UTC e blocos de 24 horas divergiam do calendário local

Reconfirmado em `2c00d7f`: às 22h30 de 29/11 em São Paulo, novo lead recebia 30/11 pelo ISO UTC e um contato de hoje aparecia com 1d. Em UTC+14, às 00h30 de 30/11, contato de ontem aparecia com 0d. Isso afetava acompanhamento e cores de dias parado.

Correção: novo lead usa o helper de hoje local já existente. Dias parado passa a comparar os dias do calendário local por suas datas ISO, independentemente da hora ou de um dia ter 23/25 horas. Datas válidas salvas continuam intactas; datas ausentes/inválidas mostram — e não são migradas. Futuras continuam representando diferença negativa.

Aceitação: novo lead noturno em São Paulo salva o dia local e mostra 0d; ontem em UTC+14 mostra 1d e o agendamento de hoje continua Hoje; no dia de mudança do horário de verão, sete dias continuam 7d/aviso. Reabrir/cancelar edição preserva datas e consulta não grava. Três cenários Selenium novos com relógio/fuso do Chrome controlados antes da carga, mantendo os 30 anteriores e o adaptador Firebase inalterados. Controles de data continuam via ISO no DOM, sem validação do calendário visual. Resultados/logs finais devem ser conferidos no PR #2.

Limites: o dia de referência continua sendo o fuso do navegador, não um fuso compartilhado do servidor. Sem Firebase real, concorrência, notificações ou mudança de dados anteriores. Executar `cd qa && npm install && npm test`.

## Filtrar acompanhamento por responsável
Entrega: seletor Todos os responsáveis / Sem responsável / nome cadastrado na tabela. Combina com busca/status/segmento/agenda/ordenação existentes, sem alterar leads ou atividades. Valores não vazios de owner string são opções textuais distintas; ausente, vazio ou whitespace entram em Sem responsável. Não migra dados nem infere proprietário por login/email. Nomes iguais continuam agrupados pelo texto, pois owner existente não é UID. Valores prefixados distinguem nome literal Sem responsável da opção de ausência.

Aceitação: fila por data do responsável mantém ordenação e demais filtros; resultado vazio/limpeza preservam dados; opções tratam marcação como texto. Seleção permanece ao alternar telas e receber snapshot enquanto o nome ainda existir; se o último lead desse responsável mudar, a seleção volta a Todos para não deixar filtro sem opção. Opções se recompõem em renderAll inclusive se o funil estiver aberto. O filtro vale só para tabela; funil e indicadores mantêm escopo global.

Três cenários Selenium novos, total 36: interseção completa/ordenação/restauração sem escrita; ausência/nome literal/marcação e ida ao funil; evento de dados do adaptador atualizando opções e preservando/limpando seleção. Fixture explícita ?qaOwners=mixed mantém a padrão dos 33 anteriores e o contrato do adaptador; relógio/fuso controlados no Chrome como nos testes anteriores. Evento simulado não prova concorrência ou Firebase real. Sintaxe/verificação local do filtro; logs/resultado no Actions/PR #2. Sem backend Java, dependência/migração/serviço novo ou mensagem externa. Firebase Emulator/regras/durabilidade e outros navegadores continuam pendentes. Mesma branch feat/proximo-contato, dependente do PR #1 aberto, sem merge/force-push.

## QA-CRM-006 — Edição reassumia o responsável silenciosamente
Reconfirmado em 95cfcad: saveLead incluía owner do usuário conectado em todas as edições, apesar de o formulário não oferecer reassignment. Editar cidade/notas/agenda de um lead de Ana Equipe QA como Pessoa QA trocava o responsável e retirava o lead da fila filtrada. A execução isolada da função real confirmou o caminho owner incorreto; não era integração Firebase.

Correção: owner entra somente no objeto de criação. O lote de edição envia os onze campos editáveis existentes, updatedAt incluído, mais a atividade; não reenvia nem copia owner do snapshot. Assim preserva responsável atribuído, ausente, vazio ou literal, inclusive uma atualização desse campo observada enquanto o lote aguarda. Quem editou continua registrado em activity.who. Cadastro mantém owner do usuário conectado e createdAt. Sem campo novo, migração ou ferramenta de reatribuição.

Aceitação: cidade/notas editadas permanecem na fila do responsável, com agenda e demais leads intactos; cadastro recebe o autor conectado; ausência/vazio/texto literal não mudam; falha de atividade conserva dados/rascunho e retry retido não sobrescreve um owner atualizado pelo adaptador. Três novos Selenium, total 39, com os 36 anteriores mantidos. O helper de caminhos de edição e a contagem do lote anterior agora exigem onze caminhos de lead e uma atividade (antes doze mais uma), e as novas asserções proíbem explicitamente owner no update. Nenhuma verificação de preservação de dados foi removida.

UI real com fixture ?qaOwners=mixed já existente e Firebase em memória; contrato/servidor/fixture/dependências inalterados. Evento durante espera é somente cenário isolado do adaptador, sem prova de concorrência, SDK, regras ou durabilidade reais. Não oferece transação condicional nem resolve exclusão concorrente. Sem backend Java existente, dado real, serviço ou mensagem externa. Sintaxe/diff locais; resultado integral/logs no Actions/PR #2. PR #1 ainda aberto e alterações fora da main; sem merge/force-push.

## QA-CRM-007 — Em fechamento ausente no filtro da tabela
Reconfirmado em d158176: STATUS_LIST, editor, funil e indicador incluem Em fechamento, mas filter-status omite essa opção. O predicado getFiltered já compara o status exato; o usuário não conseguia selecionar a etapa para consultar sua fila.

Entrega: acrescenta a opção no filtro entre Catálogo enviado e Fechado. Não muda predicado, ordem padrão, dados, persistência ou demais filtros. Em fechamento continua distinto de Fechado.

Aceitação: opção selecionável e todos os sete status disponíveis; editar um lead para Em fechamento permite encontrá-lo sem incluir o Fechado; transição para Fechado retira da consulta anterior. Responsável/agenda/segmento/busca e ordenação combinam; vazio e retorno do funil preservam seleção e dados. Dois novos Selenium, 41 no total, mantendo os 39 anteriores, com fixtures e Firebase em memória existentes inalterados. Consultas comparam estado completo e chamadas de gravação antes/depois. Sintaxe/diff locais; conferir resultado/logs integrais no Actions/PR #2 antes de declarar aprovado.

Limites: não valida SDK, regras, concorrência, durabilidade ou autenticação Firebase reais; sem backend Java existente, novos serviços/dependências, dados reais ou mensagens externas. Firebase Emulator e outros navegadores continuam pendentes. Mesma branch feat/proximo-contato e PR #1 aberto; sem merge/force-push.

## QA-CRM-008 — Edição de lead sem último contato registrava hoje implicitamente
Reconfirmado em 75e6753: openModal aplica l.data||todayLocalISO tanto no cadastro quanto na edição. Uma data ausente/vazia vira hoje ao abrir; salvar cidade/notas cria um contato não realizado, mostra 0d e pode habilitar Concluir agendamento. A função real isolada confirmou o preenchimento, com adaptadores mínimos (não navegador/Firebase).

Correção: preenchimento de hoje permanece somente no cadastro. Edição sem data abre vazia; data existente mantém o valor. Limpar e salvar continua sendo escolha explícita; reabrir não repõe hoje. O lote de edição existente grava string vazia quando o campo está vazio, inclusive se antes era ausente; não migra outros registros. Registrar Contato feito hoje continua disponível e só essa ação explícita registra o dia sem digitação.

Aceitação: datas ausente/vazia mantêm — e contato disponível após edição de cidade pelo funil; cancelar não escreve; erro da atividade conserva rascunho vazio/dados e retry não inventa contato. Agenda, responsável, metadados e demais leads preservados. Limpar data válida, reabrir e editar notas mantém vazio; contato explícito registra hoje e mantém próximo contato. Cadastro continua usando hoje local como antes.

Três JavaScript/Selenium novos, 44 no total, mantendo os 41 anteriores sem alterar asserções, suporte, fixtures, adaptador ou dependências. Estado legado fictício preparado com update do adaptador existente; UI/cliques/formulários reais no Chrome/loopback. Comparam registro completo, outros leads, atividade, cancelamento/falha e rascunho. Sintaxe e sondagem da função real verificadas; resultado integral/logs no Actions/PR #2 antes de declarar aprovado. Sem backend Java existente, Firebase real/SDK/regras/durabilidade/concorrência, notificações externas ou dados reais. Firebase Emulator e outros navegadores seguem pendentes. Mesma branch feat/proximo-contato, base qa/test-automation, PR #1 aberto; sem merge/force-push e fora da main.

## QA-CRM-009 — Editor recriava lead cuja exclusão já foi recebida
Reconfirmado em 66e71d2: o snapshot remove o lead, mas o editor mantém editingId. Salvar envia os campos por caminho para a chave ausente, recriando um registro sem owner/createdAt. A função real isolada reproduziu o lote indevido com adaptadores mínimos, sem navegador/Firebase.

Correção: antes de validar ou reservar chaves, saveLead recusa edição quando o identificador não existe mais no snapshot local. Informa a remoção, conserva todos os campos do rascunho e mantém o modal aberto com cancelamento disponível. Não converte edição em cadastro automaticamente.

Aceitação: abrir pela tabela/funil, preencher rascunho e receber remoção pelo adaptador antes de Salvar; duas tentativas não recriam lead, não escrevem atividade/dados nem bloqueiam controles. Todos os campos e demais leads permanecem intactos. Cancelar permite editar outro lead ou cadastrar explicitamente um novo, com responsável/createdAt e sem herdar o rascunho. Dois novos Selenium, 46 no total, com os 44 anteriores intactos, sem alterar suporte, fixture, adaptador ou dependências. Preparação usa dados fictícios; contagens são capturadas depois do snapshot de remoção.

Limites: protege somente exclusão já observada antes do envio. Não resolve exclusão após iniciar a gravação, concorrência/transactions/regras/SDK/durabilidade Firebase reais. Próximo passo: validar escrita condicional com Firebase Emulator antes de afirmar proteção entre clientes. Sem backend Java existente, dados reais ou mensagens externas. Mesma branch/PR #2 dependente do PR #1 aberto, fora da main e sem merge/force-push. Resultado e logs integrais no Actions antes de declarar aprovado.

## Resumo da consulta e limpeza de filtros
A tabela mostra quantos leads estão na consulta em relação ao total recebido, com contagens de agenda atrasada, para hoje, futura e ausente/inválida. O resumo usa exatamente a interseção dos filtros existentes; inclui todos os status selecionados, inclusive Fechado/Perdido. Usa o dia local do navegador e não regrava datas legadas.

Limpar filtros remove busca, status, segmento, responsável e agenda, preserva a ordenação escolhida e retorna o foco à busca. Fica desabilitado sem filtros; mudar somente a ordenação não o habilita. Consulta vazia mantém zeros e informa o total global. Snapshots e retorno do funil atualizam o resumo; reagendar pelo editor reflete o novo grupo.

Aceitação: três Selenium novos, 49 previstos com os 46 anteriores intactos, cobrem interseção completa, teclado/foco/ordenação sem escrita; ausência/data impossível/consulta vazia; snapshot fictício no funil e reagendamento explícito. Suporte, adaptador, fixture geral e dependências inalterados. Conferir resultado/logs no Actions/PR #2. Não valida Firebase/SDK/regras/durabilidade/concorrência reais; sem backend Java existente, notificações ou dados reais. Validação de integração com Firebase Emulator continua pendente.

## QA-CRM-010 — Editor apagava status textual fora das opções atuais
Reconfirmado em 590fa55: openModal atribui um status legado ao select sem criar opção correspondente. O controle fica vazio; salvar cidade/notas reenvia status vazio, perdendo a etapa original. A função real isolada com select mínimo reproduziu a seleção vazia, sem constituir integração de navegador/Firebase.

Correção: o editor acrescenta uma opção textual temporária somente para o status string não vazio do lead aberto quando ele não faz parte das opções fixas. Antes de abrir outro lead/cadastro, remove a opção temporária anterior. Cancelar/editar outros campos preserva o valor literal; selecionar uma etapa conhecida continua sendo mudança explícita. Novo cadastro mantém Prospect e somente as sete opções fixas. Não migra registros nem tenta mapear estados legados ao funil.

Aceitação: dois Selenium novos (51 previstos, 49 anteriores intactos) cobrem cancelamento, edição de cidade/notas, falha da atividade/retry com rascunho íntegro, lote/registro completo/demais leads preservados; texto com marcação/aspas como Option literal, troca entre dois legados sem vazamento, mudança explícita e cadastro padrão sem opção antiga. Suporte, fixture geral, adaptador, dependências e asserções anteriores intactos. Sintaxe e cinco aberturas isoladas verificadas; resultado/logs no Actions/PR #2 antes de declarar aprovado.

Limites: protege status textuais existentes no editor; não acrescenta etapas ao funil/filtro global nem converte tipos inválidos. UI real no Chrome isolado e Firebase em memória; não valida SDK/regras/durabilidade/concorrência reais. Firebase Emulator e outros navegadores seguem pendentes. Sem backend Java existente, migração/serviço/dependência nova, dado real ou mensagem externa. Mesma branch feat/proximo-contato dependente do PR #1 aberto, fora da main e sem merge/force-push.

## QA-CRM-011 — Busca exigia acentos e considerava espaços nas pontas
Reconfirmado em 8fc009a: getFiltered usa apenas toLowerCase. Buscar "joao avila" não encontra "João Ávila", "atelie" não encontra o segmento Ateliê e espaços nas pontas impedem correspondência. A consulta agora normaliza nome, Instagram, segmento e termo por NFD, remove marcas U+0300–U+036F, ignora caixa e espaços nas pontas. Não altera os textos apresentados/salvos, não remove pontuação nem espaços internos e não amplia os campos pesquisáveis.

Aceitação: busca por nome com acentos compostos/decompostos, @handle e segmento combina com responsável/status/segmento/agenda/ordenação e resumo. Termo só de espaços equivale à busca vazia; consulta inexistente permanece vazia. Textos com HTML/aspas continuam literais. Cancelar editor, trocar tabela/funil, receber snapshot e limpar filtros mantêm o comportamento da consulta e não gravam dados/atividade. Dois Selenium novos, 53 previstos, mantendo os 51 anteriores, suporte, adaptador e dependências intactos. Conferir execução integral/logs no Actions/PR #2.

Limites: busca textual local nos dados já recebidos; não é busca fonética nem validação de Instagram. Chrome real isolado, Firebase em memória, sem SDK/regras/durabilidade/concorrência reais. Firebase Emulator e outros navegadores continuam pendentes. Sem backend Java existente, serviço novo, dados reais ou mensagens externas. Mesma branch feat/proximo-contato e PR #2 dependente do PR #1 aberto; fora da main, sem merge/force-push.

## Consultar somente hoje ou somente atrasados
O seletor de agenda agora oferece Somente hoje e Somente atrasados, além da consulta conjunta existente. Usa as mesmas datas válidas e o calendário local; datas ausentes/impossíveis não entram nas duas novas opções. Combina com responsável, status, segmento, busca, ordem e resumo. Consultar não grava; seleção permanece ao voltar do funil ou reagendar. Limpar filtros remove a seleção preservando a ordem.

Aceitação: dois Selenium novos, 55 previstos com os 53 anteriores intactos, cobrem os dois grupos e sua união, interseções/vazio, resumo, retorno do funil, limpeza, datas inválidas e reagendamento explícito com preservação do contato/responsável/demais leads. Adaptador e dependências inalterados. Conferir logs/resultados integrais no Actions/PR #2. Chrome real com Firebase em memória; sem SDK/regras/durabilidade/concorrência reais, backend Java ou mensagens externas. Firebase Emulator e outros navegadores continuam pendentes. Branch feat/proximo-contato, PR #1 aberto, fora da main.

## QA-CRM-012 — Status fora das sete etapas escondia lead no funil e não era consultável por status
Reconfirmado em e7b1988: renderKanban monta somente STATUS_LIST e exclui qualquer status não conhecido; filter-status tem somente as sete opções fixas. O editor preserva status textual legado desde QA-CRM-010, mas a consulta/funil ainda não o ofereciam.

Correção: funil conserva as sete colunas e acrescenta Outros status somente quando existem registros fora delas. Cada lead aparece uma vez; cartão adicional mostra status textual literal ou Sem status definido para ausência/vazio/tipo não textual. Filtro acrescenta status textuais não vazios existentes, com rótulo Legado: e valor exato via Option. Seleção existente permanece enquanto houver registro desse status; se desaparecer, somente o filtro de status volta a Todos. Outros filtros/ordem seguem preservados. Não mapeia status, migra dados, escreve atividade ou muda as opções fixas do cadastro/editor.

Aceitação: dois Selenium novos, 57 previstos com os 55 anteriores intactos. Status com HTML/aspas é literal no filtro/funil/editor; valores ausente/vazio aparecem no agrupamento, sem lead oculto/duplicado. Filtro legado combina responsável/agenda/segmento/busca/ordem/resumo sem gravar. Edição explícita para etapa conhecida mantém dados/owner/metadados e move cartão; snapshot fictício alterando último legado remove opção/coluna e conserva demais critérios. Comparam estado/gravações/lotes completos. Suporte, fixture geral, adaptadores, dependências e asserções anteriores intactos; conferir resultado/logs no Actions/PR #2.

Limites: funil permanece global e os filtros continuam restritos à tabela. Status sem texto não ganha opção própria no filtro; aparece em Outros status. Não oferece cadastro de novas etapas ou automação/migração de status. UI real no Chrome com Firebase em memória, sem SDK/autenticação/regras/durabilidade/concorrência reais ou backend Java existente. Firebase Emulator e outros navegadores seguem pendentes. Sem dado real, serviço/dependência nova, migração ou mensagem externa. Branch feat/proximo-contato, PR #2 dependente do PR #1 aberto, fora da main e sem merge/force-push. Executar cd qa && npm install && npm test.

## Próximos sete dias de acompanhamento
O filtro de agenda oferece Próximos 7 dias (inclui hoje): data local atual e os seis dias seguintes, com ambas as bordas incluídas. Calcula o fim por aritmética de data ISO, sem somar horas ao instante local; viradas de mês/ano e dia bissexto conservam sete datas. Datas ausentes/impossíveis, atrasadas ou após a última borda ficam fora. Futuros mantém seu significado anterior, sem limite superior.

Combina responsável/status/segmento/busca/ordem e usa o mesmo resumo. Seleção permanece ao voltar do funil ou receber snapshot; Limpar filtros remove agenda e mantém ordem/foco como antes. Consulta somente leitura, sem reagendar, registrar contato ou enviar mensagem. Funil segue global.

Aceitação: três Selenium novos, 60 previstos com os 57 anteriores intactos. Cobrem hoje/borda final/fora/ausência/data impossível na virada de mês, interseções/resumo/vazio/limpeza/foco, hoje local em São Paulo quando UTC já está no dia seguinte, virada de ano e fevereiro bissexto. Snapshot fictício no funil move agendamento para fora da janela e recalcula ao voltar. Comparam estado/leads/atividades/gravações/lotes completos; suporte, fixtures gerais, adaptador e dependências intactos. Conferir execução/logs integrais no Actions/PR #2.

Limites: consulta dos dados já recebidos, calculada ao renderizar; não é calendário semanal fixo, alerta automático ou atualização por timer à meia-noite. Chrome real com Firebase em memória, sem SDK/autenticação/regras/durabilidade/concorrência reais ou backend Java existente. Firebase Emulator e outros navegadores seguem pendentes. Sem dados reais, migração, serviço/dependência nova ou mensagem externa. Branch feat/proximo-contato, PR #2 dependente do PR #1 aberto, fora da main, sem merge/force-push. Executar cd qa && npm install && npm test.


## Período personalizado de próximos contatos
Próximo contato de/Até limita datas de agendamento de forma inclusiva, com limites independentes. Combina agenda (incluindo próximos sete dias), responsável, status, segmento, busca e ordem. Com algum limite, datas ausentes/impossíveis ficam fora. Sem limites mantém a consulta anterior; sem agenda junto de um limite produz consulta vazia. Não altera data de último contato nem envia mensagens.

Período invertido exibe erro e remove linhas/resumo anteriores, sem apresentar contagem válida de uma consulta inválida. Corrigir/limpar recupera a tabela. Limpar filtros esvazia também as datas e conserva ordem/foco. Funil continua global; voltar dele ou receber snapshot preserva limites e recalcula a consulta. Nenhum filtro grava ou registra atividade.

Aceitação: três Selenium novos, 63 previstos com os 60 anteriores intactos, cobrem bordas/limite único/virada de ano/datas inválidas, interseção completa/resumo, erro/recuperação/teclado/limpeza/foco, snapshot no funil e reagendamento explícito com dados completos preservados. Adaptador, fixture geral, suporte, schema/protocolo e dependências intactos; conferir resultado/logs no Actions/PR #2.

Limites: consulta local dos dados recebidos, não agenda fixa, notificação ou sincronização por timer. Chrome real com Firebase em memória; não valida SDK/autenticação/regras/durabilidade/concorrência Firebase reais ou calendário visual nativo/outros navegadores. Firebase Emulator permanece pendente. Sem backend Java existente, dados reais, serviço/dependência nova, migração ou mensagem externa. Branch feat/proximo-contato dependente do PR #1 aberto, fora da main e sem merge/force-push.


## Ordenar acompanhamento pelo último contato
O seletor de ordem oferece **Último contato mais antigo (sem data válida primeiro)**. Registros sem data válida vêm primeiro, sem inferir que houve contato; datas válidas seguem em ordem crescente, incluindo datas futuras ao final. Empates usam nome e id. A consulta não altera nem normaliza datas legadas. Atualizados recentemente continua como padrão; próximo contato conserva sua ordem própria.

Combina busca, responsável, status, segmento, agenda e período personalizado. Limpar filtros preserva a ordem escolhida e o foco na busca. Voltar do funil ou receber snapshot recalcula a tabela; o funil segue global. Um contato explicitamente confirmado reposiciona o lead após sucesso, preservando agenda/owner/status/notas/metadados. Cancelamento, rejeição ou espera não antecipam a mudança no adaptador.

Aceitação: três Selenium novos, 66 previstos com os 63 anteriores intactos: ausentes/impossíveis/datas/desempates e retorno às ordens anteriores; interseção completa/resumo/vazio/erro/limpeza pelo teclado e funil; snapshot fictício e registro de contato com cancelamento/falha/espera/sucesso e lote/estado completos. Suporte, fixtures gerais, adaptador, schema e dependências intactos. Conferir resultado/logs finais no Actions/PR #2.

Limites: UI real no Chrome com Firebase em memória, não SDK/autenticação/regras/durabilidade/concorrência Firebase reais. Nenhum contato externo é realizado. Sem backend Java existente, migração, dado real ou serviço/dependência nova. Data futura é preservada, não corrigida automaticamente; “sem data válida” indica ausência de informação confiável, não comprova ausência de contato real. Firebase Emulator e outros navegadores seguem pendentes. Branch feat/proximo-contato dependente do PR #1 aberto, fora da main e sem merge/force-push. Executar cd qa && npm install && npm test.


## Filtrar pelo último contato — 13/12/2026
O novo seletor oferece Todos os últimos contatos, Parados há mais de 7 dias e Sem data válida de último contato. Usa daysSince/validContactDate existentes: antigo exige data válida e mais de sete dias do calendário local; sete exatos, hoje, futuro e inválidos ficam fora. Sem data válida inclui ausência/vazio/impossível sem inferir ausência de contato real. Inclui todos os status; responsável/status/segmento/busca/agenda/período continuam critérios independentes. Padrão vazio preserva a consulta anterior.

Participa de Limpar filtros e do resumo; limpar conserva ordem e foco. Mantém seleção ao voltar do funil e receber snapshot; funil continua global. Contato confirmado retira lead da consulta antiga somente após sucesso; cancelamento/falha/espera mantêm estado no adaptador. Não altera schema/persistência, datas legadas, agenda, dados ou registro de atividade ao consultar.

Aceitação: três Selenium novos, 69 previstos, 66 anteriores literalmente intactos. Dia local em São Paulo quando UTC já virou, sete/oito dias, futuro/ausência/impossível e todos os status; ordens e interseção completa/período/resumo/erro/vazio/funil/limpeza por teclado; snapshot fictício e contato com cancelamento/falha/espera/sucesso, agenda/metadados/demais leads e lote/estado/escritas completos. Suporte, fixtures gerais, adaptador, dependências e asserções anteriores intactos. Sintaxe e sete consultas reais com DOM mínimo, virada de ano/bissexto e imutabilidade aprovadas localmente; conferir resultado/logs integrais no Actions/PR #2 antes de declarar regressão aprovada.

Limites: consulta local dos dados recebidos, recalculada ao renderizar; não há timer à meia-noite, notificação ou contato externo. Chrome real com Firebase em memória; não valida SDK/autenticação/regras/durabilidade/concorrência Firebase reais, calendário visual nativo ou outros navegadores. Firebase Emulator continua pendente. Sem backend Java compatível existente, migração, dados reais, serviço/dependência nova ou envio externo. Branch feat/proximo-contato, PR #2 base qa/test-automation dependente do PR #1 aberto; fora da main, sem merge/force-push.


## Regressão de navegação reconfirmada e corrigida
O primeiro Actions do filtro, SHA e03a6e74c38650f8c9d065017b2fb8bf6959c659, executou 69 cenários: 66 passaram e três anteriores falharam com ElementClickInterceptedError nas abas, cobertas pelo topbar fixo após rolar/fechar editor. Os três novos passaram. Evidência: https://github.com/Dudu02170/crm-leads-firebase/actions/runs/49163997879/job/151239179342 . A expansão da consulta expôs essa regressão; não foi alterada nenhuma asserção nem usada repetição para mascará-la.

As abas agora acompanham a rolagem abaixo dos 52px do cabeçalho, com camada 49 abaixo dele (50) e do modal (200). Mantém navegação, estado e fluxo do modal. Um Selenium adicional verifica geometria, hit test/clique nativo após rolagem em janela larga/estreita, troca de abas, modal acima delas e dados/escritas intactos. Total previsto: 70, preservando os 69 existentes. Sintaxe e consultas isoladas continuam aprovadas; tentativa de layout local não executou navegador porque o launcher Chromium disponível aponta para binário ausente. Conferir segunda regressão integral no Actions/PR #2 antes de declarar aprovado; não há validação visual/Chrome local nesta correção.


A segunda regressão, SHA 2298d3f66d066119195f82b69bf535c4c4a93d89, passou nos 69 cenários existentes; o adicional falhou ao abrir o primeiro cartão do funil, encoberto pelo topbar após trocar de tela mantendo rolagem da tabela. Geometria/clique das abas passaram antes disso. Logs: https://github.com/Dudu02170/crm-leads-firebase/actions/runs/49164670681/job/151241297087 . Trocar de aba agora inicia a tela no topo, conservando filtros/ordem/dados. O teste adicional mantém todas as asserções e acrescenta scrollY zero nas trocas; total permanece 70, com os 69 anteriores literalmente intactos. Conferir novo Actions/logs; não declarar regressão completa pelos 69/70 anteriores.


## QA-CRM-013 — Editor abria durante contato ou conclusão pendente (14/12/2026)
Reconfirmado no head d66e80f por execução isolada de openModal/saveLead reais: pendingContacts e pendingSchedules não eram consultados pelo editor. Um formulário aberto durante a espera copiava data/proximoContato antigos; após concluir a operação, salvar cidade pelo formulário reenviava o contato antigo ou recriava a agenda. A reprodução usa DOM e DB mínimos, não navegador/Firebase reais.

Correção: Editar fica desabilitado para aquele lead enquanto registrar contato ou concluir agenda estiver pendente; openModal aplica a mesma guarda, inclusive para o cartão do funil ou evento despachado. Mantém bloqueios de exclusão/salvamento e permite abrir outro lead. Após sucesso/erro, renderização existente libera a ação. Reabrir carrega os dados recebidos. Dois casos isolados antes reproduziram perda e dois após preservaram contato/agenda com funções reais e adaptadores mínimos; sintaxe aprovada.

Aceitação: dois Selenium novos, 72 previstos, preservando literalmente os 70 anteriores. Espera controlada do adaptador bloqueia tabela/evento/funil, mantém outro lead acessível, dados/escritas/lotes completos intactos; após sucesso, edição de cidade preserva contato registrado ou agenda vazia e gera só os lotes esperados. Rejeição da atividade permite reabrir com a agenda original e nenhum lote parcial. Sem mudanças em suporte, fixtures gerais, dependências, protocolo/schema ou gravação das ações; conferir regressão integral/logs no Actions/PR #2.

Limites: bloqueio local durante operações iniciadas nesta página, não detecção geral de formulário obsoleto, transação condicional ou exclusão mútua entre clientes. UI real no Chrome com Firebase em memória; não valida SDK/autenticação/regras/durabilidade/concorrência ou eventos otimistas Firebase reais. Firebase Emulator e outros navegadores continuam pendentes. Sem backend Java compatível existente, dado real, migração, serviço/dependência nova ou contato externo. Branch feat/proximo-contato, PR #2 base qa/test-automation dependente do PR #1 aberto, fora da main; sem merge/force-push.


## QA-CRM-014 — Formulário aberto reenviava campos antigos após snapshot recebido (15/12/2026)
Reconfirmado com openModal/saveLead reais e DOM/DB mínimos: após receber novo último contato ou agenda vazia, salvar cidade pelo formulário antigo sobrescrevia a data recebida ou recriava a agenda. Não constitui navegador/Firebase reais.

Correção: ao abrir edição, guarda a versão dos dez campos que o formulário pode reenviar. Antes de salvar, compara com os dados já recebidos; se algum mudou, recusa sem lote/atividade, mantém o rascunho e orienta cancelar/reabrir para conferir a versão atual. Cancelar e reabrir atualiza a referência; cadastro novo mantém fluxo anterior. Responsável, metadados, createdAt/updatedAt e outros leads não participam dessa comparação, pois não são reenviados como campos editáveis. Mantém a atualização multipath e os bloqueios existentes.

Aceitação: três Selenium novos, 75 previstos, preservando os 72 anteriores literalmente: snapshots controlados de contato/agenda com editor aberto, recusa repetida mantendo rascunho e estado/escritas/lotes completos, cancelamento/reabertura e salvamento correto; responsável/metadados/outro lead atualizados não bloqueiam edição válida e são preservados. Sonda local reproduziu dois fluxos anteriores e protegeu ambos após a correção, cobriu os dez campos e duas edições válidas; sintaxe inline/specs aprovada. Resultado integral e logs no Actions/PR #2.

Limites: verifica mudanças já recebidas antes de iniciar a gravação; não é transação condicional nem protege atualização ocorrida depois da verificação ou durante o pedido. Não mescla rascunho automaticamente; conflito persiste até cancelar/reabrir. Chrome real com Firebase em memória, sem SDK/regras/autenticação/durabilidade/concorrência ou eventos otimistas Firebase reais. Sem backend Java compatível, migração, dados reais, serviço/dependência nova ou contato externo. Branch feat/proximo-contato → qa/test-automation, dependente do PR #1 aberto e fora da main; sem merge/force-push.


## Busca por cidade na tabela de leads (16/12/2026)

Buscar pelo nome da cidade facilita a triagem regional. A tabela mostra a cidade junto ao nome quando há texto preenchido. A busca usa a mesma normalização de acentos, caixa e espaços e combina com os filtros atuais.

Aceitação — parcelas de cidade encontram os leads esperados, a combinação com status continua válida, nomes e Instagram continuam pesquisáveis e a cidade aparece como texto literal. Consultar e limpar filtros preservam leads, atividade e gravações. Um cenário Selenium novo cobre o fluxo no Chrome com Firebase em memória.


## Último contato com data legada inválida (17/12/2026)

A coluna de último contato usa a mesma validação do filtro e do indicador de dias. Texto malformado, dias impossíveis e valores de outros tipos aparecem como “—”. Datas válidas mantêm o formato dia/mês. Consultar, filtrar e limpar a busca preservam os dados armazenados.

Aceitação — a tabela continua mostrando os demais leads após receber um valor numérico ou malformado, retorna esses registros em “Sem data válida” e mantém o CRM e a atividade sem gravações durante a consulta.


## Último contato com data futura (18/12/2026)

A tabela e o funil sinalizam como “Data futura” um último contato posterior ao dia local. É possível filtrar esses registros junto com responsável, status e o restante da consulta. Datas inválidas permanecem na consulta “Sem data válida”. Consultar e limpar o filtro preservam as datas registradas e não geram gravações.


## Filtrar últimos contatos recentes (19/12/2026)

A faixa recente vai de hoje até sete dias atrás pelo calendário local, com os limites inclusivos. Datas futuras, inválidas e mais antigas ficam fora. O filtro combina com a consulta atual e preserva todos os registros.


## Instagram legado com tipo incompatível — 24/12/2026
Reconfirmado em igUrl real: número, booleano, array e objeto geram TypeError em replace, interrompendo tabela/funil. A verificação de duplicatas também chamava replace nesses valores ao salvar outro lead. Agora somente strings participam da criação do link e da comparação de handles. Textos válidos mantêm o comportamento anterior; valores incompatíveis não são convertidos em identidade nem regravados por consultar.

Aceitação: dois Selenium novos verificam tabela, funil, filtros, link textual preservado, ausência de gravações durante consultas, duplicata textual ainda recusada, cadastro/edição de outro lead com lotes/atividades esperados e valores legados intactos. Os 83 testes anteriores permanecem. UI real no Chrome com Firebase em memória; não valida SDK/regras/concorrência reais ou existência de perfil Instagram. Não abre links nem envia contatos. Sem backend Java, nova dependência, migração ou dado real. Conferir regressão completa/logs no Actions/PR #2.


## Buscar por interesse/produto — 25/12/2026
A busca da tabela inclui o campo textual Interesse/Produto, com a normalização existente de acentos, caixa e espaços nas pontas. Combina nome/Instagram/segmento/cidade/telefone com esse novo campo, sem duplicar um lead que corresponda em mais de um. Interesse legado não textual permanece armazenado e não é convertido em termo de busca. Tabela continua apresentando texto escapado; funil mantém a visão global.

Aceitação: dois Selenium novos, total previsto 87 com os 85 anteriores e asserções preservados. Cobrem acentos decompostos, interseção completa de acompanhamento/período/resumo, erro e limpeza, marcação literal, tipos legados, navegação e edição confirmada do interesse com preservação de agenda/responsável/metadados/outros leads e contagem de lotes/atividades. Consultas não geram escritas. Sintaxe e getFiltered real com DOM mínimo aprovados localmente; conferir regressão integral e logs no Actions/PR #2.

Limites: Chrome real com Firebase em memória, sem validar SDK, regras, autenticação, durabilidade ou concorrência Firebase reais. Não muda esquema, persistência, suporte, dependências ou campos de outros fluxos; sem backend Java existente, migração, dados reais ou contato externo. Branch feat/proximo-contato para qa/test-automation, PR #2 dependente do #1 aberto; fora da main.


## 26/12/2026 — Buscar notas de acompanhamento

A busca inclui notas textuais com a normalização existente de acentos/caixa/espaços externos e todos os filtros de acompanhamento. Não duplica leads que correspondam em mais de um campo, não converte notas legadas não textuais nem grava por consultar. O campo anuncia notas no rótulo/placeholder. Snapshot após edição reaplica a busca.

Aceitação: um Selenium novo, 88 previstos com os 87 anteriores intactos, cobre três formas acentuadas, interseção completa, resumo, marcação literal, números/objetos legados, limpeza sem escritas e edição confirmada com agenda/responsável/outros leads preservados. Sintaxe aprovada; conferir Actions/logs no PR #2.

Limites: Chrome real e Firebase em memória; não valida SDK/regras/autenticação/durabilidade/concorrência reais. Sem backend Java, alteração de esquema/dependências, migração ou contato externo. Branch feat/proximo-contato para qa/test-automation, PR #1 aberto; fora da main.


## 27/12/2026 — Nome Z–A na fila

A tabela oferece Nome (Z–A), com comparação pt-BR/números naturais e desempate por ID ascendente, como em A–Z. Combina filtros, preserva escolha ao limpar/navegar e não grava. Um Selenium novo cobre números 2/10, nomes iguais, busca/agenda/último contato, vazio/limpeza/foco, funil/retorno e estado/lotes/atividades intactos. Os 88 anteriores ficam preservados; 89 previstos. Sintaxe aprovada; conferir Actions/logs no PR #2. Chrome com Firebase em memória, sem SDK/regras/concorrência real, backend Java, migração, dependências ou contato externo. Branch feat/proximo-contato para qa/test-automation, PR #1 aberto; fora da main.


## 28/12/2026 — Links de WhatsApp sem extrair números de texto

A tabela gera wa.me apenas para telefone textual com dígitos e formatação usual (sinal + inicial, espaços, parênteses, pontos e hífens). Textos com letras/domínios e tipos legados não textuais não viram destinos acidentalmente; dados e busca permanecem preservados. Não valida existência, titularidade ou entrega do número.

Aceitação: um Selenium novo cobre telefones formatados, texto/identificador de grupo, números/booleanos/objetos legados e formatação sem dígitos; ordenação, consulta/limpeza e navegação sem escritas; snapshot válido restaura o link. Os 89 cenários anteriores permanecem intactos, 90 previstos. Conferir Actions/logs no PR #2.

Limites: Chrome real com Firebase em memória; não executa WhatsApp nem autenticação/regras/durabilidade Firebase reais. Sem backend Java compatível, migração ou dependência nova. Branch feat/proximo-contato para qa/test-automation, dependente do PR #1 aberto; fora da main.


## 29/12/2026 — Filtrar presença de link de WhatsApp

A tabela oferece Todos os links, Com link e Sem link, reutilizando waUrl para manter a consulta coerente com a apresentação. Combina busca, responsável, status, segmento, agenda, período, último contato e ordenação/resumo. Seleção permanece ao navegar e acompanha snapshot/edição confirmada; Limpar filtros remove o critério sem perder a ordenação. Tipos legados não textuais continuam intactos, na consulta Sem link. Funil mantém visão global.

Aceitação: dois Selenium novos, 92 previstos com os 90 anteriores intactos, cobrem telefones formatados e tipos incompatíveis/sem dígitos, interseção completa/resumo/vazio, limpeza/foco, navegação, ausência de escritas por consulta, snapshot válido e edição de telefone com agenda/responsável/metadados/outros leads preservados e um lote/atividade de edição. Sintaxe e consultas locais do getFiltered real; conferir Actions e logs no PR #2.

Limites: link gerado não comprova existência, titularidade ou entrega do número. Não abre links nem envia contatos. Chrome real com Firebase em memória, sem SDK/regras/auth/durabilidade/concorrência reais, backend Java, migração ou dependência nova. Branch feat/proximo-contato para qa/test-automation, dependente do PR #1 aberto; fora da main.


## 30/12/2026 — Instagram sem converter texto em destino

igUrl agora aceita somente identificador simples com letras ASCII/dígitos/ponto/sublinhado e @ opcional inicial, com ao menos um caractere além de pontos. URL, espaço interno, @ interno/duplicado e tipos incompatíveis não viram links. Mantém texto armazenado, busca, formulário e duplicatas; não valida existência/titularidade de perfil.

Aceitação: um Selenium novo confere tabela/funil, ordenação/limpeza sem escritas e recuperação por snapshot preservando outros dados. Os 92 cenários anteriores ficam intactos, 93 previstos. Sintaxe e sonda com cinco reproduções/recusas e três positivos aprovadas; conferir Actions/logs.

Chrome com Firebase em memória e dados fictícios, sem abrir Instagram, autenticação/regras/durabilidade Firebase reais, backend Java, migração ou dependências novas. Branch feat/proximo-contato para qa/test-automation, PR #2 depende do #1 aberto; fora da main.


Regressão 52819177873: 92/93 passaram; a asserção anterior de texto literal detectou que identificador textual sem link havia desaparecido da tabela. Corrigida a aplicação: tabela/funil exibem texto escapado sem âncora para esses valores. Asserções e os 93 cenários preservados; nova validação integral necessária.


## 31/12/2026 — Agenda dos próximos 30 dias

O seletor de próximos contatos oferece intervalo de hoje até hoje +29 dias, ambos inclusivos, pelo calendário local. Não corresponde a mês civil. Combina os filtros e o período manual existentes, acompanha snapshot/navegação e é removido por Limpar filtros sem perder a ordenação. Consultar não grava dados.

Aceitação: três Selenium novos cobrem bordas, ontem/fora/ausência/data impossível, virada de ano e fevereiro bissexto em São Paulo, interseção/resumo/vazio/limpeza/foco, funil global e atualização do snapshot. Os 93 anteriores permanecem intactos; 96 previstos. Conferir Actions e logs no PR #2.

Chrome com Firebase em memória e dados fictícios; sem autenticação/regras/durabilidade/concorrência Firebase reais, backend Java, migração, dependência nova ou contato externo. Branch feat/proximo-contato para qa/test-automation, dependente do PR #1 aberto; fora da main.


## 01/01/2027 — Revisar datas inválidas de próximo contato

A agenda oferece Data de próximo contato inválida para valores informados que não passam por validContactDate. Exclui ausente/null/texto vazio; inclui datas impossíveis/formato incompatível e tipos legados não textuais. Sem próximo contato conserva seu comportamento anterior. Combina busca/período/ordem, acompanha snapshot/navegação e limpeza; não converte, repara ou grava dados.

Aceitação: um Selenium novo cobre quatro inválidos, ausências e data válida, interseção com busca/período, funil global, limpeza/foco/ordem e snapshot corrigido com estado/escritas completos preservados. Os 96 anteriores ficam intactos; 97 previstos. Conferir Actions/logs no PR #2.

Chrome com Firebase em memória e dados fictícios; sem Firebase/SDK/regras/autorização/concorrência reais, backend Java, migração, dependência nova ou contato externo. Branch feat/proximo-contato para qa/test-automation, dependente do PR #1 aberto; fora da main.
