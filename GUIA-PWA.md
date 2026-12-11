# Guia do PWA Pranchetagem

Este guia explica como instalar a Pranchetagem no celular e como a equipe
publica uma nova versão. O PWA é instalado diretamente pelo navegador: não é
necessário baixar um APK nem procurar o aplicativo na loja.

## Instalar no celular

Antes de começar, conecte o celular à internet e abra o endereço oficial da
Pranchetagem:

**https://pranchetagem.nexuserpcorecombr.workers.dev/**

### Android

1. Abra o endereço no Google Chrome.
2. Toque no menu **⋮** do navegador.
3. Escolha **Instalar app**. Se essa opção não aparecer, escolha **Adicionar à
   tela inicial**.
4. Confirme a instalação.
5. Abra a Pranchetagem pelo ícone que apareceu na tela inicial.

### iPhone ou iPad

1. Abra o endereço no **Safari**. Se o link abriu dentro de outro aplicativo,
   escolha a opção para abri-lo no Safari.
2. Toque em **Compartilhar** (ícone de quadrado com uma seta para cima).
3. Role as opções e toque em **Adicionar à Tela de Início**.
4. Confirme em **Adicionar**.
5. Abra a Pranchetagem pelo novo ícone na tela inicial.

### Computador

No Chrome ou Edge, abra o endereço e use o ícone de instalação na barra de
endereço. Se ele não aparecer, abra o menu do navegador e escolha **Instalar
Pranchetagem** ou **Instalar esta página como aplicativo**.

## Uso e atualizações

- Na primeira abertura, mantenha a internet conectada para carregar o app e
  entrar na conta.
- Depois de carregado, o PWA pode abrir como aplicativo e permite registrar
  partidas localmente mesmo sem conexão. Login, compartilhamento e confirmação
  de e-mail precisam de internet.
- Quando uma nova versão é publicada, o app atualiza automaticamente. Se a
  mudança ainda não aparecer, feche o app por completo e abra-o novamente com
  internet.
- O ícone da tela inicial é um atalho para o app; não é necessário deixar uma
  aba do navegador aberta.

## Publicar uma nova versão (equipe técnica)

O PWA já está configurado no projeto. O Vite executa o `vite-plugin-pwa` durante
o build, que gera o manifesto e o service worker junto com os arquivos do site.
Não há uma etapa separada para gerar APK.

Na raiz do repositório, para gerar e conferir o build:

```sh
npm ci --prefix web
npm run build --prefix web
```

Os arquivos prontos são gerados em `web/dist/`, incluindo
`manifest.webmanifest` e `sw.js`. Para publicar, use o deploy configurado no
Cloudflare Workers. Neste projeto, o `wrangler.jsonc` executa a instalação e o
build antes de publicar os arquivos estáticos; o painel de Workers Builds deve
usar a raiz do repositório, deixar o campo **Build command** vazio e usar
`npx wrangler deploy` como **Deploy command**.

Depois do deploy, abra o endereço HTTPS público em um celular e confirme que o
navegador oferece a instalação. O PWA só pode ser instalado a partir de um
endereço seguro (HTTPS), exceto durante testes locais.

## Verificação rápida

- O site abre pelo endereço HTTPS público.
- O navegador oferece **Instalar app** ou **Adicionar à tela inicial**.
- O ícone abre a Pranchetagem sem a barra normal do navegador.
- Após uma nova publicação, a instalação abre a versão atualizada.
