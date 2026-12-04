# Queer After Dark

Addon de descoberta para o Stremio com filmes e programas queer para adultos e foco em nudez frontal masculina recorrente. A seleção inclui ficção, documentários, entretenimento e obras adultas explícitas com evidência editorial.

## Catálogos

| Coleção | O que reúne |
| --- | --- |
| Filmes | Longas, médias e curtas de ficção |
| Séries | Ficção seriada, minisséries e web séries |
| Reality Shows | Encontros, competição e performance |
| Documentários e especiais | Histórias reais, memória queer e bastidores |
| Cinema independente | Cinema autoral, de festivais e distribuidoras independentes |
| Suspense adulto | Atração, perigo, mistério e horror |
| Naturismo e liberdade corporal | Nudez social, autonomia e expressão corporal |
| OUTtv Originals | Originais identificados pela emissora |
| Here TV Originals | Obras que a Here TV reúne em seu catálogo oficial de originais |
| Brasil | Produções e coproduções brasileiras |
| Lançamentos recentes | Estreias do ano corrente e dos dois anos anteriores |

As coleções oferecem seções **Aprovados** e **Em revisão** na página inicial e em **Descobrir**. A primeira exige confirmação de nudez frontal masculina recorrente. A segunda reúne obras com indício específico de recorrência e uma pendência sobre frequência, versão ou cobertura. A página mostra as coleções e os estados com obras. O manifesto inclui cada combinação de coleção, estado e formato que tenha pelo menos um título. Uma obra pode aparecer em mais de uma coleção e entra uma única vez nas contagens gerais.

## Instalação

