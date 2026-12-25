# parco

Skill para agentes de código: gastar tokens só onde eles compram
correção. Licença MIT. Vale para Claude Code (plugin com hooks) e, só com as regras, para
os agentes que leem `AGENTS.md`: Codex, Cursor, Copilot, Antigravity, OpenCode e outros.
Veja [Outros agentes](#outros-agentes).

## O que tem aqui

| Arquivo | Para que serve |
|---|---|
| `skills/parco/SKILL.md` | As regras (cerca de 2,8 mil caracteres, perto de 700 tokens por sessão). Única fonte da verdade. |
| `AGENTS.md` | As mesmas regras como um bloco entre marcadores, o que `install.js` põe nos projetos. Um teste garante que é igual. |
| `install.js` | Põe o bloco de regras no `AGENTS.md` (ou outro arquivo) de um projeto sem mexer no resto. Veja [Outros agentes](#outros-agentes). |
| `hooks/activate.js` | Coloca as regras no início de cada sessão e em cada subagente. Não repete na sessão quando o Claude Code já carrega o bloco do `AGENTS.md` ou do `CLAUDE.md`. |
| `hooks/trim-output.js` | Encurta saída de Bash acima de 12 mil caracteres: mantém início, fim e linhas com cara de erro, e grava em arquivo o que recebeu. Quando o próprio Claude Code já salvou a saída inteira (acima de cerca de 30 mil caracteres), encurta a partir desse arquivo e, se descarta linhas, aponta para ele. Nesse caso, se o resultado ainda passar do dobro do limite (linhas muito longas), deixa a saída como o Claude Code a mostra. Não age em comandos que falham: esses vão para outro evento, que não deixa trocar a saída, e o Claude Code os mostra com o próprio corte. |
| `skills/parco-audit/SKILL.md` | `/parco-audit`: mede o custo fixo da sua configuração (CLAUDE.md, MCP, skills, hooks) e ordena os consertos. Só carrega quando chamada. |
| `skills/parco-helper/` | Opcional, só a pedido (`/parco-helper`): manda leitura em massa para um modelo fora do Claude (local via Ollama, ou um CLI externo que você já configurou) e devolve um resumo com citações `arquivo:linha`, que o Claude confere. |
| `skills/parco-measure/` | `/parco-measure`: lê as transcrições das sessões e compara o mesmo trabalho com algo desligado e ligado (viagens, tokens reenviados, custo registrado, tempo). É como se decide se uma regra, um gancho ou o próprio parco economiza de fato. |
| `painel/` | Plugin à parte, `parco-painel` (um mod do Claude Code): faixa com o custo da sessão, aviso quando o aparador corta uma saída e lembrete de `/compact`. Veja [Painel](#painel-opcional). |
| `SOURCES.md` | Registro das fontes: licença, commit revisado, o que foi aproveitado, evidência. |
| `sentinel/PROMPT.md` | Roteiro da revisão mensal das fontes. Relatórios ficam em `sentinel/reports/`. |
| `NOTICE` | Créditos e regra para registrar qualquer cópia futura de código de terceiros. |

## Instalar

O parco é distribuído só pelo marketplace `eloipa-plugins` (repositório `eloi-assis/eloipa-plugins`).

Em todas as sessões da conta, nuvem incluída: em claude.ai/customize/plugins, **Add → Add marketplace** → `eloi-assis/eloipa-plugins`, ligue o `parco` em claude.ai/customize/plugins/yours e abra uma sessão nova.

Só num computador, em dois prompts separados:

```
/plugin marketplace add eloi-assis/eloipa-plugins
```
```
/plugin install parco@eloipa-plugins
```

Uma cópia instalada no computador tem precedência sobre a da conta; use uma das duas.

Para um projeto oferecer o plugin a quem o abrir no computador, em `.claude/settings.json` (sessões na nuvem ignoram marketplaces declarados no repositório):

```json
{
  "extraKnownMarketplaces": {
    "eloipa-plugins": { "source": { "source": "github", "repo": "eloi-assis/eloipa-plugins" } }
  },
  "enabledPlugins": { "parco@eloipa-plugins": true }
}
```

Não use junto com Ponytail, Chisle ou caveman: as regras se sobrepõem e você
paga o texto duas vezes.

## Outros agentes

Nos outros agentes o parco é só as regras. Com Node instalado, da pasta do parco:

```
node install.js <pasta do projeto>
```

Isso cria o `AGENTS.md` do projeto ou acrescenta o bloco no fim do que já existe, entre `<!-- parco:start -->` e `<!-- parco:end -->`. O resto do arquivo não muda. Rodar de novo atualiza só o bloco; `--remove` o tira; `--file <nome>` escolhe outro arquivo. O bloco diz que as instruções do próprio projeto prevalecem.

| Agente | Onde as regras entram | Cuidados |
|---|---|---|
| Codex | `AGENTS.md` | Os `AGENTS.md` do projeto somam no máximo 32 KiB; projeto não confiável não carrega nenhum. |
| Cursor | `AGENTS.md` | |
| Copilot (CLI, nuvem, VS Code, revisão de código) | `AGENTS.md` | Lê também `CLAUDE.md` e `GEMINI.md` e soma tudo: ponha o bloco num só. |
| Antigravity | `AGENTS.md` | Os subagentes do modo swarm não recebem as regras. |
| Gemini CLI | `GEMINI.md`: `--file GEMINI.md` | Só lê `AGENTS.md` se ele estiver em `context.fileName`. |
| OpenCode | `AGENTS.md` | Um `AGENTS.md` novo faz o OpenCode deixar de ler o `CLAUDE.md` da mesma pasta. O instalador avisa; nesse caso desfaça com `--remove` e use `--file CLAUDE.md`. |
| Claude Code | o plugin | Com o bloco num `CLAUDE.md`, ou num `AGENTS.md` que o Claude Code carrega (o projeto não tem `CLAUDE.md`, ou o `CLAUDE.md` da pasta só contém `@AGENTS.md`), o hook não injeta as regras de novo na sessão; nos subagentes injeta sempre. O hook lê a opção "Project instructions" dos arquivos de configuração; definida por MDM, registro ou configuração gerenciada pelo servidor, ele não a vê. |

Fora do Claude Code não há aparador de saída, `/parco-audit`, `/parco-measure` nem painel: dependem dos hooks e das transcrições do Claude Code. O `parco-helper` funciona em qualquer agente que tenha Node: copie `skills/parco-helper/` para `.agents/skills/` do projeto (Codex, Antigravity, Copilot).

As regras foram escritas e conferidas com modelos Claude. Em modelos GPT e Gemini não foram medidas, e há indício de que regras sempre ligadas podem encarecer outros modelos (o benchmark do ponytail, uma das fontes, mediu de 26% a 39% a mais de custo em dois modelos GPT com as mesmas regras que deixaram o Claude mais barato). Meça no seu uso antes de manter.

## Painel (opcional)

`painel/` é um segundo plugin, `parco-painel`: um mod do Claude Code, ou seja, um módulo de hooks em TypeScript que desenha na interface. Ele mostra o custo da sessão enquanto ela acontece:

- uma faixa acima do prompt, numa linha só: a conversa numa barra que enche até 100 mil tokens (verde, amarela a partir de 70 mil, vermelha acima) com o tamanho dela, o que cada uma das 20 idas mais recentes reenviou num pequeno gráfico, o total reenviado e o número de idas, o custo estimado da sessão, e os botões à direita. Idas são os pedidos ao modelo dos turnos, dos subagentes e das compactações; o reenviado é a entrada de cada um, cache lido e gravado incluídos. O custo é a mesma estimativa do `/cost`, não a fatura, e inclui pedidos que o engine não mostra a um mod, como os de título e os do classificador do modo automático. Acima de 100 mil tokens, fora de um turno, um botão "Compactar" faz o mesmo que `/compact`. "×" ou `/parco-painel` esconde e mostra a faixa; numa janela estreita o gráfico sai primeiro e os botões descem para a linha de baixo. Carregada no meio de uma sessão, ou numa conversa retomada, a faixa já mostra a conversa e o custo; as idas entram a partir da próxima;
- um painel lateral, aberto por um clique na faixa (no celular e no VS Code, pelo "›" dela) ou por `/parco-painel detalhes`, com:
  - a economia estimada do parco: o que os cortes do aparador pouparam, menos o que as regras do parco pesam em cada ida, em tokens e em dólares. É uma estimativa: um corte poupa, em toda ida do mesmo fio (a conversa ou o subagente que rodou o comando), os tokens que tirou (a uns 4 caracteres por token), até a compactação daquele fio; quando o Claude Code já tinha guardado a saída num arquivo e o aparador devolve mais que a prévia dele, o corte entra como custo. As regras pesam uns 700 tokens por ida, da conversa e dos subagentes, que as recebem ao nascer. O valor em dólares é o saldo vezes o custo das idas contadas dividido pelos tokens que elas reenviaram; esse custo inclui a saída do modelo, e por isso o valor tende a sair alto. O quanto as regras mudam o trabalho do modelo não entra: isso se mede com `/parco-measure`. Sem o plugin parco ligado, o painel diz que a economia não é medida;
  - a conversa na barra até 100 mil tokens;
  - as idas num gráfico maior, coloridas por origem (conversa, subagentes, compactações);
  - de que é feito o reenviado: lido do cache, gravado no cache e sem cache;
  - o que ocupa a conversa, por categoria, na estimativa local que o `/context` também usa;
  - os 10 cortes mais recentes do aparador, com o comando, as linhas, o que cada um poupa (ou custa) por ida e onde ficou a saída inteira;
- sob cada chamada do Bash que o aparador cortou, uma barra com as linhas que o modelo recebeu e quantas a saída tinha (no celular, num cartão sob a chamada), e um aviso curto na hora do corte, que cobre a chamada que o transcript dobra num grupo. A última linha da saída cortada diz onde está a saída inteira;
- um lembrete de `/compact` quando a conversa principal passa de 100 mil tokens, repetido a cada 50 mil a mais, contados a partir do último lembrete ou de onde a conversa encolheu.

Instala-se como o parco, pelo `eloipa-plugins`: ligue o `parco-painel` na conta, ou rode `/plugin install parco-painel@eloipa-plugins`. O aviso, a barra de corte e a economia precisam do parco; o resto funciona sem ele. `PARCO=off` desliga o painel também.

## Helper externo (opcional)

Nada é enviado sem pedido seu. Defina o comando do helper, que deve ler o
prompt na entrada padrão e imprimir a resposta:

```
export PARCO_HELPER_CMD="ollama run <modelo>"
```

Com modelo local nada sai da máquina. Com serviço externo, o agente mostra a
lista de arquivos e pede confirmação antes de cada envio; camadas gratuitas
podem treinar com o que recebem, então não envie código que não possa ser
divulgado. Arquivos com cara de segredo, `.git`, binários e arquivos acima de
1 MB são recusados. Não há medição de quanto isso economiza: meça no seu uso.

## Desligar

- `PARCO=off`: no Claude Code, desliga o hook das regras, o aparador e o painel. Um bloco instalado no `CLAUDE.md` ou no `AGENTS.md` do projeto continua valendo, ali e nos outros agentes: tire com `node install.js <pasta> --remove`.
- `PARCO_TRIM=0`: desliga só o corte de saída.
- `PARCO_TRIM_CHARS=20000`: muda o limite do corte.
- Na conversa: "parco off".

## Testes

```
node --test tests/*.test.js
claude plugin test painel
```

## O que ainda não foi medido

As regras vêm de ideias com evidência nas fontes, mas o conjunto, como está
aqui, não passou por benchmark próprio. O hook foi testado de ponta a ponta no
Claude Code 2.1.337, e o caso da saída que o próprio Claude Code já salvou, no 2.1.354. O helper externo foi testado só com um comando
simulado, não com um modelo real. O Claude Code já limita a saída de Bash a cerca de 30 mil
caracteres; nos comandos ruidosos de linhas curtas o hook reduz isso para perto de 4 mil.

O painel foi testado no Claude Code 2.1.358 com um engine simulado (`painel/tests/`). A versão 0.1.0, só texto, foi vista funcionando em sessões novas, instalada pela conta. A 0.2.0, com as barras e o gráfico, foi vista funcionando numa sessão nova, como cópia de desenvolvimento. A 0.3.0, com a faixa numa linha só, o painel lateral e a economia estimada, por enquanto só passou pelo engine simulado.
