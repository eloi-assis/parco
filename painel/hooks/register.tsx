import { atom, read, update } from 'claude-code'
import type { ModelUsage, Register } from 'claude-code'

// Os números da conversa são gravados com lasts 'transcript': um resume os traz de volta e
// /clear começa sem eles, como o custo que o engine soma.
const idas = atom({ plugin: 'parco-painel', key: 'idas' } as const, 0)
const reenviados = atom({ plugin: 'parco-painel', key: 'reenviados' } as const, 0)
const custo = atom({ plugin: 'parco-painel', key: 'custo' } as const, null)
const contexto = atom({ plugin: 'parco-painel', key: 'contexto' } as const, null)
const lembradoEm = atom({ plugin: 'parco-painel', key: 'lembradoEm' } as const, 0)
const oculta = atom({ plugin: 'parco-painel', key: 'oculta' } as const, false)
const desligado = atom({ plugin: 'parco-painel', key: 'desligado' } as const, false)

// Acima deste tamanho de conversa, cada ida ao modelo já reenvia muito: lembrar de /compact.
const LIMIAR = 100_000
// Depois de um lembrete, outro só quando a conversa crescer mais isto.
const PASSO = 50_000
// A última linha que o aparador do parco (hooks/trim-output.js, na raiz do repositório) põe numa
// saída que ele cortou. O teste tests/trim.test.js do parco confere esta expressão contra o aparador.
const MARCA = /^\[parco: output trimmed from \d+ lines;.*? saved to: (.+) \(read it with Grep or a ranged Read if anything seems missing\)\.\]$/

// Número em pt-BR, com ponto nos milhares e vírgula decimal, sem depender do ICU do ambiente.
export function br(x: number, casas = 0): string {
  const [inteiro = '', fracao] = x.toFixed(casas).split('.')
  return inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (fracao ? `,${fracao}` : '')
}

export function mil(n: number): string {
  if (n < 1_000) return br(n)
  const k = Math.round(n / 1_000)
  if (k < 1_000) return `${br(k)} mil`
  const m = Math.round(n / 100_000) / 10
  if (m < 1_000) return `${br(m, 1)} mi`
  return `${br(Math.round(n / 100_000_000) / 10, 1)} bi`
}

export function dolares(v: number): string {
  return `US$ ${br(v, 2)}`
}

function bytes(b: number): string {
  return b < 1024 * 1024 ? `${br(Math.max(1, Math.round(b / 1024)))} KB` : `${br(b / (1024 * 1024), 1)} MB`
}

// Os tokens de entrada de um pedido: sem cache, lidos do cache e gravados nele.
function entrada(u: ModelUsage): number {
  return u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens
}

// O texto de uma saída do Bash, no formato que o aparador lê e devolve.
function texto(saida: unknown): string {
  if (typeof saida !== 'object' || saida === null) return ''
  const { stdout, stderr } = saida as { stdout?: unknown; stderr?: unknown }
  const out = typeof stdout === 'string' ? stdout : ''
  return typeof stderr === 'string' && stderr ? `${out}\n${stderr}` : out
}

function linhas(s: string): number {
  return s === '' ? 0 : s.split('\n').length
}

