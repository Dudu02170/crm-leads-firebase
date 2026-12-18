# Regressão CRM
Node.js 22+, Chrome, JavaScript e Selenium.
```sh
cd qa
npm install
npm test
```
Vinte e um cenários: credencial inválida, busca/filtros combinados, criação sem sobrescrever leads existentes, duplicata de Instagram, edição/funil, exclusão/cancelamento e quatro regressões de próximo contato.
O servidor local substitui os scripts externos do Firebase por um adaptador em memória. As telas, validações e renderização continuam sendo as reais do index.html.
Apenas no sandbox: qa@example.test / SenhaQA123!. Todos os dados são fictícios.
Não mede regras de segurança, autenticação real, durabilidade ou concorrência do Firebase. Para esses casos é necessária uma suíte posterior com Firebase Emulator.
Evidências nas falhas e JUnit ficam em reports/. CI executa em PRs. Não usa credenciais reais.

## Próximo contato
Editar um lead permite informar uma data opcional. A tabela e o funil distinguem Hoje, Atrasado e Agendado usando o dia local do navegador. A consulta por agenda combina com busca/status/segmento, sem gravar dados ou atividade. Leads antigos sem o campo continuam sem agendamento; não há migração. Limpar o campo e salvar remove a data; cancelar descarta o rascunho.

As quatro regressões novas verificam cadastro com data, edição e retorno do funil à tabela, hoje/atrasados/futuros/sem data com filtros combinados, preservação dos leads preexistentes, cancelamento e remoção da data. Um segmento legado fora das opções fixas deve permanecer preservado ao editar.

Os campos de data recebem valores ISO por DOM e eventos input/change; a suíte não valida o calendário visual do navegador. Datas relativas são calculadas pelo relógio local do Chrome, sem congelar o relógio ou invocar funções internas. Salvar e reabrir verifica o estado do adaptador em memória, não durabilidade do Firebase real após recarga.

## Fila de próximos contatos
Selecionar Próximo contato (mais antigo primeiro) ordena a tabela pelas datas válidas em ordem crescente. Sem agenda válida, o lead fica ao final. Empates usam nome (pt-BR, sem diferenciar caixa) e identificador; a opção Atualizados recentemente mantém o comportamento anterior e é o padrão. Ordenar combina com os filtros e não grava dados. A opção permanece selecionada ao voltar do funil e ao salvar uma edição, que reposiciona o lead na fila.

Duas regressões adicionais verificam a ordem exata de atrasado/hoje/futuro/sem agenda, a combinação com filtros e o retorno à ordem recente sem gravações; e o desempate por nome/id com reposicionamento após reagendar ou limpar uma data. Todos os leads e agendamentos desses cenários são preparados pelo formulário real, usando o adaptador de persistência já documentado.

## Registrar contato realizado
Na tabela, Contato feito hoje pede confirmação e atualiza somente a data do último contato e updatedAt. Preserva a agenda, responsável, status, notas e os outros leads; registra a atividade da pessoa conectada. O botão fica bloqueado durante a gravação e quando o último contato já é hoje. Cancelar não grava. Falha na gravação do lead apresenta erro e libera nova tentativa. Não realiza contato externo.

Três novas regressões cobrem confirmação com agenda preservada, bloqueio durante envio, cancelamento, lead sem agenda e falha seguida de recuperação. No adaptador QA, __qaHoldNextLeadWrite e __qaReleaseLeadWrite permitem segurar/liberar uma gravação sem sleep fixo; __qaFailNextLeadWrite rejeita a próxima atualização de lead. Não alteram a implementação da ação nem são integração Firebase. A injeção de erro cobre o caminho do lead e, com __qaFailNextActivityWrite, o caminho de atividade. Na ação de contato, os dois são enviados em uma única atualização multipath.

## Atualização conjunta do contato e da atividade
QA-CRM-001: a versão 0d7108f atualizava a data antes de gravar a atividade; uma falha nesta segunda etapa deixava contato sem atividade. A ação agora reserva a chave da atividade sem gravar e envia três caminhos no mesmo `db.ref().update`: data e updatedAt do lead, mais o novo registro de atividade. Não substitui o lead inteiro nem altera outras coleções.

