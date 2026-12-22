import type { SessionMessage } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { br, dolares, mil } from '../hooks/register'

const FAIXA = {
  plugin: 'parco-painel',
  surface: 'desktop',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 4,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 4 },
    view: {},
  },
} as const

type Entrada = { input: number; read: number; write: number }

// O engine por baixo do mod: registrado inteiro antes da primeira chamada em `$`,
// e guiado pelos valores de `mundo`, que cada teste muda.
function engine(on: any, env: Record<string, string> = {}) {
  const mundo = {
    toasts: [] as string[],
    comandos: [] as string[],
    entrada: { input: 0, read: 0, write: 0 } as Entrada,
    aparada: undefined as unknown,
    tokens: 0,
    compactacao: { skip: 'nada' } as unknown,
  }
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('command.register', (_: unknown, e: any) => {
    mundo.comandos.push(e.name)
    return { value: { command: e.name } }
  })
  on('env.get', (_: unknown, e: any) => ({ value: env[e.name] }))
  on('ui.toast', (_: unknown, e: any) => {
    mundo.toasts.push(e.text)
    return { value: undefined }
  })
  on('turn.step', async function* (_: unknown, e: any) {
    return {
      turnId: e.turnId,
      index: e.index,
      answer: '',
      toolUses: [],
      stopReason: 'end_turn',
      usage: {
        input_tokens: mundo.entrada.input,
        cache_read_input_tokens: mundo.entrada.read,
        cache_creation_input_tokens: mundo.entrada.write,
        output_tokens: 10,
        model: 'claude-test',
      },
    }
  })
  on('classic.PostToolUse', () => (mundo.aparada === undefined ? {} : { updatedToolOutput: mundo.aparada }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 1_000_000, tokens: mundo.tokens }, rateLimits: [] },
  }))
  on('turn.complete', () => ({ text: '' }))
  on('session.measure', (_: unknown, e: any) => ({ changed: e.changed }))
  on('session.compact', () => mundo.compactacao)
  return mundo
}

async function inicio($: any) {
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
}

async function ida($: any, mundo: { entrada: Entrada }, entrada: Entrada) {
  mundo.entrada = entrada
  const s = $.turn.step({ turnId: 't1', index: 0, model: 'claude-test', messageCount: 1 })
  for await (const _ of s) {
    // só consome o stream
  }
  await s.result
}

async function medida($: any, tokens: number | undefined, usd: number) {
  await $.session.measure({
    context: { window: 1_000_000, tokens },
    rateLimits: [],
    cost: { usd },
    changed: ['context', 'cost'],
  })
}

async function fim($: any, mundo: { tokens: number }, tokens: number, agentId?: string) {
  mundo.tokens = tokens
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: `t${tokens}`, reason: 'answer', agentId })
}

async function bash($: any, tool_response: unknown) {
  await $.classic.PostToolUse({ tool_name: 'Bash', tool_input: { command: 'x' }, tool_response, tool_use_id: 'u' })
}

async function linhaDaFaixa($: any) {
  const ui = await $.ui.mount(FAIXA)
  const linha = (await ui.find({ type: 'Text', text: /parco/ }))?.text
  await ui.unmount()
  return linha
}

const MENSAGENS: SessionMessage[] = [{ role: 'user', text: 'oi', toolUses: [] }]
const resumo = [{ role: 'user', text: 'resumo', toolUses: [] }]

const marca = (n: number, path: string) =>
  `[parco: output trimmed from ${n} lines; lines that look like problems were kept. Output as received saved to: ${path} (read it with Grep or a ranged Read if anything seems missing).]`

test('números em pt-BR, também nas bordas das unidades', () => {
  expect(br(1234567)).toBe('1.234.567')
  expect(mil(999)).toBe('999')
  expect(mil(1_499)).toBe('1 mil')
  expect(mil(999_499)).toBe('999 mil')
  expect(mil(999_500)).toBe('1,0 mi')
  expect(mil(1_049_999)).toBe('1,0 mi')
  expect(mil(999_950_000)).toBe('1,0 bi')
  expect(dolares(1.234)).toBe('US$ 1,23')
  expect(dolares(1234.5)).toBe('US$ 1.234,50')
})

