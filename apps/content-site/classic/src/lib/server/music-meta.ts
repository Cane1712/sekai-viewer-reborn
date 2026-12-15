// Music Meta table data: parse `music_metas.json`, join it with the region's songs, then sort,
// filter and page it on the server.

export const MUSIC_META_DIFFICULTY_ORDER = [
  "easy",
  "normal",
  "hard",
  "expert",
  "master",
  "append"
] as const;

export type MusicMetaRecord = {
  musicId: number;
  difficulty: string;
  musicTime: number;
  eventRate: number;
  baseScore: number;
  feverScore: number;
};

export type MusicMetaSong = {
  id: number;
  title: string;
  /** Play level by difficulty name; a difficulty missing here is not on the region's server. */
  levels: ReadonlyMap<string, number | null>;
};

export type MusicMetaRow = MusicMetaRecord & {
  title: string;
  level: number | null;
  noteCount: number | null;
};

export const MUSIC_META_SORT_FIELDS = [
  "music_id",
  "level",
  "music_time",
  "note_count",
  "base_score",
  "fever_score",
  "event_rate"
] as const;
export type MusicMetaSortField = (typeof MUSIC_META_SORT_FIELDS)[number];
export type MusicMetaSortOrder = "asc" | "desc";

export const MUSIC_META_PAGE_SIZES = [10, 20, 50, 100] as const;
export const MUSIC_META_DEFAULT_PAGE_SIZE = 20;
export const MUSIC_META_MAX_QUERY_LENGTH = 100;

export type MusicMetaQuery = {
  sort: MusicMetaSortField;
  order: MusicMetaSortOrder;
  page: number;
  pageSize: number;
  q: string;
};

export const DEFAULT_MUSIC_META_QUERY: MusicMetaQuery = {
  sort: "music_id",
  order: "asc",
  page: 1,
  pageSize: MUSIC_META_DEFAULT_PAGE_SIZE,
  q: ""
};

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** Keeps every well-formed record and drops the rest; the table should not fail on one row. */
export const parseMusicMetaRecords = (payload: unknown): MusicMetaRecord[] => {
  if (!Array.isArray(payload)) return [];
  const records: MusicMetaRecord[] = [];
  for (const entry of payload as unknown[]) {
    if (entry === null || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    if (
      !Number.isSafeInteger(record.music_id) ||
      typeof record.difficulty !== "string" ||
      !isFiniteNumber(record.music_time) ||
      !isFiniteNumber(record.event_rate) ||
      !isFiniteNumber(record.base_score) ||
      !isFiniteNumber(record.fever_score)
    ) {
      continue;
    }
    records.push({
      musicId: record.music_id as number,
      difficulty: record.difficulty,
      musicTime: record.music_time,
      eventRate: record.event_rate,
      baseScore: record.base_score,
      feverScore: record.fever_score
    });
  }
  return records;
};

export const noteCountKey = (musicId: number, difficulty: string): string =>
  `${musicId}:${difficulty}`;

/**
 * Only metas whose song and difficulty exist on the region's server, with the title, play level
 * and (when known) note count added.
 */
export const joinMusicMetas = (
  records: readonly MusicMetaRecord[],
  songs: readonly MusicMetaSong[],
  noteCounts: ReadonlyMap<string, number> | null
): MusicMetaRow[] => {
  const songById = new Map(songs.map((song) => [song.id, song]));
  const rows: MusicMetaRow[] = [];
  for (const record of records) {
    const song = songById.get(record.musicId);
    if (!song || !song.levels.has(record.difficulty)) continue;
    rows.push({
      ...record,
      title: song.title,
      level: song.levels.get(record.difficulty) ?? null,
      noteCount: noteCounts?.get(noteCountKey(record.musicId, record.difficulty)) ?? null
    });
  }
  return rows;
};

const difficultyRank = (difficulty: string): number => {
  const index = (MUSIC_META_DIFFICULTY_ORDER as readonly string[]).indexOf(difficulty);
  return index === -1 ? MUSIC_META_DIFFICULTY_ORDER.length : index;
};

const sortValue = (row: MusicMetaRow, field: MusicMetaSortField): number | null => {
  switch (field) {
    case "music_id":
      return row.musicId;
    case "level":
      return row.level;
    case "music_time":
      return row.musicTime;
    case "note_count":
      return row.noteCount;
    case "base_score":
      return row.baseScore;
    case "fever_score":
      return row.feverScore;
    case "event_rate":
      return row.eventRate;
  }
};

/** Sorts by one column; rows without a value go last in either order, ties by song then difficulty. */
export const sortMusicMetaRows = (
  rows: readonly MusicMetaRow[],
  field: MusicMetaSortField,
  order: MusicMetaSortOrder
): MusicMetaRow[] => {
  const direction = order === "desc" ? -1 : 1;
  return [...rows].sort((left, right) => {
    const a = sortValue(left, field);
    const b = sortValue(right, field);
    if (a !== b) {
      if (a === null) return 1;
      if (b === null) return -1;
      return (a - b) * direction;
    }
    return (
      left.musicId - right.musicId ||
      difficultyRank(left.difficulty) - difficultyRank(right.difficulty)
    );
  });
};

export const filterMusicMetaRowsByTitle = (
  rows: readonly MusicMetaRow[],
  query: string
): MusicMetaRow[] => {
  const needle = query.trim().toLowerCase();
  return needle ? rows.filter((row) => row.title.toLowerCase().includes(needle)) : [...rows];
};

const parsePositiveInt = (value: string | null): number | null => {
  if (value === null || value.length === 0 || value.length > 6) return null;
  for (const char of value) if (char < "0" || char > "9") return null;
  const parsed = Number(value);
  return parsed > 0 ? parsed : null;
};

export const parseMusicMetaQuery = (params: URLSearchParams): MusicMetaQuery => {
  const sort = params.get("sort");
  const order = params.get("order");
  const pageSize = parsePositiveInt(params.get("pageSize"));
  return {
    sort: (MUSIC_META_SORT_FIELDS as readonly string[]).includes(sort ?? "")
      ? (sort as MusicMetaSortField)
      : DEFAULT_MUSIC_META_QUERY.sort,
    order: order === "desc" ? "desc" : "asc",
    page: parsePositiveInt(params.get("page")) ?? 1,
    pageSize:
      pageSize !== null && (MUSIC_META_PAGE_SIZES as readonly number[]).includes(pageSize)
        ? pageSize
        : MUSIC_META_DEFAULT_PAGE_SIZE,
    q: (params.get("q") ?? "").trim().slice(0, MUSIC_META_MAX_QUERY_LENGTH)
  };
};

export type MusicMetaPage = {
  rows: MusicMetaRow[];
  total: number;
  page: number;
  pageCount: number;
};

export const buildMusicMetaPage = (
  rows: readonly MusicMetaRow[],
  query: MusicMetaQuery
): MusicMetaPage => {
  const sorted = sortMusicMetaRows(
    filterMusicMetaRowsByTitle(rows, query.q),
    query.sort,
    query.order
  );
  const pageCount = Math.max(1, Math.ceil(sorted.length / query.pageSize));
  const page = Math.min(query.page, pageCount);
  const start = (page - 1) * query.pageSize;
  return {
    rows: sorted.slice(start, start + query.pageSize),
    total: sorted.length,
    page,
    pageCount
  };
};
