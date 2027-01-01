# CRM de Leads com Firebase

CRM web para uma equipe comercial organizar a prospecção de clientes pelo Instagram e pelo WhatsApp. Substituiu uma ferramenta paga e atualiza em tempo real para toda a equipe.

> Versão de portfólio: o nome da empresa e as credenciais do Firebase foram removidos.

## Funcionalidades

- **Leads** em tabela com busca e filtros por status e por segmento, mostrando responsável, interesse, data do último contato e **dias parado** (com alerta de cor quando o lead esfria).
- **Próximo contato:** data opcional por lead, exibida na tabela e no funil como Hoje, Atrasado ou Agendado. Filtros de hoje/atrasados, futuros e sem agendamento combinam com status, segmento e busca. Limpar a data remove o agendamento. A ordenação opcional por próximo contato coloca as datas mais antigas primeiro e os leads sem agenda ao final; a ordenação recente continua como padrão.
- **Resumo da fila:** quantidade de leads da consulta em relação ao total, dividida entre agendamentos atrasados, para hoje, futuros e ausentes/inválidos. **Limpar filtros** restaura a consulta completa sem perder a ordenação escolhida; não altera dados nem envia contatos.
- **Responsável:** filtro na tabela por nome cadastrado ou Sem responsável, combinado com busca, status, segmento, agenda e ordenação. Consulta não grava; opções acompanham os leads recebidos. O filtro vale para a tabela, enquanto o funil mantém a visão completa.
- **Funil Kanban:** Prospect → Primeiro contato → Em contato → Catálogo enviado → Em fechamento → Fechado / Perdido.
- **Atalhos de contato:** links diretos para o WhatsApp (`wa.me`) e para o perfil do Instagram do lead.
- **Contato feito hoje:** ação com confirmação na tabela para registrar um contato já realizado, mantendo o próximo agendamento, responsável, status e notas. Não envia mensagem ao cliente.
- **Atividade da equipe:** registro em tempo real de quem criou, editou ou moveu cada lead.
- **Estratégia:** roteiro de captação no Instagram em 5 etapas (encontrar, engajar, abordar, cadência de follow-up e segmentos-alvo), para padronizar o trabalho do time.
- **Login e cadastro** de usuários com Firebase Authentication.

## Como rodar

