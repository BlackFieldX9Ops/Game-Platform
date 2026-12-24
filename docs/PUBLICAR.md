# Publicar

## 1. Site (GitHub Pages)

1. No repositório: **Settings > Pages > Source: GitHub Actions**.
2. Rode **Actions > Publicar site**. O endereço é `https://blackfieldx9ops.github.io/Game-Platform`.

Toda mudança em `web/` na `main` publica o site e chega sozinha ao app Android, sem APK novo.

## 2. Virar administrador

Cadastre-se no app. Depois, no Supabase, abra **SQL Editor** e rode:

```sql
select gp.make_admin('seu-email@exemplo.com');
```

Só quem tem acesso ao projeto no Supabase consegue fazer isso.

## 3. APK Android

O APK sai em **Releases > apk-latest** quando `android/` muda, ou em **Actions > Gerar APK > Run workflow**.

**Crie sua chave antes de divulgar o app.** Sem ela o APK usa a chave de teste, que é pública: qualquer pessoa poderia assinar uma versão falsa.

```bash
keytool -genkeypair -v -keystore gameplatform.keystore -alias gameplatform -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 gameplatform.keystore   # copie o resultado
```

Em **Settings > Secrets and variables > Actions**, crie:

| Segredo | Valor |
|---|---|
| `ANDROID_KEYSTORE` | o texto em base64 |
| `ANDROID_KEYSTORE_PASSWORD` | a senha escolhida (a mesma para o arquivo e para a chave) |
| `ANDROID_KEY_ALIAS` | `gameplatform` |

Guarde o arquivo e a senha fora do GitHub: sem eles não dá para atualizar o app. Quem tem o APK antigo precisa desinstalar uma vez, porque a assinatura muda. Depois, coloque o SHA-256 da chave nova em **Painel > Configurações > Assinaturas oficiais do app** (`keytool -list -v -keystore gameplatform.keystore`).

## 4. Atualizar o servidor

Crie os segredos `SUPABASE_ACCESS_TOKEN` (Supabase > Account > Access Tokens) e `SUPABASE_DB_PASSWORD` (Project Settings > Database). Com eles, mudanças em `supabase/` na `main` são publicadas sozinhas.

## 5. Recursos opcionais

Em **Supabase > Edge Functions > Secrets**:

| Variável | Para quê |
|---|---|
| `RESEND_API_KEY`, `MAIL_FROM` | códigos por e-mail: recuperar senha, confirmar e-mail e ações do painel |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | entrar com Google; retorno autorizado: `https://blyrykwbgfyhsqicfiuf.supabase.co/functions/v1/api/auth/google/callback` |
| `FCM_SERVICE_ACCOUNT` | notificações no Android (junto com o segredo `GOOGLE_SERVICES_JSON` no GitHub) |

Sem e-mail configurado não há recuperação de senha, e as ações pesadas do painel pedem a senha da conta.

Pagamentos: **Painel > Compras > Pagamentos**.

## Backups

O servidor guarda uma cópia do banco por dia (as 7 últimas). **Painel > Segurança** cria e baixa cópias. Para restaurar em um projeto vazio:

```bash
DATABASE_URL='postgresql://...' node scripts/restaurar-backup.mjs gp-AAAAMMDDHHMM.json.gz
```

O backup não inclui os arquivos dos jogos e das imagens, que ficam no Storage.
