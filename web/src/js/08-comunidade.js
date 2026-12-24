/* ---------- chat e comunidade ---------- */
P.img = '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 9"/>';
P.x = '<path d="M6 6l12 12M18 6 6 18"/>';
P.cal = '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>';
function SOC0() {
  return {
    ctab: 'feed',
    cf: 'foryou',
    rsp: { group: [], community: [] },
    rconv: [],
    cun: 0,
    spc: null,
    sptab: 'feed',
    rcm: {},
    ocm: null,
    cform: null,
    room: null,
    rooms: {},
    pimg: '',
    pgame: '',
    fres: null,
    sq: '',
    fol: {},
  };
}
var SOCTABS = [
  ['msgs', 'Mensagens', 'chat'],
  ['friends', 'Amigos', 'user'],
  ['feed', 'Feed', 'users'],
  ['groups', 'Grupos', 'users'],
  ['comms', 'Comunidades', 'star'],
  ['notif', 'Avisos', 'bell'],
];
function needAcc(t) {
  return (
    '<div class="empty">Para usar ' +
    t +
    ', é preciso ter uma conta.<br>Entre ou crie a sua para conversar com jogadores de verdade.<div style="margin-top:12px"><button class="btn sm" data-a="sub" data-v="auth">Entrar ou criar conta</button></div></div>'
  );
}
function socNotifs() {
  return S.rupd.filter(isSoc);
}
function socUnseen() {
  return socNotifs().filter(function (n) {
    return S.seen.indexOf(n.id) < 0;
  }).length;
}
function who(n, url, cls, fr) {
  return avatarEl(url, n, cls, fr);
}
function nm(n, nc, tt) {
  return '<b' + (nc ? ' class="' + String(nc).replace('_', '-') + '"' : '') + '>' + esc(n) + '</b>' + (tt ? '<span class="ttl sm">' + esc(tt) + '</span>' : '');
}
function tabsBar() {
  return (
    '<div class="tabs">' +
    SOCTABS.map(function (t) {
      var b = t[0] === 'msgs' ? S.cun : t[0] === 'notif' ? socUnseen() : 0;
      return (
        '<button data-a="ctab" data-v="' +
        t[0] +
        '" aria-pressed="' +
        (S.ctab === t[0]) +
        '">' +
        ic(t[2]) +
        t[1] +
        (b ? '<em>' + b + '</em>' : '') +
        '</button>'
      );
    }).join('') +
    '</div>'
  );
}
/* ----- feed ----- */
function postCard(p) {
  var g = p.game_id && find('r' + p.game_id),
    lk = !!p.liked,
    mine = on() && S.user && p.author_id === S.user.id,
    open = S.ocm === p.id,
    cs = S.rcm[p.id] || [];
  return (
    '<div class="post"><div class="ph">' +
    who(p.author, p.author_avatar, 'sm', p.author_frame) +
    '<div class="body">' +
    nm(p.author, p.author_ncolor, p.author_titleName) +
    '<span class="note">' +
    rel(p.created_at) +
    (p.space_name ? ' · em ' + esc(p.space_name) : '') +
    '</span></div>' +
    (on() && !mine && S.user
      ? '<button class="chip sm" data-a="follow" data-v="' +
        p.author_id +
        '" aria-pressed="' +
        !!p.following +
        '">' +
        (p.following ? 'Seguindo' : 'Seguir') +
        '</button>'
      : '') +
    '</div>' +
    '<div class="pt">' +
    mentionHtml(p.text) +
    '</div>' +
    (g
      ? '<button class="gref" data-a="open" data-v="' + g.id + '">' + ic('pad') + '<span>' + esc(g.title) + '</span>' + ic('chev', 'chv') + '</button>'
      : p.game_title
        ? '<div class="gref off">' + ic('pad') + '<span>' + esc(p.game_title) + '</span></div>'
        : '') +
    '<div class="pa"><button data-a="like" data-v="r' +
    p.id +
    '" aria-pressed="' +
    lk +
    '" class="' +
    (lk ? 'on' : '') +
    '">' +
    ic('heart') +
    p.likes +
    '</button><button data-a="cmt" data-v="' +
    p.id +
    '" aria-pressed="' +
    open +
    '">' +
    ic('chat') +
    p.comments +
    '</button>' +
    (mine || (S.user && S.user.role === 'admin')
      ? '<button class="del" data-a="delpost" data-v="r' + p.id + '">Excluir</button>'
      : '<button class="del" data-a="report" data-v="post:' + p.id + '">Denunciar</button>') +
    '</div>' +
    (open
      ? '<div class="cms">' +
        (cs.length
          ? cs
              .map(function (k) {
                return (
                  '<div class="cm">' +
                  who(k.author, k.author_avatar, 'xs', k.author_frame) +
                  '<div class="body">' +
                  nm(k.author, k.author_ncolor, k.author_titleName) +
                  ' <span class="note">' +
                  rel(k.created_at) +
                  '</span><div>' +
                  mentionHtml(k.text) +
                  '</div></div>' +
                  (S.user && (k.user_id === S.user.id || S.user.role === 'admin')
                    ? '<button class="ib sm" data-a="delcm" data-v="' + k.id + ':' + p.id + '" aria-label="Excluir comentário">' + ic('trash') + '</button>'
                    : '') +
                  '</div>'
                );
              })
              .join('')
          : '<div class="note">Seja o primeiro a responder.</div>') +
        '<div class="row" style="gap:8px;margin-top:8px"><input class="in" id="cmIn" maxlength="300" placeholder="Escreva uma resposta" autocomplete="off"><button class="btn sm" data-a="cmsend" data-v="' +
        p.id +
        '" style="flex:none" aria-label="Responder">' +
        ic('send') +
        '</button></div></div>'
      : '') +
    '</div>'
  );
}
function mentionHtml(t) {
  return esc(t).replace(/(^|\s)@([A-Za-z0-9_.-]{3,20})/g, '$1<span class="mn">@$2</span>');
}
function composer(spaceId) {
  return (
    '<div class="panel"><textarea class="in" id="postText" style="min-height:70px;white-space:normal;font-family:var(--font);font-size:14px" maxlength="500" placeholder="Compartilhe uma dica, um recorde ou pergunte algo">' +
    esc(S.draft.post) +
    '</textarea><div class="row" style="margin-top:8px;gap:8px"><select class="in" id="postGame" style="max-width:55%"><option value="">Sem jogo</option>' +
    all()
      .map(function (g) {
        return '<option value="' + g.id + '"' + (S.draft.pg === g.id ? ' selected' : '') + '>' + esc(g.title) + '</option>';
      })
      .join('') +
    '</select><button class="btn sm" data-a="post"' +
    (spaceId ? ' data-v="' + spaceId + '"' : '') +
    '>' +
    ic('send') +
    'Criar publicação</button></div></div>'
  );
}
function feedView() {
  if (!on()) {
    var lp = S.posts
      .map(function (p) {
        return (
          '<div class="post"><div class="ph">' +
          who(S.name, S.avatar, 'sm') +
          '<div class="body"><b>' +
          esc(S.name) +
          '</b></div></div><div class="pt">' +
          esc(p.t) +
          '</div><div class="pa"><button class="del" data-a="delpost" data-v="' +
          p.id +
          '">Excluir</button></div></div>'
        );
      })
      .join('');
    return (
      composer() +
      '<p class="note">Sem conta, suas publicações ficam só neste aparelho. Entre para curtir, comentar e seguir jogadores.</p>' +
      (lp ? '<div class="plist">' + lp + '</div>' : '<div class="empty" style="margin-top:12px">Nenhuma publicação ainda.</div>')
    );
  }
  var F = [
    ['foryou', 'Para você'],
    ['following', 'Seguindo'],
    ['games', 'Jogos'],
  ];
  return (
    composer() +
    '<div class="seg" style="margin:12px 0">' +
    F.map(function (f) {
      return '<button data-a="cfilter" data-v="' + f[0] + '" aria-pressed="' + (S.cf === f[0]) + '">' + f[1] + '</button>';
    }).join('') +
    '</div>' +
    (S.rposts.length
      ? '<div class="plist">' + S.rposts.map(postCard).join('') + '</div>'
      : '<div class="empty">' +
        {
          foryou: 'Ainda não há publicações. Escreva a primeira.',
          following: 'Siga jogadores para ver as publicações deles aqui.',
          games: 'Nenhuma publicação com jogo ainda.',
        }[S.cf] +
        '</div>')
  );
}
/* ----- grupos e comunidades ----- */
function spaceCard(s) {
  var st = s.my_status,
    lab = s.kind === 'group' ? (s.access === 'private' ? 'Privado' : 'Público') : s.access === 'restricted' ? 'Restrita' : 'Aberta';
  return (
    '<button class="sp" data-a="spopen" data-v="' +
    s.id +
    '"><div class="spc">' +
    (s.cover ? '<img src="' + s.cover + '" alt="">' : ic(s.kind === 'group' ? 'users' : 'star')) +
    '</div><div class="body"><b>' +
    esc(s.name) +
    '</b><span class="note">' +
    s.members +
    ' membro' +
    (s.members === 1 ? '' : 's') +
    ' · ' +
    lab +
    (s.category ? ' · ' + esc(s.category) : '') +
    '</span></div>' +
    (st === 'active'
      ? '<span class="badge ok">Membro</span>'
      : st === 'invited'
        ? '<span class="badge warn">Convite</span>'
        : st === 'pending'
          ? '<span class="badge">Pendente</span>'
          : '') +
    ic('chev', 'chv') +
    '</button>'
  );
}
function spacesView(kind) {
  if (!on()) return needAcc(kind === 'group' ? 'os grupos' : 'as comunidades');
  var l = S.rsp[kind],
    lab = kind === 'group' ? 'grupo' : 'comunidade';
  return (
    '<div class="row" style="gap:8px"><input class="in" id="spq" placeholder="Buscar ' +
    (kind === 'group' ? 'grupos' : 'comunidades') +
    '" value="' +
    esc(S.sq) +
    '" maxlength="40"><button class="btn sm" data-a="spsearch" style="flex:none">Buscar</button></div>' +
    '<button class="btn" style="width:100%;margin:12px 0" data-a="cnew" data-v="' +
    kind +
    '">' +
    ic('plus') +
    'Criar ' +
    lab +
    '</button>' +
    (l.length
      ? '<div class="list">' + l.map(spaceCard).join('') + '</div>'
      : '<div class="empty">' +
        (kind === 'group' ? 'Nenhum grupo ainda. Crie o primeiro e convide seus amigos.' : 'Nenhuma comunidade ainda. Crie a primeira e defina as regras.') +
        '</div>')
  );
}
function coverUp(f, label) {
  return (
    '<label class="cvu ' +
    (f.cover ? '' : 'vazio') +
    '" for="cfIn">' +
    (f.cover
      ? '<img src="' + f.cover + '" alt="">'
      : '<div class="ph">' + ic('camera') + '<b>' + label + '</b><span>Toque para escolher uma imagem</span></div>') +
    (f.cover ? '<div class="acts"><span>Trocar</span></div>' : '') +
    '</label><input type="file" id="cfIn" class="vh" accept="image/*">'
  );
}
function cformView() {
  var f = S.cform,
    g = f.kind === 'group',
    lab = g ? 'grupo' : 'comunidade';
  return (
    subhead('Criar ' + lab) +
    '<div class="panel">' +
    coverUp(f, g ? 'Capa do grupo' : 'Ícone ou capa') +
    '<label class="f" for="cfName">Nome</label><input class="in" id="cfName" maxlength="40" value="' +
    esc(f.name) +
    '" placeholder="Nome d' +
    (g ? 'o grupo' : 'a comunidade') +
    '">' +
    '<label class="f" for="cfDesc">Descrição</label><textarea class="in" id="cfDesc" maxlength="300" style="min-height:70px;white-space:normal;font-family:var(--font);font-size:14px">' +
    esc(f.desc) +
    '</textarea>' +
    (g
      ? ''
      : '<label class="f" for="cfCat">Categoria</label><select class="in" id="cfCat"><option value="">Geral</option>' +
        catNames()
          .map(function (c) {
            return '<option' + (f.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>';
          })
          .join('') +
        '</select>') +
    '<label class="f">' +
    (g ? 'Privacidade' : 'Acesso') +
    '</label><div class="seg">' +
    (g
      ? [
          ['public', 'Público'],
          ['private', 'Privado'],
        ]
      : [
          ['open', 'Aberta'],
          ['restricted', 'Restrita'],
        ]
    )
      .map(function (o) {
        return '<button data-a="cacc" data-v="' + o[0] + '" aria-pressed="' + (f.access === o[0]) + '">' + o[1] + '</button>';
      })
      .join('') +
    '</div>' +
    '<p class="note">' +
    (g
      ? f.access === 'private'
        ? 'Grupo privado: só quem for convidado entra.'
        : 'Grupo público: qualquer jogador pode entrar.'
      : f.access === 'restricted'
        ? 'Comunidade restrita: quem pedir para entrar precisa da sua aprovação.'
        : 'Comunidade aberta: qualquer jogador entra direto.') +
    '</p>' +
    '<label class="f" for="cfRules">Regras</label><textarea class="in" id="cfRules" maxlength="600" style="min-height:70px;white-space:normal;font-family:var(--font);font-size:14px" placeholder="Ex.: respeito acima de tudo">' +
    esc(f.rules) +
    '</textarea>' +
    '<label class="f" for="cfMem">Convidar membros iniciais</label><input class="in" id="cfMem" value="' +
    esc(f.mem) +
    '" placeholder="Nomes ou #ID, separados por vírgula" autocapitalize="off">' +
    '</div><button class="btn" style="width:100%;margin-top:14px" data-a="csave">' +
    ic('check') +
    'Criar ' +
    lab +
    '</button>'
  );
}
function spaceView() {
  var d = S.spc;
  if (!d) return subhead('...') + '<div class="empty">Carregando...</div>';
  var s = d.space,
    g = s.kind === 'group',
    m = s.my_status,
    act = m === 'active',
    T = [
      ['feed', 'Publicações'],
      ['chat', 'Chat'],
      ['members', 'Membros'],
      ['rules', 'Regras'],
    ];
  if (!g) T.splice(3, 0, ['events', 'Eventos']);
  if (g) T.shift();
  var tab = T.some(function (t) {
      return t[0] === S.sptab;
    })
      ? S.sptab
      : T[0][0],
    h =
      subhead(esc(s.name)) +
      '<div class="sphead"><div class="spc lg">' +
      (s.cover ? '<img src="' + s.cover + '" alt="">' : ic(g ? 'users' : 'star')) +
      '</div><div class="body"><b>' +
      esc(s.name) +
      '</b><span class="note">' +
      s.members +
      ' membro' +
      (s.members === 1 ? '' : 's') +
      ' · ' +
      (g ? (s.access === 'private' ? 'Privado' : 'Público') : s.access === 'restricted' ? 'Restrita' : 'Aberta') +
      (s.category ? ' · ' + esc(s.category) : '') +
      '</span></div></div>' +
      (s.description ? '<p class="note" style="margin:10px 0">' + esc(s.description) + '</p>' : '') +
      '<div class="row" style="gap:8px;margin:10px 0 14px;justify-content:flex-start;flex-wrap:wrap">' +
      (act
        ? (s.my_role === 'owner' ? '' : '<button class="btn ghost sm" data-a="spleave">Sair</button>') +
          (s.my_role === 'owner' || (S.user && S.user.role === 'admin') ? '<button class="del" data-a="spdel">Excluir</button>' : '')
        : m === 'invited'
          ? '<button class="btn sm" data-a="spjoin">Aceitar convite</button><button class="btn ghost sm" data-a="spdecline">Recusar</button>'
          : m === 'pending'
            ? '<span class="badge">Pedido enviado</span><button class="btn ghost sm" data-a="spdecline">Cancelar</button>'
            : '<button class="btn sm" data-a="spjoin">' + (s.access === 'public' || s.access === 'open' ? 'Entrar' : 'Pedir para entrar') + '</button>') +
      (act ? '<button class="btn ghost sm" data-a="spinv">' + ic('plus') + 'Convidar</button>' : '') +
      '</div>' +
      (S.spdelc
        ? '<div class="panel" style="margin-bottom:12px"><b>Excluir ' +
          (g ? 'o grupo' : 'a comunidade') +
          '?</b><div class="note">Publicações, chat e membros serão apagados. Não dá para desfazer.</div><div class="row" style="gap:8px;margin-top:10px;justify-content:flex-start"><button class="btn danger sm" data-a="spdel">Excluir</button><button class="btn ghost sm" data-a="spdelno">Cancelar</button></div></div>'
        : '') +
      '<div class="tabs">' +
      T.map(function (t) {
        return '<button data-a="sptab" data-v="' + t[0] + '" aria-pressed="' + (tab === t[0]) + '">' + t[1] + '</button>';
      }).join('') +
      '</div>';
  if (S.spInv)
    h +=
      '<div class="panel" style="margin-bottom:12px"><label class="f" for="invIn" style="margin-top:0">Convidar jogador</label><div class="row" style="gap:8px"><input class="in" id="invIn" placeholder="Nome ou #ID" autocapitalize="off"><button class="btn sm" data-a="spinvgo" style="flex:none">Enviar</button></div></div>';
  if (tab === 'feed')
    h +=
      (act ? composer(s.id) : '<div class="note" style="margin-bottom:10px">Entre para publicar.</div>') +
      (d.posts.length
        ? '<div class="plist" style="margin-top:12px">' + d.posts.map(postCard).join('') + '</div>'
        : '<div class="empty" style="margin-top:12px">Nenhuma publicação aqui ainda.</div>');
  else if (tab === 'chat')
    h += act
      ? roomBox(
          'Chat',
          (d.msgs || []).map(function (x) {
            return {
              me: x.user_id === S.user.id,
              t: x.text,
              image: x.image,
              game_id: x.game_id,
              game_title: x.game_title,
              author: x.author,
              bubble: x.author_bubble,
              nc: x.author_ncolor,
              tt: x.author_titleName,
            };
          }),
          true,
        )
      : '<div class="empty">Entre para participar do chat.</div>';
  else if (tab === 'members') {
    var pend = d.members.filter(function (x) {
        return x.status === 'pending';
      }),
      ok = d.members.filter(function (x) {
        return x.status === 'active';
      });
    h +=
      (pend.length && s.staff
        ? '<div class="sec"><h2>Pedidos (' +
          pend.length +
          ')</h2></div><div class="list">' +
          pend
            .map(function (x) {
              return (
                '<div class="li">' +
                who(x.name, x.avatar, 'sm', x.frame) +
                '<div class="body">' +
                nm(x.name, x.ncolor, x.titleName) +
                '</div><button class="btn sm" data-a="spappr" data-v="' +
                x.id +
                '">Aceitar</button><button class="del" data-a="spkick" data-v="' +
                x.id +
                '">Recusar</button></div>'
              );
            })
            .join('') +
          '</div>'
        : '') +
      '<div class="sec"><h2>Membros (' +
      ok.length +
      ')</h2></div><div class="list">' +
      ok
        .map(function (x) {
          return (
            '<div class="li">' +
            who(x.name, x.avatar, 'sm') +
            '<div class="body"><b>' +
            esc(x.name) +
            '</b><span class="note"><span class="sd ' +
            (x.online ? 'on' : '') +
            '"></span> ' +
            (x.role === 'owner' ? 'Criador' : x.role === 'admin' ? 'Administrador' : x.online ? 'Online' : 'Offline') +
            '</span></div>' +
            (s.staff && x.role !== 'owner' ? '<button class="del" data-a="spkick" data-v="' + x.id + '">Remover</button>' : '') +
            '</div>'
          );
        })
        .join('') +
      '</div>';
  } else if (tab === 'events') {
    h +=
      (s.staff
        ? '<div class="panel" style="margin-bottom:12px"><label class="f" for="evT" style="margin-top:0">Novo evento</label><input class="in" id="evT" maxlength="60" placeholder="Título"><input class="in" id="evD" maxlength="200" placeholder="Descrição (opcional)" style="margin-top:8px"><input class="in" id="evW" type="datetime-local" style="margin-top:8px"><button class="btn sm" style="margin-top:10px" data-a="evadd">' +
          ic('cal') +
          'Criar evento</button></div>'
        : '') +
      (d.events.length
        ? '<div class="list">' +
          d.events
            .map(function (e) {
              return (
                '<div class="li">' +
                '<div class="avatar" style="width:42px;height:42px">' +
                ic('cal') +
                '</div><div class="body"><b>' +
                esc(e.title) +
                '</b><span class="note">' +
                esc(fmtWhen(e.starts_at)) +
                (e.description ? ' · ' + esc(e.description) : '') +
                '</span></div>' +
                (s.staff ? '<button class="del" data-a="evdel" data-v="' + e.id + '">Excluir</button>' : '') +
                '</div>'
              );
            })
            .join('') +
          '</div>'
        : '<div class="empty">Nenhum evento marcado.</div>');
  } else
    h +=
      '<div class="panel"><b>Regras</b><p style="white-space:pre-wrap;margin:8px 0 0;font-size:14px">' +
      (s.rules ? esc(s.rules) : 'O criador ainda não definiu regras.') +
      '</p></div>';
  return h;
}
function fmtWhen(s) {
  var d = new Date(s);
  if (isNaN(d)) return s;
  return (
    ('0' + d.getDate()).slice(-2) +
    '/' +
    ('0' + (d.getMonth() + 1)).slice(-2) +
    '/' +
    d.getFullYear() +
    (String(s).length > 10 ? ' às ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) : '')
  );
}
/* ----- mensagens ----- */
function bubble(x, showName) {
  var g = x.game_id && find('r' + x.game_id);
  return (
    '<div class="bub' +
    (x.me ? ' me' : '') +
    ((x.me ? on() && S.user.bubble : x.bubble) ? ' ' + (x.me ? S.user.bubble : x.bubble).replace('_', '-') : '') +
    '">' +
    (showName && !x.me ? '<span class="who">' + nm(x.author || '', x.nc, x.tt) + '</span>' : '') +
    (x.image ? '<img class="mimg" src="' + x.image + '" alt="Imagem enviada">' : '') +
    (x.t ? '<div>' + mentionHtml(x.t) + '</div>' : '') +
    (x.game_id
      ? g
        ? '<button class="gref" data-a="open" data-v="' + g.id + '">' + ic('pad') + '<span>' + esc(g.title) + '</span></button>'
        : '<div class="gref off">' + ic('pad') + '<span>' + esc(x.game_title || 'Jogo') + '</span></div>'
      : '') +
    '</div>'
  );
}
function roomBox(title, msgs, group) {
  var g = S.pgame && find(S.pgame);
  return (
    '<div class="chatpg"><div class="chat">' +
    (msgs.length
      ? msgs
          .map(function (x) {
            return bubble(x, group);
          })
          .join('')
      : '<div class="empty">Nenhuma mensagem ainda. Diga olá.</div>') +
    '</div>' +
    (S.pimg || g
      ? '<div class="atts">' +
        (S.pimg
          ? '<span class="att"><img src="' + S.pimg + '" alt="">' + '<button data-a="rmimg" aria-label="Remover imagem">' + ic('x') + '</button></span>'
          : '') +
        (g ? '<span class="att g">' + ic('pad') + esc(g.title) + '<button data-a="rmgame" aria-label="Remover jogo">' + ic('x') + '</button></span>' : '') +
        '</div>'
      : '') +
    '<div class="row cbar" style="gap:6px"><label class="ib" for="chImg" aria-label="Enviar imagem">' +
    ic('img') +
    '</label><input type="file" id="chImg" class="vh" accept="image/*"><button class="ib" data-a="pickgame" aria-label="Mencionar um jogo">' +
    ic('pad') +
    '</button><input class="in" id="chatIn" placeholder="Escreva uma mensagem" maxlength="300" autocomplete="off" value="' +
    esc(S.chd || '') +
    '"><button class="btn sm" data-a="send" style="flex:none" aria-label="Enviar">' +
    ic('send') +
    '</button></div>' +
    (S.gpick
      ? '<div class="panel gpick"><b>' +
        (S.gpick === 'invite' ? 'Convidar para qual jogo?' : 'Mencionar qual jogo?') +
        '</b><div class="chips" style="flex-wrap:wrap;margin-top:8px">' +
        (all().length
          ? all()
              .slice(0, 30)
              .map(function (x) {
                return '<button class="chip" data-a="setgame" data-v="' + x.id + '">' + esc(x.title) + '</button>';
              })
              .join('')
          : '<div class="note">Nenhum jogo publicado para mencionar.</div>') +
        '</div></div>'
      : '') +
    '</div>'
  );
}
function convRow(c) {
  var key = c.type + ':' + c.id;
  return (
    '<button class="li conv" data-a="convopen" data-v="' +
    key +
    '">' +
    (c.type === 'direct'
      ? '<div class="av-wrap">' + who(c.name, c.avatar, 'sm', c.frame) + (c.online ? '<i class="sd on"></i>' : '') + '</div>'
      : '<div class="spc">' + (c.avatar ? '<img src="' + c.avatar + '" alt="">' : ic(c.type === 'group' ? 'users' : 'star')) + '</div>') +
    '<div class="body">' +
    (c.type === 'direct' ? nm(c.name, c.ncolor, c.titleName) : '<b>' + esc(c.name) + '</b>') +
    '<span class="note">' +
    (c.last ? esc(c.last) : 'Sem mensagens') +
    '</span></div><div class="cmeta"><span class="note">' +
    (c.at ? rel(c.at) : '') +
    '</span>' +
    (c.unread ? '<i class="dot2">' + c.unread + '</i>' : '') +
    '</div></button>'
  );
}
function msgsView() {
  if (!on()) return needAcc('as mensagens');
  return S.rconv.length
    ? '<div class="list">' + S.rconv.map(convRow).join('') + '</div>'
    : '<div class="empty">Nenhuma conversa ainda.<br>Adicione amigos ou entre em um grupo para começar.<div style="margin-top:12px"><button class="btn sm" data-a="ctab" data-v="friends">Ver amigos</button></div></div>';
}
function chat() {
  var r = S.room;
  if (!r) return subhead('Conversa') + '<div class="empty">Conversa não encontrada.</div>';
  var m = S.rooms[r.type + ':' + r.id] || [];
  if (!on()) {
    m = S.chats[r.name] || [];
    return (
      subhead(esc(r.name)) +
      '<div class="chat">' +
      (m.length
        ? m
            .map(function (x) {
              return '<div class="bub' + (x.me ? ' me' : '') + '">' + esc(x.t) + '</div>';
            })
            .join('')
        : '<div class="empty">Nenhuma mensagem ainda. Diga olá.</div>') +
      '</div><div class="row" style="gap:8px"><input class="in" id="chatIn" placeholder="Escreva uma mensagem" maxlength="300" autocomplete="off"><button class="btn sm" data-a="send" style="flex:none" aria-label="Enviar">' +
      ic('send') +
      '</button></div>'
    );
  }
  var cvx =
    r.type === 'direct'
      ? (S.rconv || []).filter(function (c) {
          return c.type === 'direct' && c.id === r.id;
        })[0]
      : null;
  var list = m.map(function (x) {
    return r.type === 'direct'
      ? { me: x.from_id === S.user.id, t: x.text, image: x.image, game_id: x.game_id, game_title: x.game_title, bubble: cvx && cvx.bubble }
      : {
          me: x.user_id === S.user.id,
          t: x.text,
          image: x.image,
          game_id: x.game_id,
          game_title: x.game_title,
          author: x.author,
          bubble: x.author_bubble,
          nc: x.author_ncolor,
          tt: x.author_titleName,
        };
  });
  return (
    subhead(esc(r.name)) +
    (r.type !== 'direct'
      ? '<button class="btn ghost sm" style="margin:-4px 0 10px" data-a="spopen" data-v="' +
        r.id +
        '">' +
        ic('users') +
        'Ver ' +
        (r.type === 'group' ? 'grupo' : 'comunidade') +
        '</button>'
      : '<button class="btn ghost sm" style="margin:-4px 0 10px" data-a="invgame" data-v="' + r.id + '">' + ic('play') + 'Convidar para jogo</button>') +
    roomBox(r.name, list, r.type !== 'direct')
  );
}
/* ----- amigos ----- */
function friendsView() {
  if (!on()) return needAcc('amigos e conversas');
  var list = friendsVM(true),
    req = list.filter(function (f) {
      return f.pending;
    }),
    ok = list.filter(function (f) {
      return !f.pending;
    }),
    onl = ok.filter(function (f) {
      return f.st === 'online';
    }),
    off = ok.filter(function (f) {
      return f.st !== 'online';
    });
  function grp(t, a) {
    return a.length ? '<div class="sec"><h2>' + t + ' (' + a.length + ')</h2></div><div class="list">' + a.map(friendRow).join('') + '</div>' : '';
  }
  return (
    '<div class="row" style="gap:8px"><input class="in" id="fName" placeholder="Nome ou #ID do jogador" maxlength="24" autocapitalize="off"><button class="btn sm" data-a="addfriend" style="flex:none">' +
    ic('plus') +
    'Adicionar</button></div>' +
    '<p class="note">Seu ID é <b>#' +
    (S.user.uid || '000') +
    '</b>. Os pedidos chegam para o jogador aceitar. Só amigos conversam.</p>' +
    grp('Pedidos', req) +
    '<div class="sec"><h2>Online agora (' +
    onl.length +
    ')</h2></div>' +
    (onl.length ? '<div class="list">' + onl.map(friendRow).join('') + '</div>' : '<div class="empty">Nenhum amigo online agora.</div>') +
    grp('Offline', off) +
    (list.length ? '' : '<div class="empty" style="margin-top:10px">Você ainda não tem amigos adicionados.</div>')
  );
}
function friendRow(f) {
  var act = '';
  if (f.incoming) act = '<button class="btn sm" data-a="accept" data-v="' + f.id + '">Aceitar</button>';
  else if (!f.pending)
    act =
      '<button class="ib" data-a="invgame" data-v="' +
      (f.id || '') +
      '" aria-label="Convidar ' +
      esc(f.n) +
      ' para jogo">' +
      ic('play') +
      '</button><button class="ib" data-a="chatopen" data-v="' +
      esc(f.n) +
      '" data-id="' +
      (f.id || '') +
      '" aria-label="Mensagem para ' +
      esc(f.n) +
      '">' +
      ic('chat') +
      '</button>';
  var rm = f.rm ? '<button class="del" data-a="' + f.rm[0] + '" data-v="' + esc(f.rm[1]) + '">' + f.rm[2] + '</button>' : '';
  return (
    '<div class="li">' +
    who(f.n, f.avatar, 'sm') +
    '<div class="body"><b>' +
    esc(f.n) +
    '</b><div class="note" style="margin:2px 0 0"><span class="sd ' +
    (f.st === 'online' ? 'on' : '') +
    '"></span> ' +
    esc(f.g) +
    '</div></div>' +
    rm +
    act +
    '</div>'
  );
}
/* ----- avisos sociais ----- */
function notifRow(n) {
  var go = '';
  if (/^space:/.test(n.ref || '')) go = '<button class="btn sm" data-a="spopen" data-v="' + n.ref.slice(6) + '">Ver</button>';
  else if (n.k === 'friend') go = '<button class="btn sm" data-a="ctab" data-v="friends">Ver</button>';
  else if (n.k === 'gameinvite' && find('r' + (n.ref || '').slice(5)))
    go = '<button class="btn sm" data-a="open" data-v="r' + n.ref.slice(5) + '">Jogar</button>';
  else if (/^post:/.test(n.ref || '')) go = '<button class="btn sm" data-a="ctab" data-v="feed">Ver</button>';
  var ic2 =
    { invite: 'users', joinreq: 'users', follow: 'user', mention: 'chat', reply: 'chat', friend: 'user', gameinvite: 'play', event: 'cal' }[n.k] || 'bell';
  return swipeWrap(
    n.id,
    '<div class="li"><div class="avatar" style="width:38px;height:38px">' +
      ic(ic2) +
      '</div><div class="body"><b class="wr">' +
      esc(n.t) +
      impBadge(n) +
      '</b><div class="note" style="margin:2px 0 0;white-space:normal">' +
      esc(n.d) +
      '</div></div><div class="cmeta"><span class="note">' +
      n.a +
      '</span>' +
      go +
      '</div></div>',
  );
}
function notifView() {
  if (!on()) return needAcc('os avisos sociais');
  var l = socNotifs();
  return l.length
    ? '<div class="list">' + l.map(notifRow).join('') + '</div>' + NHINT
    : '<div class="empty">Nenhum aviso social.<br>Convites, novos seguidores, menções e respostas aparecem aqui.</div>';
}
/* ----- tela principal ----- */
function community() {
  var body =
    {
      feed: feedView,
      groups: function () {
        return spacesView('group');
      },
      comms: function () {
        return spacesView('community');
      },
      msgs: msgsView,
      friends: friendsView,
      notif: notifView,
    }[S.ctab] || feedView;
  return '<h1 class="h1s">Chat</h1>' + tabsBar() + body();
}
/* ----- carregamento ----- */
async function loadFeed() {
  if (!on()) return;
  try {
    S.rposts = (await api('GET', '/posts?filter=' + S.cf)).posts;
    if (S.sub === 'community' && S.ctab === 'feed') render(true);
  } catch (e) {
    toast(e.message);
  }
}
async function loadSpaces(kind) {
  if (!on()) return;
  try {
    var r = await api('GET', '/spaces?kind=' + kind + (S.sq ? '&q=' + encodeURIComponent(S.sq) : ''));
    S.rsp[kind] = r.spaces;
    if (S.sub === 'community') render(true);
  } catch (e) {
    toast(e.message);
  }
}
async function loadConvs() {
  if (!on()) return;
  try {
    var r = await api('GET', '/conversations');
    S.rconv = r.conversations;
    S.cun = r.unread;
    if (S.sub === 'community' && S.ctab === 'msgs') render(true);
    else {
      var b = document.getElementById('cbadge');
      if (b) b.textContent = S.cun || '';
    }
  } catch (e) {}
}
async function loadSpace(id, keep) {
  try {
    var r = await api('GET', '/spaces/' + id),
      d = { space: r.space, members: r.members, events: r.events, posts: [], msgs: null };
    if (r.space.my_status === 'active' || r.space.access !== 'private') {
      try {
        d.posts = (await api('GET', '/posts?space=' + id)).posts;
      } catch (e) {}
    }
    if (r.space.my_status === 'active') {
      try {
        d.msgs = (await api('GET', '/spaces/' + id + '/messages')).messages.map(function (x) {
          return x;
        });
      } catch (e) {}
    }
    S.spc = d;
    if (S.sub === 'space') render(true);
    if (d.msgs) loadConvs();
  } catch (e) {
    toast(e.message);
    if (S.sub === 'space') {
      S.sub = 'community';
      render();
    }
  }
}
async function loadComments(pid) {
  try {
    S.rcm[pid] = (await api('GET', '/posts/' + pid + '/comments')).comments;
    render(true);
  } catch (e) {
    toast(e.message);
  }
}
function openRoom(type, id, name) {
  S.room = { type: type, id: id, name: name };
  S.sub = 'chat';
  S.tab = 'chat';
  S.detail = null;
  S.pimg = '';
  S.pgame = '';
  S.gpick = false;
  render();
  var k = type + ':' + id;
  if (!on()) return;
  (type === 'direct' ? api('GET', '/messages/' + id) : api('GET', '/spaces/' + id + '/messages'))
    .then(function (r) {
      S.rooms[k] = r.messages;
      if (S.sub === 'chat' && S.room && S.room.type + ':' + S.room.id === k) {
        render(true);
        view.scrollTop = view.scrollHeight;
      }
      loadConvs();
    })
    .catch(function (e) {
      toast(e.message);
    });
}
/* ----- imagem reduzida (capa, ícone, foto de chat) ----- */
function shrinkImg(f, W, H, steps, limit, cb) {
  if (!/^image\//.test(f.type)) {
    toast('Escolha uma imagem (JPG, PNG ou WebP)');
    return;
  }
  var u = URL.createObjectURL(f),
    im = new Image();
  im.onload = function () {
    try {
      var out = '',
        sc0 = Math.min(1, W / im.naturalWidth, H / im.naturalHeight);
      for (var k = 0; k < steps.length; k++) {
        var s = sc0 * steps[k][0],
          c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.naturalWidth * s));
        c.height = Math.max(1, Math.round(im.naturalHeight * s));
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        out = c.toDataURL('image/jpeg', steps[k][1]);
        if (out.length <= limit) break;
      }
      if (out.length > limit) toast('Imagem grande demais');
      else cb(out);
    } catch (er) {
      toast('Não foi possível usar essa imagem');
    }
    URL.revokeObjectURL(u);
  };
  im.onerror = function () {
    URL.revokeObjectURL(u);
    toast('Não foi possível abrir essa imagem');
  };
  im.src = u;
}
