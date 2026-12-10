-- A fold can only be taken on a street that was dealt, so the turn and river
-- fold rates are taken over the hands those streets reached. The row keeps the
-- last street the hand dealt: a hand that ended on the flop puts nobody into
-- the turn's or the river's denominators, winner or not. Existing rows say
-- preflop, which shrinks every denominator it appears in and never grows one.
ALTER TABLE hand_players ADD COLUMN last_street TEXT NOT NULL DEFAULT 'preflop';