O adaptador QA prepara todas as alterações em uma cópia e só publica após verificar as falhas injetadas. `__qaAtomicUpdates` registra cada chamada multipath aceita; `__qaWrites` lista seus caminhos, não o número de requisições de rede. A nova regressão rejeita o caminho da atividade, exige dados/atividade intactos, verifica nova tentativa bem-sucedida e confere os três caminhos em uma única chamada. As vinte regressões anteriores continuam ativas, com as asserções de caminhos atualizadas para o novo formato de escrita.

Contrato da API consultado: https://firebase.google.com/docs/database/web/read-and-write#update_specific_fields (atualização simultânea de vários caminhos). Essa documentação não substitui execução com SDK/Emulator real: regras, eventos otimistas e persistência/concorrência reais continuam fora da suíte. Criar/editar/excluir lead ainda usa os fluxos anteriores; esta correção se limita a Contato feito hoje.

## Concluir agendamento vencido explicitamente
Após registrar contato hoje, a tabela oferece Concluir agendamento se a agenda é de hoje ou atrasada. Confirmação limpa somente proximoContato, atualiza updatedAt e registra a atividade numa atualização multipath. Preserva o contato realizado e demais dados. Agenda futura não é removida; cancelar não grava. Durante o envio o botão bloqueia repetição, e falhas liberam nova tentativa.

Três cenários adicionais (total: 24 Selenium) percorrem a UI real com Firebase em memória: cancelamento/sucesso com espera e preservação, rejeição de lead/atividade seguida de recuperação e condições de exibição para agenda ausente/futura/vencida/hoje. O adaptador e os 21 cenários anteriores foram preservados. O calendário é o local do Chrome. Não valida Firebase real, concorrência ou durabilidade e não há backend Java neste produto. Evidência final no Actions do PR #2. Execução local do navegador permanece limitada pelo ambiente; sintaxe e diff --check podem ser verificados localmente.

## Texto literal nos campos e atividades
QA-CRM-002: nomes, notas, interesses e segmentos com <, >, &, aspas ou marcação devem permanecer texto, sem alterar a estrutura da tabela/funil/opções. As opções usam Option; campos renderizados são escapados. O formulário e os dados do lead mantêm os valores originais, sem migração. Novas frases de atividade escapam os nomes/status dentro do negrito do sistema; o histórico reconstrói apenas strong sem atributos e apresenta outras marcações como texto.

Dois novos cenários Selenium (total vigente: 26) usam o formulário real com textos marcados, interesse semelhante a tag, Instagram com aspas e segmento legado. Verificam tabela, funil, filtro, atividade, reabertura, dados preservados e ausência de elementos/atributos fornecidos. Um cenário prepara atividade legada fictícia pelo adaptador, preserva negrito e comprova que a consulta não regrava. Os 24 testes anteriores e o Firebase em memória não foram modificados. Não é integração real ou auditoria completa de segurança/URLs/IDs. Evidência final no Actions do PR #2; sintaxe e diff --check locais.

## Salvamento conjunto de lead e atividade
QA-CRM-003 amplia o contrato multipath para criação/edição: reserva as chaves sem gravar e envia os dados e a atividade na mesma chamada. Edição atualiza campos específicos, preservando dados desconhecidos e createdAt; criação mantém sua chave própria. O modal informa Salvando... e bloqueia controles/fechamento/troca de registro durante a espera. Erro mantém rascunho aberto e libera nova tentativa; sucesso fecha o modal.

Dois novos cenários Selenium, total vigente 28, exercitam cadastro com falha de atividade, espera e repetição bloqueadas, recuperação sem duplicata; e edição com rejeição de lead/atividade, rascunho e campos legados preservados. As 26 regressões anteriores permanecem ativas. Asserções que mediam um update do nó inteiro passam a conferir os doze caminhos de edição, e o cenário de contato mede o lote adicional relativo à preparação. Não houve mudança do adaptador nem remoção das asserções de dados. Firebase em memória não comprova SDK/regras ou durabilidade reais. A exclusão foi tratada em QA-CRM-004, descrita abaixo. Sintaxe/diff --check locais; validação completa no Actions do PR #2.

## Exclusão conjunta com atividade
QA-CRM-004: exclusão confirmada envia a remoção do lead (null) e a nova atividade em um só update multipath. Falha preserva lead/histórico e apresenta erro, com retry. Durante espera o botão mostra Removendo... e bloqueia ações sobre o registro, inclusive abertura do editor pelo funil. Não remove outros leads ou atividades anteriores.

