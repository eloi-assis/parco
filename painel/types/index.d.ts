export type Usd = number

/** De onde veio uma ida ao modelo. */
export type Origem = 'conversa' | 'subagente' | 'compactacao'

/** Uma ida ao modelo: o que ela reenviou e de onde veio. */
export type Ida = { tokens: number; origem: Origem }

/** Uma saída do Bash que o aparador do parco cortou. */
export type Corte = {
  /** A primeira linha do comando, encurtada. */
  comando: string
  /** Linhas da saída como chegou. */
  antes: number
  /** Linhas que o modelo recebeu. */
  depois: number
  /** Tokens a menos em cada ida que reenviar a saída (estimativa: 4 caracteres por token). Negativo quando o aparador devolveu mais que a prévia que o Claude Code daria. */
  poupa: number
  /** Onde ficou a saída inteira. */
  arquivo: string
}

declare module 'claude-code' {
  interface PluginState {
    'parco-painel': {
      /** Pedidos ao modelo com resposta: os dos turnos da conversa e dos subagentes, e as compactações. Títulos e o classificador do modo automático ficam de fora: o engine não os mostra a um mod. */
      idas: number
      /** Tokens de entrada desses pedidos: sem cache, lidos do cache e gravados nele. */
      reenviados: number
      /** As idas mais recentes, da mais antiga à última: os gráficos da faixa e do painel. */
      trilha: Shaped<Ida[]>
      /** A soma de cada parte da entrada dessas idas. */
      cache: { lido: number; gravado: number; novo: number }
      /** Os cortes mais recentes do aparador, do mais antigo ao último. */
      cortes: Shaped<Corte[]>
      /** Tokens que os cortes tiraram e que seguem no contexto de cada fio: '' é a conversa, os outros são subagentes. Uma compactação do fio tira o dele; só os 200 fios de corte mais recente ficam, a conversa sempre. */
      vivos: Record<string, number>
      /** O custo da sessão quando a contagem começou: o que veio antes fica fora da economia em dólares. */
      custoBase: number
      /** Tokens que os cortes já pouparam: a soma, a cada ida, dos vivos do fio dela. */
      poupado: number
      /** Custo estimado da sessão, como o /cost soma; null antes da primeira medida. */
      custo: Usd | null
      /** Tokens da conversa na última resposta; null antes da primeira. */
      contexto: number | null
      /** Tamanho da conversa no último lembrete de /compact; 0 quando não há lembrete em vigor. */
      lembradoEm: number
      /** A faixa foi ocultada nesta sessão. */
      oculta: boolean
      /** PARCO=off: o mod não conta, não desenha e não avisa. */
      desligado: boolean
    }
  }
}
