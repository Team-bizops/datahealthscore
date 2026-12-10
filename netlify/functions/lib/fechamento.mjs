// Fechamento mensal do Data Health Score (mesmo modelo do HubScore: fecha o mês, congela e abre o próximo).
//
// - Fechamentos versionados no repositório: public/data/fechamentos.json (têm prioridade e nunca são sobrescritos).
// - Fechamentos automáticos: Netlify Blobs, chave fechamentos/AAAA-MM. Gravados uma única vez; se a chave já existe,
//   nada é alterado.
// - O resultado do mês é a última medição feita dentro do mês, no horário de Brasília.
import SEED from '../../../public/data/fechamentos.json';

// Primeiro mês com fechamento. Outubro/2026 ficou de fora: o histórico começa em 23/10 e a régua mudou em 29/10.
export const FECHAMENTO_INICIO = '2026-11';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const rotulo = (mes) => `${MESES[Number(mes.slice(5, 7)) - 1]}/${mes.slice(0, 4)}`;
// Brasília é UTC−3 o ano todo (sem horário de verão desde 2019).
export const mesBrasilia = (iso) => new Date(new Date(iso).getTime() - 3 * 36e5).toISOString().slice(0, 7);

const resumo = (m) => ({
  dhs: Object.fromEntries((m.dhs || []).map(d => [d.escopo, { final: d.final, media: d.media, pior: d.pior, pior_dimensao: d.pior_dimensao, status: d.status }])),
  dimensoes: (m.dimensoes || []).map(d => ({ dimensao: d.dimensao, nome: d.nome, total: d.total, uso: d.uso }))
});

const seedMeses = () => (SEED && Array.isArray(SEED.meses) ? SEED.meses : []);

// Fecha todos os meses anteriores ao mês corrente que ainda não têm fechamento. Idempotente.
export async function fecharMeses(st, agora = new Date()) {
  const atual = mesBrasilia(agora.toISOString());
  const congelados = new Set(seedMeses().map(m => m.mes));
  const { blobs: jaFechados } = await st.list({ prefix: 'fechamentos/' });
  jaFechados.forEach(b => congelados.add(b.key.slice('fechamentos/'.length)));

  // candidatas: histórico diário + a medição mais recente (cobre uma medição manual no fim do último dia,
  // que cairia na chave do dia seguinte em UTC)
  const { blobs } = await st.list({ prefix: 'history/' });
  const medicoes = [];
  for (const b of blobs) { const h = await st.get(b.key, { type: 'json' }); if (h && h.gerado_em && h.versao === '2.0') medicoes.push(h); }
  const latest = await st.get('latest', { type: 'json' });
  if (latest && latest.gerado_em) medicoes.push({ data: latest.gerado_em.slice(0, 10), gerado_em: latest.gerado_em, versao: '2.0', dhs: latest.dhs, dimensoes: latest.dimensoes });

  const ultimaDoMes = {};
  for (const m of medicoes) {
    const mes = mesBrasilia(m.gerado_em);
    if (mes < FECHAMENTO_INICIO || mes >= atual || congelados.has(mes)) continue;
    if (!ultimaDoMes[mes] || m.gerado_em > ultimaDoMes[mes].gerado_em) ultimaDoMes[mes] = m;
  }

  const fechados = [];
  for (const [mes, m] of Object.entries(ultimaDoMes).sort()) {
    const chave = `fechamentos/${mes}`;
    if (await st.get(chave, { type: 'json' })) continue; // nunca sobrescreve
    const rec = {
      mes, label: rotulo(mes), ...resumo(m), meta: null,
      medicao: { data: m.data, gerado_em: m.gerado_em, versao: m.versao },
      fechado_em: agora.toISOString(), origem: 'automatico',
      observacao: `Última medição do mês (${new Date(m.gerado_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}, Brasília).`
    };
    await st.setJSON(chave, rec);
    fechados.push(rec);
    console.log(`Fechamento gravado: ${mes} = ${rec.dhs.total && rec.dhs.total.final}`);
  }
  return fechados;
}

// Meses fechados (repositório + Blobs; o repositório vence) e o mês corrente em aberto.
export async function listarFechamentos(st, agora = new Date()) {
  const porMes = {};
  const { blobs } = await st.list({ prefix: 'fechamentos/' });
  for (const b of blobs) { const r = await st.get(b.key, { type: 'json' }); if (r && r.mes) porMes[r.mes] = r; }
  for (const r of seedMeses()) porMes[r.mes] = r;
  const fechados = Object.values(porMes).sort((a, b) => a.mes.localeCompare(b.mes)).map(r => ({ ...r, status: 'fechado' }));

  let aberto = null;
  const latest = await st.get('latest', { type: 'json' });
  const mesAtual = mesBrasilia(agora.toISOString());
  if (latest && latest.gerado_em && !porMes[mesAtual]) {
    aberto = { mes: mesAtual, label: rotulo(mesAtual), status: 'aberto', ...resumo(latest), meta: null,
      medicao: { data: latest.gerado_em.slice(0, 10), gerado_em: latest.gerado_em, versao: '2.0' } };
  }
  return { meses: fechados, aberto };
}
