import { supabase } from './supabase.js';
import { showToast, formatarUnidade, CONVERSOES } from './utils.js';
import { listarProdutos, descontarIngrediente } from './inventario.js';

export async function renderReceitas(container) {
  container.innerHTML = gerarSkeletonReceitas();

  const { data, error } = await supabase.auth.getSession();
  const userId = data?.session?.user?.id;

  if (error || !userId) {
    showToast('Sessão inválida. Faça login novamente.', 'erro');
    container.innerHTML = `<div class="rounded-3xl bg-white p-8 shadow-sm border border-red-200 text-red-700">Erro ao carregar receitas.</div>`;
    return;
  }

  const [receitas, inventario] = await Promise.all([
    buscarTodasReceitas(),
    buscarInventarioUsuario(userId)
  ]);

  if (!receitas || !inventario) {
    container.innerHTML = `<div class="rounded-3xl bg-white p-8 shadow-sm border border-red-200 text-red-700">Erro ao carregar receitas.</div>`;
    return;
  }

  const receitasComStatus = filtrarReceitasPossiveis(receitas, inventario);
  container.innerHTML = renderReceitasTela(receitasComStatus);
  renderCards(container, receitasComStatus, inventario, userId);
  registrarFiltros(container, receitasComStatus, inventario, userId);
}

function gerarSkeletonReceitas() {
  return `
    <div class="space-y-6">
      <div class="rounded-3xl bg-white p-6 shadow-sm border border-slate-200 animate-pulse">
        <div class="h-6 w-48 bg-slate-200 rounded-full"></div>
        <div class="mt-4 grid gap-3 sm:grid-cols-3">
          <div class="h-12 bg-slate-200 rounded-2xl"></div>
          <div class="h-12 bg-slate-200 rounded-2xl"></div>
          <div class="h-12 bg-slate-200 rounded-2xl"></div>
        </div>
      </div>
      <div class="grid gap-4 lg:grid-cols-3">
        ${Array.from({ length: 6 }).map(() => `
          <div class="h-60 rounded-3xl bg-slate-200"></div>
        `).join('')}
      </div>
    </div>
  `;
}

async function buscarTodasReceitas() {
  const { data: receitas, error: erroReceitas } = await supabase
    .from('receitas')
    .select('*')
    .order('nome', { ascending: true });

  if (erroReceitas) {
    console.error('Erro buscarTodasReceitas:', erroReceitas);
    showToast('Erro ao carregar receitas.', 'erro');
    return [];
  }

  const { data: ingredientes, error: erroIngredientes } = await supabase
    .from('ingredientes_receita')
    .select('*');

  if (erroIngredientes) {
    console.error('Erro buscarIngredientesReceita:', erroIngredientes);
    showToast('Erro ao carregar ingredientes das receitas.', 'erro');
    return (receitas || []).map((receita) => ({
      ...receita,
      ingredientes: []
    }));
  }

  const receitasPorId = (receitas || []).map((receita) => ({
    ...receita,
    ingredientes: (ingredientes || [])
      .filter((ing) => String(ing.receita_id) === String(receita.id))
      .map((ing) => ({
        ingrediente_id: ing.ingrediente_id,
        nome_exibicao: ing.nome_exibicao,
        quantidade: ing.quantidade,
        unidade: ing.unidade
      }))
  }));

  return receitasPorId;
}

async function buscarInventarioUsuario(userId) {
  return await listarProdutos(userId);
}

function filtrarReceitasPossiveis(receitas, inventario) {
  return (receitas || []).map((receita) => {
    const ingredientesComStatus = receita.ingredientes.map((ingrediente) => {
      const produto = inventario.find((item) => String(item.catalogo_id) === String(ingrediente.ingrediente_id));
      const quantidadeEstoque = Number(produto?.quantidade_atual ?? 0);
      const unidadeEstoque = produto?.unidade;
      const quantidadeReceita = Number(ingrediente.quantidade);
      let quantidadeConvertida = quantidadeReceita;
      let suficiencia = false;
      let motivo = null;

      if (!produto) {
        motivo = 'não encontrado';
      } else if (unidadeEstoque === ingrediente.unidade) {
        suficiencia = quantidadeEstoque >= quantidadeReceita;
      } else {
        const fator = CONVERSOES[ingrediente.unidade]?.[unidadeEstoque];
        if (fator) {
          quantidadeConvertida = quantidadeReceita * fator;
          suficiencia = quantidadeEstoque >= quantidadeConvertida;
        } else {
          motivo = 'unidade incompatível';
        }
      }

      return {
        ...ingrediente,
        produto,
        existeNoInventario: Boolean(produto),
        suficiente: Boolean(suficiencia),
        quantidadeEstoque,
        unidadeEstoque: unidadeEstoque || ingrediente.unidade,
        quantidadeNecessariaConvertida: quantidadeConvertida,
        motivo
      };
    });

    const ingredientesFaltando = ingredientesComStatus
      .filter((item) => !item.suficiente)
      .map((item) => item.nome_exibicao || String(item.ingrediente_id));

    return {
      ...receita,
      disponivel: ingredientesFaltando.length === 0,
      ingredientesComStatus,
      ingredientesFaltando
    };
  });
}

