import { atom, read, update } from 'claude-code'
import type { Color, ElementTable, ModelUsage, Register, RenderSurface, StateDollar } from 'claude-code'

// Os números da conversa são gravados com lasts 'transcript': um resume os traz de volta e
// /clear começa sem eles, como o custo que o engine soma.
const idas = atom({ plugin: 'parco-painel', key: 'idas' } as const, 0)
const reenviados = atom({ plugin: 'parco-painel', key: 'reenviados' } as const, 0)
const historico = atom({ plugin: 'parco-painel', key: 'historico' } as const, [])
const custo = atom({ plugin: 'parco-painel', key: 'custo' } as const, null)
const contexto = atom({ plugin: 'parco-painel', key: 'contexto' } as const, null)
const lembradoEm = atom({ plugin: 'parco-painel', key: 'lembradoEm' } as const, 0)
const oculta = atom({ plugin: 'parco-painel', key: 'oculta' } as const, false)
const desligado = atom({ plugin: 'parco-painel', key: 'desligado' } as const, false)

// Acima deste tamanho de conversa, cada ida ao modelo já reenvia muito: lembrar de /compact.
// A barra da conversa, na faixa, enche até ele.
const LIMIAR = 100_000
// Depois de um lembrete, outro só quando a conversa crescer mais isto.
const PASSO = 50_000
// Quantas idas, as mais recentes, o gráfico de reenvio da faixa mostra.
const BARRAS = 20
// A última linha que o aparador do parco (hooks/trim-output.js, na raiz do repositório) põe numa
// saída que ele cortou. O teste tests/trim.test.js do parco confere esta expressão contra o aparador.
const MARCA = /^\[parco: output trimmed from \d+ lines;.*? saved to: (.+) \(read it with Grep or a ranged Read if anything seems missing\)\.\]$/
// Da mesma linha, quantas linhas a saída tinha antes do corte.
const ORIGINAL = /^\[parco: output trimmed from (\d+) lines;/
const DEGRAUS = '▁▂▃▄▅▆▇█'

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

// Um degrau por valor, o maior no topo: o gráfico de reenvio, em caracteres.
export function faisca(valores: readonly number[]): string {
  const topo = Math.max(...valores, 1)
  return valores.map(v => DEGRAUS[Math.max(0, Math.ceil((v / topo) * DEGRAUS.length) - 1)]).join('')
}

// A cor da barra da conversa: verde longe do limiar, amarela perto, vermelha acima dele.
export function tom(fracao: number): Color {
  return fracao >= 1 ? 'error' : fracao >= 0.7 ? 'warning' : 'success'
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

// Uma saída que o aparador cortou: quantas linhas ela tinha e quantas o modelo recebeu.
// Só vale a marca na última linha; uma marca no meio é texto que a saída já trazia.
export function corte(saida: string): { antes: number; depois: number } | null {
  const ultima = saida.slice(saida.lastIndexOf('\n') + 1)
  const m = MARCA.test(ultima) ? ORIGINAL.exec(ultima) : null
  return m ? { antes: Number(m[1]), depois: linhas(saida) } : null
}

// Uma ida ao modelo: conta, soma o que ela reenviou e guarda para o gráfico.
async function contar($: StateDollar, n: number) {
  await update($, idas, v => v + 1, { lasts: 'transcript' })
  await update($, reenviados, v => v + n, { lasts: 'transcript' })
  await update($, historico, v => [...v, n].slice(-BARRAS), { lasts: 'transcript' })
}

// As colunas que a faixa pede sem o gráfico, como o terminal a desenha: os textos com um espaço
// entre eles e um a mais entre as partes, a barra da conversa e o espaço depois dela, e cada botão
// como [ rótulo ] seguido de um espaço.
export function colunas(partes: string[][], barra: number, botoes: string[]): number {
  const textos = partes.flat().join(' ').length + partes.length - 1
  return textos + (barra ? barra + 1 : 0) + botoes.reduce((soma, b) => soma + b.length + 5, 0)
}

// Uma compactação que valeu: o pedido dela conta como ida, e o tamanho antigo da conversa
// deixa de valer até a próxima medida.
async function compactou($: StateDollar, usage: ModelUsage | undefined) {
  if (usage) await contar($, entrada(usage))
  await update($, contexto, () => null, { lasts: 'transcript' })
}

// Um nível: a parte cheia de uma barra, colorida, sobre o trilho.
function nivel(ui: ElementTable, surface: RenderSurface, fracao: number, cor: Color, largura: number, key: string) {
  const { Box } = ui
  const terminal = surface === 'terminal'
  const altura = terminal ? 1 : 0.3
  // O terminal desenha em células inteiras: lá a parte cheia conta células, e qualquer fração
  // acima de zero ganha ao menos uma. As outras telas desenham frações de célula.
  const partes = terminal ? largura : 100
  const cheio = Math.min(partes, Math.max(fracao > 0 ? 1 : 0, Math.round(fracao * partes)))

  return (
    <Box key={key} width={largura} height={altura} backgroundColor={terminal ? 'userMessageBackground' : 'promptBorder'}>
      <Box key={`${key}-cheio`} width={terminal ? cheio : `${cheio}%`} height={altura} backgroundColor={cor} />
    </Box>
  )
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
    if (r.usage && !(await read($, desligado))) await contar($, entrada(r.usage))

    return r
  })

  // A compactação faz um pedido próprio, fora dos turnos, que reenvia a conversa inteira.
  on('session.compact', async ($, e, next) => {
    const r = await next(e)
    if (r.skip !== undefined || (await read($, desligado))) return r

    if (e.agentId === undefined && e.trigger !== 'precompute') await compactou($, r.usage)
    else if (r.usage) await contar($, entrada(r.usage))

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

  // A faixa: a conversa numa barra que enche até o limiar, o reenvio de cada ida num gráfico, o custo.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const n = await read($, idas)
    if ((await read($, desligado)) || e.props.hasSurvey || n === 0 || (await read($, oculta))) {
      return next(e)
    }

    const usd = await read($, custo)
    const tokens = await read($, contexto)
    const serie = await read($, historico)
    const total = await read($, reenviados)
    const fracao = tokens === null ? 0 : tokens / LIMIAR
    const vezes = `em ${br(n)} ${n === 1 ? 'ida' : 'idas'}`
    const compactar = fracao >= 1 && !e.props.isWorking
    const partes = [['parco'], ...(tokens === null ? [] : [['conversa', mil(tokens)]]), ['reenvio', mil(total), vezes]]
    if (usd !== null) partes.push([`~${dolares(usd)}`])
    const pede = colunas(partes, tokens === null ? 0 : 10, compactar ? ['Compactar', 'Ocultar'] : ['Ocultar'])
    // O gráfico só entra se a linha inteira couber com ele; sem ele, as partes quebram de linha inteiras.
    const grafico = serie.length > 0 && e.props.bodyColumns >= pede + serie.length + 1
    const ui = $.ui.resolve(e)
    const { Box, Button, Text } = ui

    return (
      <Box key="faixa" gap="sm" alignItems="center" justifyContent="space-between" flexWrap="wrap">
        {/* Só na horizontal: um gap md desce uma linha no terminal, e a faixa quebrada ficaria com linhas vazias. */}
        <Box columnGap="md" alignItems="center" flexWrap="wrap">
          <Text dimColor>parco</Text>
          {tokens !== null && (
            <Box gap="xs" alignItems="center">
              <Text dimColor>conversa</Text>
              {nivel(ui, e.surface, fracao, tom(fracao), 10, 'barra')}
              <Text tabular {...(fracao >= 1 ? { color: 'error' } : {})}>
                {mil(tokens)}
              </Text>
            </Box>
          )}
          <Box gap="xs" alignItems="center">
            <Text dimColor>reenvio</Text>
            {grafico && (
              <Box mono>
                <Text color="claude">
                  {faisca(serie)}
                </Text>
              </Box>
            )}
            <Text tabular>
              {mil(total)}
            </Text>
            <Text dimColor>{vezes}</Text>
          </Box>
          {usd !== null && (
            <Text dimColor tabular>
              {`~${dolares(usd)}`}
            </Text>
          )}
        </Box>
        <Box gap="xs" alignItems="center">
          {compactar && (
            <Button
              key="compactar"
              label="Compactar"
              variant="primary"
              onPress={async () => {
                try {
                  const r = await $.session.compact({})
                  // O engine pula os ganchos do próprio mod numa chamada dele, então o gancho de
                  // session.compact acima não ouve esta: a conta da compactação fica aqui.
                  if (r.skip === undefined) await compactou($, r.usage)
                } catch {
                  $.ui.toast('parco: não deu para compactar agora. Tente /compact quando o turno acabar.')
                }
              }}
            />
          )}
          <Button
            key="ocultar"
            label="Ocultar"
            role="dismiss"
            onPress={async () => {
              await update($, oculta, () => true)
              $.ui.toast('Faixa do parco oculta. /parco-painel mostra de novo.')
            }}
          />
        </Box>
      </Box>
    )
  })

  // Sob a chamada do Bash que o aparador cortou: quanto da saída o modelo recebeu, numa barra.
  // Lê o resultado guardado, então vale também numa conversa retomada.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const linha = await next(e)
    const { tool, isRunning, isErrored, output } = e.props
    if (tool !== 'Bash' || isRunning || isErrored || (await read($, desligado))) return linha

    const c = corte(texto(output))
    if (!c) return linha

    const ui = $.ui.resolve(e)
    const { Box, Text } = ui
    // No celular, a moldura pede um cartão sob a linha, que aparece sem toque.
    const moldura = e.surface === 'mobile' ? { borderStyle: 'round', borderColor: 'promptBorder' } : {}

    return (
      <Box flexDirection="column" {...moldura}>
        {linha}
        <Box key="corte" gap="sm" alignItems="center" paddingLeft={2}>
          <Text dimColor>parco ✂</Text>
          {nivel(ui, e.surface, c.depois / c.antes, 'success', 16, 'recebido')}
          <Text tabular>
            {`${br(c.depois)} de ${br(c.antes)} linhas`}
          </Text>
        </Box>
      </Box>
    )
  }).catch(($, e, next) => next(e))

  // O aparador do parco é um gancho PostToolUse; aqui se lê o que ele devolveu. O aviso curto
  // cobre a chamada que o transcript dobra num grupo, onde o cartão acima não aparece.
  on('classic.PostToolUse', { tool_name: 'Bash' }, async ($, e, next) => {
    const r = await next(e)
    if (await read($, desligado)) return r

    const c = corte(texto(r.updatedToolOutput))
    if (c) $.ui.toast(`parco ✂ saída do Bash: ${br(c.antes)} → ${br(c.depois)} linhas`)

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
      $.ui.toast(`parco: conversa em ${mil(tokens)} tokens, reenviados a cada ida. Fase encerrada? /compact`, {
        timeoutMs: 10_000,
      })
    } else if (tokens < ultimo) {
      // Encolheu sem sair de cima do limiar: o próximo lembrete conta a partir daqui.
      await update($, lembradoEm, () => tokens, { lasts: 'transcript' })
    }

    return r
  })
}
