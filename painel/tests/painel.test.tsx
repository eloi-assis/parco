import type { SessionMessage } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { br, colunas, corte, dolares, faisca, mil, tom } from '../hooks/register'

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
    compactacoes: 0,
    // Uma ida de outro fio (um subagente) que acontece enquanto a compactação roda.
    idaNaCompactacao: undefined as (() => Promise<void>) | undefined,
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
  on('session.compact', async () => {
    mundo.compactacoes += 1
    await mundo.idaNaCompactacao?.()
    return mundo.compactacao
  })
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

// O que a faixa mostra: seus textos em ordem, quanto da barra da conversa está cheio, e os botões.
async function faixa($: any, props: Record<string, unknown> = {}) {
  const ui = await $.ui.mount({ ...FAIXA, props: { ...FAIXA.props, ...props } })
  const visto = (await ui.find({ key: 'faixa' }))
    ? {
        textos: (await ui.findAll({ type: 'Text' })).map((t: { text: string }) => t.text),
        barra: (await ui.find({ key: 'barra-cheio' }))?.props.width,
        botoes: (await ui.findAll({ type: 'Button' })).map((b: { key?: string }) => b.key),
      }
    : undefined
  await ui.unmount()
  return visto
}

function linhaDoBash(output: unknown, surface = 'desktop', extra: Record<string, unknown> = {}) {
  return {
    plugin: 'parco-painel',
    surface,
    component: 'ToolUse',
    requestId: 'u',
    props: {
      tool_use_id: 'u',
      tool: 'Bash',
      input: { command: 'x' },
      isRunning: false,
      isErrored: false,
      isInterrupted: false,
      output,
      ...extra,
    },
  } as const
}

// A barra sob a chamada: quantas linhas o modelo recebeu, e quanto da barra isso enche.
async function cartao($: any, output: unknown, surface = 'desktop', extra: Record<string, unknown> = {}) {
  const ui = await $.ui.mount(linhaDoBash(output, surface, extra))
  const linhas = (await ui.find({ type: 'Text', text: / linhas$/ }))?.text
  const cheio = (await ui.find({ key: 'recebido-cheio' }))?.props.width
  const raiz = linhas === undefined ? undefined : ((await ui.drawn()) as { props?: Record<string, unknown> })
  await ui.unmount()
  return raiz && { linhas, cheio, moldura: raiz.props?.borderStyle }
}

const MENSAGENS: SessionMessage[] = [{ role: 'user', text: 'oi', toolUses: [] }]
const resumo = [{ role: 'user', text: 'resumo', toolUses: [] }]

const marca = (n: number, path: string) =>
  `[parco: output trimmed from ${n} lines; lines that look like problems were kept. Output as received saved to: ${path} (read it with Grep or a ranged Read if anything seems missing).]`

const cortada = `1\n2\n[... 2890 lines omitted ...]\n3000\n${marca(3000, '/tmp/parco/s/x.log')}`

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

test('o gráfico põe a maior ida no topo, e a cor da barra muda perto do limiar e acima dele', () => {
  expect(faisca([0, 10, 50, 100])).toBe('▁▁▄█')
  expect(faisca([7, 7])).toBe('██')
  expect(faisca([0])).toBe('▁')
  expect([tom(0.2), tom(0.7), tom(0.99), tom(1), tom(3)]).toEqual(['success', 'warning', 'warning', 'error', 'error'])
})

test('só a marca da última linha conta como corte', () => {
  expect(corte(cortada)).toEqual({ antes: 3000, depois: 5 })
  expect(corte(`a\n${marca(9, '/x.log')}\nb`)).toBeNull()
  expect(corte('ok')).toBeNull()
  expect(corte('')).toBeNull()
})

test('a faixa só aparece depois da primeira ida', async ($, on) => {
  engine(on)
  await inicio($)

  expect(await faixa($)).toBeUndefined()
})

test('a faixa mostra a conversa numa barra, o reenvio num gráfico e o custo, e some com Ocultar', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  await ida($, mundo, { input: 1_000, read: 40_000, write: 4_000 })
  await ida($, mundo, { input: 500, read: 90_000, write: 3_000 })
  await medida($, 93_500, 1.234)

  expect(await faixa($)).toEqual({
    textos: ['parco', 'conversa', '94 mil', 'reenvio', faisca([45_000, 93_500]), '139 mil', 'em 2 idas', '~US$ 1,23'],
    barra: '94%',
    botoes: ['ocultar'],
  })

  const ui = await $.ui.mount(FAIXA)
  await ui.press({ key: 'ocultar' })
  expect(await ui.find({ key: 'faixa' })).toBeUndefined()
  await ui.unmount()
  expect(mundo.toasts).toEqual(['Faixa do parco oculta. /parco-painel mostra de novo.'])
})

