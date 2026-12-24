# Arquitetura

```
App Android ─┐                       ┌─ Postgres (schema gp)
             ├─ HTTPS ─ função "api" ┼─ Storage: media (público), games e backups (privados)
Site (Pages) ┘                       └─ Realtime (avisos aos aparelhos)
```

## Servidor (`supabase/functions/api/src`)

| Arquivo | Cuida de |
|---|---|
| `app.js` | monta as rotas e a tarefa periódica |
| `http.js` · `db.js` · `env.js` | rotas e respostas · Postgres e transações · variáveis |
| `config.js` · `ctx.js` | configurações do painel · login, permissões, formatos, avisos e auditoria |
| `security-core.js` · `staff-confirm.js` | senha, token e limites · confirmação das ações pesadas |
| `accounts.js` · `games.js` · `community.js` | contas · jogos, placar e biblioteca · feed, amigos, chat e grupos |
| `store.js` · `payments.js` · `skins.js` | loja e cupons · dinheiro · itens de aparência |
| `admin.js` · `platform.js` · `versions.js` · `backups.js` | painel · identidade e regras · versões do app · cópias |
| `notifications.js` · `realtime.js` · `storage.js` | avisos e push · tempo real · arquivos |

Regras que valem em todo o código:

- **Uma requisição que altera dados é uma transação.** `wrap` abre a transação e trava pelo jogador, então cliques repetidos não gastam nem entregam em dobro. `wrapIO` é para rotas que esperam serviços externos.
- **Nada fica na memória da função.** Limites, códigos e quem está online ficam no banco, porque o Supabase roda várias instâncias.
- **O banco não é público.** As tabelas ficam no schema `gp`, fora da API automática, com RLS ligado e sem permissões para as chaves públicas.
- **Arquivos grandes não passam pela função.** O app recebe um endereço temporário e baixa o jogo direto do Storage.
- **Tempo real:** cada jogador tem um canal com nome secreto, assinado pelo servidor.

## App (`web/src`)

`index.html` é o esqueleto; `css/` e `js/` entram na ordem do nome do arquivo. As partes de `js/` compartilham o mesmo escopo: `S` é o estado e `render()` redesenha a tela. O build gera uma página só porque o Android guarda e troca a interface como um arquivo único, conferido por SHA-256.
