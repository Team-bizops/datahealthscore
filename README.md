# Data Health Score · BizOps RankMyApp

Painel do Data Health Score lido direto da API do HubSpot.

## Como funciona
- `netlify/functions/dhs-run.mjs` (segundo plano, até 15 min): lê empresas, contatos, negócios, leads (SDRs e Executivos),
  clientes e contratos RMApp e grupos RMAds pela API do HubSpot, calcula os IDPs e grava em Netlify Blobs (`dhs`).
- `netlify/functions/dhs-agendado.mjs`: dispara a medição todo dia às 06:00, 12:00 e 16:00 (Brasília).
- `netlify/functions/dhs-fechamento.mjs`: fechamento mensal, todo dia às 00:05 (Brasília); ver abaixo.
- `netlify/functions/dhs-api.mjs`: `/api/data`, `/api/history`, `/api/fechamentos`, `/api/status`, `/api/lista`, `/api/run` (botão "Atualizar agora").
- `public/index.html`: o painel.
- Regras e pesos: `netlify/functions/lib/rules.mjs` e `lib/config.mjs`.

## Variáveis de ambiente (Netlify > Project configuration > Environment variables, escopo Functions)
- `HUBSPOT_TOKEN` (obrigatória, marcar como secreta): token do Private App, só leitura.
  Escopos: crm.objects.contacts.read, crm.objects.companies.read, crm.objects.deals.read, crm.objects.leads.read,
  crm.objects.custom.read, crm.schemas.custom.read, crm.schemas.contacts.read, crm.schemas.companies.read, crm.schemas.deals.read.
- `GRUPOS_OBJECT` (opcional): objeto do HubSpot usado como "grupo" de RMAds. Padrão: `p44530090_campanhas_rmads`.

## Deploy
Conectado ao Netlify (projeto bizops-datahealthscore): cada commit na branch main publica o painel.
Depois do primeiro deploy, abra o painel e clique em "Atualizar agora".

## Revisão de duplicidade no painel

Nas listas UNI-01, UNI-02 e UNI-03, o botão "Revisar grupo" grava a decisão da BizOps em /api/revisao (código em DHS_REVISAO_CODIGO). Na medição seguinte, os registros aprovados entram na faixa "Aprovado na revisão" e a automação do n8n executa; os marcados como outra empresa saem da duplicidade e são renomeados.

## Fechamento mensal

Mesmo modelo do HubScore: o mês fecha, o resultado é congelado e o mês seguinte abre.

- Resultado do mês = última medição feita dentro do mês (horário de Brasília): DHS da base inteira e em uso, média, pior dimensão e as 5 dimensões.
- `public/data/fechamentos.json`: meses fechados versionados no repositório. Têm prioridade e não são alterados. Novembro/2026 (82,5%) foi registrado aqui retroativamente, a partir da medição de 30/11/2026 16:05.
- `netlify/functions/dhs-fechamento.mjs` (todo dia 00:05 Brasília) e o início de cada medição chamam `fecharMeses` (`lib/fechamento.mjs`): grava `fechamentos/AAAA-MM` no Netlify Blobs para cada mês anterior ainda sem fechamento. Uma chave existente nunca é regravada; se o dia 1º falhar, a execução seguinte fecha o mês.
- `/api/fechamentos`: meses fechados (repositório + Blobs) e o mês corrente em aberto (`aberto`, da medição mais recente).
- Painel: card "Evolução mensal — meses fechados" com gráfico e tabela por mês.
- Para congelar um fechamento automático também no repositório, copie o JSON de `/api/fechamentos` para `public/data/fechamentos.json`.
