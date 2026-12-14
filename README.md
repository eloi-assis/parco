# parco

Skill para agentes de código: gastar tokens só onde eles compram
correção. Licença MIT. Vale para Claude Code (plugin com hooks) e, só com as regras, para
qualquer agente que leia `AGENTS.md`.

## O que tem aqui

| Arquivo | Para que serve |
|---|---|
| `skills/parco/SKILL.md` | As regras (cerca de 2,7 mil caracteres, perto de 650 tokens por sessão). Única fonte da verdade. |
| `AGENTS.md` | Cópia do corpo das regras para Cursor, Codex, Copilot etc. Um teste garante que é igual. |
| `hooks/activate.js` | Coloca as regras no início de cada sessão e em cada subagente. |
| `hooks/trim-output.js` | Encurta saída de Bash acima de 12 mil caracteres: mantém início, fim e linhas com cara de erro, e grava em arquivo o que recebeu. |
| `skills/parco-audit/SKILL.md` | `/parco-audit`: mede o custo fixo da sua configuração (CLAUDE.md, MCP, skills, hooks) e ordena os consertos. Só carrega quando chamada. |
| `skills/parco-helper/` | Opcional, só a pedido (`/parco-helper`): manda leitura em massa para um modelo fora do Claude (local via Ollama, ou um CLI externo que você já configurou) e devolve um resumo com citações `arquivo:linha`, que o Claude confere. |
| `skills/parco-measure/` | `/parco-measure`: lê as transcrições das sessões e compara o mesmo trabalho com algo desligado e ligado (viagens, tokens reenviados, custo registrado, tempo). É como se decide se uma regra, um gancho ou o próprio parco economiza de fato. |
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

Outros agentes: copie `AGENTS.md` para a raiz do projeto.

Não use junto com Ponytail, Chisle ou caveman: as regras se sobrepõem e você
paga o texto duas vezes.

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

- `PARCO=off`: desliga regras e hook.
- `PARCO_TRIM=0`: desliga só o corte de saída.
- `PARCO_TRIM_CHARS=20000`: muda o limite do corte.
- Na conversa: "parco off".

## Testes

```
node --test tests/*.test.js
```

## O que ainda não foi medido

As regras vêm de ideias com evidência nas fontes, mas o conjunto, como está
aqui, não passou por benchmark próprio. O hook foi testado de ponta a ponta no
Claude Code 2.1.337. O helper externo foi testado só com um comando
simulado, não com um modelo real. O Claude Code já limita a saída de Bash a cerca de 30 mil
caracteres; o hook reduz isso para perto de 4 mil nos comandos ruidosos.
