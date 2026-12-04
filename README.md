# IFCine

Acervo de curtas acadêmicos com catálogo, avaliações, resenhas, Destaques e administração. O projeto mantém Node.js, Express, EJS, JavaScript, CSS, MongoDB e Mongoose, com a estrutura original de models, controllers e routes.

## Executar

Na pasta `tcc-main`, instale as dependências e inicie:

```bash
npm install
npm start
```

O MongoDB indicado em `MONGODB_URI` no seu `.env` precisa estar disponível. O endereço local padrão do site é **http://localhost:3001**, ou a porta configurada em `PORT`.

Para reiniciar automaticamente ao editar JavaScript:

```bash
npm run dev
```

Para criar um administrador, configure `ADMIN_NOME`, `ADMIN_EMAIL` e `ADMIN_SENHA` no `.env` e execute:

```bash
npm run criar-admin
```

O login administrativo continua em `/adm/login`, usando uma conta com tipo `admin`.

## O que mudou

A atualização de meias estrelas e pódios por ano está detalhada em [ALTERACOES-E-TESTES.md](ALTERACOES-E-TESTES.md), com a relação completa dos arquivos alterados e os testes manuais.

- A seção do catálogo mostra somente **Filmes em cartaz**, em tamanho médio, sem a contagem anterior.
- Notas de **0,5 a 5**, em passos de **0,5**, com seleção pela metade da estrela e exibição proporcional de notas e médias em todas as páginas.
- Cada usuário mantém uma avaliação por filme; novos envios atualizam a existente. Notas e comentários anteriores válidos são preservados.
- Nas Gincanas, o ano filtra os três campos de filmes automaticamente. O backend também exige que os três filmes sejam do ano da edição.

- Logo principal com largura máxima de 280 px no computador e 220 px em telas pequenas, proporcional e centralizada na sua coluna. A fonte, as cores e a logo do cabeçalho foram preservadas.
- Menu público **Destaques**, em `/destaques`, com pódio dos três filmes mais bem avaliados e seção **Ganhadores da Gincana**.
- O ranking utiliza a média exata das avaliações publicadas de filmes ativos. Não inclui filmes sem avaliações nem avaliações cujo autor foi removido. Empates usam quantidade de avaliações, título e, por último, ID. A média exibida usa até uma casa decimal, mas o cálculo não é arredondado antes de ordenar. Cada usuário é contabilizado uma única vez por filme.
- Com um ou dois filmes avaliados, aparecem apenas as posições disponíveis. Sem avaliações, aparece uma mensagem explicativa.
- Menu administrativo **Gincanas**, em `/adm/gincana/lst`, para cadastrar, editar e excluir edições. Cada edição exige ano válido e três filmes diferentes selecionados entre os cadastros do mesmo ano.
- Edições são salvas na coleção do model `EdicaoGincana`, com referências aos filmes e índice único para o ano. Não é necessário cadastrar coleções manualmente.
- O pódio público mostra por padrão a edição mais recente e permite escolher outro ano. Se um filme premiado for desativado, sua posição aparece como indisponível, sem expor os detalhes do filme. Para excluir um filme premiado, primeiro altere ou exclua a edição que o utiliza.
- Cadastro e edição de filmes aceitam capa somente por arquivo JPG, JPEG, PNG ou WebP, até 5 MB, com validação de extensão, MIME e assinatura do arquivo. O arquivo continua armazenado como Buffer no MongoDB.
- Duração dividida em **Minutos** e **Segundos**, salva em `duracaoSegundos`. São aceitos valores de 1 a 300 segundos, inclusive 5min00s. Os campos são obrigatórios e inteiros; segundos vão de 0 a 59 e, com 5 minutos, devem ser zero.
- Catálogo com busca por título e filtros combinados por gênero e ano.

## Moderação automática de avaliações

O envio e a edição de avaliações passam pelo mesmo endpoint autenticado (`POST /filmes/:filmeId/avaliar`). Antes do `findOneAndUpdate`, o backend compara o comentário com a blacklist em `config/blacklistAvaliacoes.js`. Não há dependências novas, APIs externas ou mudanças no banco.

