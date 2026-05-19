import { supabase } from './supabase.js';
import { showToast, normalizarTexto, CONVERSOES, formatarData, diasParaVencer, formatarUnidade } from './utils.js';

/**
 * Lista todos os produtos do usuário, ordenados por data de validade e nome
 * @param {string} userId
 * @returns {Promise<Array>}
 */
export async function listarProdutos(userId) {
  try {
    const { data, error } = await supabase
      .from('produtos')
      .select('*')
      .eq('user_id', userId)
      .order('data_validade', { ascending: true, nullsFirst: false })
      .order('nome', { ascending: true });

    if (error) {
      showToast('Erro ao listar produtos', 'error');
      console.error('Erro listarProdutos:', error);
      return [];
    }

    return data || [];
  } catch (err) {
    showToast('Erro ao listar produtos', 'error');
    console.error('Erro listarProdutos:', err);
    return [];
  }
}

/**
 * Adiciona um novo produto ao inventário
 * @param {string} userId
 * @param {Object} dados
 * @returns {Promise<Object|null>}
 */
export async function adicionarProduto(userId, dados) {
  try {
    const { data, error } = await supabase
      .from('produtos')
      .insert([
        {
          ...dados,
          user_id: userId,
        },
      ])
      .select();

    if (error) {
      showToast('Erro ao adicionar produto', 'error');
      console.error('Erro adicionarProduto:', error);
      return null;
    }

    return data?.[0] || null;
  } catch (err) {
    showToast('Erro ao adicionar produto', 'error');
    console.error('Erro adicionarProduto:', err);
    return null;
  }
}

/**
 * Edita um produto existente
 * @param {string} id
 * @param {Object} dados
 * @returns {Promise<Object|null>}
 */
export async function editarProduto(id, dados) {
  try {
    const { data, error } = await supabase
      .from('produtos')
      .update(dados)
      .eq('id', id)
      .select();

    if (error) {
      showToast('Erro ao editar produto', 'error');
      console.error('Erro editarProduto:', error);
      return null;
    }

    return data?.[0] || null;
  } catch (err) {
    showToast('Erro ao editar produto', 'error');
    console.error('Erro editarProduto:', err);
    return null;
  }
}

/**
 * Exclui um produto do inventário
 * @param {string} id
 * @returns {Promise<boolean>}
 */
export async function excluirProduto(id) {
  try {
    const { error } = await supabase
      .from('produtos')
      .delete()
      .eq('id', id);

    if (error) {
      showToast('Erro ao excluir produto', 'error');
      console.error('Erro excluirProduto:', error);
      return false;
    }

    return true;
  } catch (err) {
    showToast('Erro ao excluir produto', 'error');
    console.error('Erro excluirProduto:', err);
    return false;
  }
}

/**
 * Busca ingredientes no catálogo por termo normalizado
 * Busca em nome_canonico e no array aliases (JSONB)
 * @param {string} termo
 * @returns {Promise<Array<{id:string, nome_canonico:string, aliases?:Array}>>}
 */
