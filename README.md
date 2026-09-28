# ExquemaTatico

Quadro tático de futebol digital. O usuário monta esquemas, posiciona os dois times num campo
arrastando fichas, desenha setas de movimentação e passe, traço livre, zonas e notas, e salva numa
biblioteca pessoal.

Port do MVP acadêmico (Flask + SQLite + JavaScript puro) para uma aplicação única em Next.js e
PostgreSQL, com o mesmo comportamento e o mesmo contrato de API. O visual é o do MVP, exceto a
lista de planos: as ações do plano (editar, duplicar, recarregar, excluir) e o "Novo plano"
ficam nela, no lugar do menu ⋯ do quadro.

## Contas

- **Cadastro fechado**: cada conta nasce de um convite de uso único (`/cadastro`).
- **Free**: usa o quadro inteiro com uma tática por vez, mas nada vai ao servidor. A tática fica
  em memória e se perde ao recarregar a página; Salvar e Duplicar avisam que são da premium.
- **Premium**: planos salvos e ilimitados. A promoção é feita no painel admin ou, sem ele, no banco:

  ```sql
  UPDATE usuario SET plano = 'premium' WHERE email = 'alguem@exemplo.com';
  ```

  O plano é lido a cada requisição, então a mudança vale sem novo login.

- **Painel admin** (`/admin`, só para contas com papel `owner`; o botão Admin aparece no topo do
  quadro): gera, lista e revoga convites, com link de cadastro já preenchido
  (`/cadastro?convite=<código>`); lista as contas e troca o plano; manda o link de redefinição de
  senha para uma conta (o owner não vê nem define senha de ninguém); exclui conta e planos,
  confirmando com o email digitado. Conta owner não é excluída pelo painel. Cada ação entra na
  auditoria, na mesma transação da mudança. Para outra conta, `/admin` responde 404 e
  `/api/admin/*`, 403. O primeiro owner é marcado pela migration `0004_admin`; outros, no banco:
  `UPDATE usuario SET papel = 'owner' WHERE email = '...'`.

- **Senha**: logado, o botão Conta troca a senha conferindo a atual. Deslogado, "Esqueci a senha"
  (`/recuperar`) manda um link de uso único, válido por 1 hora, que abre `/redefinir`. O envio é
  pelo Resend: defina `RESEND_API_KEY`, `EMAIL_REMETENTE` (domínio verificado lá) e `APP_URL`, a
  base dos links. Sem a chave nada é enviado e o link aparece no log do servidor, o que basta em
  desenvolvimento.
- **Transmissão ao vivo** (premium): "Transmitir" gera dois links `/v/<token>`, sem conta, e copia
  o escolhido: assistir ou editar. Quem abre vê a variação na tela, com o nome do plano e da
  variação, e os cursores de todos. Pelo link de assistir não altera nada. Pelo de editar, move
  fichas, bola e marcações; a alteração vai ao navegador do dono, que a aplica no quadro dele
  (desfazível, e só gravada quando ele salva) e devolve a cena a todos. Nenhum dos links escreve
  no banco: toda escrita exige sessão de conta. Os links valem enquanto a transmissão está aberta; Parar, fechar a aba (15 s de
  tolerância) ou reiniciar o servidor o encerram. Fica em memória, então pressupõe uma instância
  da app.
- **Jogada animada**: a barra "Jogada", acima do campo, divide a variação em até 8 etapas. O
  Início é a variação como sempre foi; "+" cria a etapa seguinte copiando as posições, sem setas,
  zonas e notas, que são de cada etapa. Em cada etapa você move jogadores e bola e desenha o que
  quiser. O elenco (quem existe, número, papel, quem está em campo) é um só para todas. Reproduzir
  passa pelas etapas com fichas, bola e notas deslizando; na transmissão, quem assiste vê a mesma
  animação. As etapas são salvas com a variação; trocar a formação do plano as descarta.

## Stack

- Next.js 16 (App Router) e React 19, em TypeScript.
- API em Route Handlers sob `/api`.
- PostgreSQL 18 com Drizzle ORM (driver `postgres`) e validação com Zod.
- Testes com o runner nativo do Node (`node:test`), executados via `tsx`.
- Produção: Docker Compose com o build standalone do Next, Postgres e Caddy (TLS automático).

## Estrutura

