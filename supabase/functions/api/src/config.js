// Configurações: tudo que o administrador ajusta no painel. Fica em memória por poucos segundos em cada instância,
// então ler é imediato (sem consulta) e gravar atualiza o banco e a memória.
import { all, run } from './db.js';
import { env, PROD } from './env.js';
import { bad, parseJ } from './http.js';

let values_ = new Map(),
  loadedAt = 0;
const TTL = 3000,
  hooks = [];
export const onLoad = f => hooks.push(f); // outros dados pequenos que também ficam em memória (itens da Loja)
export const forget = () => {
  loadedAt = 0;
};
export async function loadConfig() {
  if (Date.now() - loadedAt < TTL) return;
  loadedAt = Date.now();
  try {
    values_ = new Map((await all('SELECT key, value FROM settings')).map(r => [r.key, parseJ(r.value, null)]));
    for (const h of hooks) await h();
  } catch (e) {
    loadedAt = 0;
    throw e;
  }
}
export const setting = (key, def = null) => {
  const v = values_.get(key);
  return v === undefined || v === null ? def : v;
};
export async function setSetting(key, value) {
  await run(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
    key,
    JSON.stringify(value),
  );
  values_.set(key, value);
}
export async function delSetting(...keys) {
  for (const k of keys) {
    await run('DELETE FROM settings WHERE key = ?', k);
    values_.delete(k);
  }
}