Dois cenários Selenium novos, total vigente 30, cobrem rejeição de lead/atividade e recuperação; espera, repetição/edição bloqueadas, preservação de outro lead/histórico e um lote com exatamente dois caminhos. Os 28 testes anteriores, a confirmação/cancelamento existente e o adaptador foram mantidos. Firebase em memória não comprova SDK/regras, durabilidade ou concorrência reais. Sintaxe/diff --check locais; resultado final no Actions do PR #2.


QA-CRM-005: três regressões de calendário local adicionais (33 cenários no total) controlam relógio/fuso do Chrome via CDP antes de carregar a aplicação. Verificam novo lead à noite em São Paulo, ontem em UTC+14 e o limite de sete dias na mudança do horário de verão de Nova York. Mantêm a interface e o adaptador existentes; não são testes de relógio/servidor Firebase real. Datas por ISO no controle, sem testar o seletor visual do navegador.

## Filtro de responsável
Total vigente: 36 Selenium, com os 33 anteriores intactos. Três novos cenários verificam interseção com busca/status/segmento/agenda/ordenação; ausência, nome literal e marcação segura; seleção preservada entre telas/eventos de dados e limpeza quando a última ocorrência desaparece. Fixture somente em ?qaOwners=mixed, sem alterar os cenários padrão. Compara leads/atividades e gravações para confirmar consulta sem escrita. Atualizações emitidas pelo adaptador QA são dados fictícios em memória, sem Firebase/concorrência reais. Sem backend Java; limites e critérios em CONTINUITY.md. Resultado/JUnit no Actions/PR #2.

## Responsável preservado ao editar
QA-CRM-006: total vigente 39 Selenium (36 anteriores + três). Edição não envia owner; criação mantém atribuição automática ao autor. Cobertura: responsável/fila/agenda preservados e cadastro; ausência/vazio/texto literal; rejeição da atividade e retry com mudança de responsável durante espera no adaptador. Helper de caminhos e contagem de lote ajustados para onze campos editados mais uma atividade, com proibição explícita de owner. Demais asserções mantidas. Fixture mista, servidor, contrato Firebase em memória e dependências inalterados; evento isolado não é integração/concorrência Firebase real. Critérios/limites em CONTINUITY.md e evidência final no PR #2/Actions.

## Fila de leads em fechamento
QA-CRM-007: 41 Selenium no total, com 39 anteriores e dois novos. Verificam status selecionável, distinção de Fechado e mudança de etapa pelo editor; interseção com responsável/agenda/segmento/busca/ordenação, estado vazio e seleção preservada ao voltar do funil. Comparam leads/atividade/gravações para consulta sem escrita. Interface real e Firebase em memória, fixture/dependências/suporte inalterados; não é integração Firebase real. Critérios em CONTINUITY.md; evidência final no Actions/PR #2.

## Editor após remoção recebida
QA-CRM-009: Salvar recusa editar um lead que já não existe no snapshot local, informa a remoção e conserva o rascunho até cancelar. Não transforma edição em cadastro. Dois novos cenários (46 Selenium no total, 44 anteriores intactos) cobrem tabela/funil, repetição sem escrita, preservação de todos os campos/demais leads e continuidade por outro editor ou cadastro explícito. Adaptador, suporte e dependências inalterados; exclusão é evento fictício em memória antes do envio, não concorrência Firebase real. A proteção não cobre remoção depois de iniciar a gravação. Critérios e pendência de Firebase Emulator em CONTINUITY.md; evidência final no PR #2/Actions.

## Resumo da fila consultada
49 Selenium previstos (46 anteriores + três novos): contagens por agenda na interseção dos filtros, limpeza pelo teclado preservando ordenação/foco e zero escrita; datas ausentes/inválidas e consulta vazia; snapshot no funil e reagendamento explícito. Usa o Chrome e o Firebase em memória existentes, sem alterar fixtures gerais, suporte, dependências ou asserções anteriores. Critérios/limites em CONTINUITY.md; resultado e logs finais no Actions/PR #2. Não é integração Firebase real.

## Status textual legado no editor (QA-CRM-010)
51 Selenium previstos: dois novos e os 49 anteriores intactos. Status fora das opções fixas é preservado por opção temporária literal, removida ao abrir outro lead/cadastro. Verificam cancelamento, edição/falha/retry, registro/lote completos e demais leads; marcação/aspas sem criar HTML, dois legados sem vazamento, mudança explícita e padrão Prospect. Suporte, fixtures gerais, adaptador e dependências inalterados. Não valida Firebase real nem acrescenta etapas ao funil/filtros. Critérios/limites em CONTINUITY.md; resultado/logs no Actions/PR #2.