- A lista contém palavras, expressões e máscaras comuns. A lógica em `utils/moderacaoAvaliacoes.js` normaliza acentos, caixa, caracteres invisíveis, alguns caracteres Unicode visualmente semelhantes, repetições, números e símbolos usados para disfarçar ofensas. A normalização não muda o texto efetivamente salvo.
- A comparação usa limites de palavras, permitindo, por exemplo, “disputa”, “computador” e “reputação”. Críticas como “filme péssimo, roteiro fraco” continuam permitidas; a nota pode ser baixa ou o comentário pode ficar em branco.
- Se o comentário for bloqueado, a página retorna HTTP 422 com a mensagem de erro original do padrão visual do IFCine, mantendo a nota e o texto original somente no formulário privado. O comentário rejeitado não é salvo na coleção de avaliações nem na sessão. Se já havia uma avaliação, ela permanece inalterada.
- O painel administrativo, os models, as rotas e o tratamento de avaliações legadas permanecem como estavam. A moderação manual continua disponível.
- A blacklist é uma proteção lexical, não uma análise de contexto: pode bloquear citações ou palavras ambíguas, e não identifica todas as formas de abuso. A detecção de separadores internos considera até oito caracteres por intervalo, além de máscaras e substituições comuns. Mantenha a lista revisada e prefira expressões específicas a raízes genéricas.

### Manutenção e testes da moderação

Edite a lista `blacklistAvaliacoes` para incluir ou retirar termos completos e expressões; use `mascarasAvaliacoes` para máscaras frequentes com asteriscos. Reinicie o servidor após a alteração e adicione exemplos aos testes para evitar regressões.

```bash
node --test test/moderacao.test.js
npm run check
npm test
```

A atualização inclui testes do filtro, do controlador, da renderização EJS e do fluxo HTTP com MongoDB. Neste ambiente, os quatro testes específicos do filtro e os nove testes originais de validação passaram; a sintaxe de todos os arquivos JS foi verificada. Não foi possível instalar as dependências originais via npm, portanto os testes que dependem de Mongoose, Express ou EJS e a execução com MongoDB precisam ser realizados localmente.

## Compatibilidade com os dados existentes

Os filmes antigos continuam sendo lidos. Não é necessário apagar o banco ou executar uma migração em massa.

- O campo antigo `duracao` é interpretado como minutos quando `duracaoSegundos` ainda não existe. Ao editar o filme, a duração passa a ser salva em segundos e o campo antigo é removido desse registro.
- O campo antigo `capaExterna` permanece apenas para leitura de capas já cadastradas. Os formulários e controllers não aceitam novas URLs para capas. O virtual `capaSrc` fornece às views a imagem enviada ou a capa antiga.
- Editar sem enviar arquivo mantém a capa atual. Enviar um novo arquivo substitui a capa e remove a referência externa antiga. O formulário mostra a prévia atual e a imagem recém-selecionada.
- Se o formulário retornar um erro, selecione novamente o arquivo antes de reenviar; os demais campos e a prévia da capa já salva são preservados.
- Contas, senhas, sessões, links para assistir e avaliações existentes continuam usando os mesmos models e rotas.

## Arquivos principais

| Alteração | Arquivos |
| --- | --- |
| Logo e pódios | `public/css/style.css` |
| Duração | `utils/duracao.js`, `utils/validacao.js`, `models/filme.js`, `views/adm/filme/form.ejs`, `public/js/filme-form.js` |
| Upload e edição de filmes | `routes/FilmeRoutes.js`, `controllers/FilmeController.js` |
| Ranking | `utils/avaliacoes.js`, `controllers/DestaquesController.js` |
| Edições | `models/edicaoGincana.js`, `controllers/EdicaoGincanaController.js`, `routes/AdminRoutes.js`, `views/adm/gincana/` |
| Página pública | `routes/CatalogoRoutes.js`, `views/catalogo/destaques.ejs`, `views/partials/podio.ejs` |
| Filtros do catálogo | `controllers/CatalogoController.js`, `views/catalogo/index.ejs` |

## Verificações

```bash
npm run check
npm test
```