function renderReceitasTela(receitas) {
  const categorias = Array.from(new Set(receitas.map((receita) => receita.categoria).filter(Boolean))).sort();
  return `
    <div class="space-y-6">
      <div class="rounded-3xl bg-white p-6 shadow-sm border border-slate-200">
        <div class="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h3 class="text-2xl font-semibold text-slate-900">Receitas</h3>
            <p class="text-slate-500 mt-1">Filtre e veja o que pode preparar com seu estoque.</p>
          </div>

          <div class="grid gap-4 sm:grid-cols-3 xl:grid-cols-4">
            <label class="block">
              <span class="text-slate-700 text-sm">Categoria</span>
              <select id="filter-category" class="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900">
                <option value="">Todas</option>
                ${categorias.map((categoria) => `<option value="${categoria}">${categoria}</option>`).join('')}
              </select>
            </label>
            <label class="block">
              <span class="text-slate-700 text-sm">Dificuldade</span>
              <select id="filter-difficulty" class="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900">
                <option value="todas">Todas</option>
                <option value="fácil">Fácil</option>
                <option value="médio">Médio</option>
                <option value="difícil">Difícil</option>
              </select>
            </label>
            <label class="flex items-center gap-3 text-slate-700 mt-2 sm:mt-6 xl:mt-2">
              <input id="filter-available" type="checkbox" class="h-5 w-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" />
              <span class="text-sm">Apenas receitas possíveis</span>
            </label>
          </div>
        </div>
      </div>

      <div id="receitas-grid" class="grid gap-5 md:grid-cols-2 xl:grid-cols-3"></div>
    </div>
  `;
}

function renderCards(container, receitas, inventario, userId) {
  const grid = container.querySelector('#receitas-grid');
  if (!grid) return;
  grid.innerHTML = '';

  if (!receitas.length) {
    grid.innerHTML = `<div class="rounded-3xl border border-slate-200 bg-slate-50 p-8 text-slate-600">Nenhuma receita encontrada com os filtros aplicados.</div>`;
    return;
  }

  receitas.forEach((receita) => {
    const card = criarCardReceita(receita, inventario, userId, container);
    grid.appendChild(card);
  });
}

function registrarFiltros(container, receitas, inventario, userId) {
  const categoria = container.querySelector('#filter-category');
  const dificuldade = container.querySelector('#filter-difficulty');
  const disponivel = container.querySelector('#filter-available');

  const atualizar = () => {
    const categoriaValor = categoria?.value || '';
    const dificuldadeValor = dificuldade?.value || 'todas';
    const apenasDisponiveis = disponivel?.checked;

    const receitasFiltradas = receitas.filter((receita) => {
      const categoriaOk = !categoriaValor || String(receita.categoria) === categoriaValor;
      const dificuldadeOk = dificuldadeValor === 'todas' || String(receita.dificuldade).toLowerCase() === dificuldadeValor;
      const disponivelOk = !apenasDisponiveis || receita.disponivel;
      return categoriaOk && dificuldadeOk && disponivelOk;
    });

    renderCards(container, receitasFiltradas, inventario, userId);
  };

  categoria?.addEventListener('change', atualizar);
  dificuldade?.addEventListener('change', atualizar);
  disponivel?.addEventListener('change', atualizar);
}

function criarCardReceita(receita, inventario, userId, container) {
  const card = document.createElement('article');
  card.className = 'cursor-pointer overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:shadow-lg';
  card.innerHTML = `
    <div class="p-6">
      <div class="flex items-center justify-between gap-3">
        <div>
          <h4 class="text-xl font-semibold text-slate-900">${receita.nome}</h4>
          <p class="text-slate-500 mt-1 text-sm">${receita.categoria || 'Sem categoria'}</p>
        </div>
        <span class="inline-flex rounded-full px-3 py-1 text-sm font-semibold ${receita.disponivel ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}">
          ${receita.disponivel ? '✓ Posso preparar agora' : `Faltam ${receita.ingredientesFaltando.length}`}
        </span>
      </div>

      <div class="mt-5 grid gap-2 text-slate-600 text-sm">
        <div><strong>Tempo:</strong> ${receita.tempo_preparo_min} min</div>
        <div><strong>Dificuldade:</strong> ${receita.dificuldade}</div>
      </div>

      ${!receita.disponivel && receita.ingredientesFaltando.length > 0 ? `
        <div class="mt-6 rounded-3xl bg-slate-50 p-4 text-slate-700">
          <p class="font-semibold">Ingredientes faltando</p>
          <p class="mt-2 text-sm text-slate-600">${receita.ingredientesFaltando.slice(0, 3).join(', ')}${receita.ingredientesFaltando.length > 3 ? ` + ${receita.ingredientesFaltando.length - 3} outros` : ''}</p>
        </div>
      ` : ''}
    </div>
  `;

  card.addEventListener('click', () => abrirDetalheReceita(receita, inventario, userId, container));
  return card;
}