export async function buscarNoCatalogo(termo) {
  try {
    if (!termo || !String(termo).trim()) {
      return [];
    }

    const termoNormalizado = normalizarTexto(termo);

    // Busca 1: por nome_canonico
    const { data: resultadoNome, error: errorNome } = await supabase
      .from('catalogo_ingredientes')
      .select('id, nome_canonico, aliases')
      .ilike('nome_canonico', `%${termo}%`);

    // Busca 2: por aliases (campo JSONB array) - buscar todos com aliases field
    const { data: resultadoAliases, error: errorAliases } = await supabase
      .from('catalogo_ingredientes')
      .select('id, nome_canonico, aliases')
      .not('aliases', 'is', null);

    if (errorNome) {
      console.error('Erro buscarNoCatalogo (nome):', errorNome);
    }
    if (errorAliases) {
      console.error('Erro buscarNoCatalogo (aliases):', errorAliases);
    }

    if (errorNome && errorAliases) {
      showToast('Erro ao buscar no catálogo', 'error');
      return [];
    }

    // Mesclar resultados removendo duplicatas por id
    const mapa = new Map();

    (resultadoNome || []).forEach((item) => {
      if (!mapa.has(item.id)) {
        mapa.set(item.id, item);
      }
    });

    (resultadoAliases || []).forEach((item) => {
      if (!mapa.has(item.id)) {
        mapa.set(item.id, item);
      }
    });

    // Filtrar por termo normalizado em nome_canonico OU em aliases
    const resultados = Array.from(mapa.values())
      .filter((item) => {
        // Verifica se o termo normalizado está no nome canônico
        const nomeNormalizado = normalizarTexto(item.nome_canonico);
        if (nomeNormalizado.includes(termoNormalizado)) return true;

        // Verifica se o termo normalizado está em algum alias
        if (item.aliases && Array.isArray(item.aliases)) {
          return item.aliases.some((alias) => {
            const aliasNormalizado = normalizarTexto(alias);
            return aliasNormalizado.includes(termoNormalizado);
          });
        }

        return false;
      });

    return resultados;
  } catch (err) {
    showToast('Erro ao buscar no catálogo', 'error');
    console.error('Erro buscarNoCatalogo:', err);
    return [];
  }
}

/**
 * Desconta uma quantidade de ingrediente do estoque do usuário
 * @param {string} userId
 * @param {string} ingredienteId
 * @param {number} quantidadeReceita
 * @param {string} unidadeReceita
 * @returns {Promise<{sucesso:boolean,mensagem:string}>}
 */
export async function descontarIngrediente(userId, ingredienteId, quantidadeReceita, unidadeReceita) {
  try {
    const { data: produto, error } = await supabase
      .from('produtos')
      .select('*')
      .eq('user_id', userId)
      .eq('catalogo_id', ingredienteId)
      .single();

    if (error || !produto) {
      const mensagem = `Ingrediente ${ingredienteId} não encontrado no inventário`;
      showToast(mensagem, 'error');
      return { sucesso: false, mensagem };
    }

    let quantidadeADescontar = Number(quantidadeReceita);
    if (Number.isNaN(quantidadeADescontar) || quantidadeADescontar <= 0) {
      const mensagem = `Quantidade inválida para desconto de ${produto.nome}`;
      showToast(mensagem, 'error');
      return { sucesso: false, mensagem };
    }

    if (unidadeReceita !== produto.unidade) {
      const chaveConversao = `${unidadeReceita}_para_${produto.unidade}`;
      const fator = CONVERSOES[chaveConversao];

      if (!fator) {
        const mensagem = `Não foi possível converter ${unidadeReceita} para ${produto.unidade}`;
        showToast(mensagem, 'error');
        return { sucesso: false, mensagem };
      }

      quantidadeADescontar = quantidadeADescontar * fator;
    }

    if (Number(produto.quantidade_atual) < quantidadeADescontar) {
      const mensagem = `Quantidade insuficiente de ${produto.nome}`;
      showToast(mensagem, 'error');
      return { sucesso: false, mensagem };
    }

    const novaQuantidade = Number(produto.quantidade_atual) - quantidadeADescontar;
    const { error: errorUpdate } = await supabase
      .from('produtos')
      .update({ quantidade_atual: novaQuantidade })
      .eq('id', produto.id);

    if (errorUpdate) {
      showToast('Erro ao descontar ingrediente', 'error');
      console.error('Erro descontarIngrediente:', errorUpdate);
      return { sucesso: false, mensagem: 'Erro ao descontar ingrediente' };
    }

    return { sucesso: true, mensagem: 'OK' };
  } catch (err) {
    showToast('Erro ao descontar ingrediente', 'error');
    console.error('Erro descontarIngrediente:', err);
    return { sucesso: false, mensagem: 'Erro ao descontar ingrediente' };
  }
}

/**
 * Gera skeleton loader HTML com 4 cards cinzas animados
 * @returns {string}
 */
