import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { it } from 'vitest'
import { Stats } from '../../src/screens/Stats'
it('dump', () => {
  const markup = renderToStaticMarkup(createElement(Stats, { stats: { hands: 128, vpip: {numerator:1,denominator:2}, pfr: {numerator:1,denominator:2}, ats:{numerator:1,denominator:2}, threeBet:{numerator:1,denominator:2}, wtsd:{numerator:1,denominator:2}, wsd:{numerator:1,denominator:2}, wwsf:{numerator:1,denominator:2}, folds:{flop:{numerator:1,denominator:2},turn:{numerator:1,denominator:2},river:{numerator:1,denominator:2}}, aggression:{numerator:1,denominator:2}, won:{numerator:1,denominator:2} }, failed: false, onBack: () => undefined, onRetry: () => undefined }))
  console.log(markup.slice(0, 700))
})