test('o gráfico guarda só as 20 idas mais recentes, e sai da faixa estreita', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  for (let i = 1; i <= 25; i++) await ida($, mundo, { input: i * 1_000, read: 0, write: 0 })

  const grafico = faisca(Array.from({ length: 20 }, (_, i) => (i + 6) * 1_000))
  expect((await faixa($))?.textos).toEqual(['parco', 'reenvio', grafico, '325 mil', 'em 25 idas'])
  // "parco reenvio 325 mil em 25 idas" e "[ Ocultar ]" pedem 45 colunas; o gráfico, mais 21.
  expect(colunas([['parco'], ['reenvio', '325 mil', 'em 25 idas']], 0, ['Ocultar'])).toBe(45)
  expect((await faixa($, { bodyColumns: 66 }))?.textos).toContain(grafico)
  expect((await faixa($, { bodyColumns: 65 }))?.textos).toEqual(['parco', 'reenvio', '325 mil', 'em 25 idas'])
})

test('acima do limiar a barra enche e fica vermelha, e Compactar compacta fora dos turnos', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  await ida($, mundo, { input: 1_000, read: 130_000, write: 0 })
  await medida($, 131_000, 0.5)

  // Com um turno rodando, a barra cheia e sem o botão: a compactação espera o turno acabar.
  expect(await faixa($, { isWorking: true })).toEqual({
    textos: ['parco', 'conversa', '131 mil', 'reenvio', '█', '131 mil', 'em 1 ida', '~US$ 0,50'],
    barra: '100%',
    botoes: ['ocultar'],
  })

  mundo.compactacao = {
    messages: resumo,
    usage: { input_tokens: 2_000, cache_read_input_tokens: 129_000, cache_creation_input_tokens: 0, output_tokens: 3_000 },
  }
  const ui = await $.ui.mount(FAIXA)
  expect((await ui.find({ type: 'Text', text: '131 mil' }))?.props.color).toBe('error')
  expect((await ui.find({ key: 'barra-cheio' }))?.props.backgroundColor).toBe('error')
  await ui.press({ key: 'compactar' })
  await ui.unmount()

  expect(mundo.compactacoes).toBe(1)
  // A compactação contou como ida, e o tamanho antigo da conversa saiu da faixa até a próxima medida.
  expect(await faixa($)).toEqual({
    textos: ['parco', 'reenvio', '██', '262 mil', 'em 2 idas', '~US$ 0,50'],
    barra: undefined,
    botoes: ['ocultar'],
  })
})

test('Compactar conta a compactação mesmo quando outra ida acontece enquanto ela roda', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  await ida($, mundo, { input: 1_000, read: 130_000, write: 0 })
  await medida($, 131_000, 0.5)
  mundo.compactacao = {
    messages: resumo,
    usage: { input_tokens: 2_000, cache_read_input_tokens: 129_000, cache_creation_input_tokens: 0, output_tokens: 3_000 },
  }
  mundo.idaNaCompactacao = () => ida($, mundo, { input: 1_000, read: 0, write: 0 })

  const ui = await $.ui.mount(FAIXA)
  await ui.press({ key: 'compactar' })
  await ui.unmount()

  expect(await faixa($)).toEqual({
    textos: ['parco', 'reenvio', faisca([131_000, 1_000, 131_000]), '263 mil', 'em 3 idas', '~US$ 0,50'],
    barra: undefined,
    botoes: ['ocultar'],
  })
})

test('uma compactação vetada pelo botão não conta e mantém a conversa', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  await ida($, mundo, { input: 1_000, read: 130_000, write: 0 })
  await medida($, 131_000, 0.5)
  mundo.compactacao = { skip: 'vetada' }

  const ui = await $.ui.mount(FAIXA)
  await ui.press({ key: 'compactar' })
  await ui.unmount()

  expect(mundo.compactacoes).toBe(1)
  expect((await faixa($))?.textos).toEqual(['parco', 'conversa', '131 mil', 'reenvio', '█', '131 mil', 'em 1 ida', '~US$ 0,50'])
})

test('com a barra da conversa e o Compactar, o gráfico entra só se a linha inteira couber', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  await ida($, mundo, { input: 1_000, read: 130_000, write: 0 })
  await medida($, 131_000, 0.5)

  // Sem o gráfico a linha pede 97 colunas; ele soma um degrau e o espaço antes.
  expect((await faixa($, { bodyColumns: 99 }))?.textos).toContain('█')
  expect((await faixa($, { bodyColumns: 98 }))?.textos).not.toContain('█')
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

  expect((await faixa($))?.textos).toEqual(['parco', 'reenvio', '██', '202 mil', 'em 2 idas', '~US$ 0,50'])
})