Na preparação desta versão, passaram **39 testes** de validação, models, controllers, preparação de duplicatas antigas e renderização de EJS. Os testes de controllers usam respostas de banco simuladas. A verificação de sintaxe cobre os arquivos JavaScript e as views.

O ambiente de preparação não permitiu iniciar um MongoDB temporário nem abrir a prévia local no navegador remoto. Portanto, a execução completa com banco e a inspeção visual no navegador ainda precisam ser verificadas no seu ambiente.

O teste de integração já está incluído em `test/integracao.test.js`. Para executá-lo com um MongoDB local disponível, em Linux/macOS:

```bash
IFCINE_TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm test
```

Esse teste cria um banco temporário com nome aleatório começando em `ifcine_test_` e o remove ao terminar. Ele não utiliza o banco do `.env`. Cobre cadastro, login, perfil, permissões, upload, substituição de capa, duração, filtros, avaliações, ranking e cadastro/edição/exclusão de edições. Sem `IFCINE_TEST_MONGODB_URI`, esse teste é marcado como ignorado.

## Conferência manual

1. Abra o catálogo no computador e no celular e confira a logo e os filtros.
2. Entre como administrador e cadastre um filme de 4min47s com capa por arquivo.
3. Edite sem escolher arquivo e confira se a capa permanece; depois envie outra imagem.
4. Tente salvar 5min01s, 0min00s e um ano futuro; o formulário deve impedir o envio.
5. Em Gincanas, escolha o ano e cadastre uma edição com três filmes diferentes desse mesmo ano. Visualize-a em Destaques.
6. Tente repetir um filme ou o ano de outra edição; o cadastro deve ser rejeitado.
7. Avalie com 4,5 estrelas e atualize para 3,5 com a mesma conta; a quantidade de avaliações não deve aumentar. Confira as médias e o ranking.
8. Edite e exclua uma edição; os filmes e as avaliações devem continuar cadastrados.

## Configurações e acessibilidade

O botão de engrenagem no cabeçalho abre um diálogo compartilhado pelas páginas públicas e administrativas. Tema e fonte são aplicados imediatamente; Esc fecha o diálogo. O tema escuro é o padrão e cada tema mantém sua própria logo. A fonte varia de 80% a 150%; A restaura 100%.

O tema, a fonte e a preferência de Libras são salvos no `localStorage`. O idioma (`pt-BR`, `en` ou `es`) é salvo em um cookie de preferência com validade de um ano, lido pelo middleware de variáveis locais. A troca de idioma renderiza novamente a página por GET, sem reenviar formulários; salve os campos antes da troca. O dicionário de textos da interface está em `config/idiomas.json` e o tradutor em `utils/i18n.js`. As traduções são fixas, não dependem de tradução automática, e não alteram títulos de filmes, sinopses, comentários, nomes nem os valores usados no banco de dados. Mensagens técnicas inesperadas podem permanecer no idioma original.

O VLibras é o único serviço externo acrescentado. A opção é desativada inicialmente e o script oficial é carregado sob demanda apenas na interface em português, pois traduz português para Libras. Depois de ativá-lo, feche as configurações e use o ícone flutuante do serviço. Desativar o recurso recarrega a página para encerrar o widget e seus eventos; a preferência é preservada ao alternar idiomas. O serviço depende de internet e o texto escolhido para tradução é processado pelo VLibras. O IFCine verifica se o botão oficial foi inicializado, aguarda até 25 segundos e oferece Reiniciar VLibras se houver demora ou falha. Se o botão aparecer mas o avatar não carregar, reinicie pelo painel e verifique se o navegador permite WebGL e acesso ao domínio oficial e aos seus recursos externos. A inicialização do botão não confirma que o avatar 3D foi carregado. Reiniciar com o serviço já carregado recarrega a página; salve antes eventuais formulários. Documentação: https://www.vlibras.gov.br/doc/widget/installation/webpageintegration.html

Testes de configurações sem banco: `node --test test/acessibilidade.test.js test/moderacao.test.js`. Para testar os demais módulos, instale as dependências originais e configure o MongoDB conforme as instruções acima. Confira o avatar em um navegador conectado à internet.

