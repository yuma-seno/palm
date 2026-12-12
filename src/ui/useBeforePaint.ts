import { useEffect, useLayoutEffect } from 'react'

/**
 * An effect that has to be in place before the paint rather than after it.
 *
 * A layout effect runs between the change and the frame the browser draws, so a
 * state it sets is the state that is drawn; an effect runs afterwards, so the
 * same state is one frame late and the frame in between is the one that shows
 * what the change was not meant to show — a number before it started counting,
 * a card's face before it was dealt. Two screens here need that order.
 *
 * The module picks one when it loads rather than at each render: a screen written
 * out as markup — which is how the tests read a screen — has no layout at all,
 * and there the effect is the only one that exists.
 */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect
