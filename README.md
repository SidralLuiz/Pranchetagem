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
ambiente do build caso vá usar recursos que dependem do Supabase. São variáveis
de build do Vite; não use a chave `service_role` no front-end.

Depois do primeiro deploy, habilite um domínio `workers.dev` nas configurações
de networking do Worker. O Cloudflare provisiona HTTPS automaticamente.
