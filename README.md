# 🥦 HRP — Home Resource Planner

> Sistema web de gestão doméstica integrada com controle de inventário de alimentos e planejamento de refeições baseado nos ingredientes disponíveis.

[![Deploy](https://img.shields.io/badge/deploy-vercel-black?logo=vercel)](https://hrp-home-resource-planner.vercel.app/)
[![GitHub](https://img.shields.io/badge/repositório-github-181717?logo=github)](https://github.com/carlosfugita/hrp-home-resource-planner)
[![Supabase](https://img.shields.io/badge/banco-supabase-3ECF8E?logo=supabase)](https://supabase.com)
[![Licença](https://img.shields.io/badge/licença-MIT-green)](LICENSE)

---

## 🌐 Acesso

**Aplicação em produção:** [hrp-home-resource-planner.vercel.app](https://hrp-home-resource-planner.vercel.app/)

---

## 📋 Sobre o projeto

O HRP é uma aplicação web desenvolvida como projeto acadêmico do curso de **Análise e Desenvolvimento de Sistemas (ADS) — 1º semestre**, com o objetivo de resolver um problema cotidiano real: o desperdício de alimentos e a dificuldade de planejar refeições com o que já se tem em casa.

O sistema permite cadastrar os alimentos disponíveis no inventário doméstico e, a partir disso, sugerir automaticamente quais receitas podem ser preparadas com os ingredientes presentes — descontando as quantidades utilizadas após o preparo.

---

## ✅ Funcionalidades

- **Autenticação completa:** cadastro, login, logout e recuperação de senha por e-mail
- **Gestão de inventário:** cadastro de produtos com nome, categoria, quantidade, unidade, estoque mínimo, data de validade e preço
- **Alertas visuais:** badges de "Vencido", "Estoque baixo" e "Vence em X dias" em tempo real
- **Receitas disponíveis:** listagem automática de receitas possíveis com base no inventário atual do usuário
- **Algoritmo de matching por ID:** comparação precisa entre ingredientes da receita e produtos do inventário, sem depender de comparação de texto
- **Detalhe da receita:** modo de preparo passo a passo com ajuste de porções por multiplicador
- **Confirmação de preparo:** dedução automática das quantidades utilizadas do inventário
- **Filtros:** por categoria, dificuldade e disponibilidade com o estoque atual

---

## 🛠️ Tecnologias

| Tecnologia | Função | Justificativa |
|---|---|---|
| HTML5 + CSS3 + JS ES6+ | Frontend | Stack fundamental sem dependências de framework |
| Tailwind CSS (CDN) | Estilização | Agilidade no desenvolvimento sem build step |
| Supabase | BaaS (Auth + PostgreSQL) | Gratuito, RLS nativo, autenticação pronta |
| Vercel | Hospedagem | Deploy automático via GitHub, gratuito |
| Toastify.js | Notificações | Leve, sem dependências, visual profissional |
| Node.js (seed) | Importação de dados | Popular banco localmente com o catálogo de receitas |

---

## 🏗️ Arquitetura

```
Browser
  └── Vercel (HTML + CSS + JS estático)
        ├── js/supabase.js  → cliente Supabase (ESM)
        ├── js/auth.js      → autenticação
        ├── js/inventario.js → inventário + interface
        ├── js/receitas.js  → receitas + matching
        └── js/utils.js     → utilitários compartilhados

Supabase (PostgreSQL)
  ├── Auth → gerenciamento de usuários e sessões
  ├── catalogo_ingredientes → ingredientes globais com aliases
  ├── produtos → inventário pessoal por usuário (RLS)
  ├── receitas → base de receitas global
  ├── ingredientes_receita → ingredientes de cada receita
  ├── historico_receitas → histórico de preparo por usuário (RLS)
  └── transacoes → gastos domésticos (fase 2)

seed.js (local)
  └── Node.js → popula Supabase com catalogo_ingredientes e receitas via JSON
```

---

## 📁 Estrutura de pastas

```
hrp-home-resource-planner/
├── index.html                  # Tela de login e cadastro
├── app.html                    # Shell da aplicação autenticada
├── vercel.json                 # Configuração de rotas do Vercel
├── seed.js                     # Script de importação de dados (uso local)
├── catalogo_ingredientes.json  # Base de ingredientes com aliases
├── receitas.json               # Base de 60 receitas brasileiras
├── .gitignore
├── README.md
└── js/
    ├── config.js       # Chaves do Supabase (não commitado)
    ├── supabase.js     # Inicialização do cliente Supabase
    ├── auth.js         # Funções de autenticação
    ├── inventario.js   # CRUD de inventário + interface
    ├── receitas.js     # Receitas + algoritmo de matching
    └── utils.js        # Utilitários: datas, unidades, toasts
```

---

## 🗄️ Banco de dados

### Tabelas e relacionamentos

```
auth.users (Supabase Auth)
    │
    ├──< produtos (user_id)
    │       └──> catalogo_ingredientes (catalogo_id)
    │
    ├──< historico_receitas (user_id)
    │       └──> receitas (receita_id)
    │
    └──< transacoes (user_id)

receitas
    └──< ingredientes_receita (receita_id)
            └──> catalogo_ingredientes (ingrediente_id)
```

### Descrição das tabelas

| Tabela | Descrição |
|---|---|
| `catalogo_ingredientes` | Ingredientes globais com `id` fixo e `aliases` (variações de nome) |
| `produtos` | Inventário pessoal do usuário com `catalogo_id` vinculando ao catálogo |
| `receitas` | Base de 60 receitas brasileiras populares |
| `ingredientes_receita` | Ingredientes de cada receita referenciando o catálogo por `ingrediente_id` |
| `historico_receitas` | Registro de cada preparo realizado pelo usuário |
| `transacoes` | Controle financeiro de compras (fase 2) |

### Decisão técnica — Abordagem B (matching por ID)

O matching entre inventário e receitas é feito comparando `produtos.catalogo_id` com `ingredientes_receita.ingrediente_id` — ambos referenciam `catalogo_ingredientes.id`. Isso garante precisão total, sem depender de comparação de texto que sofreria com acentuação, pluralização ou variações de nome.

---

## 🚀 Como rodar localmente

### Pré-requisitos
- [Node.js](https://nodejs.org/) v18+
- [Git](https://git-scm.com/)
- Conta no [Supabase](https://supabase.com)
- Conta no [Vercel](https://vercel.com) (opcional para deploy)
- Extensão [Live Server](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer) no VSCode

### 1. Clonar o repositório

```bash
git clone https://github.com/carlosfugita/hrp-home-resource-planner.git
cd hrp-home-resource-planner
```

### 2. Configurar o Supabase

Crie um projeto em [supabase.com](https://supabase.com) e execute o schema SQL disponível na pasta `/docs` (ou solicite ao mantenedor).

### 3. Configurar as chaves

Crie o arquivo `js/config.js` (não commitado por segurança):

```js
export const SUPABASE_CONFIG = {
  SUPABASE_URL: 'https://seu-projeto.supabase.co',
  SUPABASE_ANON_KEY: 'sua-anon-key-aqui',
};
```

### 4. Popular o banco com receitas

```bash
# Criar arquivo .env na raiz com:
# SUPABASE_URL=https://seu-projeto.supabase.co
# SUPABASE_SERVICE_KEY=sua-service-role-key

npm install @supabase/supabase-js dotenv
node seed.js
```

### 5. Abrir o projeto

Abra `index.html` com o **Live Server** do VSCode e acesse `http://localhost:5500`.

---

## 🔒 Segurança

- **Row Level Security (RLS)** ativo em todas as tabelas com `user_id` — cada usuário acessa apenas seus próprios dados
- **Chaves de API** armazenadas em `js/config.js` (no `.gitignore`) — nunca expostas no repositório
- **Anon Key** do Supabase é segura no frontend pois o RLS impede acesso indevido aos dados
- **Service Role Key** usada apenas no `seed.js` local — nunca no browser

---

## 🗺️ Roadmap — Fase 2

- [ ] Parsing automático de Nota Fiscal Eletrônica (NF-e) via QR Code
- [ ] Análise de gastos com gráficos por categoria
- [ ] Notificações por e-mail para estoque baixo e produtos próximos do vencimento
- [ ] Progressive Web App (PWA) com instalação no celular
- [ ] Responsividade mobile refinada

---

## 👥 Integrantes

Desenvolvido por aluno do curso de **Análise e Desenvolvimento de Sistemas — 1º Semestre**

> Carlos Akira Fugita

---

## 📄 Licença

Este projeto está sob a licença [MIT](LICENSE).