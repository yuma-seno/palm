-- A raise is measured against the chance to make one, and the row only records
-- the act. A player who was never raised into had no 3-bet to take, and one who
-- was raised into had nobody to steal from — counting either against every hand
-- played turns the rate into something the ideal ranges do not describe.
ALTER TABLE hand_players ADD COLUMN three_bet_opportunity INTEGER NOT NULL DEFAULT 0;
ALTER TABLE hand_players ADD COLUMN steal_opportunity INTEGER NOT NULL DEFAULT 0;
