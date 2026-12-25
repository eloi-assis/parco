export type Usd = number

declare module 'claude-code' {
  interface PluginState {
    'parco-painel': {
      /** Pedidos ao modelo com resposta: os dos turnos da conversa e dos subagentes, e as compactações. Títulos e o classificador do modo automático ficam de fora: o engine não os mostra a um mod. */
      idas: number
      /** Tokens de entrada desses pedidos: sem cache, lidos do cache e gravados nele. */
      reenviados: number
      /** O que reenviou cada uma das idas mais recentes, da mais antiga à última: o gráfico da faixa. */
      historico: number[]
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
