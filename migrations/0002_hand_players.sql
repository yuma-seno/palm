-- What one hand did for one player: the raw rows the statistics screen counts.
-- Only a player with an account is recorded, so a guest leaves no row and
-- `user_id` is always a real user. `actions` is the per-street `check`/`call`/
-- `bet`/`allin` counts as JSON, and `chips_won` is the hand's delta, signed.
CREATE TABLE hand_players (
  room_id TEXT NOT NULL,
  hand_no INTEGER NOT NULL,
  played_at INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  seat INTEGER NOT NULL,
  position TEXT NOT NULL,
  vpip INTEGER NOT NULL,
  pfr INTEGER NOT NULL,
  three_bet INTEGER NOT NULL,
  steal_attempt INTEGER NOT NULL,
  saw_flop INTEGER NOT NULL,
  folded_on TEXT,
  went_showdown INTEGER NOT NULL,
  won_showdown INTEGER NOT NULL,
  won_hand INTEGER NOT NULL,
  chips_won INTEGER NOT NULL,
  actions TEXT NOT NULL,
  blinds TEXT NOT NULL
);

-- A player's statistics are their own rows, newest first.
CREATE INDEX hand_players_user_id_played_at ON hand_players (user_id, played_at);
