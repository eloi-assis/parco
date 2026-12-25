import { atom, read, update } from 'claude-code'
import type { Color, ContextCategory, CoreEngineInterface, ElementTable, ModelUsage, Register, RenderSurface, StateDollar } from 'claude-code'

import type { Corte, Origem } from '../types'

// Os números da conversa são gravados com lasts 'transcript': um resume os traz de volta e
// /clear começa sem eles, como o custo que o engine soma.
const idas = atom({ plugin: 'parco-painel', key: 'idas' } as const, 0)
const reenviados = atom({ plugin: 'parco-painel', key: 'reenviados' } as const, 0)
// Mude a etiqueta quando os campos de uma ida ou de um corte mudarem: ela recusa o que uma
// versão anterior guardou, que sobrevive a uma recarga.
const trilha = atom({ plugin: 'parco-painel', key: 'trilha' } as const, [], { shape: 'ida-1' })
const cache = atom({ plugin: 'parco-painel', key: 'cache' } as const, { lido: 0, gravado: 0, novo: 0 })
const cortes = atom({ plugin: 'parco-painel', key: 'cortes' } as const, [], { shape: 'corte-1' })
const vivos = atom({ plugin: 'parco-painel', key: 'vivos' } as const, {})
const poupado = atom({ plugin: 'parco-painel', key: 'poupado' } as const, 0)
const custoBase = atom({ plugin: 'parco-painel', key: 'custoBase' } as const, 0)
const custo = atom({ plugin: 'parco-painel', key: 'custo' } as const, null)
const contexto = atom({ plugin: 'parco-painel', key: 'contexto' } as const, null)
const lembradoEm = atom({ plugin: 'parco-painel', key: 'lembradoEm' } as const, 0)
const oculta = atom({ plugin: 'parco-painel', key: 'oculta' } as const, false)
const desligado = atom({ plugin: 'parco-painel', key: 'desligado' } as const, false)