1. Abra a página publicada e selecione **Instalar no Stremio**. Confirme no aplicativo. [Página de instalação](https://bsbrunosouza.github.io/queer-after-dark/)
2. No Stremio Web, use **Copiar URL do Manifesto** e cole a URL HTTPS na busca de addons. Este procedimento também funciona no aplicativo quando o navegador não abre o link de instalação. [Manifesto](https://bsbrunosouza.github.io/queer-after-dark/manifest.json)
3. No Android TV e no Fire TV com o aplicativo oficial para Fire OS, instale primeiro em um computador ou celular e entre na TV com a mesma conta Stremio. [Stremio no Fire OS](https://blog.stremio.com/stremio-is-now-available-on-fire-os-store/)

Se já instalou a versão anterior, cole novamente a URL do manifesto na busca de addons para recarregar as seções. [Guia do Stremio](https://stremio.github.io/stremio-addon-guide/step2)

Os detalhes e episódios são resolvidos pelo Cinemeta, pelo AIOMetadata ou por outro provedor compatível habilitado. O AIOStreams e os outros addons de streaming recebem os identificadores IMDb convencionais. A cobertura e a reprodução dependem dos provedores habilitados e das fontes autorizadas disponíveis para cada obra.

Consulte o [relatório de validação](RELATORIO.md) para ver as quantidades e os testes.

## Rodar localmente

Requer Node.js 22 ou superior e Git para publicar. O projeto usa os módulos nativos do Node.js. No PowerShell, use `npm.cmd` se a execução de `npm.ps1` estiver bloqueada.

```sh
npm run validate
npm test
npm run build
npm run preview
```

Abra `http://127.0.0.1:4173/`. Em outro terminal, rode `npm run smoke`. O servidor local serve somente a prévia. O build gera todo o artefato estático em `dist/`, incluindo `manifest.json`, a página de instalação e os catálogos. A versão pública usa HTTPS.

## Publicar gratuitamente no GitHub Pages

1. Crie um repositório público vazio chamado `queer-after-dark`, sem adicionar README, licença ou .gitignore pelo GitHub.
2. Envie o código na branch `main`, substituindo `SEU_USUARIO` pelo nome da conta. Se já existe um remoto `origin` no clone, ajuste a URL com `git remote set-url origin ...`.

   ```sh
   git remote add origin https://github.com/SEU_USUARIO/queer-after-dark.git
   git push -u origin main
   ```

3. No GitHub, abra **Settings → Pages → Build and deployment → Source** e selecione **GitHub Actions**.
4. Abra **Actions → Validar e publicar → Run workflow**, escolha `main` e aguarde a etapa **Validar os endpoints públicos**. A primeira execução pode ter começado antes da configuração do Pages. Nesse caso, execute novamente após salvá-la.
5. Use a URL mostrada no ambiente `github-pages`. Em uma publicação de projeto padrão, ela termina em `/queer-after-dark/`. Acrescente `manifest.json` para instalar. O botão da página já monta o link `stremio://` para o endereço publicado.

O workflow lê a URL real do Pages, publica somente `dist/` e verifica o manifesto e todos os catálogos por HTTPS. A hospedagem principal é GitHub Pages, que expõe CORS aberto no exemplo oficial. O arquivo `dist/_headers` configura o mesmo cabeçalho no Cloudflare Pages. Caso escolha Cloudflare Pages, aponte o projeto gratuito para `main`, configure `npm run build` e saída `dist` e defina `SITE_URL` com a raiz HTTPS definitiva. Valide usando `npm run smoke -- https://seu-projeto.pages.dev/`.

Mantenha a URL do manifesto, o identificador do addon e as combinações de tipo e ID dos catálogos estáveis. Atualizações de conteúdo nos mesmos endpoints chegam aos clientes após a renovação do cache. Mudanças estruturais no manifesto podem exigir reinstalação.

[Deploy por GitHub Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Configuração do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Exemplo estático do Stremio](https://github.com/Stremio/stremio-static-addon-example) · [Protocolo](https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/protocol.md) · [Links diretos](https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/deep-links.md)

## Manutenção

A rotina roda toda segunda-feira às 08h23 UTC, 05h23 em Brasília. Ela confere os IDs no Cinemeta e registra anúncios da OUTtv, da Here TV e da Strand Releasing como pistas de pesquisa. Com TMDB habilitado, a fila de candidatos exige identificação IMDb, contexto queer adulto e um sinal específico de nudez frontal ou de exposição corporal recorrente. O artefato **revisao-editorial** guarda o relatório por 60 dias. O workflow atualiza os dados factuais em `data/metadata.json`. As decisões, etiquetas e correções manuais ficam em `data/curation.json`. Uma falha de rede preserva os dados já obtidos e aparece no relatório.

A chave é opcional. Para atualizar títulos, sinopses, artes e classificações pelo TMDB e ampliar a descoberta semanal, adicione seu **API Read Access Token** ao Secret `TMDB_READ_TOKEN`. Na máquina local, passe a mesma variável de ambiente ao processo. `npm run maintain` gera uma proposta em `work/`. Use `npm run maintain -- --write` para aplicá-la ao arquivo de metadados. Se a branch `main` bloquear commits do GitHub Actions, baixe `proposed-metadata.json` do artefato e incorpore a proposta por pull request. Para executar semanalmente, mantenha os workflows agendados habilitados no repositório.

Para incluir uma obra:

1. Aplique as [diretrizes editoriais](EDITORIAL_GUIDELINES.md) e confirme a identidade em uma fonte confiável. Rode `npm run maintain -- verify ttXXXXXXX movie` ou troque `movie` por `series`. O comando gera um rascunho de curadoria e um registro de metadados.
2. Registre `status` como `approved` ou `review`, preencha `reason` e informe as fontes em `editorial`. Registre em `frontalNuditySource` a URL que fundamenta o recorte. Revise o ano e as etiquetas antes de copiar os dois objetos para os respectivos arquivos. Para originais da OUTtv ou Here TV, registre uma fonte oficial. Use `overrides` para preservar correções verificadas.
3. Atualize `updatedAt` da curadoria para a data da revisão em formato `AAAA-MM-DD`. Rode `npm run validate` e `npm test` antes de enviar à `main`.

Para retirar uma obra, remova o registro dos dois arquivos e atualize a data da curadoria. Para uma reprovação, guarde os identificadores em `data/discovery-exclusions.json` para evitar sugestão repetida pelo TMDB. As etiquetas disponíveis são `reality`, `doc`, `indie`, `thriller`, `body`, `out`, `here` e `brazil`. O código calcula Lançamentos recentes pelo ano de estreia, com a data completa para os títulos que a têm. Classificações incluem o país de emissão e o URL da fonte. Uma classificação estrangeira conserva seu valor original.

## Curadoria e créditos

A inclusão é editorial e prioriza obras com personagens ou participantes adultos. Cada registro reúne fontes de identidade e informações sobre a presença de nudez frontal masculina. Quando a evidência vale para um corte, temporada ou tipo de material, a justificativa registra esse alcance.

A pesquisa cruza arquivos de cenas com classificações, festivais, distribuidoras, entrevistas e crítica. O AZMen ajuda a encontrar obras e localizar ocorrências. A conferência usa as etiquetas dos trechos, verifica duplicatas e confirma título e formato com IMDb e Cinemeta. [Índice de nudez frontal do AZMen](https://www.azmen.com/browse/tags/vids/fullfrontal/1.html)

- Identidade, localização e referências de cruzamento. [IMDb](https://www.imdb.com/) · [The Movie Database](https://www.themoviedb.org/) · [Cinemeta](https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/advanced.md) · [Letterboxd](https://letterboxd.com/film/stranger-by-the-lake/) · [Trakt](https://trakt.tv/movies/stranger-by-the-lake-2013)
- Originais e lançamentos das emissoras. [OUTtv](https://outtvglobal.com/press-releases/) · [Here TV Originals](https://watch.here.tv/originals/)
- Programas e distribuição. [BFI Flare](https://www.bfi.org.uk/lists/40-hidden-gems-lgbtqia-cinema) · [Frameline](https://www.frameline.org/festival) · [Festival de Cannes](https://www.festival-cannes.com/en/f/l-inconnu-du-lac/) · [Strand Releasing](https://strandreleasing.com/portfolio_category/gay/) · [MUBI](https://mubi.com/en/films/rotting-in-the-sun) · [A24](https://a24films.com/films/queer)
- O TMDB é creditado nos registros cuja página brasileira foi cruzada diretamente. Sinopses e imagens pertencem aos respectivos titulares. A página de instalação usa uma fotografia editorial original gerada para o projeto.