function gerarSkeleton() {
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
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        ${Array.from({ length: 4 }).map(() => `
          <div class="h-64 rounded-3xl bg-slate-200"></div>
        `).join('')}
      </div>
    </div>
  `;
}

/**
 * Cria card DOM de um produto com badges de status
 * @param {Object} produto
 * @returns {HTMLElement}
 */
function criarCardProduto(produto) {
  const card = document.createElement('article');
  card.className = 'rounded-3xl border border-slate-200 bg-white shadow-sm p-6 hover:shadow-lg transition overflow-hidden';

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  let badges = [];

  const vencido = produto.data_validade && new Date(produto.data_validade) < hoje;
  if (vencido) {
    badges.push({ texto: 'Vencido', classe: 'bg-slate-700 text-white' });
  }

  const estoqueBaixo = Number(produto.quantidade_atual || 0) <= Number(produto.estoque_minimo || 0);
  if (estoqueBaixo && !vencido) {
    badges.push({ texto: 'Estoque baixo', classe: 'bg-red-100 text-red-700' });
  }

  const diasParaVencimento = produto.data_validade ? diasParaVencer(produto.data_validade) : null;
  if (diasParaVencimento !== null && diasParaVencimento > 0 && diasParaVencimento <= 7 && !vencido) {
    badges.push({ texto: `Vence em ${diasParaVencimento} dias`, classe: 'bg-orange-100 text-orange-700' });
  }

  const badgesHtml = badges.map((badge) => `
    <span class="inline-block rounded-full px-3 py-1 text-xs font-semibold ${badge.classe}">
      ${badge.texto}
    </span>
  `).join('');

  const dataFormatada = produto.data_validade ? formatarData(produto.data_validade) : 'Sem data';
  const quantidadeFormatada = formatarUnidade(produto.quantidade_atual, produto.unidade);

  card.innerHTML = `
    <div class="space-y-4">
      <div>
        <h4 class="text-lg font-semibold text-slate-900 truncate">${produto.nome}</h4>
        <p class="text-sm text-slate-500 mt-1">${produto.categoria || 'Sem categoria'}</p>
      </div>

      ${badgesHtml ? `<div class="flex flex-wrap gap-2">${badgesHtml}</div>` : ''}

      <div class="rounded-3xl bg-slate-50 p-4 space-y-2 text-sm text-slate-700">
        <div><strong>Quantidade:</strong> ${quantidadeFormatada}</div>
        <div><strong>Estoque mínimo:</strong> ${formatarUnidade(produto.estoque_minimo || 0, produto.unidade)}</div>
        <div><strong>Validade:</strong> ${dataFormatada}</div>
      </div>

      <div class="flex gap-3">
        <button data-action="editar" data-id="${produto.id}" class="flex-1 rounded-2xl border border-slate-300 bg-white px-4 py-2 text-slate-900 hover:bg-slate-50 transition">
          ✏️ Editar
        </button>
        <button data-action="excluir" data-id="${produto.id}" class="flex-1 rounded-2xl bg-red-50 border border-red-200 text-red-700 px-4 py-2 hover:bg-red-100 transition">
          🗑️ Excluir
        </button>
      </div>
    </div>
  `;

  return card;
}

/**
 * Abre modal de criação ou edição de produto
 * @param {string|null} id
 * @param {Array} produtos
 * @param {HTMLElement} container
 */
function abrirModal(id, produtos, container) {
  const modal = document.createElement('div');
  modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4';

  let produto = null;
  let catalogoId = null;
  const modoEdicao = Boolean(id);

  if (modoEdicao) {
    produto = produtos.find((p) => p.id === id);
    if (produto) catalogoId = produto.catalogo_id;
  }

  const title = modoEdicao ? 'Editar Produto' : 'Adicionar Produto';

  modal.innerHTML = `
    <div class="w-full max-w-lg rounded-3xl bg-white shadow-2xl">
      <div class="rounded-t-3xl border-b border-slate-200 bg-gradient-to-r from-emerald-50 to-emerald-100 p-6">
        <h3 class="text-2xl font-semibold text-slate-900">${title}</h3>
      </div>
      <div class="space-y-4 p-6">
        <div>
          <label class="block text-slate-700 font-semibold mb-2">Nome do Produto</label>
          <input id="modal-nome" type="text" value="${produto?.nome || ''}" class="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900 autocomplete-input" placeholder="Digite o nome..." />
          <div id="autocomplete-dropdown" class="mt-2 space-y-2"></div>
        </div>

        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="block text-slate-700 font-semibold mb-2">Categoria</label>
            <select id="modal-categoria" class="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900">
              <option value="">Selecionar...</option>
              <option value="laticínios" ${produto?.categoria === 'laticínios' ? 'selected' : ''}>Laticínios</option>
              <option value="carnes" ${produto?.categoria === 'carnes' ? 'selected' : ''}>Carnes</option>
              <option value="grãos" ${produto?.categoria === 'grãos' ? 'selected' : ''}>Grãos</option>
              <option value="hortifruti" ${produto?.categoria === 'hortifruti' ? 'selected' : ''}>Hortifruti</option>
              <option value="bebidas" ${produto?.categoria === 'bebidas' ? 'selected' : ''}>Bebidas</option>
              <option value="temperos" ${produto?.categoria === 'temperos' ? 'selected' : ''}>Temperos</option>
              <option value="outros" ${produto?.categoria === 'outros' ? 'selected' : ''}>Outros</option>
            </select>
          </div>
          <div>
            <label class="block text-slate-700 font-semibold mb-2">Unidade</label>
            <select id="modal-unidade" class="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900">
              <option value="">Selecionar...</option>
              <option value="g" ${produto?.unidade === 'g' ? 'selected' : ''}>g</option>
              <option value="kg" ${produto?.unidade === 'kg' ? 'selected' : ''}>kg</option>
              <option value="ml" ${produto?.unidade === 'ml' ? 'selected' : ''}>ml</option>
              <option value="l" ${produto?.unidade === 'l' ? 'selected' : ''}>l</option>
              <option value="unidade" ${produto?.unidade === 'unidade' ? 'selected' : ''}>unidade</option>
              <option value="tsp" ${produto?.unidade === 'tsp' ? 'selected' : ''}>tsp</option>
              <option value="tbsp" ${produto?.unidade === 'tbsp' ? 'selected' : ''}>tbsp</option>
              <option value="xícara" ${produto?.unidade === 'xícara' ? 'selected' : ''}>xícara</option>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="block text-slate-700 font-semibold mb-2">Quantidade Atual</label>
            <input id="modal-quantidade" type="number" min="0" step="0.01" value="${produto?.quantidade_atual || ''}" class="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900" placeholder="0" />
          </div>
          <div>
            <label class="block text-slate-700 font-semibold mb-2">Estoque Mínimo</label>
            <input id="modal-estoque-minimo" type="number" min="0" step="0.01" value="${produto?.estoque_minimo || ''}" class="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900" placeholder="0" />
          </div>
        </div>

        <div>
          <label class="block text-slate-700 font-semibold mb-2">Data de Validade (opcional)</label>
          <input id="modal-data-validade" type="date" value="${produto?.data_validade ? String(produto.data_validade).split('T')[0] : ''}" class="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900" />
        </div>

        <div>
          <label class="block text-slate-700 font-semibold mb-2">Preço Último (opcional)</label>
          <input id="modal-preco" type="number" min="0" step="0.01" value="${produto?.preco_ultimo || ''}" class="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900" placeholder="0,00" />
        </div>
      </div>

      <div class="flex gap-3 border-t border-slate-200 bg-slate-50 rounded-b-3xl p-6">
        <button id="modal-cancel" class="flex-1 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-slate-900 hover:bg-slate-100 transition">
          Cancelar
        </button>
        <button id="modal-save" class="flex-1 rounded-2xl bg-emerald-600 px-4 py-3 text-white hover:bg-emerald-700 transition">
          Salvar
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const inputNome = modal.querySelector('#modal-nome');
  const dropdownAutocomplete = modal.querySelector('#autocomplete-dropdown');
  const inputCategoria = modal.querySelector('#modal-categoria');
  const inputUnidade = modal.querySelector('#modal-unidade');
  const inputQuantidade = modal.querySelector('#modal-quantidade');
  const inputEstoqueMinimo = modal.querySelector('#modal-estoque-minimo');
  const inputDataValidade = modal.querySelector('#modal-data-validade');
  const inputPreco = modal.querySelector('#modal-preco');
  const btnCancel = modal.querySelector('#modal-cancel');
  const btnSave = modal.querySelector('#modal-save');

  let timeoutAutocomplete = null;

  inputNome?.addEventListener('input', async (e) => {
    clearTimeout(timeoutAutocomplete);
    const termo = String(e.target.value || '').trim();

    if (termo.length < 2) {
      dropdownAutocomplete.innerHTML = '';
      return;
    }

    timeoutAutocomplete = setTimeout(async () => {
      const resultados = await buscarNoCatalogo(termo);
      dropdownAutocomplete.innerHTML = resultados.map((item) => `
        <button type="button" class="w-full text-left rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 hover:bg-emerald-50 transition autocomplete-item" data-id="${item.id}" data-nome="${item.nome_canonico}">
          ${item.nome_canonico}
        </button>
      `).join('');

      dropdownAutocomplete.querySelectorAll('.autocomplete-item').forEach((item) => {
        item.addEventListener('click', (e) => {
          e.preventDefault();
          catalogoId = item.dataset.id;
          inputNome.value = item.dataset.nome;
          dropdownAutocomplete.innerHTML = '';
        });
      });
    }, 300);
  });

  btnCancel?.addEventListener('click', () => {
    modal.remove();
  });

  btnSave?.addEventListener('click', async () => {
    const nome = String(inputNome?.value || '').trim();
    const categoria = String(inputCategoria?.value || '').trim();
    const unidade = String(inputUnidade?.value || '').trim();
    const quantidade = inputQuantidade ? Number(inputQuantidade.value) : 0;
    const estoqueMinimo = inputEstoqueMinimo ? Number(inputEstoqueMinimo.value) : 0;
    const dataValidade = inputDataValidade?.value || null;
    const preco = inputPreco ? Number(inputPreco.value) || null : null;

    if (!nome) {
      showToast('Campo nome é obrigatório', 'aviso');
      return;
    }
    if (!categoria) {
      showToast('Selecione uma categoria', 'aviso');
      return;
    }
    if (!unidade) {
      showToast('Selecione uma unidade', 'aviso');
      return;
    }
    if (Number.isNaN(quantidade) || quantidade < 0) {
      showToast('Quantidade inválida', 'aviso');
      return;
    }

    const { data } = await supabase.auth.getSession();
    const userId = data?.session?.user?.id;

    if (!userId) {
      showToast('Sessão inválida', 'erro');
      return;
    }

    // Se catalogoId não foi selecionado, tenta auto-buscar por nome exato
    let idParaUsarSalvar = catalogoId;
    if (!idParaUsarSalvar) {
      const resultadosBusca = await buscarNoCatalogo(nome);
      if (resultadosBusca.length > 0) {
        // Procura por match exato
        const matchExato = resultadosBusca.find((item) => 
          item.nome_canonico.toLowerCase() === nome.toLowerCase()
        );
        if (matchExato) {
          idParaUsarSalvar = matchExato.id;
        }
      }
    }

    const dados = {
      nome,
      categoria,
      unidade,
      quantidade_atual: quantidade,
      estoque_minimo: estoqueMinimo,
      data_validade: dataValidade,
      preco_ultimo: preco,
      ...(idParaUsarSalvar && { catalogo_id: idParaUsarSalvar })
    };

    let resultado = null;
    if (modoEdicao) {
      resultado = await editarProduto(id, dados);
    } else {
      resultado = await adicionarProduto(userId, dados);
    }

    if (resultado) {
      showToast(`Produto ${modoEdicao ? 'atualizado' : 'adicionado'} com sucesso`, 'sucesso');
      modal.remove();
      await renderInventario(container);
    } else {
      showToast('Erro ao salvar produto', 'erro');
    }
  });
}