test('a faixa só aparece depois da primeira ida', async ($, on) => {
  engine(on)
  await inicio($)

  expect(await linhaDaFaixa($)).toBeUndefined()
})

test('a faixa soma idas, tokens reenviados, custo e conversa, e some com Ocultar', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  await ida($, mundo, { input: 1_000, read: 80_000, write: 4_000 })
  await ida($, mundo, { input: 500, read: 90_000, write: 3_000 })
  await medida($, 93_500, 1.234)

  const ui = await $.ui.mount(FAIXA)
  expect((await ui.find({ type: 'Text', text: /parco/ }))?.text).toBe(
    'parco · 2 idas ao modelo · 179 mil tokens reenviados · ~US$ 1,23 (estimativa) · conversa com 94 mil tokens',
  )
  await ui.press({ key: 'ocultar' })
  expect(await ui.find({ type: 'Text', text: /parco/ })).toBeUndefined()
  await ui.unmount()
  expect(mundo.toasts).toEqual(['Faixa do parco oculta. /parco-painel mostra de novo.'])
})

test('/parco-painel alterna a faixa e responde só para a pessoa', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  expect(mundo.comandos).toEqual(['parco-painel'])
  const chamada = {
    command: 'parco-painel',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  } as const

  const antes = await $.command.run(chamada)
  expect(antes).toEqual({ text: 'Faixa do parco oculta. /parco-painel mostra de novo.', isTextDisplayOnly: true })
  const depois = await $.command.run(chamada)
  expect(depois).toEqual({ text: 'Faixa do parco visível a partir da primeira ida ao modelo.', isTextDisplayOnly: true })
})

test('a compactação conta como ida e apaga o tamanho antigo da conversa', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  await ida($, mundo, { input: 1_000, read: 100_000, write: 0 })
  await medida($, 101_000, 0.5)
  mundo.compactacao = {
    messages: resumo,
    tokensBefore: 101_000,
    tokensAfter: 8_000,
    usage: { input_tokens: 2_000, cache_read_input_tokens: 99_000, cache_creation_input_tokens: 0, output_tokens: 3_000 },
  }

  await $.session.compact({ trigger: 'manual', messages: MENSAGENS })

  expect(await linhaDaFaixa($)).toBe('parco · 2 idas ao modelo · 202 mil tokens reenviados · ~US$ 0,50 (estimativa)')
})

test('uma compactação pulada não conta', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  await ida($, mundo, { input: 1_000, read: 0, write: 0 })
  await medida($, 1_000, 0.01)
  mundo.compactacao = { skip: 'nada a compactar' }

  await $.session.compact({ trigger: 'manual', messages: MENSAGENS })

  expect(await linhaDaFaixa($)).toBe(
    'parco · 1 ida ao modelo · 1 mil tokens reenviados · ~US$ 0,01 (estimativa) · conversa com 1 mil tokens',
  )
})

test('avisa quando o aparador corta uma saída, com linhas e caracteres antes e depois', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  const grande = Array.from({ length: 3000 }, (_, i) => String(i + 1)).join('\n')
  const cortada = `1\n2\n[... 2890 lines omitted ...]\n3000\n${marca(3000, '/tmp/parco/s/x.log')}`
  mundo.aparada = { stdout: cortada, stderr: '' }

  await bash($, { stdout: grande, stderr: '' })

  expect(mundo.toasts).toEqual([
    `parco: saída do Bash reduzida de 3.000 para 5 linhas (14 mil → ${cortada.length} caracteres). Inteira em /tmp/parco/s/x.log`,
  ])
})