## Busca sem acentos (QA-CRM-011)
53 Selenium previstos: dois novos com nomes compostos/decompostos, segmento, @handle, espaços nas pontas, interseção dos filtros e resumo; consulta vazia, texto literal, ida ao funil/snapshot e limpeza com foco/ordem. Comparam estado completo e gravações, mantendo os 51 anteriores e o adaptador. Critérios e limites em CONTINUITY.md; conferir logs finais do Actions/PR #2. Firebase permanece simulado em memória.

## Status legados na consulta e no funil (QA-CRM-012)
Dois Selenium novos, 57 previstos com os 55 anteriores preservados, cobrem status literal no filtro/funil/editor, ausência/vazio sem omissão, filtros combinados, edição explícita e snapshots fictícios que conservam/removem opção e coluna adicional. Conferem estado, atividades e lotes; suporte/fixtures/adaptador/dependências intactos. Funil global e filtros só na tabela; sem migração/cadastro de etapas. Critérios/limites em CONTINUITY.md e resultado/logs no Actions/PR #2.

## Fila dos próximos sete dias
Três Selenium novos (60 previstos, 57 anteriores intactos) cobrem hoje e seis dias seguintes, bordas/fora/ausência/datas impossíveis, combinação dos filtros/resumo/vazio/limpeza e hoje local em São Paulo nas viradas de ano/fevereiro bissexto. Snapshot no funil recalcula lista ao voltar. Dados/atividades/gravações/lotes completos conferidos. Firebase em memória; suporte/fixtures gerais/adaptador/dependências intactos. Critérios/limites em CONTINUITY.md; conferir Actions/PR #2.

## Período de próximos contatos
Três Selenium novos, 63 previstos com os 60 anteriores intactos: datas inclusivas/limites independentes e inválidos, interseção com toda a fila, erro sem resultado obsoleto/limpeza por teclado, retorno/snapshot no funil e reagendamento explícito. Conferem leads/atividades/escritas/lotes completos. Critérios em CONTINUITY.md; execução/logs no Actions/PR #2. Datas nativas via ISO/eventos no Chrome, Firebase em memória; sem calendário visual, Firebase/SDK/regras/durabilidade/concorrência reais ou mensagens externas.


## Ordenação pelo último contato
Três Selenium novos (66 previstos, 63 anteriores intactos) cobrem datas ausentes/impossíveis primeiro, datas válidas crescentes e desempates estáveis; ordens existentes, filtros/período/resumo/limpeza pelo teclado e retorno do funil; snapshot fictício e contato explícito com cancelamento/falha/espera/sucesso, preservando agenda e dados completos. Comparador real isolado validado localmente para ordem, imutabilidade, ano e bissexto; não constitui navegador. Sintaxe app/specs aprovada. Resultado/logs integrais no Actions/PR #2. Firebase em memória; sem integração real, mensagens externas, Java/backend, migração ou dependências novas. Critérios e limites em CONTINUITY.md.


## Filtro de último contato
Três Selenium novos, 69 previstos com os 66 anteriores literalmente intactos: dia local quando UTC já virou, limite sete/oito dias, futuros/ausentes/impossíveis, todos os status, ordens, interseção completa/período/resumo/vazio/funil e limpeza pelo teclado; snapshot fictício e contato explícito com cancelamento/falha/espera/sucesso e preservação de agenda/estado/escritas/lotes completos. Sintaxe e sete consultas da função real com DOM mínimo aprovadas localmente, incluindo virada de ano e bissexto; não constituem navegador. Conferir resultado/logs integrais no Actions/PR #2. Firebase em memória, sem integração real, backend Java existente, serviços/dependências novas ou envio externo. Critérios e limites em CONTINUITY.md.


## Regressão de navegação reconfirmada e corrigida
O primeiro Actions do filtro, SHA e03a6e74c38650f8c9d065017b2fb8bf6959c659, executou 69 cenários: 66 passaram e três anteriores falharam com ElementClickInterceptedError nas abas, cobertas pelo topbar fixo após rolar/fechar editor. Os três novos passaram. Evidência: https://github.com/Dudu02170/crm-leads-firebase/actions/runs/49163997879/job/151239179342 . A expansão da consulta expôs essa regressão; não foi alterada nenhuma asserção nem usada repetição para mascará-la.

