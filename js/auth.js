import { supabase } from './supabase.js';
import { showToast } from './utils.js';

// Mapeamento de erros do Supabase para português
const errorMap = {
  'Invalid login credentials': 'E-mail ou senha incorretos.',
  'User already registered': 'Esse e-mail já está em uso.',
  'Password should be a string with at least 6 characters': 'A senha deve ter pelo menos 6 caracteres.',
  'Email not confirmed': 'E-mail não confirmado. Verifique sua caixa de entrada.',
  'User not found': 'Usuário não encontrado. Verifique o e-mail informado.',
};

function traduzErro(error) {
  if (!error) return 'Ocorreu um erro inesperado.';
  return errorMap[error.message] || error.message;
}

// ─── Funções exportadas para uso em outros módulos ───────────────────────────

export async function signUp(email, password, name) {
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name } },
    });
    if (error) throw error;
    showToast('Conta criada! Verifique seu e-mail para confirmar.', 'sucesso');
    return data;
  } catch (error) {
    showToast(traduzErro(error), 'erro');
    return null;
  }
}

export async function signIn(email, password) {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    // Redirecionamento direto — sem depender de eventos
    window.location.replace('app.html');
    return data;
  } catch (error) {
    showToast(traduzErro(error), 'erro');
    return null;
  }
}

export async function signOut() {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    return true;
  } catch (error) {
    showToast(traduzErro(error), 'erro');
    return false;
  }
}

export async function resetPassword(email) {
  try {
    const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + '/index.html',
    });
    if (error) throw error;
    showToast('E-mail de recuperação enviado!', 'sucesso');
    return data;
  } catch (error) {
    showToast(traduzErro(error), 'erro');
    return null;
  }
}

export async function getUser() {
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.user || null;
  } catch {
    return null;
  }
}

// ─── Lógica exclusiva do index.html ──────────────────────────────────────────
// Só executa se os elementos do formulário de login existirem na página

function alternarAbas() {
  const tabLogin    = document.getElementById('tab-login');
  const tabSignup   = document.getElementById('tab-signup');
  const loginPanel  = document.getElementById('login-panel');
  const signupPanel = document.getElementById('signup-panel');
  if (!tabLogin) return;

  tabLogin.addEventListener('click', () => {
    tabLogin.classList.add('bg-white', 'shadow-sm');
    tabLogin.classList.remove('text-slate-600');
    tabSignup.classList.remove('bg-white', 'shadow-sm');
    tabSignup.classList.add('text-slate-600');
    loginPanel.classList.remove('hidden');
    signupPanel.classList.add('hidden');
  });

  tabSignup.addEventListener('click', () => {
    tabSignup.classList.add('bg-white', 'shadow-sm');
    tabSignup.classList.remove('text-slate-600');
    tabLogin.classList.remove('bg-white', 'shadow-sm');
    tabLogin.classList.add('text-slate-600');
    signupPanel.classList.remove('hidden');
    loginPanel.classList.add('hidden');
  });
}

function vincularEnter(campoId, botaoId) {
  const campo = document.getElementById(campoId);
  if (!campo) return;
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById(botaoId)?.click();
  });
}

function bindForms() {
  document.getElementById('btn-login')?.addEventListener('click', async () => {
    const email    = document.getElementById('login-email')?.value.trim() || '';
    const password = document.getElementById('login-password')?.value || '';
    if (!email || !password) { showToast('Preencha e-mail e senha.', 'aviso'); return; }
    await signIn(email, password);
  });

  document.getElementById('btn-signup')?.addEventListener('click', async () => {
    const name     = document.getElementById('signup-name')?.value.trim() || '';
    const email    = document.getElementById('signup-email')?.value.trim() || '';
    const password = document.getElementById('signup-password')?.value || '';
    if (!name || !email || !password) { showToast('Preencha todos os campos.', 'aviso'); return; }
    await signUp(email, password, name);
  });

  document.getElementById('btn-reset')?.addEventListener('click', async () => {
    const email = document.getElementById('reset-email')?.value.trim() || '';
    if (!email) { showToast('Informe o e-mail.', 'aviso'); return; }
    await resetPassword(email);
  });

  document.getElementById('btn-show-reset')?.addEventListener('click', () => {
    document.getElementById('reset-panel')?.classList.toggle('hidden');
  });

  // Enter funciona em todos os campos (teclado e numpad)
  vincularEnter('login-email',    'btn-login');
  vincularEnter('login-password', 'btn-login');
  vincularEnter('signup-name',    'btn-signup');
  vincularEnter('signup-email',   'btn-signup');
  vincularEnter('signup-password','btn-signup');
  vincularEnter('reset-email',    'btn-reset');
}

async function iniciarIndexHtml() {
  // Só redireciona se já há sessão ativa E não viemos de um link de confirmação
  const hash   = window.location.hash   || '';
  const search = window.location.search || '';
  const veioDeLinkExterno = hash.includes('access_token') || search.includes('access_token');

  if (!veioDeLinkExterno) {
    const { data } = await supabase.auth.getSession();
    if (data?.session) {
      window.location.replace('app.html');
      return;
    }
  }

  alternarAbas();
  bindForms();
}

// Executa apenas se estiver no index.html (tem o botão de login)
if (document.getElementById('btn-login') !== null ||
    document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', iniciarIndexHtml);
}
