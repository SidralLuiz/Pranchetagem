# Pranchetagem

Aplicativo web instalável para registrar partidas e organizar jogadas em uma
prancheta tática.

## Publicar no Cloudflare Workers

O front-end fica em `web/` e é compilado pelo Vite para `web/dist/`. A
configuração [wrangler.jsonc](./wrangler.jsonc) publica essa pasta como assets
estáticos e configura fallback de SPA para o `index.html`.

No Cloudflare Workers Builds, conecte o repositório e use:

- **Root directory:** `/` (raiz do repositório)
- **Build command:** deixe vazio; o `wrangler.jsonc` executa a instalação e o build durante o deploy
- **Deploy command:** `npx wrangler deploy`

O comando de build está no `wrangler.jsonc` para que `wrangler deploy` gere
`web/dist/` antes de publicar os assets. Não configure um segundo build command
no painel, para evitar compilar o projeto duas vezes.

Configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` nas variáveis de
ambiente do build. O login, cadastro, recuperação de senha e perfil dependem do
Supabase Auth, das migrations em `web/supabase/migrations/` e da Edge Function
`username-auth`. Aplique as migrations e publique as funções Supabase conforme
[a documentação de segurança](./web/supabase/SECURITY.md). Contas podem ser
criadas com nome de usuário e senha sem e-mail; a recuperação de senha só fica
disponível depois de associar e confirmar um e-mail real no perfil. Essas duas
variáveis são públicas de build do Vite; nunca use a chave `service_role` no
front-end. Configure também os domínios de produção e desenvolvimento em
**Supabase Auth → URL Configuration → Redirect URLs** para recuperação e
confirmação de e-mail retornarem ao app.

As partidas continuam armazenadas localmente e são separadas por usuário no
navegador. Partidas locais antigas sem proprietário são vinculadas à primeira
conta que entrar depois desta atualização; contas seguintes não as recebem.

Depois do primeiro deploy, habilite um domínio `workers.dev` nas configurações
de networking do Worker. O Cloudflare provisiona HTTPS automaticamente.
