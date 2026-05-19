export function formatarData(isoString) {
  if (!isoString) return '';
  const data = new Date(isoString);
  const dia = String(data.getDate()).padStart(2, '0');
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const ano = data.getFullYear();
  return `${dia}/${mes}/${ano}`;
}

export function diasParaVencer(dataValidade) {
  if (!dataValidade) return 0;
  const hoje = new Date();
  const validade = new Date(dataValidade);
  const diferenca = validade - hoje;
  return Math.max(0, Math.ceil(diferenca / (1000 * 60 * 60 * 24)));
}

export function formatarUnidade(quantidade, unidade) {
  if (!unidade) return `${quantidade}`;
  const valor = Number(quantidade);
  return `${valor} ${unidade}`.trim();
}

export function normalizarTexto(str) {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}


export const CONVERSOES = {
  g: { kg: 0.001 },
  kg: { g: 1000 },
  ml: { l: 0.001 },
  l: { ml: 1000 },
  tsp: { tbsp: 0.333333 },
  tbsp: { tsp: 3, xicara: 0.0625 },
  xicara: { tbsp: 16 }
};

export function showToast(mensagem, tipo = 'sucesso') {
  const cores = {
    sucesso: '#16a34a',
    erro: '#dc2626',
    aviso: '#f59e0b'
  };

  Toastify({
    text: mensagem,
    duration: 4000,
    gravity: 'top',
    position: 'right',
    backgroundColor: cores[tipo] || cores.sucesso,
    stopOnFocus: true
  }).showToast();
}