// Chat, Missões e Atalhos começam desligados na versão publicada; FEAT_DEFAULT=on/off força o contrário.
const FEAT_DEF = env.FEAT_DEFAULT ? env.FEAT_DEFAULT === 'on' : !PROD;
export const GROUPS = [
  { id: 'signup', name: 'Cadastro e login', desc: 'Quem pode entrar e como as contas são protegidas.' },
  { id: 'mod', name: 'Moderação automática', desc: 'Filtros e limites que ajudam a equipe a cuidar da comunidade.' },
  { id: 'chat', name: 'Chat e comunidade', desc: 'Regras de conversa, imagens, grupos e publicações.' },
  { id: 'economy', name: 'Moedas e economia', desc: 'Bônus, recompensas e a parte dos criadores.' },
  { id: 'push', name: 'Notificações (padrões)', desc: 'O que vale para todos, antes de cada pessoa ajustar o seu.' },
  { id: 'app', name: 'Recursos e aviso no app', desc: 'Liga ou desliga partes do app para todos e define o recado fixo da tela inicial.' },
];
export const FIELDS = [
  {
    key: 'signupOpen',
    group: 'signup',
    type: 'bool',
    def: true,
    label: 'Aceitar novos cadastros',
    help: 'Desligue para fechar a entrada de gente nova (quem já tem conta continua entrando).',
  },
  {
    key: 'minPassword',
    group: 'signup',
    type: 'int',
    def: 8,
    min: 8,
    max: 32,
    label: 'Tamanho mínimo da senha',
    help: 'Vale para novas contas e para quem trocar a senha.',
  },
  {
    key: 'blockedDomains',
    group: 'signup',
    type: 'list',
    def: [],
    max: 50,
    item: 60,
    label: 'E-mails bloqueados',
    help: 'Domínios que não podem criar conta. Um por linha, ex.: mailinator.com',
  },
  {
    key: 'sessionDays',
    group: 'signup',
    type: 'int',
    def: 30,
    min: 1,
    max: 90,
    label: 'Dias que o login dura',
    help: 'Depois disso a pessoa precisa entrar de novo. Vale para os próximos logins.',
  },
  {
    key: 'bannedWords',
    group: 'mod',
    type: 'list',
    def: [],
    max: 200,
    item: 40,
    label: 'Palavras proibidas',
    help: 'Mensagens, publicações, comentários e avaliações com estas palavras são recusadas. Uma por linha.',
  },
  {
    key: 'reportsToAlert',
    group: 'mod',
    type: 'int',
    def: 3,
    min: 0,
    max: 50,
    label: 'Denúncias abertas para avisar a equipe',
    help: 'Quando um mesmo conteúdo chega a este número, os administradores recebem um alerta. 0 desliga.',
  },
  {
    key: 'reportsPerHour',
    group: 'mod',
    type: 'int',
    def: 20,
    min: 1,
    max: 200,
    label: 'Denúncias por hora, por pessoa',
    help: 'Evita enxurrada de denúncias falsas.',
  },
  {
    key: 'maxMsgLen',
    group: 'chat',
    type: 'int',
    def: 300,
    min: 50,
    max: 1000,
    label: 'Tamanho máximo da mensagem',
    help: 'Letras por mensagem no chat e nos grupos.',
  },
  {
    key: 'slowModeSec',
    group: 'chat',
    type: 'int',
    def: 0,
    min: 0,
    max: 120,
    label: 'Intervalo entre mensagens (segundos)',
    help: 'Cada pessoa só envia uma mensagem a cada tantos segundos. 0 desliga.',
  },
  {
    key: 'allowImages',
    group: 'chat',
    type: 'bool',
    def: true,
    label: 'Permitir imagens no chat',
    help: 'Desligue para aceitar só texto.',
  },
  {
    key: 'allowSpaceCreate',
    group: 'chat',
    type: 'bool',
    def: true,
    label: 'Permitir criar grupos e comunidades',
    help: 'Desligado, só a equipe cria novos grupos.',
  },
  {
    key: 'maxPostLen',
    group: 'chat',
    type: 'int',
    def: 500,
    min: 100,
    max: 2000,
    label: 'Tamanho máximo da publicação',
    help: 'Letras por publicação no feed.',
  },
  {
    key: 'welcomeCoins',
    group: 'economy',
    type: 'int',
    def: 0,
    min: 0,
    max: 5000,
    label: 'Moedas de boas-vindas',
    help: 'Quantas moedas cada conta nova ganha ao se cadastrar.',
  },
  {
    key: 'dailyCoins',
    group: 'economy',
    type: 'int',
    def: 10,
    min: 0,
    max: 1000,
    label: 'Bônus diário (moedas)',
    help: 'Recompensa de quem coleta todo dia.',
  },
  {
    key: 'dailyCoinsPremium',
    group: 'economy',
    type: 'int',
    def: 30,
    min: 0,
    max: 2000,
    label: 'Bônus diário do Premium (moedas)',
    help: 'Recompensa diária de quem tem Premium.',
  },
  {
    key: 'premiumBonusPct',
    group: 'economy',
    type: 'int',
    def: 10,
    min: 0,
    max: 100,
    label: 'Bônus do Premium nos pacotes (%)',
    help: 'Moedas extras que o Premium recebe em cada pacote.',
  },
  {
    key: 'creatorSharePct',
    group: 'economy',
    type: 'int',
    def: 70,
    min: 10,
    max: 95,
    label: 'Parte do criador nas vendas de jogos (%)',
    help: 'O resto fica com a plataforma. Vale para as próximas vendas.',
  },
  {
    key: 'pushOffCats',
    group: 'push',
    type: 'cats',
    def: [],
    label: 'Categorias desligadas para todos',
    help: 'Nenhuma notificação externa destas categorias é enviada. Segurança nunca desliga.',
  },
  {
    key: 'pushDailyLimit',
    group: 'push',
    type: 'int',
    def: 0,
    min: 0,
    max: 100,
    label: 'Limite de notificações externas por dia, por pessoa',
    help: 'Avisos de segurança e manutenção passam sempre. 0 sem limite.',
  },
  {
    key: 'quietDefault',
    group: 'push',
    type: 'bool',
    def: false,
    label: 'Horário silencioso ligado por padrão',
    help: 'Vale só para quem nunca mexeu nas próprias preferências.',
  },
  { key: 'quietFrom', group: 'push', type: 'time', def: '22:00', label: 'Silêncio começa às', help: '' },
  { key: 'quietTo', group: 'push', type: 'time', def: '07:00', label: 'Silêncio termina às', help: '' },
  {
    key: 'featChat',
    group: 'app',
    type: 'bool',
    def: FEAT_DEF,
    label: 'Chat liberado',
    help: 'Desligado: a aba Chat mostra "Em desenvolvimento, em breve será lançado".',
  },
  {
    key: 'featMissions',
    group: 'app',
    type: 'bool',
    def: FEAT_DEF,
    label: 'Missões liberadas',
    help: 'Desligado: as missões da plataforma ficam escondidas no app.',
  },
  {
    key: 'featShortcuts',
    group: 'app',
    type: 'bool',
    def: FEAT_DEF,
    label: 'Atalhos na tela inicial',
    help: 'Desligado: os atalhos saem da Início e da personalização.',
  },
  {
    key: 'appSig',
    group: 'app',
    type: 'text',
    def: env.APP_SIG || 'A31C58B91E9672285B221A2F33E37BA3203030A038ECFD3ABB434002EAF49B93',
    max: 200,
    label: 'Assinaturas oficiais do app (SHA-256)',
    help: 'O app compara a própria assinatura com esta lista (separe com vírgula) e avisa o jogador quando a cópia não é a oficial. Deixe vazio para desligar o aviso.',
  },
  {
    key: 'homeNotice',
    group: 'app',
    type: 'text',
    def: '',
    max: 160,
    label: 'Aviso na tela inicial',
    help: 'Aparece no topo da Início para todos. Deixe vazio para esconder.',
  },
];
const BY = Object.fromEntries(FIELDS.map(f => [f.key, f]));

