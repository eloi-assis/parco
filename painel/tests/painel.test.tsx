import type { SessionMessage } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { br, colunas, corte, cotas, dolares, economia, faisca, mil, sinal, somaNoFio, tom } from '../hooks/register'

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
    usd: undefined as number | undefined,
    compactacao: { skip: 'nada' } as unknown,
    compactacoes: 0,
    paineis: [] as string[],
    painelAbre: true,
    partes: [] as { name: string; tokens: number; color: string; isDeferred: boolean; kind: string }[],
    // Uma ida de outro fio (um subagente) que acontece enquanto a compactação roda.
    idaNaCompactacao: undefined as (() => Promise<void>) | undefined,
    // O que acontece enquanto a resposta de uma ida ainda vem (uma ferramenta que já roda).
    durantePasso: undefined as (() => Promise<void>) | undefined,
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
    await mundo.durantePasso?.()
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
  on('session.usage', (_: unknown, e: any) => ({
    value: {
      startedAt: 0,
      context: {
        window: 1_000_000,
        tokens: mundo.tokens,
        ...(e.breakdown ? { breakdown: { categories: mundo.partes } } : {}),
      },
      rateLimits: [],
      ...(mundo.usd === undefined ? {} : { cost: { usd: mundo.usd } }),
    },
  }))
  on('ui.open', (_: unknown, e: any) => {
    mundo.paineis.push(e.id)
    return { value: mundo.painelAbre ? { isPlaced: true } : { isPlaced: false, reason: 'tela estreita' } }
  })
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