function abrirDetalheReceita(receita, inventario, userId, container) {
  const porcoesBase = Number(receita.porcoes_base) || 1;
  let porcoesSelecionadas = Math.min(Math.max(porcoesBase, 1), 20);
  const modificador = () => porcoesSelecionadas / porcoesBase;

  const montarTela = () => {
    const ingredientesHtml = receita.ingredientesComStatus.map((item) => {
      const quantidadeRequerida = item.quantidade * modificador();
      const status = item.suficiente ? '✓' : item.existeNoInventario ? '⚠' : '✗';
      const statusClasse = item.suficiente ? 'text-emerald-700' : item.existeNoInventario ? 'text-amber-600' : 'text-rose-600';
      const badge = item.suficiente ? `✓` : item.existeNoInventario ? `⚠` : `✗`;

      const detalheDisponibilidade = item.suficiente ?
        `Tem ${formatarUnidade(Math.round((item.quantidadeEstoque + Number.EPSILON) * 100) / 100, item.unidadeEstoque)}.` :
        item.existeNoInventario ?
          `Tem ${formatarUnidade(Math.round((item.quantidadeEstoque + Number.EPSILON) * 100) / 100, item.unidadeEstoque)}, precisa de ${formatarUnidade(Math.round((quantidadeRequerida + Number.EPSILON) * 100) / 100, item.unidade)}` :
          'Não encontrado no inventário.';

      return `
        <li class="flex items-start gap-3 rounded-3xl border border-slate-200 bg-slate-50 p-4">
          <span class="mt-1 text-lg font-semibold ${statusClasse}">${badge}</span>
          <div>
            <p class="font-semibold text-slate-900">${item.nome_exibicao}</p>
            <p class="text-slate-600 text-sm">${formatarUnidade(Math.round((quantidadeRequerida + Number.EPSILON) * 100) / 100, item.unidade)} • ${detalheDisponibilidade}</p>
          </div>
        </li>
      `;
    }).join('');

    const passos = Array.isArray(receita.modo_preparo)
      ? receita.modo_preparo
      : String(receita.modo_preparo)
          .split(/\r?\n/)
          .map((linha) => linha.trim())
          .filter(Boolean);

    container.innerHTML = `
      <div class="space-y-6">
        <button id="btn-back-to-receitas" class="inline-flex items-center gap-2 rounded-3xl border border-slate-200 bg-white px-5 py-3 text-slate-900 shadow-sm hover:bg-slate-50">
          ← Voltar
        </button>

        <div class="rounded-3xl bg-white p-8 shadow-sm border border-slate-200">
          <div class="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-start">
            <div>
              <h3 class="text-3xl font-semibold text-slate-900">${receita.nome}</h3>
              <p class="mt-2 text-slate-500">${receita.categoria || 'Sem categoria'} • ${receita.dificuldade} • ${receita.tempo_preparo_min} min</p>
            </div>
            <div class="rounded-3xl bg-slate-50 p-4 text-slate-700">
              <p class="text-sm">Porções base</p>
              <p class="mt-2 text-2xl font-semibold text-slate-900">${porcoesBase}</p>
            </div>
          </div>

          <div class="mt-8 rounded-3xl border border-slate-200 bg-slate-50 p-6">
            <div class="flex flex-wrap items-center gap-4">
              <span class="text-slate-700 font-semibold">Porções</span>
              <button id="btn-porcoes-decrease" class="rounded-2xl border border-slate-300 bg-white px-4 py-2 text-slate-900 hover:bg-slate-100">−</button>
              <span id="porcoes-valor" class="min-w-[48px] text-center text-lg font-semibold text-slate-900">${porcoesSelecionadas}</span>
              <button id="btn-porcoes-increase" class="rounded-2xl border border-slate-300 bg-white px-4 py-2 text-slate-900 hover:bg-slate-100">+</button>
              <span class="text-slate-500">Multiplicador: ${modificador().toFixed(2)}x</span>
            </div>
          </div>

          <div class="mt-8 grid gap-6 lg:grid-cols-2">
            <div class="rounded-3xl border border-slate-200 bg-slate-50 p-6">
              <h4 class="text-lg font-semibold text-slate-900">Ingredientes</h4>
              <ul class="mt-4 space-y-3">${ingredientesHtml}</ul>
            </div>

            <div class="rounded-3xl border border-slate-200 bg-slate-50 p-6">
              <h4 class="text-lg font-semibold text-slate-900">Modo de preparo</h4>
              <ol class="mt-4 list-decimal space-y-3 pl-5 text-slate-700">${passos.map((passo) => `<li>${passo}</li>`).join('')}</ol>
            </div>
          </div>

          <div class="mt-8">
            <button id="btn-confirm-preparo" class="inline-flex items-center justify-center rounded-3xl bg-emerald-600 px-6 py-3 text-white font-semibold transition hover:bg-emerald-700 ${!receita.disponivel ? 'opacity-50 cursor-not-allowed bg-slate-300 hover:bg-slate-300' : ''}" ${!receita.disponivel ? 'disabled' : ''}>
              Confirmar Preparo
            </button>
          </div>
        </div>
      </div>
    `;

    const btnBack = container.querySelector('#btn-back-to-receitas');
    const btnDecrease = container.querySelector('#btn-porcoes-decrease');
    const btnIncrease = container.querySelector('#btn-porcoes-increase');
    const spanPorcoes = container.querySelector('#porcoes-valor');
    const btnConfirm = container.querySelector('#btn-confirm-preparo');

    btnBack?.addEventListener('click', () => renderReceitas(container));

    const atualizarPorcoes = (novaQuantidade) => {
      porcoesSelecionadas = Math.min(Math.max(novaQuantidade, 1), 20);
      if (spanPorcoes) spanPorcoes.textContent = String(porcoesSelecionadas);
      montarTela();
    };

    btnDecrease?.addEventListener('click', () => {
      if (porcoesSelecionadas > 1) atualizarPorcoes(porcoesSelecionadas - 1);
    });

    btnIncrease?.addEventListener('click', () => {
      if (porcoesSelecionadas < 20) atualizarPorcoes(porcoesSelecionadas + 1);
    });

    btnConfirm?.addEventListener('click', async () => {
      if (!receita.disponivel) return;
      abrirModalConfirmacao(receita, inventario, userId, porcoesSelecionadas, container);
    });
  };

  montarTela();
}