```
app/                  páginas (quadro, login, cadastro) e Route Handlers em app/api
components/quadro/    o quadro em React: lista, campo, inspector, diálogos
lib/
  db/                 schema Drizzle, conexão e migração no boot
  regras.ts           regras de negócio sem banco (servidor e modo free)
  esquemas.ts         persistência dos esquemas, sempre restrita ao dono
  usuarios.ts         login, cadastro por convite e usuário da sessão
  sessao.ts           cookie de sessão assinado e hash de senha
  api-local.ts        API em memória da conta free
  validacao.ts        validação de forma do payload (Zod)
  formacao.ts         string de formação -> posições dos 11 jogadores
  quadro/estado.ts    estado do quadro, histórico e transições (reducer)
  campo.ts            geometria do campo e das setas
drizzle/              migrations SQL geradas pelo drizzle-kit
scripts/              contas, convites e seed
tests/                paridade da formação, modo free e checagens HTTP das rotas
```

## Execução local

Requer Node 24 e Docker.

1. Copie `.env.example` para `.env` e preencha `POSTGRES_PASSWORD` (a mesma senha dentro de
   `DATABASE_URL`) e `SESSION_SECRET`.
2. Suba o Postgres: `docker compose up -d`.
3. Instale as dependências: `npm install`.
4. Rode `npm run dev` e abra `http://localhost:3000`. As migrations são aplicadas ao subir o
   servidor.
5. Crie sua conta: `npm run usuario -- voce@exemplo.com --premium` (a senha é pedida no
   terminal).
6. Opcional: `npm run db:seed -- voce@exemplo.com` cria dois esquemas de exemplo na conta.

Convites para novas contas: `npm run convite -- [quantidade]`.

## Testes

```powershell
npm test
```

Faz o build de produção e roda três suítes:

- `tests/formacao.test.ts` compara a geração de formações com uma fixture produzida pelo código
  Python do MVP. As constantes de posicionamento foram calibradas na tela e precisam bater.
- `tests/api-local.test.ts` cobre o modo free: uma tática, as mesmas regras do servidor, nada
  salvo.
- `tests/rotas.test.ts` porta as checagens HTTP do MVP e cobre contas, isolamento entre donos,
  plano free e cadastro. Sobe o `server.js` do build standalone na porta 3100 contra o banco
  `<nome do banco>_teste` (criado se não existir). Recusa rodar contra um banco cujo nome não
  termine em `_teste`.

## API

Erros sempre vêm como `{"erro": "mensagem"}`, inclusive 404 de rota e 405.

| Método | Rota                                        | Resposta                                     |
| ------ | ------------------------------------------- | -------------------------------------------- |
| GET    | `/api/esquemas?tipo=`                       | 200 lista com variações; 400 se tipo inválido |
| GET    | `/api/esquemas/{id}`                        | 200, 404                                     |
| POST   | `/api/esquemas`                             | 201 com as três variações geradas, 400       |
| PUT    | `/api/esquemas/{id}`                        | 200, 400, 404                                |
| DELETE | `/api/esquemas/{id}`                        | 204, 404                                     |
| POST   | `/api/esquemas/{id}/duplicar`               | 201 "Cópia de {nome}", 404                   |
| POST   | `/api/esquemas/{id}/variacoes`              | 201 esquema completo, 400, 404               |
| PUT    | `/api/esquemas/{id}/variacoes/{variacaoId}` | 200 esquema completo, 400, 404               |
| DELETE | `/api/esquemas/{id}/variacoes/{variacaoId}` | 204, 400 se fixa, 404                        |
| POST   | `/api/auth/login`                           | 204 e cookie de sessão; 401; 429 após 5 falhas |
| POST   | `/api/auth/cadastro`                        | 201 e cookie; 400 convite ou dados inválidos; 409 email em uso; 429 |
| POST   | `/api/auth/logout`                          | 204                                          |
| PATCH  | `/api/auth/senha`                           | 204; 401 senha atual errada; 400 senha inválida; 429 |
| POST   | `/api/auth/recuperacao`                     | 204 sempre, com ou sem conta no email; 429   |
| PATCH  | `/api/auth/recuperacao`                     | 204; 400 link inválido, expirado ou senha curta; 429 |
| POST   | `/api/transmissao`                          | 201 `{token, edicao}`, premium; encerra a anterior do dono |
| PUT    | `/api/transmissao`                          | 204 publica a cena; 400; 404 sem transmissão |
| DELETE | `/api/transmissao`                          | 204 encerra                                  |
| GET    | `/api/transmissao/eventos`                  | SSE do dono: presença, cursores e edições; 404 |
| GET    | `/api/transmissao/{token}/eventos`          | SSE do visitante, sem conta: cena, presença, cursores; 404; 429 lotada |
| POST   | `/api/transmissao/{token}/cursor`           | 204; 400; 404 sessão ou chave inválida       |
| POST   | `/api/transmissao/{token}/edicao`           | 204 repassa a cena ao dono; 400; 404 sessão, chave ou link sem edição |
| GET    | `/api/admin/usuarios`                       | 200 contas com plano, papel e nº de planos; owner |
| PATCH  | `/api/admin/usuarios/{id}`                  | 204 `{plano}`; 400; 404                      |
| DELETE | `/api/admin/usuarios/{id}`                  | 204 `{email}` digitado; 400 email errado ou owner; 404 |
| POST   | `/api/admin/usuarios/{id}/redefinicao`      | 204 link enviado; 404; 502 falha no envio    |
| GET    | `/api/admin/convites`                       | 200 convites com uso                         |
| POST   | `/api/admin/convites`                       | 201 `{codigos}` para `{quantidade}` de 1 a 20; 400 |
| DELETE | `/api/admin/convites/{codigo}`              | 204; 404 inexistente ou já usado             |
| GET    | `/api/admin/auditoria`                      | 200 últimas 200 ações, a mais recente primeiro |