As abas agora acompanham a rolagem abaixo dos 52px do cabeçalho, com camada 49 abaixo dele (50) e do modal (200). Mantém navegação, estado e fluxo do modal. Um Selenium adicional verifica geometria, hit test/clique nativo após rolagem em janela larga/estreita, troca de abas, modal acima delas e dados/escritas intactos. Total previsto: 70, preservando os 69 existentes. Sintaxe e consultas isoladas continuam aprovadas; tentativa de layout local não executou navegador porque o launcher Chromium disponível aponta para binário ausente. Conferir segunda regressão integral no Actions/PR #2 antes de declarar aprovado; não há validação visual/Chrome local nesta correção.


A segunda regressão, SHA 2298d3f66d066119195f82b69bf535c4c4a93d89, passou nos 69 cenários existentes; o adicional falhou ao abrir o primeiro cartão do funil, encoberto pelo topbar após trocar de tela mantendo rolagem da tabela. Geometria/clique das abas passaram antes disso. Logs: https://github.com/Dudu02170/crm-leads-firebase/actions/runs/49164670681/job/151241297087 . Trocar de aba agora inicia a tela no topo, conservando filtros/ordem/dados. O teste adicional mantém todas as asserções e acrescenta scrollY zero nas trocas; total permanece 70, com os 69 anteriores literalmente intactos. Conferir novo Actions/logs; não declarar regressão completa pelos 69/70 anteriores.


## QA-CRM-013 — Edição durante operação pendente
Dois Selenium adicionais (72 previstos, 70 anteriores literalmente preservados) verificam bloqueio de Editar/evento/funil enquanto contato ou conclusão aguardam o adaptador, outro lead acessível, nenhuma escrita extra, liberação e valores atuais após sucesso, edição posterior sem reverter data/agenda, lotes completos e recuperação após rejeição. Sintaxe aprovada; funções openModal/saveLead reais reproduziram os dois defeitos isoladamente antes e preservaram os dados após a guarda, com DOM/DB mínimos (não navegador). Conferir resultado/logs integrais no Actions/PR #2. Bloqueio local não cobre clientes concorrentes ou toda edição obsoleta. Chrome real com Firebase em memória; sem Firebase/SDK/regras reais, backend Java, dados/serviços/dependências novos. Critérios e limites em CONTINUITY.md.


## QA-CRM-014 — Formulário aberto reenviava campos antigos após snapshot recebido (15/12/2026)
Reconfirmado com openModal/saveLead reais e DOM/DB mínimos: após receber novo último contato ou agenda vazia, salvar cidade pelo formulário antigo sobrescrevia a data recebida ou recriava a agenda. Não constitui navegador/Firebase reais.

Correção: ao abrir edição, guarda a versão dos dez campos que o formulário pode reenviar. Antes de salvar, compara com os dados já recebidos; se algum mudou, recusa sem lote/atividade, mantém o rascunho e orienta cancelar/reabrir para conferir a versão atual. Cancelar e reabrir atualiza a referência; cadastro novo mantém fluxo anterior. Responsável, metadados, createdAt/updatedAt e outros leads não participam dessa comparação, pois não são reenviados como campos editáveis. Mantém a atualização multipath e os bloqueios existentes.

Aceitação: três Selenium novos, 75 previstos, preservando os 72 anteriores literalmente: snapshots controlados de contato/agenda com editor aberto, recusa repetida mantendo rascunho e estado/escritas/lotes completos, cancelamento/reabertura e salvamento correto; responsável/metadados/outro lead atualizados não bloqueiam edição válida e são preservados. Sonda local reproduziu dois fluxos anteriores e protegeu ambos após a correção, cobriu os dez campos e duas edições válidas; sintaxe inline/specs aprovada. Resultado integral e logs no Actions/PR #2.

Limites: verifica mudanças já recebidas antes de iniciar a gravação; não é transação condicional nem protege atualização ocorrida depois da verificação ou durante o pedido. Não mescla rascunho automaticamente; conflito persiste até cancelar/reabrir. Chrome real com Firebase em memória, sem SDK/regras/autenticação/durabilidade/concorrência ou eventos otimistas Firebase reais. Sem backend Java compatível, migração, dados reais, serviço/dependência nova ou contato externo. Branch feat/proximo-contato → qa/test-automation, dependente do PR #1 aberto e fora da main; sem merge/force-push.
