-- times は {"u0": 1234, …}。キーは「コースの版 + 番号」、値は 1/60 秒単位のクリアタイム
CREATE TABLE players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  times TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX players_updated ON players (updated_at DESC);