async function ida($: any, mundo: { entrada: Entrada }, entrada: Entrada, agentId?: string) {
  mundo.entrada = entrada
  const s = $.turn.step({ turnId: 't1', index: 0, model: 'claude-test', messageCount: 1, agentId })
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

async function bash($: any, tool_response: unknown, command = 'x', agent_id?: string) {
  await $.classic.PostToolUse({ tool_name: 'Bash', tool_input: { command }, tool_response, tool_use_id: 'u', agent_id })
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

const PAINEL = {
  plugin: 'parco-painel',
  surface: 'desktop',
  component: 'Pane',
  requestId: 'parco',
  props: { title: 'parco', isFocused: false, bodyColumns: 60, placement: 'dock' },
} as const

// Os textos do painel, em ordem.
async function painel($: any) {
  const ui = await $.ui.mount(PAINEL)
  const textos = (await ui.findAll({ type: 'Text' })).map((t: { text: string }) => t.text)
  await ui.unmount()
  return textos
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

test('as partes de uma barra somam o todo, e a economia desconta as regras', () => {
  expect(cotas([1, 1, 1], 100)).toEqual([34, 33, 33])
  expect(cotas([3, 1], 8)).toEqual([6, 2])
  expect(cotas([0, 0], 10)).toEqual([0, 0])
  expect(economia(1_000, 2, 1, 10_000)).toEqual({ cortado: 1_000, regras: 1_400, saldo: -400, usd: -0.04 })
  expect(economia(5_000, 0, null, 0).usd).toBeNull()
  // Uma compactação tira o fio; só os 200 de corte mais recente ficam, a conversa sempre.
  expect(somaNoFio({ '': 5, a: 3 }, 'a', null)).toEqual({ '': 5 })
  expect(somaNoFio({ '': 5 }, '', 2)).toEqual({ '': 7 })
  let muitos: Record<string, number> = { '': 1 }
  for (let i = 0; i < 250; i++) muitos = somaNoFio(muitos, `s${i}`, 1)
  expect(Object.keys(muitos).length).toBe(200)
  expect([muitos[''], muitos.s249, muitos.s51, muitos.s50]).toEqual([1, 1, 1, undefined])
  // Um corte na conversa, ou num fio que já está na conta, não tira ninguém.
  expect(Object.keys(somaNoFio(muitos, '', 1)).length).toBe(200)
  const mexido = somaNoFio(muitos, 's51', 1)
  expect([Object.keys(mexido).length, mexido.s51, mexido.s52]).toEqual([200, 2, 1])
  expect([sinal(1_500), sinal(-400), sinal(-0.04, dolares)]).toEqual(['+2 mil', '−400', '−US$ 0,04'])
})

test('o gráfico põe a maior ida no topo, e a cor da barra muda perto do limiar e acima dele', () => {
  expect(faisca([0, 10, 50, 100])).toBe('▁▁▄█')
  expect(faisca([7, 7])).toBe('██')
  expect(faisca([0])).toBe('▁')
  expect([tom(0.2), tom(0.7), tom(0.99), tom(1), tom(3)]).toEqual(['success', 'warning', 'warning', 'error', 'error'])
})

test('só a marca da última linha conta como corte', () => {
  expect(corte(cortada)).toEqual({ antes: 3000, depois: 5, arquivo: '/tmp/parco/s/x.log' })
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
    textos: ['parco', '94 mil', faisca([45_000, 93_500]), '139 mil', 'em 2 idas', '~US$ 1,23'],
    barra: '94%',
    botoes: ['detalhes', 'ocultar'],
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
  expect((await faixa($))?.textos).toEqual(['parco', grafico, '325 mil', 'em 25 idas'])
  // "parco 325 mil em 25 idas", a coluna da faixa clicável e o "×" pedem 27 colunas; o gráfico, mais 21.
  expect(colunas(['parco', '325 mil', 'em 25 idas'], ['×'])).toBe(27)
  expect((await faixa($, { bodyColumns: 48 }))?.textos).toContain(grafico)
  expect((await faixa($, { bodyColumns: 47 }))?.textos).toEqual(['parco', '325 mil', 'em 25 idas'])
})

test('acima do limiar a barra enche e fica vermelha, e Compactar compacta fora dos turnos', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  await ida($, mundo, { input: 1_000, read: 130_000, write: 0 })
  await medida($, 131_000, 0.5)

  // Com um turno rodando, a barra cheia e sem o botão: a compactação espera o turno acabar.
  expect(await faixa($, { isWorking: true })).toEqual({
    textos: ['parco', '131 mil', '█', '131 mil', 'em 1 ida', '~US$ 0,50'],
    barra: '100%',
    botoes: ['detalhes', 'ocultar'],
  })
  expect((await faixa($))?.botoes).toEqual(['detalhes', 'compactar', 'ocultar'])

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
    textos: ['parco', '██', '262 mil', 'em 2 idas', '~US$ 0,50'],
    barra: undefined,
    botoes: ['detalhes', 'ocultar'],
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
  mundo.idaNaCompactacao = () => ida($, mundo, { input: 1_000, read: 0, write: 0 }, 'sub1')

  const ui = await $.ui.mount(FAIXA)
  await ui.press({ key: 'compactar' })
  await ui.unmount()

  expect(await faixa($)).toEqual({
    textos: ['parco', faisca([131_000, 1_000, 131_000]), '263 mil', 'em 3 idas', '~US$ 0,50'],
    barra: undefined,
    botoes: ['detalhes', 'ocultar'],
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
  expect((await faixa($))?.textos).toEqual(['parco', '131 mil', '█', '131 mil', 'em 1 ida', '~US$ 0,50'])
})

test('com a barra da conversa e o Compactar, o gráfico entra só se a linha inteira couber', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  await ida($, mundo, { input: 1_000, read: 130_000, write: 0 })
  await medida($, 131_000, 0.5)

  // Sem o gráfico a linha pede 68 colunas; ele soma um degrau e o espaço antes.
  expect(colunas(['parco', '█'.repeat(10), '131 mil', '131 mil', 'em 1 ida', '~US$ 0,50'], ['[ Compactar ]', '×'])).toBe(68)
  expect((await faixa($, { bodyColumns: 70 }))?.textos).toContain('█')
  expect((await faixa($, { bodyColumns: 69 }))?.textos).not.toContain('█')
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

  expect((await faixa($))?.textos).toEqual(['parco', '██', '202 mil', 'em 2 idas', '~US$ 0,50'])
})

test('uma compactação pulada não conta', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  await ida($, mundo, { input: 1_000, read: 0, write: 0 })
  await medida($, 1_000, 0.01)
  mundo.compactacao = { skip: 'nada a compactar' }

  await $.session.compact({ trigger: 'manual', messages: MENSAGENS })

  expect(await faixa($)).toEqual({
    textos: ['parco', '1 mil', '█', '1 mil', 'em 1 ida', '~US$ 0,01'],
    barra: '1%',
    botoes: ['detalhes', 'ocultar'],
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

test('um clique na faixa abre o painel; no celular, um botão pequeno abre', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  await ida($, mundo, { input: 1_000, read: 0, write: 0 })

  const ui = await $.ui.mount(FAIXA)
  // No desktop a faixa inteira é o botão, e o rótulo diz o que ela mostra.
  expect((await ui.find({ key: 'detalhes' }))?.props.label).toBe('parco: 1 mil tokens reenviados em 1 ida. Abre os detalhes.')
  await ui.press({ key: 'detalhes' })
  await ui.unmount()

  const celular = await $.ui.mount({ ...FAIXA, surface: 'mobile' })
  expect((await celular.find({ key: 'detalhes' }))?.props.label).toBe('Detalhes do parco')
  await celular.press({ key: 'detalhes' })
  await celular.unmount()

  // Onde o painel não abre, um aviso diz por quê.
  mundo.painelAbre = false
  const estreita = await $.ui.mount(FAIXA)
  await estreita.press({ key: 'detalhes' })
  await estreita.unmount()

  expect(mundo.paineis).toEqual(['parco', 'parco', 'parco'])
  expect(mundo.toasts).toEqual(['parco: o painel não abriu aqui (tela estreita). Tente /parco-painel detalhes.'])
})

test('no terminal a faixa também é o botão; no VS Code, o botão pequeno', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  await ida($, mundo, { input: 1_000, read: 0, write: 0 })

  for (const [surface, rotulo] of [
    ['terminal', 'parco: 1 mil tokens reenviados em 1 ida. Abre os detalhes.'],
    ['desktop', 'parco: 1 mil tokens reenviados em 1 ida. Abre os detalhes.'],
    ['vscode', 'Detalhes do parco'],
  ] as const) {
    const ui = await $.ui.mount({ ...FAIXA, surface })
    expect((await ui.find({ key: 'detalhes' }))?.props.label).toBe(rotulo)
    await ui.press({ key: 'detalhes' })
    await ui.unmount()
  }
  expect(mundo.paineis).toEqual(['parco', 'parco', 'parco'])
})

test('/parco-painel detalhes abre o painel', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  const chamada = {
    command: 'parco-painel',
    args: ' detalhes ',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  } as const

  expect(await $.command.run(chamada)).toEqual({ text: 'Painel do parco aberto.', isTextDisplayOnly: true })
  mundo.painelAbre = false
  expect(await $.command.run(chamada)).toEqual({
    text: 'O painel do parco não abriu aqui: tela estreita',
    isTextDisplayOnly: true,
  })
  // Não mexeu na faixa.
  await ida($, mundo, { input: 1_000, read: 0, write: 0 })
  expect(await faixa($)).toBeDefined()
})

test('a economia soma o corte a cada ida do fio que o recebeu, até a compactação dele', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  const grande = Array.from({ length: 3000 }, (_, i) => String(i + 1)).join('\n')
  const poupa = Math.round((grande.length - cortada.length) / 4)

  await ida($, mundo, { input: 1_000, read: 0, write: 0 })
  mundo.aparada = { stdout: cortada, stderr: '' }
  await bash($, { stdout: grande, stderr: '' }, 'seq 1 3000')
  await ida($, mundo, { input: 1_000, read: 0, write: 0 })
  // Um subagente não carrega a saída que a conversa recebeu.
  await ida($, mundo, { input: 1_000, read: 0, write: 0 }, 'sub1')
  await ida($, mundo, { input: 1_000, read: 0, write: 0 })
  await medida($, 5_000, 0.4)

  // As quatro idas pagam as regras (o subagente as recebe ao nascer); duas da conversa levaram o corte.
  const eco = economia(2 * poupa, 4, 0.4, 4_000)
  expect(eco.saldo).toBe(2 * poupa - 2_800)
  const titulo = `${sinal(eco.saldo)} tokens · ~${sinal(eco.usd ?? 0, dolares)}`
  expect((await painel($)).slice(0, 7)).toEqual([
    'Economia estimada',
    titulo,
    'cortes do aparador',
    sinal(2 * poupa),
    'regras do parco',
    '−3 mil',
    '~700 por ida',
  ])

  // O pedido da compactação ainda reenvia a conversa com a saída cortada, e poupa uma vez mais.
  // Depois dela a saída já não está na conversa: o saldo para de crescer com ela.
  mundo.compactacao = {
    messages: resumo,
    usage: { input_tokens: 1_000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 10 },
  }
  await $.session.compact({ trigger: 'manual', messages: MENSAGENS })
  await ida($, mundo, { input: 1_000, read: 0, write: 0 })
  expect((await painel($))[3]).toBe(sinal(3 * poupa))
})

test('um corte que chega enquanto a resposta ainda vem não conta para aquela ida', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  mundo.aparada = { stdout: cortada, stderr: '' }
  const grande = 'z\n'.repeat(4_000)
  mundo.durantePasso = async () => {
    mundo.durantePasso = undefined
    await bash($, { stdout: grande, stderr: '' })
  }
  await ida($, mundo, { input: 1_000, read: 0, write: 0 })
  expect((await painel($))[3]).toBe('+0')
  await ida($, mundo, { input: 1_000, read: 0, write: 0 })
  expect((await painel($))[3]).toBe(sinal(Math.round((grande.length - cortada.length) / 4)))
})

test('em dólares, a economia usa só o custo das idas contadas', async ($, on) => {
  const mundo = engine(on)
  // Instalado com a sessão já em US$ 4,00.
  mundo.tokens = 60_000
  mundo.usd = 4
  await inicio($)
  mundo.aparada = { stdout: cortada, stderr: '' }
  const grande = 'w\n'.repeat(40_000)
  await bash($, { stdout: grande, stderr: '' })
  await ida($, mundo, { input: 0, read: 60_000, write: 0 })
  await medida($, 61_000, 4.03)

  const poupa = Math.round((grande.length - cortada.length) / 4)
  const eco = economia(poupa, 1, 0.03, 60_000)
  expect((await painel($))[1]).toBe(`${sinal(eco.saldo)} tokens · ~${sinal(eco.usd ?? 0, dolares)}`)
  // O custo de antes da instalação (US$ 4,00) fica fora: só os US$ 0,03 das idas contadas.
  expect(Math.abs((eco.usd ?? 0) - ((poupa - 700) * 0.03) / 60_000)).toBeLessThan(1e-9)
})


test('um corte que devolve mais que a prévia do Claude Code aparece como custo', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  const longa = `${'erro: x\n'.repeat(1_000)}${marca(40_000, '/tmp/parco/s/b.log')}`
  mundo.aparada = { stdout: longa, stderr: '' }
  await bash($, { stdout: 'previa', stderr: '', persistedOutputPath: '/p/b.txt', persistedOutputSize: 9 }, 'make')

  const custa = Math.round((longa.length - 'previa'.length) / 4)
  expect(await painel($)).toContain(`custa ~${mil(custa)} por ida`)
})

