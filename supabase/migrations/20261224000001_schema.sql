-- Game Platform: esquema completo.
-- Tudo fica no schema "gp", que NÃO é exposto pela API pública do Supabase: só a função "api" lê e grava aqui.
create schema if not exists gp;
create schema if not exists extensions;
create extension if not exists citext with schema extensions;
create extension if not exists pgcrypto with schema extensions;
revoke all on schema gp from public;
set search_path = gp, extensions, public;

-- Dia (UTC) no formato AAAA-MM-DD, usado em gráficos e limites diários.
create or replace function gp.day(t timestamptz) returns text language sql immutable set search_path = '' as
$$ select to_char(t at time zone 'UTC', 'YYYY-MM-DD') $$;

-- ---------- segredos gerados pelo próprio banco (chave dos logins, tarefas agendadas) ----------
create table secrets (key text primary key, value text not null);
insert into secrets values
  ('jwt', encode(extensions.gen_random_bytes(48), 'hex')),
  ('cron', encode(extensions.gen_random_bytes(32), 'hex'));

-- ---------- contas ----------
create table users (
  id integer generated always as identity primary key,
  uid integer unique,
  name citext not null unique,
  email citext not null unique,
  pass_hash text not null,
  role text not null default 'user' check (role in ('user', 'mod', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended', 'banned')),
  status_until timestamptz,
  status_reason text not null default '',
  xp integer not null default 0,
  coins integer not null default 0 check (coins >= 0),
  avatar text, bio text not null default '', banner_img text,
  fav_games text not null default '[]', platform text not null default '',
  email_verified integer not null default 0, google_id text unique,
  token_ver integer not null default 0, perms text,
  last_seen timestamptz, last_ip text, last_ua text,
  -- validade de planos: texto ISO 8601 (o app compara e mostra esse formato)
  studio_until text, premium_until text, daily_at text,
  frame text, banner text, title text, ncolor text, theme text, bubble text,
  created_at timestamptz not null default now()
);
create index users_last_seen on users(last_seen);
create index users_xp on users(xp desc);

-- ID público do jogador: 000 para o primeiro administrador; os demais em ordem de cadastro.
create sequence users_uid_seq start 1;
create or replace function gp.set_uid() returns trigger language plpgsql set search_path = gp, extensions as $$
begin
  if new.uid is null then
    if new.role = 'admin' and not exists (select 1 from gp.users where uid = 0) then new.uid := 0;
    else new.uid := nextval('gp.users_uid_seq'); end if;
  end if;
  return new;
end $$;
create trigger users_uid before insert on users for each row execute function gp.set_uid();

-- Torna alguém administrador. Só quem tem acesso ao painel do Supabase consegue rodar:
--   select gp.make_admin('voce@exemplo.com');
create or replace function gp.make_admin(p_email text) returns text language plpgsql set search_path = gp, extensions as $$
declare u gp.users;
begin
  select * into u from gp.users where email = p_email::citext;
  if not found then return 'Nenhuma conta com esse e-mail. Cadastre-se no app primeiro.'; end if;
  update gp.users set role = 'admin', uid = case when exists (select 1 from gp.users where gp.users.uid = 0) then gp.users.uid else 0 end where id = u.id;
  insert into gp.logs (actor, action, detail, target_id, role) values ('Supabase', 'Administrador definido', u.name, u.id, 'admin');
  return u.name || ' agora é administrador.';
end $$;

create table auth_codes (
  email citext not null, kind text not null, code_hash text not null,
  expires_at bigint not null, attempts integer not null default 0, primary key (email, kind)
);
create table auth_exchange (code text primary key, user_id integer not null references users(id) on delete cascade, expires_at bigint not null);
create table staff_confirm (
  user_id integer not null references users(id) on delete cascade, kind text not null check (kind in ('code', 'token')),
  hash text not null, exp bigint not null, tries integer not null default 0, sent_at bigint not null default 0, primary key (user_id, kind)
);
create table rate_limits (key text primary key, n integer not null, reset_at bigint not null);
create table progress (user_id integer primary key references users(id) on delete cascade, data text not null, updated_at timestamptz not null default now());
create table xp_daily (user_id integer not null references users(id) on delete cascade, day text not null, xp integer not null default 0, primary key (user_id, day));
create table dev_outbox (id integer generated always as identity primary key, to_email text not null, subject text not null, body text not null, created_at timestamptz not null default now());

-- ---------- jogos ----------
create table games (
  id integer generated always as identity primary key,
  owner_id integer not null references users(id) on delete cascade,
  title text not null, description text not null default '', category text not null,
  age text not null default 'Livre', dim text not null, libs text not null default '[]',
  code_path text not null, code_size integer not null default 0,
  cover text, orientation text not null default 'auto', featured integer not null default 0, ai integer not null default 0,
  tags text not null default '[]', version text not null default '1.0.0', visibility text not null default 'public',
  settings text not null default '{}', plays integer not null default 0,
  status text not null default 'published' check (status in ('published', 'unpublished', 'removed')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index games_list on games(status, visibility, category);
create index games_owner on games(owner_id);
create table reviews (
  id integer generated always as identity primary key,
  game_id integer not null references games(id) on delete cascade, user_id integer not null references users(id) on delete cascade,
  stars integer not null check (stars between 1 and 5), text text not null default '', created_at timestamptz not null default now(),
  unique (game_id, user_id)
);
create index reviews_user on reviews(user_id);
create table library (user_id integer not null references users(id) on delete cascade, game_id integer not null references games(id) on delete cascade, primary key (user_id, game_id));
create index library_game on library(game_id);
create table wishlist (user_id integer not null references users(id) on delete cascade, game_id integer not null references games(id) on delete cascade, primary key (user_id, game_id));
create index wishlist_game on wishlist(game_id);
create table purchases (user_id integer not null references users(id) on delete cascade, game_id integer not null references games(id) on delete cascade, created_at timestamptz not null default now(), primary key (user_id, game_id));
create index purchases_game on purchases(game_id);
create table game_plays (
  user_id integer not null references users(id) on delete cascade, game_id integer not null references games(id) on delete cascade,
  plays integer not null default 0, last_at timestamptz not null default now(), xp_at timestamptz, primary key (user_id, game_id)
);
create index game_plays_game on game_plays(game_id, last_at);
create table plays_daily (day text primary key, plays integer not null default 0);
create table playing (user_id integer primary key references users(id) on delete cascade, game_id integer not null references games(id) on delete cascade, at timestamptz not null default now());
create index playing_game on playing(game_id);
create table scores (
  game_id integer not null references games(id) on delete cascade, user_id integer not null references users(id) on delete cascade,
  score double precision not null, updated_at timestamptz not null default now(), primary key (game_id, user_id)
);
create index scores_rank on scores(game_id, score desc);
create index scores_user on scores(user_id);

-- ---------- comunidade ----------
create table spaces (
  id integer generated always as identity primary key, kind text not null check (kind in ('group', 'community')),
  name text not null, description text not null default '', cover text, category text not null default '', rules text not null default '',
  access text not null, owner_id integer not null references users(id) on delete cascade, created_at timestamptz not null default now()
);
create index spaces_owner on spaces(owner_id);
create table space_members (
  space_id integer not null references spaces(id) on delete cascade, user_id integer not null references users(id) on delete cascade,
  role text not null default 'member', status text not null default 'active', created_at timestamptz not null default now(), primary key (space_id, user_id)
);
create index space_members_user on space_members(user_id);
create table space_events (
  id integer generated always as identity primary key, space_id integer not null references spaces(id) on delete cascade,
  user_id integer not null references users(id) on delete cascade, title text not null, description text not null default '',
  starts_at text not null, created_at timestamptz not null default now()
);
create index space_events_space on space_events(space_id);
create index space_events_user on space_events(user_id);
create table room_msgs (
  id integer generated always as identity primary key, space_id integer not null references spaces(id) on delete cascade,
  user_id integer not null references users(id) on delete cascade, text text not null default '', image text,
  game_id integer references games(id) on delete set null, created_at timestamptz not null default now()
);
create index room_msgs_space on room_msgs(space_id, id);
create index room_msgs_user on room_msgs(user_id, id);
create index room_msgs_game on room_msgs(game_id);
create table room_reads (user_id integer not null references users(id) on delete cascade, space_id integer not null references spaces(id) on delete cascade, last_id integer not null default 0, primary key (user_id, space_id));
create index room_reads_space on room_reads(space_id);
create table posts (
  id integer generated always as identity primary key, user_id integer not null references users(id) on delete cascade,
  game_id integer references games(id) on delete set null, space_id integer references spaces(id) on delete cascade,
  text text not null, created_at timestamptz not null default now()
);
create index posts_user on posts(user_id);
create index posts_space on posts(space_id, id);
create index posts_game on posts(game_id);
create table likes (post_id integer not null references posts(id) on delete cascade, user_id integer not null references users(id) on delete cascade, primary key (post_id, user_id));
create index likes_user on likes(user_id);
create table comments (id integer generated always as identity primary key, post_id integer not null references posts(id) on delete cascade, user_id integer not null references users(id) on delete cascade, text text not null, created_at timestamptz not null default now());
create index comments_post on comments(post_id, id);
create index comments_user on comments(user_id);
create table follows (follower_id integer not null references users(id) on delete cascade, followed_id integer not null references users(id) on delete cascade, created_at timestamptz not null default now(), primary key (follower_id, followed_id));
create index follows_followed on follows(followed_id);
create table friends (
  requester_id integer not null references users(id) on delete cascade, addressee_id integer not null references users(id) on delete cascade,
  status text not null default 'pending', created_at timestamptz not null default now(), primary key (requester_id, addressee_id)
);
create index friends_addressee on friends(addressee_id);
create table messages (
  id integer generated always as identity primary key, from_id integer not null references users(id) on delete cascade, to_id integer not null references users(id) on delete cascade,
  text text not null, image text, game_id integer references games(id) on delete set null, read_at timestamptz, created_at timestamptz not null default now()
);
create index messages_pair on messages(from_id, to_id, id);
create index messages_to on messages(to_id, from_id, id);
create index messages_game on messages(game_id);

-- ---------- avisos e notificações externas ----------
create table notifications (
  id integer generated always as identity primary key, user_id integer references users(id) on delete cascade,
  title text not null, body text not null default '', kind text not null default 'sys', ref text not null default '',
  category text not null default '', read_at timestamptz, dedupe text not null default '', campaign_id integer, created_at timestamptz not null default now()
);
create index notifications_user on notifications(user_id, id);
create index notifications_dedupe on notifications(dedupe) where dedupe <> '';
create table notif_reads (user_id integer not null references users(id) on delete cascade, notif_id integer not null references notifications(id) on delete cascade, primary key (user_id, notif_id));
create index notif_reads_notif on notif_reads(notif_id);
create table notif_dismissed (user_id integer not null references users(id) on delete cascade, notif_id integer not null references notifications(id) on delete cascade, primary key (user_id, notif_id));
create index notif_dismissed_notif on notif_dismissed(notif_id);
create table notif_prefs (user_id integer primary key references users(id) on delete cascade, data text not null default '{}', updated_at timestamptz not null default now());
create table push_devices (
  id integer generated always as identity primary key, user_id integer not null references users(id) on delete cascade,
  kind text not null check (kind in ('web', 'fcm')), token text not null unique, keys text not null default '', platform text not null default '',
  ua text not null default '', tz integer not null default 0, active integer not null default 1, failures integer not null default 0,
  last_ok timestamptz, created_at timestamptz not null default now()
);
create index push_devices_user on push_devices(user_id, active);
create table push_queue (
  id integer generated always as identity primary key, notif_id integer not null, campaign_id integer,
  device_id integer not null references push_devices(id) on delete cascade, user_id integer not null,
  status text not null default 'queued', attempts integer not null default 0, next_at bigint not null default 0, error text not null default '',
  payload text not null default '{}', sent_at timestamptz, opened_at timestamptz, created_at timestamptz not null default now(), unique (notif_id, device_id)
);
create index push_queue_due on push_queue(status, next_at);
create index push_queue_camp on push_queue(campaign_id);
create index push_queue_device on push_queue(device_id);
create table campaigns (
  id integer generated always as identity primary key, actor_id integer, actor text not null default '', title text not null, body text not null default '',
  category text not null default 'admin', audience text not null default 'all', user_id integer, important integer not null default 0, ref text not null default '',
  scheduled_at timestamptz, status text not null default 'sent', count integer not null default 0, created_at timestamptz not null default now(), sent_at timestamptz, cancelled_at timestamptz
);
create index campaigns_due on campaigns(status, scheduled_at);
create table broadcasts (
  id integer generated always as identity primary key, actor_id integer, actor text not null, audience text not null, user_id integer,
  title text not null, body text not null default '', important integer not null default 0, count integer not null default 0, created_at timestamptz not null default now()
);

-- ---------- loja ----------
create table store_items (
  id integer generated always as identity primary key, slot text not null, name text not null, coins integer not null default 0, premium integer not null default 0,
  active integer not null default 1, tag text not null default '', starts_at text, ends_at text, data text not null default '{}', img text, font text,
  tex text not null default '{}', ver integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table user_items (user_id integer not null references users(id) on delete cascade, item_id text not null, created_at timestamptz not null default now(), primary key (user_id, item_id));
create index user_items_item on user_items(item_id);
create table coin_log (id integer generated always as identity primary key, user_id integer not null references users(id) on delete cascade, delta integer not null, note text not null default '', ref text, created_at timestamptz not null default now());
create index coin_log_user on coin_log(user_id, id);
create index coin_log_ref on coin_log(ref) where ref is not null;
create table coupons (
  code citext primary key, kind text not null, value integer not null, scope text not null default 'all', max_uses integer not null default 0,
  used integer not null default 0, ends_at text, active integer not null default 1, created_at timestamptz not null default now()
);
-- O cupom fica reservado já na criação do pedido (order_nsu); se o pedido é cancelado ou vence, a reserva é devolvida.
create table coupon_uses (code citext not null references coupons(code) on delete cascade, user_id integer not null references users(id) on delete cascade, order_nsu text, created_at timestamptz not null default now(), primary key (code, user_id));
create index coupon_uses_user on coupon_uses(user_id);
create table orders (
  nsu text primary key, user_id integer not null references users(id) on delete cascade, kind text not null, item_id text not null, name text not null default '',
  cents integer not null default 0, coins integer not null default 0, days integer not null default 0, coupon text, method text not null default '',
  status text not null default 'pending' check (status in ('pending', 'paid', 'canceled', 'review')),
  link text, tx_nsu text, slug text, receipt text, paid_cents integer, note text not null default '', created_at timestamptz not null default now(), paid_at text
);
create index orders_user on orders(user_id, created_at);
create index orders_status on orders(status, created_at);
create table sales (
  id integer generated always as identity primary key, user_id integer not null references users(id) on delete cascade, kind text not null, ref text not null default '',
  name text not null default '', cents integer not null default 0, coins integer not null default 0, cut integer not null default 0, owner_id integer, days integer not null default 0,
  coupon text, refunded_at timestamptz, created_at timestamptz not null default now()
);
create index sales_kind on sales(kind, id);
create index sales_user on sales(user_id, id);
create index sales_owner on sales(owner_id);

-- ---------- administração ----------
create table settings (key text primary key, value text not null);
create table reports (
  id integer generated always as identity primary key, reporter_id integer not null references users(id) on delete cascade,
  target_type text not null check (target_type in ('game', 'post', 'user')), target_id integer not null, reason text not null,
  status text not null default 'open', created_at timestamptz not null default now()
);
create index reports_target on reports(target_type, target_id, status);
create index reports_reporter on reports(reporter_id);
create table logs (
  id integer generated always as identity primary key, actor_id integer, actor text not null, action text not null, detail text not null default '',
  target_id integer, role text not null default '', created_at timestamptz not null default now()
);
create index logs_target on logs(target_id, id);
create table trash (
  id integer generated always as identity primary key, kind text not null, ref_id integer not null, user_id integer, author text not null default '',
  data text not null, reason text not null default '', actor text not null default '', restored_at timestamptz, created_at timestamptz not null default now()
);
create table app_versions (
  id integer generated always as identity primary key, build integer not null, name text not null default '', platform text not null default 'android', notes text not null default '',
  fixes text not null default '[]', mandatory integer not null default 0, url text not null default '', sha256 text not null default '', size integer not null default 0,
  active integer not null default 1, actor text not null default '', created_at timestamptz not null default now(), unique (platform, build)
);
create table app_events (
  id integer generated always as identity primary key, kind text not null, platform text not null default '', from_build integer not null default 0, to_build integer not null default 0,
  ui text not null default '', ok integer not null default 1, detail text not null default '', user_id integer, ip text not null default '', created_at timestamptz not null default now()
);
create index app_events_kind on app_events(kind, id);

-- ---------- faxina periódica (chamada pelo agendador do banco) ----------
create or replace function gp.cleanup() returns void language plpgsql set search_path = gp, extensions as $$
begin
  update gp.users set status = 'active', status_until = null, status_reason = '' where status = 'suspended' and status_until <= now();
  delete from gp.notifications where kind not in ('update', 'perm', 'code', 'purchase', 'premium', 'notice') and created_at < now() - interval '24 hours';
  delete from gp.push_queue where created_at < now() - interval '30 days';
  delete from gp.push_devices where active = 0 and created_at < now() - interval '60 days';
  delete from gp.trash where created_at < now() - interval '30 days';
  delete from gp.app_events where created_at < now() - interval '30 days';
  delete from gp.playing where at < now() - interval '45 minutes';
  delete from gp.rate_limits where reset_at < extract(epoch from now()) * 1000;
  delete from gp.auth_codes where expires_at < extract(epoch from now()) * 1000;
  delete from gp.auth_exchange where expires_at < extract(epoch from now()) * 1000;
  delete from gp.staff_confirm where exp < extract(epoch from now()) * 1000;
  delete from gp.xp_daily where day < gp.day(now() - interval '7 days');
  -- pedidos esquecidos vencem em 48 h e devolvem o cupom
  with old as (update gp.orders set status = 'canceled', note = 'venceu sem pagamento' where status = 'pending' and created_at < now() - interval '48 hours' returning nsu),
       freed as (delete from gp.coupon_uses where order_nsu in (select nsu from old) returning code)
  update gp.coupons c set used = greatest(0, c.used - f.n) from (select code, count(*)::int n from freed group by code) f where c.code = f.code;
end $$;

-- ---------- proteção: nada aqui é acessível com as chaves públicas ----------
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'gp' loop
    execute format('alter table gp.%I enable row level security', t.tablename);
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on schema gp from anon, authenticated';
    execute 'revoke all on all tables in schema gp from anon, authenticated';
    execute 'revoke all on all functions in schema gp from public, anon, authenticated';
  end if;
end $$;