1. Crie um projeto no [Firebase](https://console.firebase.google.com) com **Authentication (e-mail e senha)** e **Realtime Database**.
2. No `index.html`, preencha o objeto `firebaseConfig` com os dados do seu app da Web.
3. Configure as regras do Realtime Database para permitir leitura e escrita só para usuários logados.
4. Abra com um servidor estático (`npx serve .`) ou publique com `firebase deploy --only hosting`.

## Tecnologias

JavaScript · HTML · CSS · Firebase Authentication · Firebase Realtime Database · Firebase Hosting

## Autor

**Eduardo Consul** · [LinkedIn](https://www.linkedin.com/in/eduardo-consul/) · [GitHub](https://github.com/Dudu02170)

Editar um lead mantém seu responsável atual, inclusive quando está sem responsável. A atribuição automática ao usuário conectado ocorre somente no cadastro; o histórico registra quem realizou cada edição. O formulário atual não oferece reatribuição de responsável.

O filtro de status inclui **Em fechamento**, como o editor, o funil e os indicadores. Permite acompanhar essa etapa com os filtros de responsável, próximo contato, segmento e busca, sem confundi-la com Fechado.

Editar um lead sem data de último contato mantém o campo vazio; revisar cidade, notas ou agenda não registra um contato implicitamente. Limpar a data e salvar também permanece vazio ao reabrir. Para registrar um contato realizado, informe a data ou use **Contato feito hoje**. Novos leads mantêm o preenchimento inicial com hoje local.

Ao editar um lead com status textual antigo fora das opções atuais, o editor mantém esse valor. Alterar cidade, notas ou agenda não apaga a etapa; escolher um status conhecido a substitui explicitamente. A opção antiga vale somente para o lead aberto e não aparece no cadastro de um novo lead. O funil e os filtros continuam com as etapas fixas existentes.

A busca por nome, @handle e segmento ignora acentos, maiúsculas e espaços nas pontas. Um termo só de espaços mostra a consulta completa dos demais filtros. Os textos originais são preservados; pontuação e espaços internos continuam significativos. Buscar não altera leads nem registra atividades.

Leads com status legado continuam consultáveis pelo filtro de status e aparecem em **Outros status** no funil, com seu valor original. Registros sem status definido também permanecem visíveis nesse agrupamento. A consulta não converte nem regrava etapas; mudar para uma etapa conhecida continua sendo uma edição explícita.

O filtro **Próximos 7 dias (inclui hoje)** mostra os agendamentos de hoje até seis dias depois, pelo calendário local, combinando os demais critérios e o resumo. Não inclui atrasados nem datas inválidas e não altera os leads. A janela é recalculada ao renderizar a consulta; não envia lembretes ou mensagens automaticamente.

Os campos **Próximo contato de/Até** permitem consultar um período personalizado, com limites inclusivos e independentes, combinando agenda e demais filtros. Datas inválidas/ausentes não entram quando há limite. Período invertido informa erro; corrigir ou **Limpar filtros** recupera a consulta, mantendo a ordenação. Funil continua global; consultar não altera leads nem registra contatos.

A ordem **Último contato mais antigo (sem data válida primeiro)** ajuda a revisar a fila de acompanhamento: registros sem data confiável primeiro, depois datas válidas crescentes, com desempate por nome/id. Combina todos os filtros e mantém a escolha ao limpar a consulta ou voltar do funil. Registrar explicitamente um contato reposiciona o lead após sucesso, sem alterar seu próximo agendamento. Consultar não grava nem envia mensagens; datas legadas não são corrigidas automaticamente. A ordem padrão continua sendo Atualizados recentemente.


O filtro **Último contato** permite consultar **Parados há mais de 7 dias** (oito dias ou mais pelo calendário local) ou **Sem data válida de último contato**. Inclui todos os status e combina com os demais critérios, agenda e período; datas futuras não contam como paradas. Sem data válida indica informação ausente/inválida, não comprova ausência de contato. Limpar filtros preserva a ordem. Registrar um contato com sucesso retira o lead da consulta de parados; consultar não grava nem envia mensagens.

As abas de navegação permanecem visíveis logo abaixo do cabeçalho durante a rolagem, permitindo voltar entre tabela e funil após fechar o editor. O modal continua acima das abas.

Ao trocar de tela pelas abas, a visualização começa no topo para não deixar cartões ou o início da tabela escondidos sob o cabeçalho. Filtros e ordenação continuam preservados.


Durante **Contato feito hoje** ou **Concluir agendamento**, o editor daquele lead fica temporariamente bloqueado na tabela e no funil. Ao terminar a operação, reabrir o editor usa os dados recebidos, evitando que um formulário aberto durante a espera reverta o contato ou recrie uma agenda concluída. Outros leads continuam disponíveis. O bloqueio vale nesta página; não coordena edições em outros clientes.


Se um campo editável do lead mudar nos dados recebidos enquanto o editor estiver aberto, salvar é bloqueado para evitar reenviar valores antigos. O rascunho fica disponível para consulta; cancele e reabra o lead para conferir os dados atuais antes de editar novamente. Mudanças apenas de responsável/metadados continuam preservadas. A verificação ocorre antes da gravação e não substitui controle transacional entre clientes.


A busca da tabela também encontra texto de **Interesse / Produto**, com ou sem acentos e diferenças de caixa. Combina os filtros de acompanhamento e não duplica leads encontrados por mais de um campo. Valores legados não textuais são preservados; consultar não altera dados nem registra contato.


O filtro **Link de WhatsApp** separa leads com ou sem o link gerado na tabela e combina com a fila de acompanhamento. Usa os mesmos critérios de telefone da apresentação; não verifica existência/titularidade do número nem abre ou envia mensagens. A seleção permanece na navegação e acompanha os dados recebidos e edições confirmadas; **Limpar filtros** remove também esse critério. Consultar não grava.