test('quando o engine já guardou a saída inteira, o aviso aponta para o arquivo dele', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  const cortada = `1\n2\n[... 6150 lines omitted ...]\n40000\n${marca(6161, '/tmp/parco/s/y.log')}`
  mundo.aparada = { stdout: cortada, stderr: '' }

  await bash($, {
    stdout: '1\n2\n[… output cut here; the full output was saved to a file …]\n40000',
    stderr: '',
    persistedOutputPath: '/root/.claude/projects/p/tool-results/b.txt',
    persistedOutputSize: 228_894,
  })

  expect(mundo.toasts).toEqual([
    `parco: saída do Bash de 224 KB reduzida a 5 linhas (${cortada.length} caracteres). Inteira em /root/.claude/projects/p/tool-results/b.txt`,
  ])
})

test('só vale a marca da última linha', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  const velha = marca(7, '/velho.log')

  // Uma marca antiga no começo, e a nova no fim: o aviso usa a nova.
  mundo.aparada = { stdout: `${velha}\na\nb\n${marca(9, '/novo dir/z (1).log')}`, stderr: '' }
  await bash($, { stdout: `${velha}\n${'x\n'.repeat(9_000)}`, stderr: '' })
  // Só uma marca antiga no meio, sem corte novo (o aparador só tirou as cores): nada.
  mundo.aparada = { stdout: `a\n${velha}\nb`, stderr: '' }
  await bash($, { stdout: `\u001b[31ma\u001b[0m\n${velha}\nb`, stderr: '' })

  expect(mundo.toasts.length).toBe(1)
  expect(mundo.toasts[0]).toMatch(/Inteira em \/novo dir\/z \(1\)\.log$/)
})

test('não avisa quando a saída passa inteira ou só perde as cores', async ($, on) => {
  const mundo = engine(on)
  await inicio($)

  await bash($, { stdout: 'ok', stderr: '' })
  mundo.aparada = { stdout: 'ok', stderr: '' }
  await bash($, { stdout: '\u001b[32mok\u001b[0m', stderr: '' })

  expect(mundo.toasts).toEqual([])
})

const lembrete = (n: string) =>
  `parco: a conversa tem ${n} tokens, e cada ida ao modelo reenvia tudo isso. Se esta fase acabou, use /compact.`

test('lembra de /compact acima de 100 mil tokens, de novo só 50 mil depois, e recomeça abaixo do limiar', async ($, on) => {
  const mundo = engine(on)
  await inicio($)

  await fim($, mundo, 90_000)
  await fim($, mundo, 120_000)
  await fim($, mundo, 140_000)
  await fim($, mundo, 400_000, 'sub1')
  await fim($, mundo, 175_000)
  await fim($, mundo, 30_000)
  await fim($, mundo, 110_000)

  expect(mundo.toasts).toEqual([lembrete('120 mil'), lembrete('175 mil'), lembrete('110 mil')])
})

test('se a conversa encolhe sem sair de cima do limiar, o próximo lembrete conta dali', async ($, on) => {
  const mundo = engine(on)
  await inicio($)

  await fim($, mundo, 270_000)
  await fim($, mundo, 150_000)
  await fim($, mundo, 199_000)
  await fim($, mundo, 200_000)

  expect(mundo.toasts).toEqual([lembrete('270 mil'), lembrete('200 mil')])
})

test('PARCO=off desliga tudo', async ($, on) => {
  const mundo = engine(on, { PARCO: 'off' })
  await inicio($)
  await ida($, mundo, { input: 1, read: 1, write: 1 })
  mundo.compactacao = {
    messages: resumo,
    usage: { input_tokens: 5, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 1 },
  }
  await $.session.compact({ trigger: 'manual', messages: MENSAGENS })
  mundo.aparada = { stdout: `a\n${marca(9, '/x.log')}`, stderr: '' }
  await bash($, { stdout: 'x'.repeat(20_000), stderr: '' })
  await fim($, mundo, 500_000)

  expect(mundo.comandos).toEqual([])
  expect(await linhaDaFaixa($)).toBeUndefined()
  expect(mundo.toasts).toEqual([])
})