/**
 * Abre dialog de confirmação de exclusão
 * @param {string} id
 * @param {HTMLElement} container
 */
function confirmarExclusao(id, container) {
  if (confirm('Tem certeza que deseja excluir este item?')) {
    excluirProduto(id).then((sucesso) => {
      if (sucesso) {
        showToast('Produto excluído com sucesso', 'sucesso');
        renderInventario(container);
      } else {
        showToast('Erro ao excluir produto', 'erro');
      }
    });
  }
}

/**
 * Renderiza a tela principal de inventário
 * @param {HTMLElement} container
 */
export async function renderInventario(container) {
  container.innerHTML = gerarSkeleton();

  const { data } = await supabase.auth.getSession();
  const userId = data?.session?.user?.id;

  if (!userId) {
    container.innerHTML = `<div class="rounded-3xl bg-white p-8 shadow-sm border border-red-200 text-red-700">Erro: sessão inválida.</div>`;
    return;
  }

  const produtos = await listarProdutos(userId);

  let filtroCategoria = '';
  let termoBusca = '';

  const categorias = Array.from(new Set(produtos.map((p) => p.categoria).filter(Boolean))).sort();

  const renderizarTela = () => {
    const produtosFiltrados = produtos.filter((p) => {
      const categoriaOk = !filtroCategoria || p.categoria === filtroCategoria;
      const buscaOk = !termoBusca || p.nome.toLowerCase().includes(termoBusca.toLowerCase());
      return categoriaOk && buscaOk;
    });

    container.innerHTML = `
      <div class="space-y-6">
        <div class="rounded-3xl bg-white p-6 shadow-sm border border-slate-200">
          <div class="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h3 class="text-2xl font-semibold text-slate-900">Inventário</h3>
              <p class="text-slate-500 mt-1">Gerencie seus produtos e validades.</p>
            </div>
            <button id="btn-add-produto" class="rounded-2xl bg-emerald-600 px-6 py-3 text-white font-semibold hover:bg-emerald-700 transition">
              ➕ Adicionar Produto
            </button>
          </div>

          <div class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <input id="search-input" type="text" placeholder="Buscar por nome..." value="${termoBusca}" class="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900" />
            </div>
            <div>
              <select id="filter-category" class="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900">
                <option value="">Todas as categorias</option>
                ${categorias.map((cat) => `<option value="${cat}" ${filtroCategoria === cat ? 'selected' : ''}>${cat}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>

        <div id="produtos-grid" class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"></div>
      </div>
    `;

    const grid = container.querySelector('#produtos-grid');
    if (!grid) return;

    if (produtosFiltrados.length === 0) {
      grid.innerHTML = `
        <div class="col-span-full text-center rounded-3xl border border-slate-200 bg-slate-50 p-12 text-slate-600">
          <div class="text-5xl mb-4">📦</div>
          <p class="font-semibold text-lg">Sua despensa está vazia</p>
          <p class="text-sm mt-2">Adicione o primeiro item!</p>
        </div>
      `;
    } else {
      produtosFiltrados.forEach((produto) => {
        grid.appendChild(criarCardProduto(produto));
      });
    }

    const btnAdd = container.querySelector('#btn-add-produto');
    const inputSearch = container.querySelector('#search-input');
    const selectCategory = container.querySelector('#filter-category');

    btnAdd?.addEventListener('click', () => abrirModal(null, produtos, container));

    inputSearch?.addEventListener('input', (e) => {
      termoBusca = String(e.target.value || '');
      renderizarTela();
    });

    selectCategory?.addEventListener('change', (e) => {
      filtroCategoria = String(e.target.value || '');
      renderizarTela();
    });

    grid?.addEventListener('click', (e) => {
      const btnElemento = e.target.closest('[data-action]');
      if (!btnElemento) return;

      const id = e.target.closest('[data-id]')?.dataset.id;
      const acao = btnElemento.dataset.action;

      if (acao === 'editar' && id) {
        abrirModal(id, produtos, container);
      } else if (acao === 'excluir' && id) {
        confirmarExclusao(id, container);
      }
    });
  };

  renderizarTela();
}