As rotas de esquema exigem sessão (401 sem ela) e só enxergam os esquemas da própria conta:
esquema de outra conta responde 404. Rotas que gravam respondem 403 para a conta free. As
regras de negócio, as mensagens de erro e o formato dos payloads são os do MVP.

Diferenças em relação ao MVP:

- Prefixo `/api` nas rotas.
- Contas com cookie de sessão `HttpOnly`, válido por 30 dias. Trocar `SESSION_SECRET` invalida
  todas as sessões.
- Sem CORS: o front é servido pela mesma origem.
- Sem Swagger.
- A validação de forma não converte tipos: `"5"` num campo numérico é recusado com 400.
- Variação ganhou `etapas` (opcional, padrão `[]`): até 7 etapas depois do início, cada uma com
  `bola`, `posicoes` (`{time, numero, x, y}` de jogadores em campo; quem falta fica onde estava),
  `desenhos`, `zonas` e `anotacoes`.

## Banco

O schema fica em `lib/db/schema.ts`. Depois de alterá-lo, `npm run db:generate` gera a
migration SQL em `drizzle/`, que é versionada e aplicada automaticamente quando o servidor sobe
(`instrumentation.ts`).

A migration das contas dá um dono provisório aos esquemas criados antes delas. O
`npm run usuario` transfere esses esquemas para a conta criada e remove o provisório.

## Produção

Deploy pelo Coolify, como recurso Docker Compose a partir deste repositório
(`compose.prod.yaml`). O Traefik do Coolify publica a app e emite o TLS; as migrations rodam
no boot da app. O Coolify lê o repositório por uma deploy key somente leitura.

Cada push na `main` passa pela CI (`.github/workflows/ci.yml`: lint, typecheck e `npm test`
contra um Postgres de serviço). Só com tudo verde a CI dispara o deploy, com uma chamada
assinada ao webhook do Coolify; o segredo fica no secret `COOLIFY_WEBHOOK_SECRET` do
repositório e no app do Coolify.

1. A senha do Postgres e o `SESSION_SECRET` são variáveis mágicas do Coolify
   (`SERVICE_PASSWORD_POSTGRES`, `SERVICE_PASSWORD_64_SESSION`): ele gera os valores no
   primeiro deploy.
2. No serviço `app`, configure o domínio com a porta 3000 e defina na UI `APP_URL` (o mesmo
   domínio, com `https://`), `RESEND_API_KEY` e `EMAIL_REMETENTE`. Sem `APP_URL` o pedido de
   redefinição responde 500, em vez de mandar um link com o domínio errado.
3. Depois do primeiro deploy, crie a conta premium dentro do container da app (a senha é pedida
   no terminal). Convites, planos e contas passam a ser geridos pelo painel `/admin` do owner; os
   comandos abaixo ficam para quando não houver painel:

   ```bash
   docker exec -it <container-da-app> node ferramentas/usuario.mjs voce@exemplo.com --premium
   docker exec -it <container-da-app> node ferramentas/convite.mjs 3
   ```

Backup do banco: `docker exec <container-do-postgres> pg_dump -U exquematatico exquematatico >
backup.sql`.
