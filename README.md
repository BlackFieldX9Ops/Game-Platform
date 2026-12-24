# Game Platform

Plataforma para jogar, criar e publicar jogos 2D e 3D feitos em HTML e JavaScript. Funciona no Android e no navegador, com servidor grátis no Supabase.

| Pasta | O que é |
|---|---|
| `web/` | O app (telas, player, Studio e painel de gestão). O build junta tudo em uma página. |
| `android/` | Casca Android (Capacitor) e código nativo: tela cheia, rotação, pastas dos jogos e atualização. |
| `supabase/` | O servidor: função `api`, banco Postgres e tarefas agendadas. |
| `tests/` | Testes da API, das telas e do Chrome, com um servidor local completo. |
| `docs/` | [Publicar](docs/PUBLICAR.md) · [Arquitetura](docs/ARQUITETURA.md) · [Criar jogos](docs/JOGOS.md) |

## Rodar no computador

Precisa de Node.js 22.13 ou mais novo e de um Postgres 16 ou 17 (com `psql`).

```bash
npm install
export PG_URL=postgresql://postgres@localhost:5432
npm run dev        # http://localhost:3000, com servidor, arquivos e tempo real locais
npm test           # API
npm run test:app   # telas e Chrome
```

No ambiente local, quem se cadastra com o e-mail da variável `ADMIN_EMAIL` já entra como administrador, e os códigos por e-mail ficam na tabela `gp.dev_outbox`.

## Limites do plano grátis

- **Supabase:** 500 MB de banco e 1 GB de arquivos. O projeto pode ser pausado depois de cerca de uma semana com pouca atividade; para voltar, basta reativar no painel.
- **Jogos:** até 15 MB por jogo.
- **Pagamentos:** começam fechados. O administrador liga a InfinitePay ou o Pix manual no painel.