test('uma compactação pulada não conta', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  await ida($, mundo, { input: 1_000, read: 0, write: 0 })
  await medida($, 1_000, 0.01)
  mundo.compactacao = { skip: 'nada a compactar' }

  await $.session.compact({ trigger: 'manual', messages: MENSAGENS })

  expect(await faixa($)).toEqual({
    textos: ['parco', 'conversa', '1 mil', 'reenvio', '█', '1 mil', 'em 1 ida', '~US$ 0,01'],
    barra: '1%',
    botoes: ['ocultar'],
  })
})

test('sob o Bash cortado, uma barra com as linhas que o modelo recebeu; no celular, um cartão', async ($, on) => {
  engine(on)
  await inicio($)
  const guardada = { stdout: cortada, stderr: '', interrupted: false, isImage: false }

  expect(await cartao($, guardada)).toEqual({ linhas: '5 de 3.000 linhas', cheio: '1%', moldura: undefined })
  // O terminal conta células: das 16 da barra, ao menos uma fica cheia.
  expect(await cartao($, guardada, 'terminal')).toEqual({ linhas: '5 de 3.000 linhas', cheio: 1, moldura: undefined })
  expect((await cartao($, guardada, 'mobile'))?.moldura).toBe('round')
  // Um corte pequeno enche mais a barra.
  const pouco = { stdout: `${'x\n'.repeat(59)}${marca(80, '/y.log')}`, stderr: '' }
  expect(await cartao($, pouco)).toEqual({ linhas: '60 de 80 linhas', cheio: '75%', moldura: undefined })
})

test('sem barra quando a saída passou inteira, ainda roda, deu erro ou só cita a marca no meio', async ($, on) => {
  engine(on)
  await inicio($)

  expect(await cartao($, { stdout: 'ok', stderr: '' })).toBeUndefined()
  expect(await cartao($, undefined, 'desktop', { isRunning: true })).toBeUndefined()
  expect(await cartao($, { stdout: cortada, stderr: '' }, 'desktop', { isErrored: true })).toBeUndefined()
  expect(await cartao($, { stdout: `a\n${marca(9, '/x.log')}\nb`, stderr: '' })).toBeUndefined()
  expect(await cartao($, { stdout: cortada, stderr: '' }, 'desktop', { tool: 'Read' })).toBeUndefined()
})

test('um aviso curto quando o aparador corta uma saída, também a que o engine já guardou', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  const grande = Array.from({ length: 3000 }, (_, i) => String(i + 1)).join('\n')
  mundo.aparada = { stdout: cortada, stderr: '' }
  await bash($, { stdout: grande, stderr: '' })

  mundo.aparada = { stdout: `1\n2\n[... 6150 lines omitted ...]\n40000\n${marca(40_000, '/tmp/parco/s/y.log')}`, stderr: '' }
  await bash($, {
    stdout: '1\n2\n[… output cut here; the full output was saved to a file …]\n40000',
    stderr: '',
    persistedOutputPath: '/root/.claude/projects/p/tool-results/b.txt',
    persistedOutputSize: 228_894,
  })

  expect(mundo.toasts).toEqual(['parco ✂ saída do Bash: 3.000 → 5 linhas', 'parco ✂ saída do Bash: 40.000 → 5 linhas'])
})

test('só vale a marca da última linha', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  const velha = marca(7, '/velho.log')

  // Uma marca antiga no começo, e a nova no fim: o aviso usa a nova.
  mundo.aparada = { stdout: `${velha}\na\nb\n${marca(9_001, '/novo dir/z (1).log')}`, stderr: '' }
  await bash($, { stdout: `${velha}\n${'x\n'.repeat(9_000)}`, stderr: '' })
  // Só uma marca antiga no meio, sem corte novo (o aparador só tirou as cores): nada.
  mundo.aparada = { stdout: `a\n${velha}\nb`, stderr: '' }
  await bash($, { stdout: `\u001b[31ma\u001b[0m\n${velha}\nb`, stderr: '' })

  expect(mundo.toasts).toEqual(['parco ✂ saída do Bash: 9.001 → 4 linhas'])
})

test('não avisa quando a saída passa inteira ou só perde as cores', async ($, on) => {
  const mundo = engine(on)
  await inicio($)

  await bash($, { stdout: 'ok', stderr: '' })
  mundo.aparada = { stdout: 'ok', stderr: '' }
  await bash($, { stdout: '\u001b[32mok\u001b[0m', stderr: '' })

  expect(mundo.toasts).toEqual([])
})

const lembrete = (n: string) => `parco: conversa em ${n} tokens, reenviados a cada ida. Fase encerrada? /compact`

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
  expect(await faixa($)).toBeUndefined()
  expect(await cartao($, { stdout: cortada, stderr: '' })).toBeUndefined()
  expect(mundo.toasts).toEqual([])
})
