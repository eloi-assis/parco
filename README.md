# parco

Skill proprietária para agentes de código: gastar tokens só onde eles compram
correção. Vale para Claude Code (plugin com hooks) e, só com as regras, para
qualquer agente que leia `AGENTS.md`.

## O que tem aqui

| Arquivo | Para que serve |
|---|---|
| `skills/parco/SKILL.md` | As regras (cerca de 2,7 mil caracteres, perto de 650 tokens por sessão). Única fonte da verdade. |
| `AGENTS.md` | Cópia do corpo das regras para Cursor, Codex, Copilot etc. Um teste garante que é igual. |
| `hooks/activate.js` | Coloca as regras no início de cada sessão e em cada subagente. |
| `hooks/trim-output.js` | Encurta saída de Bash acima de 12 mil caracteres: mantém início, fim e linhas com cara de erro, e grava em arquivo o que recebeu. |
| `skills/parco-audit/SKILL.md` | `/parco-audit`: mede o custo fixo da sua configuração (CLAUDE.md, MCP, skills, hooks) e ordena os consertos. Só carrega quando chamada. |
| `SOURCES.md` | Registro das fontes: licença, commit revisado, o que foi aproveitado, evidência. |
| `sentinel/PROMPT.md` | Roteiro da revisão mensal das fontes. Relatórios ficam em `sentinel/reports/`. |
| `NOTICE` | Créditos e regra para registrar qualquer cópia futura de código de terceiros. |

## Instalar

No Claude Code, em dois prompts separados (o repositório é privado, então a
máquina precisa ter acesso a ele pelo git):

```
/plugin marketplace add eloi-assis/parco
```
```
/plugin install parco@parco
```

Para um projeto oferecer o plugin a quem o abrir, em `.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "parco": { "source": { "source": "github", "repo": "eloi-assis/parco" } }
  },
  "enabledPlugins": { "parco@parco": true }
}
```

Outros agentes: copie `AGENTS.md` para a raiz do projeto.

Não use junto com Ponytail, Chisle ou caveman: as regras se sobrepõem e você
paga o texto duas vezes.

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
Claude Code 2.1.337. O Claude Code já limita a saída de Bash a cerca de 30 mil
caracteres; o hook reduz isso para perto de 4 mil nos comandos ruidosos.