export const val = key => {
  const f = BY[key];
  if (!f) return undefined;
  const v = setting('cfg', {})[key];
  return v === undefined ? f.def : v;
};
export const values = () => Object.fromEntries(FIELDS.map(f => [f.key, val(f.key)]));
function clean(f, v, cats) {
  if (f.type === 'bool') return !!v;
  if (f.type === 'int') {
    const n = Number(v);
    if (!Number.isInteger(n) || n < f.min || n > f.max) bad(`${f.label}: use um número de ${f.min} a ${f.max}`);
    return n;
  }
  if (f.type === 'text')
    return String(v ?? '')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
      .trim()
      .slice(0, f.max);
  if (f.type === 'time') {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v))) bad(`${f.label}: use HH:MM`);
    return String(v);
  }
  if (f.type === 'list') {
    const a = (Array.isArray(v) ? v : String(v ?? '').split(/[\n,;]/))
      .map(x => String(x).trim().toLowerCase().replace(/\s+/g, ' '))
      .filter(Boolean)
      .map(x => x.slice(0, f.item));
    return [...new Set(a)].slice(0, f.max);
  }
  if (f.type === 'cats') {
    const a = (Array.isArray(v) ? v : []).map(String).filter(x => cats[x] && !cats[x].locked);
    return [...new Set(a)];
  }
  return v;
}
export async function save(patch, cats) {
  const cur = { ...setting('cfg', {}) },
    notes = [];
  for (const [k, v] of Object.entries(patch || {})) {
    const f = BY[k];
    if (!f) continue;
    const nv = clean(f, v, cats),
      ov = val(k);
    if (JSON.stringify(nv) !== JSON.stringify(ov)) {
      cur[k] = nv;
      notes.push(`${f.label}: ${fmt(f, ov)} → ${fmt(f, nv)}`);
    }
  }
  if (notes.length) await setSetting('cfg', cur);
  return notes;
}
const fmt = (f, v) =>
  f.type === 'bool'
    ? v
      ? 'ligado'
      : 'desligado'
    : Array.isArray(v)
      ? v.length + ' item(ns)'
      : String(v === '' ? 'vazio' : v).slice(0, 40);
// palavras proibidas: acha a primeira que aparece como palavra inteira (sem acento/maiúscula)
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const badWord = text => {
  const list = val('bannedWords');
  if (!list.length || !text) return '';
  const t = ' ' + norm(text).replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
  for (const w of list) {
    const n =
      ' ' +
      norm(w)
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim() +
      ' ';
    if (n.trim() && t.includes(n)) return w;
  }
  return '';
};
