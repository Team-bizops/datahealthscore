import { store } from './lib/run.mjs';
import { fecharMeses } from './lib/fechamento.mjs';

// Rotina de fechamento: todo dia às 00:05 (Brasília) = 03:05 UTC. No dia 1º grava o resultado final do mês anterior
// (última medição feita no mês) em fechamentos/AAAA-MM. Nos outros dias só confere: um mês já fechado nunca é regravado,
// e um fechamento que tenha falhado no dia 1º é feito na execução seguinte.
export default async () => {
  const fechados = await fecharMeses(store());
  console.log(fechados.length ? `Meses fechados agora: ${fechados.map(f => f.mes).join(', ')}` : 'Nenhum mês a fechar.');
};

export const config = { schedule: '5 3 * * *' };