## Confirmação de e-mail pela Gmail API

A verificação é exigida para cadastros novos; contas anteriores, inclusive administradores, mantêm o acesso. O site usa o Node.js 18+ e a API REST do Gmail (nenhuma dependência adicional).

1. Copie o `.env` da sua instalação anterior para a raiz desta versão. Não substitua as configurações do banco, sessão ou administrador. Caso seja uma instalação nova, use `.env.example` como modelo.
2. Confira `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` e `GMAIL_USER` (conta que autorizou a Gmail API com o escopo `https://www.googleapis.com/auth/gmail.send`). Configure `APP_URL=http://localhost:3001` para testes na própria máquina. Se publicado, use a origem HTTPS real do site. Nunca publique o `.env`.
3. Execute `npm install` e `node scripts/testarEmail.js`. O teste envia uma mensagem à conta remetente, sem alterar o banco. Confira a caixa de entrada e o spam. A aceitação pela Gmail API não garante entrega final.
4. Execute `npm start`. Cadastre uma conta nova e digite o código de seis dígitos recebido por e-mail na tela de confirmação, no mesmo navegador. Se fechar a página, entre com e-mail e senha para voltar à confirmação. Links antigos não são mais aceitos; cadastros pendentes devem solicitar novo código. As contas já confirmadas e as contas anteriores sem campo de confirmação conservam o acesso.
5. No login, clique em **Esqueci minha senha**, informe o e-mail, digite o código recebido e escolha a nova senha. A autorização de redefinição é vinculada à sessão, expira em dez minutos após validar o código e só pode ser utilizada uma vez. O código não confirma automaticamente o cadastro pendente. A recuperação também atende administradores ativos pelo e-mail cadastrado; o caminho `/adm/login` e o script de criação de administrador foram mantidos.
6. Os códigos valem dez minutos, permitem cinco tentativas válidas de seis dígitos e são protegidos por HMAC-SHA256 com segredo de servidor. Para separar a chave das credenciais Gmail, acrescente opcionalmente `AUTH_CODE_SECRET` ao `.env`: gere com `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Se omitida, usa o `GMAIL_CLIENT_SECRET` existente. Não compartilhe a chave. Alterar a chave invalida códigos e autorizações ainda pendentes.
7. Há intervalo de 60 segundos entre envios por finalidade, até cinco solicitações por endereço por janela fixa de uma hora (além do primeiro e-mail de cadastro), limites adicionais por IP de conexão e limites de login. Solicitações que não geram e-mail também consomem cota. Atrás de proxy reverso, o IP de conexão pode ser compartilhado; ajuste a estratégia somente com configuração confiável de proxy. A coleção `limiteauths` usa índice TTL para limpar contadores. Os códigos ficam no documento do usuário, com expiração verificada na consulta e remoção após consumo/substituição; não há índice TTL sobre usuários para evitar apagar contas. Mensagens de recuperação são genéricas; o tempo de resposta ainda pode variar conforme o envio remoto.
8. A troca de senha incrementa a versão de sessão e revoga as outras sessões no próximo acesso. Os formulários de autenticação usam token CSRF. Em produção, configure `SESSION_SECRET` forte e HTTPS. Nenhuma dependência nova foi instalada. O e-mail de aviso é enviado após salvar a senha; falha no aviso não desfaz a mudança.

### Diagnóstico de envio

- `OAuth Google: invalid_grant`: confira o refresh token, se foi revogado ou expirou; no modo de teste externo do Google, a permissão Gmail normalmente gera token válido por sete dias. Gere outro token se necessário.
- `OAuth Google: invalid_client`: confira o ID e segredo do cliente OAuth utilizado para emitir o refresh token.
- `Gmail API: HTTP 403`: confira se a Gmail API está ativa, o escopo gmail.send foi concedido, e a conta está autorizada.
- Erro de rede/timeout: confira a conexão do servidor aos endpoints HTTPS do Google.

Para rodar os testes isolados: `node --test test/verificacao-email.test.js`. O teste de integração HTTP utiliza `IFCINE_TEST_MONGODB_URI` para um banco descartável e simula as respostas da Gmail API. Não envia e-mails reais. Para execução integral dos testes, use `npm test` após instalar as dependências; não use o banco de produção para os testes.

## Perfil personalizado

Use a versão existente do `.env` (incluindo as configurações Gmail e MongoDB). Execute `npm install` e `npm start`. O endereço padrão permanece `http://localhost:3001`. Não é necessário criar outro projeto Google Cloud nem alterar o banco. Os novos campos são opcionais, e as contas existentes continuam válidas. O servidor prepara o índice único do nome de usuário ao iniciar.