export const register: Register = on => {
  // PARCO=off desliga o parco inteiro, este mod junto. Fica em $.state para valer também
  // logo depois de uma recarga, antes de session.start rodar de novo.
  on('session.start', async ($, e, next) => {
    const off = (await $.env.get('PARCO')) === 'off'
    await update($, desligado, () => off)
    if (!off) {
      await $.command.register({
        name: 'parco-painel',
        description: 'Mostra ou oculta a faixa de custo do parco',
      })
    }

    return next(e)
  })

  on('command.run', { command: 'parco-painel' }, async $ => {
    const agora = await update($, oculta, v => !v)
    const text = agora
      ? 'Faixa do parco oculta. /parco-painel mostra de novo.'
      : (await read($, idas)) === 0
        ? 'Faixa do parco visível a partir da primeira ida ao modelo.'
        : 'Faixa do parco visível.'

    // Só para a pessoa: não entra nos pedidos ao modelo.
    return { text, isTextDisplayOnly: true }
  })

  // Cada pedido ao modelo num turno, da conversa ou de um subagente: uma ida, e o que ela reenviou.
  on('turn.step', async function* ($, e, next) {
    const r = yield* next(e)
    const u = r.usage
    if (u && !(await read($, desligado))) {
      const n = entrada(u)
      await update($, idas, v => v + 1, { lasts: 'transcript' })
      await update($, reenviados, v => v + n, { lasts: 'transcript' })
    }

    return r
  })

  // A compactação faz um pedido próprio, fora dos turnos, que reenvia a conversa inteira.
  on('session.compact', async ($, e, next) => {
    const r = await next(e)
    if (r.skip !== undefined || (await read($, desligado))) return r

    const u = r.usage
    if (u) {
      const n = entrada(u)
      await update($, idas, v => v + 1, { lasts: 'transcript' })
      await update($, reenviados, v => v + n, { lasts: 'transcript' })
    }
    // O tamanho antigo deixou de valer; a próxima medida traz o novo.
    if (e.agentId === undefined && e.trigger !== 'precompute') {
      await update($, contexto, () => null, { lasts: 'transcript' })
    }

    return r
  })

  on('session.measure', async ($, e, next) => {
    if (!(await read($, desligado))) {
      const usd = e.cost?.usd
      if (usd !== undefined) await update($, custo, () => usd, { lasts: 'transcript' })
      await update($, contexto, () => e.context.tokens ?? null, { lasts: 'transcript' })
    }

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const n = await read($, idas)
    if ((await read($, desligado)) || e.props.hasSurvey || n === 0 || (await read($, oculta))) {
      return next(e)
    }

    const usd = await read($, custo)
    const tokens = await read($, contexto)
    const partes = [
      `${br(n)} ${n === 1 ? 'ida' : 'idas'} ao modelo`,
      `${mil(await read($, reenviados))} tokens reenviados`,
    ]
    if (usd !== null) partes.push(`~${dolares(usd)} (estimativa)`)
    if (tokens !== null) partes.push(`conversa com ${mil(tokens)} tokens`)

    const { Box, Button, Text } = $.ui.resolve(e)

    return (
      <Box gap="sm">
        <Text dimColor>parco · {partes.join(' · ')}</Text>
        <Button
          key="ocultar"
          label="Ocultar"
          onPress={async () => {
            await update($, oculta, () => true)
            $.ui.toast('Faixa do parco oculta. /parco-painel mostra de novo.')
          }}
        />
      </Box>
    )
  })

  // O aparador do parco é um gancho PostToolUse; aqui se lê o que ele devolveu.
  on('classic.PostToolUse', { tool_name: 'Bash' }, async ($, e, next) => {
    const r = await next(e)
    if (await read($, desligado)) return r

    const depois = texto(r.updatedToolOutput)
    const m = MARCA.exec(depois.slice(depois.lastIndexOf('\n') + 1))
    if (m) {
      const recebida = (e.tool_response ?? {}) as { persistedOutputPath?: unknown; persistedOutputSize?: unknown }
      if (typeof recebida.persistedOutputPath === 'string') {
        // Saída grande demais: o engine já a cortou antes do parco e guardou a inteira.
        const tamanho = typeof recebida.persistedOutputSize === 'number' ? ` de ${bytes(recebida.persistedOutputSize)}` : ''
        $.ui.toast(
          `parco: saída do Bash${tamanho} reduzida a ${br(linhas(depois))} linhas (${mil(depois.length)} caracteres). Inteira em ${recebida.persistedOutputPath}`,
        )
      } else {
        const antes = texto(e.tool_response)
        $.ui.toast(
          `parco: saída do Bash reduzida de ${br(linhas(antes))} para ${br(linhas(depois))} linhas (${mil(antes.length)} → ${mil(depois.length)} caracteres). Inteira em ${m[1]}`,
        )
      }
    }

    return r
  }).catch(($, e, next) => next(e))

  // No fim de cada turno da conversa principal: ela passou do tamanho em que cada ida pesa?
  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if (e.agentId !== undefined || (await read($, desligado))) return r

    const tokens = (await $.session.usage()).context.tokens
    if (tokens === undefined) return r

    const ultimo = await read($, lembradoEm)
    if (tokens < LIMIAR) {
      if (ultimo !== 0) await update($, lembradoEm, () => 0, { lasts: 'transcript' })
    } else if (tokens >= ultimo + PASSO) {
      await update($, lembradoEm, () => tokens, { lasts: 'transcript' })
      $.ui.toast(
        `parco: a conversa tem ${mil(tokens)} tokens, e cada ida ao modelo reenvia tudo isso. Se esta fase acabou, use /compact.`,
        { timeoutMs: 10_000 },
      )
    } else if (tokens < ultimo) {
      // Encolheu sem sair de cima do limiar: o próximo lembrete conta a partir daqui.
      await update($, lembradoEm, () => tokens, { lasts: 'transcript' })
    }

    return r
  })
}
