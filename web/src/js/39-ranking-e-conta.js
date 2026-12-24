/* ---------- placar dos jogos, ranking geral e minha conta ---------- */
var RK = { games: {}, all: null, err: '' };
function rankRow(r, value) {
  var cls = r.frame ? ' ' + String(r.frame).replace('_', '-') : '';
  return (
    '<div class="li rk' +
    (r.rank < 4 ? ' top r' + r.rank : '') +
    (on() && r.id === S.user.id ? ' me' : '') +
    '"><span class="rkn">' +
    r.rank +
    '</span>' +
    avatarEl(r.avatar, r.name, '', cls.trim()) +
    '<div class="body">' +
    nm(r.name, r.ncolor, r.titleName) +
    '</div><b class="rkv">' +
    value +
    '</b></div>'
  );
}
var fmtN = function (n) {
  return Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
};
function rankLoad(rid) {
  if (RK.games[rid] && RK.games[rid].busy) return;
  RK.games[rid] = { busy: 1, top: [], mine: null };
  api('GET', '/games/' + rid + '/ranking')
    .then(function (r) {
      RK.games[rid] = r;
      render(true);
    })
    .catch(function (e) {
      RK.games[rid] = { top: [], mine: null, err: e.message };
      render(true);
    });
}
function rankGame(g) {
  var r = RK.games[g.rid];
  if (!r) {
    setTimeout(function () {
      rankLoad(g.rid);
    }, 0);
    return '<div class="empty">Carregando o placar…</div>';
  }
  if (r.busy) return '<div class="empty">Carregando o placar…</div>';
  return (
    (r.mine
      ? '<div class="panel mini rkmine"><div class="row"><span>Seu recorde</span><b>' + fmtN(r.mine.score) + ' · ' + r.mine.rank + 'º lugar</b></div></div>'
      : '') +
    (r.top.length
      ? '<div class="list">' +
        r.top
          .map(function (x) {
            return rankRow(x, fmtN(x.score));
          })
          .join('') +
        '</div>'
      : '<div class="empty">' +
        esc(r.err || 'Ninguém marcou pontos ainda.') +
        '<div class="note">O placar aparece nos jogos que enviam a pontuação com <code>GP.score(pontos)</code>.</div></div>')
  );
}
function rankSend(g, n) {
  if (!g.rid || !on()) return Promise.reject(new Error('entre na conta para marcar pontos'));
  if (!isFinite(n)) return Promise.reject(new Error('pontuação inválida'));
  var now = Date.now();
  if (now - (g.scT || 0) < 2000) return Promise.reject(new Error('espere um pouco para enviar de novo'));
  g.scT = now;
  return api('POST', '/games/' + g.rid + '/score', { score: n }).then(function (r) {
    delete RK.games[g.rid];
    if (r.record) toast('Novo recorde: ' + fmtN(r.best) + ' (' + r.rank + 'º lugar)');
    return r;
  });
}
function rankAll() {
  RK.err = '';
  api('GET', '/ranking')
    .then(function (r) {
      RK.all = r;
      if (S.sub === 'ranking') render(true);
    })
    .catch(function (e) {
      RK.err = e.message;
      if (S.sub === 'ranking') render(true);
    });
}
function rankView() {
  var r = RK.all,
    h = subhead('Ranking') + '<p class="sub">Quem mais joga e completa missões. Cada nível vale 500 XP.</p>';
  if (!r) return h + '<div class="empty">' + esc(RK.err || 'Carregando…') + '</div>';
  return (
    h +
    (r.mine
      ? '<div class="panel mini rkmine"><div class="row"><span>Você está em</span><b>' + r.mine.rank + 'º lugar · ' + fmtN(r.mine.xp) + ' XP</b></div></div>'
      : '') +
    (r.top.length
      ? '<div class="list">' +
        r.top
          .map(function (x) {
            return rankRow(x, 'Nível ' + x.level + '<small>' + fmtN(x.xp) + ' XP</small>');
          })
          .join('') +
        '</div>'
      : '<div class="empty">O ranking começa quando alguém jogar a primeira partida.</div>')
  );
}
function accountView() {
  if (!on()) return subhead('Minha conta') + '<div class="empty">Entre na sua conta primeiro.</div>';
  var adm = S.user.role === 'admin';
  return (
    subhead('Minha conta') +
    '<div class="panel"><b>Baixar meus dados</b><p class="note">Um arquivo com perfil, jogos, publicações, mensagens, compras e pontuações.</p><button class="btn ghost sm" data-a="acexport">' +
    ic('save') +
    'Baixar arquivo</button></div>' +
    '<div class="panel" style="margin-top:12px"><b>Excluir minha conta</b><p class="note">Apaga perfil, publicações, mensagens, progresso e moedas. Não dá para desfazer. Jogos seus que alguém comprou continuam só na biblioteca de quem pagou, sem o seu nome.</p>' +
    (adm
      ? '<p class="note">Contas de administrador não podem ser excluídas pelo app.</p>'
      : S.acDel
        ? (S.user.google
            ? ''
            : '<label class="f" for="acPass">Sua senha</label><input class="in" id="acPass" type="password" autocomplete="current-password">') +
          '<label class="f" for="acWord">Digite EXCLUIR para confirmar</label><input class="in" id="acWord" autocomplete="off" autocapitalize="characters"><div class="dev" style="margin-top:12px"><button class="btn ghost sm" data-a="acdelx">Cancelar</button><button class="btn danger sm" data-a="acdelgo">Excluir para sempre</button></div>'
        : '<button class="btn danger sm" data-a="acdel">Quero excluir</button>') +
    '</div>'
  );
}
function contaAct(a, v) {
  switch (a) {
    case 'sub':
      if (v === 'ranking') {
        goSub(v);
        rankAll();
        return true;
      }
      if (v === 'account') {
        S.acDel = 0;
        goSub(v);
        return true;
      }
      return false;
    case 'acdel':
      S.acDel = 1;
      render(true);
      return true;
    case 'acdelx':
      S.acDel = 0;
      render(true);
      return true;
    case 'acexport':
      api('GET', '/me/export')
        .then(function (j) {
          var l = document.createElement('a');
          l.href = URL.createObjectURL(new Blob([JSON.stringify(j, null, 2)], { type: 'application/json' }));
          l.download = 'meus-dados-game-platform.json';
          l.click();
          toast('Arquivo pronto');
        })
        .catch(function (e) {
          toast(e.message);
        });
      return true;
    case 'acdelgo': {
      var p = document.getElementById('acPass'),
        w = document.getElementById('acWord');
      api('DELETE', '/me', { password: p ? p.value : '', phrase: w ? w.value : '' })
        .then(function () {
          S.acDel = 0;
          S.sub = null;
          S.tab = 'home';
          logout(true);
          toast('Conta excluída');
        })
        .catch(function (e) {
          toast(e.message);
        });
      return true;
    }
  }
  return false;
}