- Entre e abra **Perfil > Meu perfil > Editar perfil**. Escolha nome, nome de usuário, biografia, gêneros, até quatro filmes do catálogo, imagem de perfil e de capa (JPG/PNG/WebP, até 2 MB por arquivo). As imagens ficam no MongoDB; não é necessário serviço externo de armazenamento.
- Perfis começam privados. Um perfil público tem endereço `/u/nome_de_usuario` e pode ser acessado pelo nome nas avaliações do catálogo. O e-mail e a lista de filmes para assistir são exclusivos do titular. Reviews individuais de perfis privados só aparecem para o titular e amigos aceitos; as notas ainda entram na média agregada do filme. Avaliações ocultadas pela moderação não aparecem no perfil de terceiros. O selo de e-mail verificado aparece somente quando a confirmação realmente existe. As fotos seguem a privacidade do perfil; não envie fotos com informações pessoais ou metadados sensíveis.
- Na página de um filme, clique em **Quero assistir**. É possível remover filmes pela mesma página ou pelo perfil. A lista comporta até 200 filmes disponíveis no catálogo.
- Em **Editar perfil**, altere a senha informando a senha atual e a nova senha duas vezes. A nova senha usa bcryptjs; as demais sessões são invalidadas no próximo acesso. As ações de edição usam token vinculado à sessão. A blacklist existente é aplicada aos novos textos de perfil.
- As telas usam o mesmo CSS e os dicionários PT-BR/EN/ES existentes. O envio pela Gmail API foi preservado; a confirmação agora usa códigos. O projeto original não contém autenticação OAuth de usuários pelo Google; a Gmail API serve ao envio de mensagens, e o login continua sendo por e-mail e senha.

### Testes do perfil

`node --test test/perfil.test.js` verifica validações, moderação, privacidade, assinaturas de imagem, estatísticas, traduções e token de edição. `npm test` também verifica os templates e os outros módulos. Para testar as rotas HTTP e o banco, configure `IFCINE_TEST_MONGODB_URI` conforme a seção de testes de integração acima. O banco de teste é descartável, e o envio Gmail é simulado nesses testes. Teste manualmente com duas contas: edite as imagens, alterne a privacidade, acesse `/u/apelido` em uma aba anônima, confirme a lista privada, altere a senha e teste os três idiomas e os temas em celular e computador.

## Testes da autenticação por código

- `node --test test/verificacao-email.test.js`: códigos, hashes, validação de senha e mensagens Gmail simuladas.
- `npm run check`: sintaxe JS e compilação EJS (requer dependências).
- `npm test`: suíte do projeto. Para incluir integração com banco descartável, defina `IFCINE_TEST_MONGODB_URI` apontando para um servidor MongoDB de testes; a suíte cria e elimina uma base com nome aleatório.
- `node scripts/testarEmail.js`: envio real de teste à conta Gmail configurada.
- Teste manualmente cadastro e reenvio, código errado cinco vezes, código expirado, recuperação completa, código reutilizado, login com senha nova, ADM e revogação de uma segunda sessão. O envio real e o banco de dados do usuário não foram acessados na preparação desta versão.

## Comunidade: amizades, reviews e atividades