// O painel lateral, aberto por um clique na faixa ou por /parco-painel detalhes.
const PAINEL = 'parco'
// Acima deste tamanho de conversa, cada ida ao modelo já reenvia muito: lembrar de /compact.
// A barra da conversa enche até ele.
const LIMIAR = 100_000
// Depois de um lembrete, outro só quando a conversa crescer mais isto.
const PASSO = 50_000
// Quantas idas, as mais recentes, o gráfico da faixa mostra; e quantas o painel guarda.
const BARRAS = 20
const GUARDADAS = 400
// Quantos cortes o painel guarda, e quantos lista.
const CORTES = 30
const LISTADOS = 10
// O que as regras do parco pesam em cada ida, em tokens: o corpo da skill, que o teste do parco
// mantém abaixo de 3.200 caracteres, a uns 4 caracteres por token. A conversa as recebe no início
// (hooks/activate.js, no SessionStart) e cada subagente ao nascer (no SubagentStart).
const REGRAS = 700
// Quantos fios o mod acompanha de uma vez: a conversa e os subagentes com corte mais recente. Bem
// acima dos subagentes que rodam juntos, e bem abaixo do limite de um valor guardado.
const FIOS = 200
const CARACTERES_POR_TOKEN = 4
// A última linha que o aparador do parco (hooks/trim-output.js, na raiz do repositório) põe numa
// saída que ele cortou. O teste tests/trim.test.js do parco confere esta expressão contra o aparador.
const MARCA = /^\[parco: output trimmed from \d+ lines;.*? saved to: (.+) \(read it with Grep or a ranged Read if anything seems missing\)\.\]$/
// Da mesma linha, quantas linhas a saída tinha antes do corte.
const ORIGINAL = /^\[parco: output trimmed from (\d+) lines;/
const DEGRAUS = '▁▂▃▄▅▆▇█'
const CORES: Record<Origem, Color> = { conversa: 'claude', subagente: 'suggestion', compactacao: 'warning' }
const NOMES: Record<Origem, string> = { conversa: 'conversa', subagente: 'subagentes', compactacao: 'compactações' }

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

// Com sinal, para o que soma e o que subtrai na economia.
export function sinal(n: number, formato: (x: number) => string = mil): string {
  return `${n < 0 ? '−' : '+'}${formato(Math.abs(n))}`
}

// Um degrau por valor, o maior no topo: os gráficos de reenvio, em caracteres.
export function faisca(valores: readonly number[]): string {
  const topo = Math.max(...valores, 1)
  return valores.map(v => DEGRAUS[Math.max(0, Math.ceil((v / topo) * DEGRAUS.length) - 1)]).join('')
}

// A cor da barra da conversa: verde longe do limiar, amarela perto, vermelha acima dele.
export function tom(fracao: number): Color {
  return fracao >= 1 ? 'error' : fracao >= 0.7 ? 'warning' : 'success'
}

// Partes inteiras de `total` na proporção dos valores, somando `total` (maiores restos).
export function cotas(valores: readonly number[], total: number): number[] {
  const soma = valores.reduce((a, b) => a + b, 0)
  if (soma <= 0) return valores.map(() => 0)
  const exatas = valores.map(v => (v / soma) * total)
  const partes = exatas.map(Math.floor)
  const ordem = exatas.map((x, i) => ({ i, resto: x - Math.floor(x) })).sort((a, b) => b.resto - a.resto)
  for (let falta = total - partes.reduce((a, b) => a + b, 0), k = 0; falta > 0; falta--, k++) {
    const alvo = ordem[k % ordem.length]
    if (alvo) partes[alvo.i] = (partes[alvo.i] ?? 0) + 1
  }
  return partes
}

// As colunas que a faixa pede, como o terminal a desenha: as partes com um espaço entre elas,
// a coluna que o terminal guarda à esquerda da faixa clicável, e cada botão seguido de um espaço.
export function colunas(partes: readonly string[], botoes: readonly string[]): number {
  return partes.join(' ').length + 1 + botoes.reduce((soma, b) => soma + b.length + 1, 0)
}

// A economia da sessão: o que os cortes pouparam, menos o que as regras do parco pesam em cada
// ida, e o saldo em dólares pelo custo das idas contadas dividido pelos tokens que elas reenviaram.
// Como esse custo inclui a saída do modelo, o valor em dólares tende a sair alto.
export function economia(cortado: number, n: number, usd: number | null, total: number) {
  const regras = REGRAS * n
  const saldo = cortado - regras
  return { cortado, regras, saldo, usd: usd !== null && total > 0 ? (saldo * usd) / total : null }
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

// A primeira linha do comando de uma chamada do Bash, encurtada para a lista do painel.
function comandoDe(entradaDoBash: unknown): string {
  const comando = (entradaDoBash as { command?: unknown } | null)?.command
  const primeira = typeof comando === 'string' ? (comando.split('\n')[0] ?? '') : ''
  return primeira.length > 80 ? `${primeira.slice(0, 79)}…` : primeira
}

// Uma saída que o aparador cortou: quantas linhas ela tinha, quantas o modelo recebeu e onde
// ficou a inteira. Só vale a marca na última linha; uma marca no meio é texto que a saída já trazia.
export function corte(saida: string): { antes: number; depois: number; arquivo: string } | null {
  const ultima = saida.slice(saida.lastIndexOf('\n') + 1)
  const m = MARCA.exec(ultima)
  const n = m ? ORIGINAL.exec(ultima) : null
  return m && n ? { antes: Number(n[1]), depois: linhas(saida), arquivo: m[1] ?? '' } : null
}

// Carregado no meio de uma sessão (instalado agora, numa recarga ou numa conversa retomada), a faixa
// já aparece com o tamanho da conversa e o custo que o engine mediu, sem esperar a próxima ida. O
// que a sessão custou antes da primeira ida contada fica fora da conta da economia em dólares.
async function semear($: Pick<CoreEngineInterface, 'state' | 'session'>) {
  const u = await $.session.usage()
  const tokens = u.context.tokens
  const usd = u.cost?.usd ?? 0
  if (tokens !== undefined && tokens > 0) await update($, contexto, () => tokens, { lasts: 'transcript' })
  if (usd > 0) await update($, custo, () => usd, { lasts: 'transcript' })
  if ((await read($, idas)) === 0) await update($, custoBase, () => usd, { lasts: 'transcript' })
}

// Os tokens que os cortes tiraram e que seguem no contexto de um fio. Lido antes do pedido: o que
// ele leva fica fixo quando sai, e um corte que chega enquanto a resposta ainda vem não estava nele.
async function vivoNo($: StateDollar, fio: string) {
  return (await read($, vivos))[fio] ?? 0
}

// Uma ida ao modelo: conta, soma o que ela reenviou e de que é feito, guarda para os gráficos, e
// soma à economia o que os cortes no contexto do fio dela (`vivo`) deixaram de reenviar.
async function contar($: StateDollar, u: ModelUsage, origem: Origem, vivo: number) {
  const n = entrada(u)
  await update($, idas, v => v + 1, { lasts: 'transcript' })
  await update($, reenviados, v => v + n, { lasts: 'transcript' })
  await update($, trilha, v => [...v, { tokens: n, origem }].slice(-GUARDADAS), { lasts: 'transcript' })
  await update(
    $,
    cache,
    c => ({
      lido: c.lido + u.cache_read_input_tokens,
      gravado: c.gravado + u.cache_creation_input_tokens,
      novo: c.novo + u.input_tokens,
    }),
    { lasts: 'transcript' },
  )
  if (vivo !== 0) await update($, poupado, v => v + vivo, { lasts: 'transcript' })
}

// Os cortes que seguem no contexto de um fio, com `mais` somado; null tira o fio, que compactou.
// Só os FIOS de corte mais recente ficam, a conversa sempre: um subagente que acabou não pede
// mais nada. Só um fio novo de subagente tira o mais antigo, e só com a conta cheia.
export function somaNoFio(v: Readonly<Record<string, number>>, fio: string, mais: number | null) {
  const { [fio]: antes, ...outros } = v
  const resto: Record<string, number> = { ...outros }
  if (mais === null) return resto
  if (antes === undefined && fio !== '') {
    const fios = Object.keys(resto).filter(k => k !== '')
    for (const velho of fios.slice(0, Math.max(0, fios.length - (FIOS - 2)))) delete resto[velho]
  }
  return { ...resto, [fio]: (antes ?? 0) + mais }
}

// Uma compactação que valeu: o pedido dela conta como ida, e o que ela trocou pelo resumo sai do
// contexto do fio. Na da conversa, o tamanho antigo deixa de valer até a próxima medida. Uma
// compactação antecipada (precompute) ainda não trocou nada.
async function compactou($: StateDollar, usage: ModelUsage | undefined, fio: string, antecipada: boolean, vivo: number) {
  if (usage) await contar($, usage, 'compactacao', vivo)
  if (antecipada) return
  await update($, vivos, v => somaNoFio(v, fio, null), { lasts: 'transcript' })
  if (fio === '') await update($, contexto, () => null, { lasts: 'transcript' })
}

// Um nível: a parte cheia de uma barra, colorida, sobre o trilho.
function nivel(ui: ElementTable, surface: RenderSurface, fracao: number, cor: Color, largura: number, key: string) {
  return pilha(ui, surface, [{ valor: Math.min(1, Math.max(0, fracao)), cor }], largura, key, 1)
}

// Uma barra de partes coloridas lado a lado, sobre o trilho. O terminal desenha em células
// inteiras: lá cada parte conta células, e qualquer parte acima de zero ganha ao menos uma.
// As outras telas desenham frações de célula, em porcentagem.
function pilha(
  ui: ElementTable,
  surface: RenderSurface,
  partes: readonly { valor: number; cor: Color }[],
  largura: number,
  key: string,
  escala = partes.reduce((a, p) => a + p.valor, 0),
) {
  const { Box } = ui
  const terminal = surface === 'terminal'
  const altura = terminal ? 1 : 0.3
  const unidades = terminal ? largura : 100
  const soma = partes.reduce((a, p) => a + p.valor, 0)
  const cheio = escala > 0 ? Math.min(unidades, Math.max(soma > 0 ? 1 : 0, Math.round((soma / escala) * unidades))) : 0
  const tamanhos = cotas(
    partes.map(p => p.valor),
    cheio,
  ).map((t, i) => (t === 0 && (partes[i]?.valor ?? 0) > 0 && cheio >= partes.length ? 1 : t))

  return (
    <Box key={key} width={largura} height={altura} backgroundColor={terminal ? 'userMessageBackground' : 'promptBorder'}>
      {partes.map((p, i) =>
        (tamanhos[i] ?? 0) > 0 ? (
          <Box
            key={`${key}-${i === 0 && partes.length === 1 ? 'cheio' : i}`}
            width={terminal ? tamanhos[i] : `${tamanhos[i]}%`}
            height={altura}
            backgroundColor={p.cor}
          />
        ) : null,
      )}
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
        description: 'Mostra ou oculta a faixa do parco; "detalhes" abre o painel',
      })
      await semear($)
    }

    return next(e)
  })

  // Uma conversa trocada (/resume, /clear, /branch, /rewind) traz os valores dela; uma que o mod
  // nunca contou começa daqui, com o custo que ela já tinha posto de lado.
  on('session.load', async ($, e, next) => {
    const r = await next(e)
    if (r.skip === undefined && !(await read($, desligado))) await semear($)

    return r
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'parco-painel' }, async ($, e) => {
    if (e.args.trim() === 'detalhes') {
      const aberto = await $.ui.open({ id: PAINEL, title: 'parco' })
      const text = aberto.isPlaced ? 'Painel do parco aberto.' : `O painel do parco não abriu aqui: ${aberto.reason}`
      return { text, isTextDisplayOnly: true }
    }

    const agora = await update($, oculta, v => !v)
    const text = agora
      ? 'Faixa do parco oculta. /parco-painel mostra de novo.'
      : (await read($, idas)) === 0 && (await read($, contexto)) === null
        ? 'Faixa do parco visível a partir da primeira ida ao modelo.'
        : 'Faixa do parco visível.'

    // Só para a pessoa: não entra nos pedidos ao modelo.
    return { text, isTextDisplayOnly: true }
  })

  // Cada pedido ao modelo num turno, da conversa ou de um subagente: uma ida, e o que ela reenviou.
  on('turn.step', async function* ($, e, next) {
    const vivo = await vivoNo($, e.agentId ?? '')
    const r = yield* next(e)
    if (r.usage && !(await read($, desligado))) {
      await contar($, r.usage, e.agentId === undefined ? 'conversa' : 'subagente', vivo)
    }

    return r
  })

  // A compactação faz um pedido próprio, fora dos turnos, que reenvia a conversa inteira.
  on('session.compact', async ($, e, next) => {
    const vivo = await vivoNo($, e.agentId ?? '')
    const r = await next(e)
    if (r.skip !== undefined || (await read($, desligado))) return r

    await compactou($, r.usage, e.agentId ?? '', e.trigger === 'precompute', vivo)

    return r
    // Uma falha da conta nunca segura a compactação: depois de next, next(e) devolve o que ela deu.
  }).catch(($, e, next) => next(e))

  on('session.measure', async ($, e, next) => {
    if (!(await read($, desligado))) {
      const usd = e.cost?.usd
      if (usd !== undefined) await update($, custo, () => usd, { lasts: 'transcript' })
      await update($, contexto, () => e.context.tokens ?? null, { lasts: 'transcript' })
    }

    return next(e)
  })

  // A faixa: a conversa numa barra que enche até o limiar, o reenvio de cada ida num gráfico, o
  // custo, e os botões na mesma linha. Um clique nela abre o painel.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const n = await read($, idas)
    const tokens = await read($, contexto)
    if ((await read($, desligado)) || e.props.hasSurvey || (n === 0 && tokens === null) || (await read($, oculta))) {
      return next(e)
    }

    const usd = await read($, custo)
    const serie = (await read($, trilha)).slice(-BARRAS).map(i => i.tokens)
    const total = await read($, reenviados)
    const fracao = tokens === null ? 0 : tokens / LIMIAR
    const vezes = `em ${br(n)} ${n === 1 ? 'ida' : 'idas'}`
    const preco = usd === null ? null : `~${dolares(usd)}`
    const compactar = fracao >= 1 && !e.props.isWorking
    // O celular e o VS Code desenham só o rótulo de um botão que contém caixas: lá a faixa fica
    // como está e um botão pequeno abre o painel.
    const clicavel = e.surface === 'desktop' || e.surface === 'terminal'
    const partes = ['parco', ...(tokens === null ? [] : ['█'.repeat(10), mil(tokens)]), ...(n === 0 ? [] : [mil(total), vezes])]
    if (preco !== null) partes.push(preco)
    const botoes = [...(clicavel ? [] : ['›']), ...(compactar ? ['[ Compactar ]'] : []), '×']
    // O gráfico só entra se a linha inteira couber com ele.
    const grafico = serie.length > 0 && e.props.bodyColumns >= colunas(partes, botoes) + serie.length + 1
    const resumo = [
      ...(tokens === null ? [] : [`conversa com ${mil(tokens)} tokens`]),
      ...(n === 0 ? [] : [`${mil(total)} tokens reenviados ${vezes}`]),
      ...(preco === null ? [] : [`custo estimado ${preco}`]),
    ].join(', ')
    const ui = $.ui.resolve(e)
    const { Box, Button, Text } = ui

    const abrir = async () => {
      const aberto = await $.ui.open({ id: PAINEL, title: 'parco' })
      if (!aberto.isPlaced) $.ui.toast(`parco: o painel não abriu aqui (${aberto.reason}). Tente /parco-painel detalhes.`)
    }

    // Numa janela estreita, as partes descem inteiras para a linha de baixo, sem quebrar um número.
    const info = (
      <Box gap="xs" alignItems="center" flexWrap="wrap">
        <Text dimColor>parco</Text>
        {tokens !== null && nivel(ui, e.surface, fracao, tom(fracao), 10, 'barra')}
        {tokens !== null && (
          <Text tabular {...(fracao >= 1 ? { color: 'error' } : {})}>
            {mil(tokens)}
          </Text>
        )}
        {grafico && (
          <Box mono>
            <Text color="claude">{faisca(serie)}</Text>
          </Box>
        )}
        {n > 0 && <Text tabular>{mil(total)}</Text>}
        {n > 0 && <Text dimColor>{vezes}</Text>}
        {preco !== null && (
          <Text dimColor tabular>
            {preco}
          </Text>
        )}
      </Box>
    )

    return (
      // Botões à direita, na mesma linha; numa janela estreita eles descem para a linha de baixo.
      <Box key="faixa" gap="sm" alignItems="center" justifyContent="space-between" flexWrap="wrap">
        {clicavel ? (
          <Button key="detalhes" plain label={`parco: ${resumo}. Abre os detalhes.`} onPress={abrir}>
            {info}
          </Button>
        ) : (
          info
        )}
        <Box gap="xs" alignItems="center" flexShrink={0}>
          {!clicavel && (
            <Button key="detalhes" plain dimColor label="Detalhes do parco" onPress={abrir}>
              ›
            </Button>
          )}
          {compactar && (
            <Button
              key="compactar"
              label="Compactar"
              variant="primary"
              onPress={async () => {
                try {
                  const vivo = await vivoNo($, '')
                  const r = await $.session.compact({})
                  // O engine pula os ganchos do próprio mod numa chamada dele, então o gancho de
                  // session.compact acima não ouve esta: a conta da compactação fica aqui.
                  if (r.skip === undefined) await compactou($, r.usage, '', false, vivo)
                } catch {
                  $.ui.toast('parco: não deu para compactar agora. Tente /compact quando o turno acabar.')
                }
              }}
            />
          )}
          <Button
            key="ocultar"
            plain
            dimColor
            label="Ocultar a faixa"
            onPress={async () => {
              await update($, oculta, () => true)
              $.ui.toast('Faixa do parco oculta. /parco-painel mostra de novo.')
            }}
          >
            ×
          </Button>
        </Box>
      </Box>
    )
  })

  // O painel: a economia, a conversa, as idas, de que é feito o reenvio, o que ocupa a conversa
  // e os cortes do aparador.
  on('ui.render', { component: 'Pane', requestId: PAINEL }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Text } = ui
    if (await read($, desligado)) return <Text dimColor>parco desligado (PARCO=off).</Text>

    const n = await read($, idas)
    const total = await read($, reenviados)
    const usd = await read($, custo)
    const tokens = await read($, contexto)
    const lista = await read($, trilha)
    const partesCache = await read($, cache)
    const feitos = await read($, cortes)
    // Sem o plugin parco não há cortes, e as regras podem vir ou não de um bloco no CLAUDE.md ou no
    // AGENTS.md: a economia não é medida. Onde o engine não diz, conta como ligado.
    const plugins = (await $.state.get({ plugin: 'engine', key: 'plugins' })).value
    const comParco = plugins === undefined || plugins.some(p => p.name === 'parco' && p.state === 'enabled')
    const base = await read($, custoBase)
    const eco = economia(await read($, poupado), n, usd === null ? null : Math.max(0, usd - base), total)
    const largura = Math.max(10, e.props.bodyColumns - 2)
    const barra = Math.min(30, Math.max(6, largura - 24))

    // O que ocupa a conversa, estimado na máquina como o /context faz, sem pedido ao modelo.
    let categorias: ContextCategory[] = []
    try {
      const u = await $.session.usage({ breakdown: 'summary', columns: e.props.bodyColumns })
      categorias = (u.context.breakdown?.categories ?? []).filter(c => c.kind === 'used' && c.tokens > 0)
    } catch {
      categorias = []
    }
    const maior = Math.max(1, ...categorias.map(c => c.tokens))

    const vistas = lista.slice(-largura)
    const degraus = faisca(vistas.map(i => i.tokens))
    const trechos: { origem: Origem; texto: string }[] = []
    vistas.forEach((ida, i) => {
      const ultimo = trechos[trechos.length - 1]
      const passo = degraus[i] ?? ''
      if (ultimo && ultimo.origem === ida.origem) ultimo.texto += passo
      else trechos.push({ origem: ida.origem, texto: passo })
    })
    const origens = (['conversa', 'subagente', 'compactacao'] as const).filter(o => vistas.some(i => i.origem === o))

    const fatias = [
      { nome: 'lido do cache', valor: partesCache.lido, cor: 'success' },
      { nome: 'gravado no cache', valor: partesCache.gravado, cor: 'warning' },
      { nome: 'sem cache', valor: partesCache.novo, cor: 'error' },
    ] as const
    const porCento = cotas(
      fatias.map(f => f.valor),
      100,
    )

    // Fixos no topo, só o título e o saldo: o resto rola, porque no terminal o painel abre num
    // terço da tela.
    return (
      <Box flexDirection="column" gap="sm" paddingX={1}>
        <Box flexDirection="column">
          <Text bold>Economia estimada</Text>
          {comParco ? (
            <Text size="heading" tabular color={eco.saldo >= 0 ? 'success' : 'error'}>
              {`${sinal(eco.saldo)} tokens${eco.usd === null ? '' : ` · ~${sinal(eco.usd, dolares)}`}`}
            </Text>
          ) : (
            <Text color="warning">
              O plugin parco não está ligado nesta sessão: sem o aparador não há cortes, e a economia não é medida.
            </Text>
          )}
        </Box>

        <Box flexDirection="column" gap="md" overflowY="scroll">
        <Box flexDirection="column">
          <Box gap="sm">
            <Text dimColor>cortes do aparador</Text>
            <Text tabular>{sinal(eco.cortado)}</Text>
          </Box>
          <Box gap="sm">
            <Text dimColor>regras do parco</Text>
            <Text tabular>{sinal(-eco.regras)}</Text>
            <Text dimColor>{`~${br(REGRAS)} por ida`}</Text>
          </Box>
          <Text dimColor size="caption">
            Estimativa: um corte poupa o que tirou (a uns 4 caracteres por token) em cada ida até a compactação; as
            regras custam o que pesam em cada ida. O efeito das regras no trabalho do modelo se mede com /parco-measure.
            Em dólares, pelo custo médio por token reenviado, que inclui a saída do modelo e por isso sai alto.
          </Text>
        </Box>

        {tokens !== null && (
          <Box flexDirection="column">
            <Text bold>Conversa</Text>
            <Box gap="sm" alignItems="center">
              {nivel(ui, e.surface, tokens / LIMIAR, tom(tokens / LIMIAR), barra, 'painel-conversa')}
              <Text tabular>{`${mil(tokens)} de ${mil(LIMIAR)} tokens`}</Text>
            </Box>
            <Text dimColor size="caption">
              {tokens >= LIMIAR
                ? 'Passou do ponto em que cada ida pesa: compacte quando a fase acabar.'
                : `O lembrete de /compact vem aos ${mil(LIMIAR)}.`}
            </Text>
          </Box>
        )}

        <Box flexDirection="column">
          <Text bold>{`Idas ao modelo: ${br(n)}`}</Text>
          {vistas.length === 0 ? (
            <Text dimColor>Nenhuma ainda.</Text>
          ) : (
            <Box mono>
              {trechos.map(t => (
                <Text color={CORES[t.origem]}>{t.texto}</Text>
              ))}
            </Box>
          )}
          {vistas.length > 0 && (
            <Box gap="sm">
              {origens.map(o => (
                <Text color={CORES[o]}>{`■ ${NOMES[o]}`}</Text>
              ))}
              {n > vistas.length && <Text dimColor>{`as últimas ${br(vistas.length)}`}</Text>}
            </Box>
          )}
        </Box>

        <Box flexDirection="column">
          <Text bold>{`Reenviado: ${mil(total)} tokens`}</Text>
          {pilha(ui, e.surface, fatias, barra, 'painel-cache')}
          {fatias.map((f, i) => (
            <Box gap="sm">
              <Text color={f.cor}>■</Text>
              <Text dimColor>{f.nome}</Text>
              <Text tabular>{`${mil(f.valor)} (${br(porCento[i] ?? 0)}%)`}</Text>
            </Box>
          ))}
        </Box>

        {categorias.length > 0 && (
          <Box flexDirection="column">
            <Text bold>O que ocupa a conversa</Text>
            {categorias.map((c, i) => (
              <Box gap="sm" alignItems="center">
                {nivel(ui, e.surface, c.tokens / maior, c.color, barra, `painel-parte-${i}`)}
                <Text tabular>{mil(c.tokens)}</Text>
                <Text dimColor wrap="truncate-end">
                  {c.name}
                </Text>
              </Box>
            ))}
            <Text dimColor size="caption">
              Estimativa local, como a do /context. O que é fixo aqui, toda ida paga.
            </Text>
          </Box>
        )}

        <Box flexDirection="column">
          <Text bold>Cortes do aparador</Text>
          {feitos.length === 0 && <Text dimColor>Nenhum nesta sessão.</Text>}
          {feitos
            .slice(-LISTADOS)
            .reverse()
            .map((c: Corte, i) => (
              <Box flexDirection="column">
                <Text mono wrap="truncate-end">
                  {c.comando || '(comando sem texto)'}
                </Text>
                <Box gap="sm" alignItems="center">
                  {nivel(ui, e.surface, c.depois / Math.max(1, c.antes), 'success', 12, `painel-corte-${i}`)}
                  <Text tabular>{`${br(c.depois)} de ${br(c.antes)} linhas`}</Text>
                  <Text dimColor>{`${c.poupa >= 0 ? 'poupa' : 'custa'} ~${mil(Math.abs(c.poupa))} por ida`}</Text>
                </Box>
                <Text dimColor size="caption" wrap="truncate-middle">
                  {c.arquivo}
                </Text>
              </Box>
            ))}
        </Box>
        </Box>
      </Box>
    )
  }).catch(($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text dimColor>parco: o painel não pôde ser desenhado.</Text>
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
          <Text tabular>{`${br(c.depois)} de ${br(c.antes)} linhas`}</Text>
        </Box>
      </Box>
    )
  }).catch(($, e, next) => next(e))

  // O aparador do parco é um gancho PostToolUse; aqui se lê o que ele devolveu. O aviso curto
  // cobre a chamada que o transcript dobra num grupo, onde o cartão acima não aparece. O corte
  // entra na lista do painel e no que segue no contexto do fio que chamou o Bash.
  on('classic.PostToolUse', { tool_name: 'Bash' }, async ($, e, next) => {
    const r = await next(e)
    if (await read($, desligado)) return r

    const depois = texto(r.updatedToolOutput)
    const c = corte(depois)
    if (!c) return r

    $.ui.toast(`parco ✂ saída do Bash: ${br(c.antes)} → ${br(c.depois)} linhas`)
    // Comparado com o que o modelo receberia sem o parco: tool_response é a saída inteira, ou a
    // prévia de uns 2 mil caracteres quando o Claude Code já a guardou num arquivo. Nesse caso o
    // aparador pode devolver mais que a prévia (as linhas de problema, até 24 mil caracteres), e o
    // corte custa em vez de poupar: entra negativo na conta.
    const poupa = Math.round((texto(e.tool_response).length - depois.length) / CARACTERES_POR_TOKEN)
    const novo: Corte = { comando: comandoDe(e.tool_input), antes: c.antes, depois: c.depois, poupa, arquivo: c.arquivo }
    await update($, cortes, v => [...v, novo].slice(-CORTES), { lasts: 'transcript' })
    await update($, vivos, v => somaNoFio(v, e.agent_id ?? '', poupa), { lasts: 'transcript' })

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
