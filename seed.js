// ============================================================
// HRP — seed.js
// Popula o Supabase com o catálogo de ingredientes e receitas
//
// PRÉ-REQUISITOS (execute no terminal antes de rodar):
//   npm install @supabase/supabase-js dotenv
//
// CONFIGURAÇÃO:
//   Crie um arquivo .env na mesma pasta deste script com:
//   SUPABASE_URL=https://seu-projeto.supabase.co
//   SUPABASE_SERVICE_KEY=sua-service-role-key-aqui
//   (Service key está em: Supabase → Settings → API → service_role)
//
// EXECUÇÃO:
//   node seed.js
// ============================================================

import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

// --- Validação das variáveis de ambiente ---
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('\n❌ Erro: variáveis de ambiente não encontradas.');
  console.error('   Crie um arquivo .env com SUPABASE_URL e SUPABASE_SERVICE_KEY.\n');
  process.exit(1);
}

// Service key bypassa o RLS — usado apenas localmente, nunca no browser
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

// --- Carregar os JSONs ---
let catalogo, receitas;
try {
  catalogo = JSON.parse(readFileSync(join(__dirname, 'catalogo_ingredientes.json'), 'utf-8'));
  receitas = JSON.parse(readFileSync(join(__dirname, 'receitas.json'), 'utf-8'));
  console.log(`\n📦 Catálogo carregado: ${catalogo.length} ingredientes`);
  console.log(`🍽️  Receitas carregadas: ${receitas.length} receitas\n`);
} catch (err) {
  console.error('❌ Erro ao ler os arquivos JSON:', err.message);
  console.error('   Certifique-se de que catalogo_ingredientes.json e receitas.json');
  console.error('   estão na mesma pasta que seed.js\n');
  process.exit(1);
}

// --- Seed do catálogo de ingredientes ---
async function seedCatalogo() {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('ETAPA 1 — Catálogo de ingredientes');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  let inseridos = 0;
  let jaExistiam = 0;
  let erros = 0;

  for (const ingrediente of catalogo) {
    // Verificar se já existe pelo ID
    const { data: existente, error: erroConsulta } = await supabase
      .from('catalogo_ingredientes')
      .select('id')
      .eq('id', ingrediente.id)
      .maybeSingle();

    if (erroConsulta) {
      console.error(`  ❌ Erro ao verificar ${ingrediente.id}:`, erroConsulta.message);
      erros++;
      continue;
    }

    if (existente) {
      console.log(`  — já existe: ${ingrediente.id} (${ingrediente.nome_canonico})`);
      jaExistiam++;
      continue;
    }

    // Inserir novo ingrediente
    const { error: erroInsert } = await supabase
      .from('catalogo_ingredientes')
      .insert({
        id: ingrediente.id,
        nome_canonico: ingrediente.nome_canonico,
        categoria_ingrediente: ingrediente.categoria_ingrediente,
        aliases: ingrediente.aliases,
      });

    if (erroInsert) {
      console.error(`  ❌ Erro ao inserir ${ingrediente.id}:`, erroInsert.message);
      erros++;
    } else {
      console.log(`  ✓ ${ingrediente.id} — ${ingrediente.nome_canonico}`);
      inseridos++;
    }
  }

  console.log(`\n📊 Catálogo: ${inseridos} inseridos, ${jaExistiam} já existiam, ${erros} erros\n`);
  return erros;
}

// --- Seed das receitas ---
async function seedReceitas() {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('ETAPA 2 — Receitas e ingredientes');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  let inseridas = 0;
  let jaExistiam = 0;
  let erros = 0;
  let totalIngredientes = 0;

  for (const receita of receitas) {
    // Verificar se já existe pelo nome (campo UNIQUE no banco)
    const { data: existente, error: erroConsulta } = await supabase
      .from('receitas')
      .select('id')
      .eq('nome', receita.nome)
      .maybeSingle();

    if (erroConsulta) {
      console.error(`  ❌ Erro ao verificar "${receita.nome}":`, erroConsulta.message);
      erros++;
      continue;
    }

    if (existente) {
      console.log(`  — já existe: "${receita.nome}"`);
      jaExistiam++;
      continue;
    }

    // Inserir a receita e capturar o UUID gerado
    const { data: novaReceita, error: erroReceita } = await supabase
      .from('receitas')
      .insert({
        nome: receita.nome,
        categoria: receita.categoria,
        tempo_preparo_min: receita.tempo_preparo_min,
        porcoes_base: receita.porcoes_base,
        dificuldade: receita.dificuldade,
        modo_preparo: receita.modo_preparo,
      })
      .select('id')
      .single();

    if (erroReceita) {
      console.error(`  ❌ Erro ao inserir "${receita.nome}":`, erroReceita.message);
      erros++;
      continue;
    }

    const receitaId = novaReceita.id;

    // Montar lote de ingredientes para bulk insert
    const ingredientesParaInserir = receita.ingredientes.map((ing) => ({
      receita_id: receitaId,
      ingrediente_id: ing.ingrediente_id,
      nome_exibicao: ing.nome_exibicao,
      quantidade: ing.quantidade,
      unidade: ing.unidade,
    }));

    // Inserir todos os ingredientes da receita em uma única chamada
    const { error: erroIngredientes } = await supabase
      .from('ingredientes_receita')
      .insert(ingredientesParaInserir);

    if (erroIngredientes) {
      console.error(`  ❌ Erro ao inserir ingredientes de "${receita.nome}":`, erroIngredientes.message);
      // Remover a receita inserida para manter consistência
      await supabase.from('receitas').delete().eq('id', receitaId);
      erros++;
      continue;
    }

    console.log(`  ✓ "${receita.nome}" — ${ingredientesParaInserir.length} ingredientes`);
    inseridas++;
    totalIngredientes += ingredientesParaInserir.length;
  }

  console.log(`\n📊 Receitas: ${inseridas} inseridas, ${jaExistiam} já existiam, ${erros} erros`);
  console.log(`📊 Ingredientes inseridos: ${totalIngredientes}\n`);
  return erros;
}

// --- Execução principal ---
async function main() {
  console.log('\n🚀 Iniciando seed do banco HRP...\n');

  const errosCatalogo = await seedCatalogo();
  const errosReceitas = await seedReceitas();

  const totalErros = errosCatalogo + errosReceitas;

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  if (totalErros === 0) {
    console.log('✅ Seed concluído com sucesso! Banco pronto para uso.');
  } else {
    console.log(`⚠️  Seed concluído com ${totalErros} erro(s). Verifique as mensagens acima.`);
  }
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

main().catch((err) => {
  console.error('\n❌ Erro fatal:', err.message);
  process.exit(1);
});