- **Comunidade**: procure um perfil público pelo nome ou @usuário, clique em **Adicionar amigo** e aguarde a aceitação. Em **Perfil > Solicitações de amizade**, consulte recebidas e enviadas, aceite, recuse ou cancele. Clique em **Amigos** para abrir a lista; desfazer amizade remove o vínculo para ambos. O identificador canônico do par impede duplicatas em ambas as direções.
- As antigas rotas e o modelo de seguidores foram removidos. A coleção antiga não é consultada nem apagada automaticamente; não convertemos seguidores em amigos sem consentimento. As avaliações e dados de perfil anteriores são preservados.
- Na página de um filme, use o coração para curtir ou descurtir avaliações alheias. A contagem é calculada a partir da coleção `Curtida`, e o filtro **Mais curtidas** ordena por total decrescente e data de publicação em caso de empate. **Mais recentes** continua disponível. A contagem é atualizada sem recarregar a página; o ranking aberto por curtidas também é reordenado após a ação. Curtidas de outras pessoas são consultadas ao abrir a página.
- **Marcar como assistido** registra um filme mesmo sem nota ou comentário. Avaliações existentes também são atividades no feed. A nova seção **Filmes assistidos** mostra registros explícitos; não inferimos que um clique em Assistir significa que o filme foi visto.
- A página inicial mostra, abaixo do catálogo, até 30 atividades recentes de amizades aceitas (até 100 candidatos de cada tipo). Inclui perfis públicos e privados de usuários comuns. Perfis privados não aparecem na busca da Comunidade, mas amigos aceitos podem acessar perfil, fotos, reviews, filmes assistidos e atividades. Perfis privados sem @ são acessíveis aos amigos pelo endereço `/perfil/usuario/:id`. Solicitações pendentes não concedem acesso. A lista de amigos mostra somente pessoas que o visitante tem permissão para visualizar. E-mail e lista para assistir continuam privados. O ADM não participa de amizades, curtidas, registros de assistidos ou novas avaliações sociais.
- **Notificações** reúne até 50 eventos atuais: solicitações recebidas, amizades aceitas e curtidas recebidas. Os eventos são derivados das ações persistidas; descurtidas, solicitações canceladas/recusadas e amizades desfeitas deixam de aparecer. O indicador de não lidas é consultado a cada 30 segundos enquanto a aba está visível. Marcar todas como lidas salva o horário no MongoDB. Notificações de curtidas levam à avaliação. Perfis privados ficam acessíveis somente ao titular e aos amigos aceitos; para os demais, notificações necessárias mostram apenas o nome, sem foto ou link privado.
- As novas ações exigem sessão de usuário comum, validação no servidor e CSRF. O ADM segue padronizado e não participa da rede social. A exclusão administrativa de uma conta comum remove amizades, curtidas, registros assistidos e avaliações; a exclusão de filmes/reviews limpa registros associados. Como antes, não há transação multi-documento para preservar compatibilidade com MongoDB local sem replica set.

### Executar e testar

Copie o `.env` existente (não está no ZIP), execute `npm install` e `npm start`. Use o mesmo MongoDB. Não há novas dependências nem variáveis obrigatórias. Faça backup antes de atualizar ou testar exclusão de contas reais.

`npm run check` valida JavaScript e EJS. `npm test` executa os testes. Para incluir o teste HTTP de integração, use uma instância MongoDB de testes; o script cria e exclui um banco isolado com nome aleatório:

```powershell
$env:IFCINE_TEST_MONGODB_URI="mongodb://127.0.0.1:27017/ifcine_teste"
npm test
```

Teste duas contas públicas em navegadores separados: envie/recuse/cancele/aceite solicitações, confira as notificações, curta uma review alheia, tente curtir a própria, marque um filme sem avaliação como assistido, verifique o feed, altere a privacidade e desfaça a amizade. Confira os temas, fontes, idiomas e o ADM. Os testes HTTP e EJS reais dependem das dependências instaladas e do MongoDB.

### Ajustes de privacidade e administração

A rota de ativação/desativação manual de usuários foi removida, assim como o botão correspondente. O campo `ativo` permanece para validação de sessões e para a exclusão segura em cascata (inclusive retomada após falha). Contas anteriormente inativas não são reativadas automaticamente. A exclusão continua exclusiva do ADM, com confirmação e proteção das contas administrativas. Não há novas dependências, variáveis de ambiente ou migrações obrigatórias. As avaliações administrativas antigas permanecem armazenadas e suas notas continuam no ranking agregado; não aparecem como reviews sociais.