function abrirModalConfirmacao(receita, inventario, userId, porcoesSelecionadas, container) {
  const overlay = document.createElement('div');
  overlay.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4';
  overlay.innerHTML = `
    <div class="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl">
      <h3 class="text-2xl font-semibold text-slate-900">Confirmar preparo</h3>
      <p class="mt-3 text-slate-600">Serão deduzidos os ingredientes abaixo do seu estoque:</p>
      <ul class="mt-4 space-y-3 text-slate-700">
        ${receita.ingredientesComStatus.map((item) => {
          const quantidadeRequerida = item.quantidade * (porcoesSelecionadas / Number(receita.porcoes_base || 1));
          return `<li class="rounded-3xl border border-slate-200 bg-slate-50 p-4">
            <p class="font-semibold">${item.nome_exibicao}</p>
            <p class="text-sm text-slate-600">${formatarUnidade(Math.round((quantidadeRequerida + Number.EPSILON) * 100) / 100, item.unidade)}</p>
          </li>`;
        }).join('')}
      </ul>
      <div class="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
        <button id="modal-cancel" class="rounded-3xl border border-slate-300 bg-white px-5 py-3 text-slate-900 hover:bg-slate-50">Cancelar</button>
        <button id="modal-confirm" class="rounded-3xl bg-emerald-600 px-5 py-3 text-white hover:bg-emerald-700">Confirmar</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  overlay.querySelector('#modal-cancel')?.addEventListener('click', () => overlay.remove());
  overlay.querySelector('#modal-confirm')?.addEventListener('click', async () => {
    const resultado = await confirmarPreparo(userId, receita, porcoesSelecionadas);
    overlay.remove();
    if (resultado.sucesso) {
      showToast('Preparo confirmado com sucesso.', 'sucesso');
      renderReceitas(container);
    } else {
      showToast(resultado.mensagem || 'Erro ao confirmar preparo.', 'erro');
    }
  });
}

async function confirmarPreparo(userId, receita, porcoesSelecionadas) {
  const multiplicador = porcoesSelecionadas / Number(receita.porcoes_base || 1);
  const ingredientesParaDescontar = receita.ingredientes.map((item) => ({
    ingrediente_id: item.ingrediente_id,
    quantidade: Number(item.quantidade) * multiplicador,
    unidade: item.unidade
  }));

  for (const ingrediente of ingredientesParaDescontar) {
    const resultado = await descontarIngrediente(userId, ingrediente.ingrediente_id, ingrediente.quantidade, ingrediente.unidade);
    if (!resultado.sucesso) {
      return { sucesso: false, mensagem: resultado.mensagem || 'Erro ao descontar ingrediente.' };
    }
  }

  return { sucesso: true };
}
