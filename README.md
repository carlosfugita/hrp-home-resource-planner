# HRP - Home Resource Planner

Projeto educacional simples em HTML5, CSS3 e JavaScript ES6 puro.

## Visão geral
- Frontend sem frameworks.
- Tailwind CSS via CDN.
- Supabase JS SDK via CDN.
- Toastify-js via CDN para notificações.
- Hospedagem planejada para Vercel.

## Importante
Este projeto NÃO tem build step. O navegador NÃO lê `process.env`.

### Configuração correta
- Crie `js/config.js` com `SUPABASE_URL` e `SUPABASE_ANON_KEY`.
- Adicione `js/config.js` em `.gitignore`.
- A Anon Key é segura no frontend desde que o RLS esteja ativo no Supabase.
- No Vercel, variáveis de ambiente funcionam apenas em funções **serverless**, não no HTML estático.

## Arquivos principais
- `index.html` — página de entrada, login e cadastro.
- `app.html` — painel autenticado com abas.
- `js/config.js` — chaves do Supabase (não versionar).
- `js/supabase.js` — inicializa o cliente Supabase.
- `js/auth.js` — funções de autenticação.
- `js/inventario.js` — renderiza módulo de inventário.
- `js/receitas.js` — renderiza módulo de receitas.
- `js/utils.js` — utilitários e notificações.
