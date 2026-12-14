/**
 * The words the app says, in English.
 *
 * English is the source: this object's shape is `Translation`, so every other
 * locale is checked against it, and every `t()` call in the app is checked
 * against this object (`i18next.d.ts`). A key that is not here cannot be asked
 * for, and here is the one place a new word is added.
 *
 * A placeholder is `{{name}}`, and `i18next` fills it in. Nothing here counts:
 * a number is written out by the screen that holds it, so no phrase changes with
 * the number in it.
 */
export const en = {
  /**
   * What the table calls each hand. The key is the category number `game/hand`
   * gives it — a bigger number is a stronger hand — so that the one thing every
   * language has to agree on, the order the hands get stronger in, is written
   * where the hands are compared and nowhere else. `hand.test.ts` holds this
   * file and the five others to the same nine categories.
   */
  hand: {
    0: 'High Card',
    1: 'One Pair',
    2: 'Two Pair',
    3: 'Three of a Kind',
    4: 'Straight',
    5: 'Flush',
    6: 'Full House',
    7: 'Four of a Kind',
    8: 'Straight Flush',
  },
  common: {
    ante: ' · ante {{amount}}',
    back: 'Back',
    backToTop: 'Back to the top',
    close: 'Close',
    connecting: 'Connecting…',
    home: 'Home',
    later: 'Later',
    waiting: 'Waiting…',
  },
  home: {
    join: 'Join a table',
    open: 'Open a table',
    passkey: 'Passkey',
    signIn: 'Sign in',
  },
  me: {
    hands: 'Hands',
    stats: 'Stats',
  },
  create: {
    title: 'Open a table',
    shape: 'Table type',
    dealerless: 'Play without a dealer',
    dealerlessNote: 'The board shows on every phone',
    dealer: 'Use a dealer screen',
    dealerNote: 'This device becomes the board',
    busy: 'Opening the table…',
    submit: 'Open the table',
  },
  join: {
    cameraDenied: 'No camera. Type the code instead.',
    typeCode: 'Type the code',
    codeLabel: 'Table code',
    enter: 'Enter',
  },
  seats: {
    choose: 'Take a seat',
    full: 'The table is full',
    sit: 'Sit in seat {{seat}}',
  },
  seat: {
    number: '{{seat}}',
    moveFrom: 'Move from seat {{seat}}',
  },
  wait: {
    untilBigBlind: 'Dealt once the big blind comes round',
    youDeal: 'You deal the next hand',
    dealerStarts: 'Waiting for the dealer to start',
    missing: '{{rest}} more and the hand can start',
    seated: '{{seated}} seated',
  },
  table: {
    pot: 'Pot',
    betLabel: 'Bet',
    stackLabel: 'Stack',
    fold: 'Fold',
    folded: 'Folded',
    check: 'Check',
    call: 'Call {{amount}}',
    bet: 'Bet',
    raise: 'Raise',
    allIn: 'All in',
    away: 'Away',
    yourTurn: 'Your turn',
    waitingBigBlind: 'Waiting for the BB',
    seatTurn: 'Seat {{seat}} to act',
  },
  showdown: {
    firstOpen: 'Opens first',
    firstBody:
      'The seat that bet last on the river opens its hand first. When the round checked through, it is the best-placed seat still in the hand. On this hand it is your seat.',
    firstNote: 'The result is out three seconds after everyone has opened.',
    open: 'Open',
    muck: 'Muck',
    stack: 'Stack {{amount}}',
  },
  dealer: {
    code: 'Table code',
    seated: '{{seated}} seated',
  },
  deal: {
    first: 'Deal',
    nextHand: 'Deal the next hand',
    carryOn: 'Carry on',
  },
  leave: {
    label: 'Leave',
    ask: 'Leave the seat?',
    again: 'Press again to leave',
    closeAsk: 'Close the table?',
    closeAgain: 'Press again to close',
    close: 'Close the table',
    lastOut: 'Leaving closes the table',
    lostSeat: 'The seat does not come back',
  },
  away: {
    away: 'Away',
    back: 'Back in',
  },
  busted: {
    title: 'Out of chips',
    kept: 'Your seat is kept',
    revive: 'Buy back in',
    leave: 'Walk away',
  },
  move: {
    title: 'Move seats',
    staying: 'Stay here',
    occupied: 'That seat is taken',
    withdraw: 'Withdraw the request',
    to: 'Move to seat {{seat}}',
    yourTurn: 'It is your turn',
    nextHand: 'From the next hand',
  },
  odds: {
    title: 'Hand odds',
  },
  passkey: {
    title: 'To open a table',
    body: 'This device is given a passkey.',
    bodyNext: 'From next time, this device can open a table.',
    what: 'What a passkey is',
    help: "Opens Google's security centre in a browser",
    continue: 'Continue with a passkey',
  },
  invite: {
    title: 'Call a friend in',
    share: 'Share the link',
    shareText: 'The table code is {{code}}',
    copy: 'Copy the link',
    copied: 'Copied',
    copyFailed: 'Could not copy',
    qrLabel: 'Show the QR for table {{code}}',
    qrCode: "The table's QR code",
  },
  install: {
    label: 'Add to Home Screen',
    add: 'Add',
    share: 'Share',
    stepShare: 'Tap Share in the toolbar.',
    stepAdd: 'Scroll down to "Add to Home Screen".',
    openAsApp:
      'With "Open as web app" it runs full screen; without it you get a shortcut in a tab.',
  },
  stats: {
    title: 'Stats',
    hands: '{{total}} hands',
    wins: '{{wins}} won',
    failed: 'The stats could not be read',
    counting: 'Counting…',
    empty: 'No data yet',
    retry: 'Try again',
    note: 'Hands you play after signing in collect here',
    about: 'About {{name}}',
    vpip: 'VPIP',
    pfr: 'PFR',
    won: 'Won',
    ats: 'ATS',
    threeBet: '3-BET',
    wtsd: 'WTSD',
    wsd: 'WSD',
    wwsf: 'WWSF',
    aggression: 'Aggression',
    folds: 'Folds by street',
    flop: 'Flop',
    turn: 'Turn',
    river: 'River',
    def: {
      vpip: 'Share of hands where you put in chips other than the blinds before the flop',
      pfr: 'Share of hands you raised before the flop',
      won: 'Share of the hands you played that you won',
      ats: 'Share of hands you raised from the cutoff, the button or the small blind with everyone before you folded',
      threeBet: 'Share of hands you re-raised before the flop',
      wtsd: 'Share of hands that saw a flop and went to showdown',
      wsd: 'Share of showdowns you won',
      wwsf: 'Share of the hands that saw a flop and that you won',
      folds: 'Share of the hands you folded on the flop, on the turn and on the river',
      aggression:
        'Share of your actions that were bets or all-ins, folds left out (checks count in the denominator)',
    },
    ideal: {
      vpip: 'Good: 20–30% (around 25%)',
      pfr: 'Good: 16–24% (around 20%) · a gap to VPIP of 2–6pt reads well',
      won: 'It moves with how many are at the table, so there is no target. Only hands played after signing in are counted',
      ats: 'Good: 35–50%',
      threeBet: 'Good: 5–8%',
      wtsd: 'Good: 25–30%',
      wsd: 'Good: 50–60%',
      wwsf: 'Good: 30–35% · read beside WSD above',
      folds: 'Good: 10–20% → 10–15% → 5–10% (falling as the hand goes on)',
      aggression: 'Good: 50–60%',
    },
  },
  afterGame: {
    title: 'Good game',
    body: 'From now on a passkey gets you in',
    create: 'Create an account',
  },
  roomClosed: {
    title: 'The table has closed',
    dealerNote: 'A new table can be opened from home',
  },
  raise: {
    more: 'Add {{chips}}',
    less: 'Remove {{chips}}',
    size: 'size',
    sizing: 'Base {{amount}} · {{multiple}}× the {{basis}}',
  },
  app: {
    joinFailed: 'Could not join',
    joining: 'Joining…',
    reconnecting: 'Connecting',
    inParens: '({{error}})',
  },
  error: {
    createRoom: 'The table could not be opened',
    notDealer: 'This device does not hold the dealer for this table',
    passkey: 'The passkey did not work. Try again',
    seatTaken: 'That seat has been taken',
  },
  room: {
    seatGone: 'Seat {{seat}} has been taken',
  },
}

/** The keys every locale carries: whatever English has. */
export type Translation = typeof en