test('um corte num subagente poupa só nas idas dele', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  mundo.aparada = { stdout: cortada, stderr: '' }
  await bash($, { stdout: 'y\n'.repeat(4_000), stderr: '' }, 'make', 'sub1')
  await ida($, mundo, { input: 1_000, read: 0, write: 0 })
  await ida($, mundo, { input: 1_000, read: 0, write: 0 }, 'sub1')
  await ida($, mundo, { input: 1_000, read: 0, write: 0 }, 'sub2')

  expect((await painel($))[3]).toBe(sinal(Math.round((8_000 - cortada.length) / 4)))
})

test('o painel mostra a conversa, as idas por origem, o cache, o que ocupa a conversa e os cortes', async ($, on) => {
  const mundo = engine(on)
  await inicio($)
  mundo.partes = [
    { name: 'System prompt', tokens: 4_000, color: 'promptBorder', isDeferred: false, kind: 'used' },
    { name: 'Messages', tokens: 30_000, color: 'purple', isDeferred: false, kind: 'used' },
    { name: 'Free space', tokens: 900_000, color: 'inactive', isDeferred: false, kind: 'free' },
  ]
  await ida($, mundo, { input: 1_000, read: 0, write: 9_000 })
  await ida($, mundo, { input: 500, read: 9_000, write: 500 }, 'sub1')
  mundo.aparada = { stdout: cortada, stderr: '' }
  await bash($, { stdout: Array.from({ length: 3000 }, (_, i) => String(i + 1)).join('\n'), stderr: '' }, 'seq 1 3000\necho fim')
  await medida($, 34_000, 0.2)

  const textos = await painel($)
  expect(textos).toContain('34 mil de 100 mil tokens')
  expect(textos).toContain('Idas ao modelo: 2')
  expect(textos).toContain('■ conversa')
  expect(textos).toContain('■ subagentes')
  expect(textos).not.toContain('■ compactações')
  expect(textos).toContain('Reenviado: 20 mil tokens')
  // 9.000 lidos, 9.500 gravados e 1.500 sem cache, de 20.000.
  expect(textos).toContain('9 mil (45%)')
  expect(textos).toContain('10 mil (48%)')
  expect(textos).toContain('2 mil (7%)')
  // Só o que ocupa: o espaço livre fica de fora.
  expect(textos).toContain('Messages')
  expect(textos).toContain('System prompt')
  expect(textos).not.toContain('Free space')
  // O corte, com a primeira linha do comando e onde ficou a saída inteira.
  expect(textos).toContain('seq 1 3000')
  expect(textos).toContain('5 de 3.000 linhas')
  expect(textos).toContain('/tmp/parco/s/x.log')
})

test('o painel vazio diz que ainda não há idas nem cortes', async ($, on) => {
  engine(on)
  await inicio($)

  const textos = await painel($)
  expect(textos).toContain('Nenhuma ainda.')
  expect(textos).toContain('Nenhum nesta sessão.')
})

test('carregada no meio da sessão, a faixa já mostra a conversa e o custo', async ($, on) => {
  const mundo = engine(on)
  mundo.tokens = 52_000
  mundo.usd = 0.3
  await inicio($)

  expect(await faixa($)).toEqual({
    textos: ['parco', '52 mil', '~US$ 0,30'],
    barra: '52%',
    botoes: ['detalhes', 'ocultar'],
  })
  // As idas entram quando vierem.
  await ida($, mundo, { input: 1_000, read: 0, write: 0 })
  expect((await faixa($))?.textos).toEqual(['parco', '52 mil', '█', '1 mil', 'em 1 ida', '~US$ 0,30'])
})

test('sem o plugin parco, o painel diz que a economia não é medida', async ($, on) => {
  const mundo = engine(on)
  on('state.get', { plugin: 'engine', key: 'plugins' }, () => ({
    value: { value: [{ name: 'parco-painel', scope: 'synced', state: 'enabled' }], version: 1 },
  }))
  await inicio($)
  await ida($, mundo, { input: 1_000, read: 0, write: 0 })

  expect((await painel($)).slice(0, 2)).toEqual([
    'Economia estimada',
    'O plugin parco não está ligado nesta sessão: sem o aparador não há cortes, e a economia não é medida.',
  ])
})
