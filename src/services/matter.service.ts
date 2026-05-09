import { db } from '../config/db';
import {
  IUncontestedMatter,
  IAppealMatter,
  IRRIMatter,
  ICreateServiceWeekMatterDTO,
  ICreateRRIMatterDTO,
  IUpdateMatterDTO,
  IOutcomeCount,
  IStationCount,
  IAnalyticsSummary,
  IPerStationBreakdown,
  IJudgeDailyReturn,
  IJudgePeriodSummary,
  MatterStatus,
  SessionType,
} from '../interfaces/matter.interface';

// ─── INTERNAL HELPERS ─────────────────────────────────────────────────────────

const buildSetClause = (
  updateData: Record<string, unknown>
): { setClause: string; values: unknown[] } => {
  const fields = Object.keys(updateData);
  if (fields.length === 0) throw new Error('No fields provided for update');

  const setClause = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
  const values    = Object.values(updateData);
  return { setClause, values };
};

// ─── SERVICE ──────────────────────────────────────────────────────────────────

export const matterService = {

  // ── UNCONTESTED MATTERS ───────────────────────────────────────────────────

  createUncontested: async (
    data: ICreateServiceWeekMatterDTO,
    userId: number,
  ): Promise<IUncontestedMatter> => {
    const query = `
      INSERT INTO uncontested_matters (
        station, judge, hearing_date, court_assistant,
        case_number, citation, nature, activity,
        outcome, next_hearing_date, remarks, created_by, status
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'pending')
      RETURNING *;
    `;
    const { rows } = await db.query(query, [
      data.station, data.judge, data.hearing_date, data.court_assistant,
      data.case_number, data.citation, data.nature, data.activity,
      data.outcome, data.next_hearing_date ?? null, data.remarks ?? null, userId,
    ]);
    return rows[0];
  },

  getAllUncontested: async (filters: {
  station?:    string;
  outcome?:    string;
  status?:     MatterStatus;
  search?:     string;
  created_by?: number;        // ← add
}): Promise<IUncontestedMatter[]> => {
  const conditions: string[] = [];
  const values: unknown[]    = [];
  let idx = 1;

  if (filters.station)    { conditions.push(`station    = $${idx++}`); values.push(filters.station); }
  if (filters.created_by) { conditions.push(`created_by = $${idx++}`); values.push(filters.created_by); } // ← add
  if (filters.outcome)    { conditions.push(`outcome    = $${idx++}`); values.push(filters.outcome); }
  if (filters.status)     { conditions.push(`status     = $${idx++}`); values.push(filters.status); }
  if (filters.search) {
    conditions.push(`(case_number ILIKE $${idx} OR citation ILIKE $${idx})`);
    values.push(`%${filters.search}%`);
    idx++;
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT * FROM uncontested_matters ${where} ORDER BY hearing_date DESC, created_at DESC;`,
    values,
  );
  return rows;
},

  getUncontestedById: async (id: number): Promise<IUncontestedMatter | null> => {
    const { rows } = await db.query(
      'SELECT * FROM uncontested_matters WHERE id = $1;',
      [id],
    );
    return rows[0] ?? null;
  },

  updateUncontested: async (
    id: number,
    updateData: IUpdateMatterDTO,
  ): Promise<IUncontestedMatter> => {
    const { setClause, values } = buildSetClause(updateData as Record<string, unknown>);
    const { rows } = await db.query(
      `UPDATE uncontested_matters SET ${setClause}, updated_at = NOW() WHERE id = $1 RETURNING *;`,
      [id, ...values],
    );
    return rows[0];
  },

  deleteUncontested: async (id: number): Promise<void> => {
    await db.query('DELETE FROM uncontested_matters WHERE id = $1;', [id]);
  },

  approveUncontested: async (id: number): Promise<IUncontestedMatter> => {
    const { rows } = await db.query(
      `UPDATE uncontested_matters
       SET status = 'approved', rejection_reason = NULL, updated_at = NOW()
       WHERE id = $1 RETURNING *;`,
      [id],
    );
    return rows[0];
  },

  rejectUncontested: async (id: number, reason: string): Promise<IUncontestedMatter> => {
    const { rows } = await db.query(
      `UPDATE uncontested_matters
       SET status = 'rejected', rejection_reason = $2, updated_at = NOW()
       WHERE id = $1 RETURNING *;`,
      [id, reason],
    );
    return rows[0];
  },

  resubmitUncontested: async (
    id: number,
    updateData: IUpdateMatterDTO,
  ): Promise<IUncontestedMatter> => {
    // Merge corrections with status reset — strip any status/rejection fields
    // the clerk may have tried to send, then force the reset values
    const { status: _s, rejection_reason: _r, ...safeData } = updateData as IUpdateMatterDTO & {
      status?: unknown; rejection_reason?: unknown;
    };

    const payload = {
      ...safeData,
      status:           'pending',
      rejection_reason: null,
    };

    const { setClause, values } = buildSetClause(payload as Record<string, unknown>);
    const { rows } = await db.query(
      `UPDATE uncontested_matters SET ${setClause}, updated_at = NOW() WHERE id = $1 RETURNING *;`,
      [id, ...values],
    );
    return rows[0];
  },

  // ── P&A APPEAL MATTERS ────────────────────────────────────────────────────

  createAppeal: async (
    data: ICreateServiceWeekMatterDTO,
    userId: number,
  ): Promise<IAppealMatter> => {
    const query = `
      INSERT INTO appeal_matters (
        station, judge, hearing_date, court_assistant,
        case_number, citation, nature, activity,
        outcome, next_hearing_date, remarks, created_by, status
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'pending')
      RETURNING *;
    `;
    const { rows } = await db.query(query, [
      data.station, data.judge, data.hearing_date, data.court_assistant,
      data.case_number, data.citation, data.nature, data.activity,
      data.outcome, data.next_hearing_date ?? null, data.remarks ?? null, userId,
    ]);
    return rows[0];
  },

  getAllAppeals: async (filters: {
  station?:    string;
  outcome?:    string;
  status?:     MatterStatus;
  search?:     string;
  created_by?: number;        // ← add
}): Promise<IAppealMatter[]> => {
  const conditions: string[] = [];
  const values: unknown[]    = [];
  let idx = 1;

  if (filters.station)    { conditions.push(`station    = $${idx++}`); values.push(filters.station); }
  if (filters.created_by) { conditions.push(`created_by = $${idx++}`); values.push(filters.created_by); } // ← add
  if (filters.outcome)    { conditions.push(`outcome    = $${idx++}`); values.push(filters.outcome); }
  if (filters.status)     { conditions.push(`status     = $${idx++}`); values.push(filters.status); }
  if (filters.search) {
    conditions.push(`(case_number ILIKE $${idx} OR citation ILIKE $${idx})`);
    values.push(`%${filters.search}%`);
    idx++;
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT * FROM appeal_matters ${where} ORDER BY hearing_date DESC, created_at DESC;`,
    values,
  );
  return rows;
},

  getAppealById: async (id: number): Promise<IAppealMatter | null> => {
    const { rows } = await db.query(
      'SELECT * FROM appeal_matters WHERE id = $1;',
      [id],
    );
    return rows[0] ?? null;
  },

  updateAppeal: async (
    id: number,
    updateData: IUpdateMatterDTO,
  ): Promise<IAppealMatter> => {
    const { setClause, values } = buildSetClause(updateData as Record<string, unknown>);
    const { rows } = await db.query(
      `UPDATE appeal_matters SET ${setClause}, updated_at = NOW() WHERE id = $1 RETURNING *;`,
      [id, ...values],
    );
    return rows[0];
  },

  deleteAppeal: async (id: number): Promise<void> => {
    await db.query('DELETE FROM appeal_matters WHERE id = $1;', [id]);
  },

  approveAppeal: async (id: number): Promise<IAppealMatter> => {
    const { rows } = await db.query(
      `UPDATE appeal_matters
       SET status = 'approved', rejection_reason = NULL, updated_at = NOW()
       WHERE id = $1 RETURNING *;`,
      [id],
    );
    return rows[0];
  },

  rejectAppeal: async (id: number, reason: string): Promise<IAppealMatter> => {
    const { rows } = await db.query(
      `UPDATE appeal_matters
       SET status = 'rejected', rejection_reason = $2, updated_at = NOW()
       WHERE id = $1 RETURNING *;`,
      [id, reason],
    );
    return rows[0];
  },

  resubmitAppeal: async (
    id: number,
    updateData: IUpdateMatterDTO,
  ): Promise<IAppealMatter> => {
    const { status: _s, rejection_reason: _r, ...safeData } = updateData as IUpdateMatterDTO & {
      status?: unknown; rejection_reason?: unknown;
    };

    const payload = { ...safeData, status: 'pending', rejection_reason: null };
    const { setClause, values } = buildSetClause(payload as Record<string, unknown>);
    const { rows } = await db.query(
      `UPDATE appeal_matters SET ${setClause}, updated_at = NOW() WHERE id = $1 RETURNING *;`,
      [id, ...values],
    );
    return rows[0];
  },

  // ── RRI MATTERS ───────────────────────────────────────────────────────────

  createRRIMatter: async (
    data: ICreateRRIMatterDTO,
    userId: number,
  ): Promise<IRRIMatter> => {
    const query = `
      INSERT INTO rri_matters (
        station, judge, hearing_date, court_assistant,
        case_number, citation, nature, activity,
        outcome, next_hearing_date, remarks,
        related_matter_id, created_by, status
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'pending')
      RETURNING *;
    `;
    const { rows } = await db.query(query, [
      data.station, data.judge, data.hearing_date, data.court_assistant,
      data.case_number, data.citation, data.nature, data.activity,
      data.outcome, data.next_hearing_date ?? null, data.remarks ?? null,
      data.related_matter_id ?? null, userId,
    ]);
    return rows[0];
  },

  getAllRRIMatters: async (filters: {
  station?:    string;
  judge?:      string;
  outcome?:    string;
  status?:     MatterStatus;
  search?:     string;
  date?:       string;
  created_by?: number;        // ← add
}): Promise<IRRIMatter[]> => {
  const conditions: string[] = [];
  const values: unknown[]    = [];
  let idx = 1;

  if (filters.station)    { conditions.push(`station            = $${idx++}`); values.push(filters.station); }
  if (filters.created_by) { conditions.push(`created_by         = $${idx++}`); values.push(filters.created_by); } // ← add
  if (filters.judge)      { conditions.push(`judge              = $${idx++}`); values.push(filters.judge); }
  if (filters.outcome)    { conditions.push(`outcome            = $${idx++}`); values.push(filters.outcome); }
  if (filters.status)     { conditions.push(`status             = $${idx++}`); values.push(filters.status); }
  if (filters.date)       { conditions.push(`hearing_date::date = $${idx++}`); values.push(filters.date); }
  if (filters.search) {
    conditions.push(`(case_number ILIKE $${idx} OR citation ILIKE $${idx})`);
    values.push(`%${filters.search}%`);
    idx++;
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT * FROM rri_matters ${where} ORDER BY hearing_date DESC, created_at DESC;`,
    values,
  );
  return rows;
},

  getRRIMatterById: async (id: number): Promise<IRRIMatter | null> => {
    const { rows } = await db.query(
      'SELECT * FROM rri_matters WHERE id = $1;',
      [id],
    );
    return rows[0] ?? null;
  },

  updateRRIMatter: async (
    id: number,
    updateData: IUpdateMatterDTO,
  ): Promise<IRRIMatter> => {
    const { setClause, values } = buildSetClause(updateData as Record<string, unknown>);
    const { rows } = await db.query(
      `UPDATE rri_matters SET ${setClause}, updated_at = NOW() WHERE id = $1 RETURNING *;`,
      [id, ...values],
    );
    return rows[0];
  },

  deleteRRIMatter: async (id: number): Promise<void> => {
    await db.query('DELETE FROM rri_matters WHERE id = $1;', [id]);
  },

  approveRRIMatter: async (id: number): Promise<IRRIMatter> => {
    const { rows } = await db.query(
      `UPDATE rri_matters
       SET status = 'approved', rejection_reason = NULL, updated_at = NOW()
       WHERE id = $1 RETURNING *;`,
      [id],
    );
    return rows[0];
  },

  rejectRRIMatter: async (id: number, reason: string): Promise<IRRIMatter> => {
    const { rows } = await db.query(
      `UPDATE rri_matters
       SET status = 'rejected', rejection_reason = $2, updated_at = NOW()
       WHERE id = $1 RETURNING *;`,
      [id, reason],
    );
    return rows[0];
  },

  resubmitRRIMatter: async (
    id: number,
    updateData: IUpdateMatterDTO,
  ): Promise<IRRIMatter> => {
    const { status: _s, rejection_reason: _r, ...safeData } = updateData as IUpdateMatterDTO & {
      status?: unknown; rejection_reason?: unknown;
    };

    const payload = { ...safeData, status: 'pending', rejection_reason: null };
    const { setClause, values } = buildSetClause(payload as Record<string, unknown>);
    const { rows } = await db.query(
      `UPDATE rri_matters SET ${setClause}, updated_at = NOW() WHERE id = $1 RETURNING *;`,
      [id, ...values],
    );
    return rows[0];
  },

  // ── CAUSE LIST CROSS-CHECK ────────────────────────────────────────────────

  checkCauseList: async (
    caseNumbers: string[],
    filters: {
      station?: string;
      session_type?: SessionType;
      table?: 'uncontested' | 'appeal';
    },
  ): Promise<Set<string>> => {
    if (caseNumbers.length === 0) return new Set();

    const lower        = caseNumbers.map((c) => c.toLowerCase());
    const placeholders = lower.map((_, i) => `$${i + 1}`).join(', ');

    let idx = lower.length + 1;
    const extraValues: unknown[] = [];

    const stationFilter = (): string => {
      if (!filters.station) return '';
      extraValues.push(filters.station);
      return `AND LOWER(station) = LOWER($${idx++})`;
    };

    const includeUncontested =
      !filters.session_type ||
      (filters.session_type === 'service_week' && (!filters.table || filters.table === 'uncontested'));

    const includeAppeal =
      !filters.session_type ||
      (filters.session_type === 'service_week' && (!filters.table || filters.table === 'appeal'));

    const includeRRI = !filters.session_type || filters.session_type === 'rri';

    const selects: string[] = [];

    if (includeUncontested) {
      selects.push(`
        SELECT LOWER(case_number) AS case_number
        FROM uncontested_matters
        WHERE LOWER(case_number) IN (${placeholders}) ${stationFilter()}
      `);
    }
    if (includeAppeal) {
      selects.push(`
        SELECT LOWER(case_number) AS case_number
        FROM appeal_matters
        WHERE LOWER(case_number) IN (${placeholders}) ${stationFilter()}
      `);
    }
    if (includeRRI) {
      selects.push(`
        SELECT LOWER(case_number) AS case_number
        FROM rri_matters
        WHERE LOWER(case_number) IN (${placeholders}) ${stationFilter()}
      `);
    }

    if (selects.length === 0) return new Set();

    const allValues = [
      ...Array(selects.length).fill(lower).flat(),
      ...extraValues,
    ];

    const { rows } = await db.query(selects.join(' UNION '), allValues);
    return new Set(rows.map((r: { case_number: string }) => r.case_number));
  },

  // ── ANALYTICS ─────────────────────────────────────────────────────────────

  getAnalyticsSummary: async (): Promise<IAnalyticsSummary> => {
    const { rows } = await db.query(`
      SELECT
        (SELECT COUNT(*) FROM uncontested_matters)                                AS total_uncontested,
        (SELECT COUNT(*) FROM appeal_matters)                                     AS total_appeals,
        (SELECT COUNT(*) FROM rri_matters)                                        AS total_rri_matters,
        (SELECT COUNT(*) FROM uncontested_matters WHERE outcome = 'Grant Confirmed') +
        (SELECT COUNT(*) FROM appeal_matters       WHERE outcome = 'Grant Confirmed') +
        (SELECT COUNT(*) FROM rri_matters           WHERE outcome = 'Grant Confirmed') AS total_confirmed,
        (SELECT COUNT(*) FROM uncontested_matters WHERE outcome = 'Matter Adjourned') +
        (SELECT COUNT(*) FROM appeal_matters       WHERE outcome = 'Matter Adjourned') +
        (SELECT COUNT(*) FROM rri_matters           WHERE outcome = 'Matter Adjourned') AS total_adjourned,
        (SELECT COUNT(*) FROM uncontested_matters WHERE outcome = 'Withdrawn') +
        (SELECT COUNT(*) FROM appeal_matters       WHERE outcome = 'Withdrawn') +
        (SELECT COUNT(*) FROM rri_matters           WHERE outcome = 'Withdrawn')        AS total_withdrawn,
        (SELECT COUNT(*) FROM uncontested_matters WHERE outcome = 'Dismissed') +
        (SELECT COUNT(*) FROM appeal_matters       WHERE outcome = 'Dismissed') +
        (SELECT COUNT(*) FROM rri_matters           WHERE outcome = 'Dismissed')        AS total_dismissed,
        (SELECT COUNT(DISTINCT station) FROM (
          SELECT station FROM uncontested_matters
          UNION SELECT station FROM appeal_matters
          UNION SELECT station FROM rri_matters
        ) s)                                                                       AS total_stations,
        (SELECT COUNT(DISTINCT judge) FROM (
          SELECT judge FROM uncontested_matters
          UNION SELECT judge FROM appeal_matters
          UNION SELECT judge FROM rri_matters
        ) j)                                                                       AS total_judges;
    `);
    return rows[0];
  },

  getOutcomeBreakdown: async (
    sessionType: SessionType,
    table?: 'uncontested' | 'appeal',
  ): Promise<IOutcomeCount[]> => {
    const tableName =
      sessionType === 'rri'
        ? 'rri_matters'
        : table === 'appeal'
          ? 'appeal_matters'
          : 'uncontested_matters';

    const { rows } = await db.query(`
      SELECT outcome, COUNT(*) AS count
      FROM ${tableName}
      GROUP BY outcome
      ORDER BY count DESC;
    `);
    return rows;
  },

  getStationBreakdown: async (sessionType: SessionType): Promise<IStationCount[]> => {
    const query =
      sessionType === 'rri'
        ? `SELECT station, COUNT(*) AS count FROM rri_matters GROUP BY station ORDER BY count DESC;`
        : `SELECT station, COUNT(*) AS count
           FROM (
             SELECT station FROM uncontested_matters
             UNION ALL
             SELECT station FROM appeal_matters
           ) combined
           GROUP BY station ORDER BY count DESC;`;

    const { rows } = await db.query(query);
    return rows;
  },

  getPerStationBreakdown: async (): Promise<IPerStationBreakdown[]> => {
    const { rows } = await db.query(`
      SELECT
        station,
        SUM(CASE WHEN src = 'uncontested' THEN 1 ELSE 0 END) AS uncontested_count,
        SUM(CASE WHEN src = 'appeal'      THEN 1 ELSE 0 END) AS appeal_count,
        SUM(CASE WHEN src = 'rri'         THEN 1 ELSE 0 END) AS rri_count,
        SUM(CASE WHEN outcome = 'Grant Confirmed'  THEN 1 ELSE 0 END) AS confirmed,
        SUM(CASE WHEN outcome = 'Matter Adjourned' THEN 1 ELSE 0 END) AS adjourned,
        SUM(CASE WHEN outcome = 'Withdrawn'        THEN 1 ELSE 0 END) AS withdrawn,
        SUM(CASE WHEN outcome = 'Dismissed'        THEN 1 ELSE 0 END) AS dismissed
      FROM (
        SELECT station, outcome, 'uncontested' AS src FROM uncontested_matters
        UNION ALL
        SELECT station, outcome, 'appeal'      AS src FROM appeal_matters
        UNION ALL
        SELECT station, outcome, 'rri'         AS src FROM rri_matters
      ) combined
      GROUP BY station
      ORDER BY (
        SUM(CASE WHEN src = 'uncontested' THEN 1 ELSE 0 END) +
        SUM(CASE WHEN src = 'appeal'      THEN 1 ELSE 0 END) +
        SUM(CASE WHEN src = 'rri'         THEN 1 ELSE 0 END)
      ) DESC;
    `);
    return rows;
  },

  getJudgeDailyReturn: async (filters: {
    judge?: string;
    date: string;
    session_type: SessionType;
  }): Promise<IJudgeDailyReturn[]> => {
    const tableName =
      filters.session_type === 'rri'
        ? 'rri_matters'
        : `(SELECT * FROM uncontested_matters UNION ALL SELECT * FROM appeal_matters) sw`;

    const conditions = [`hearing_date::date = $1`];
    const values: unknown[] = [filters.date];

    if (filters.judge) {
      conditions.push(`judge = $2`);
      values.push(filters.judge);
    }

    const { rows } = await db.query(`
      SELECT
        judge,
        hearing_date::date                                             AS hearing_date,
        COUNT(*)                                                       AS total_matters,
        SUM(CASE WHEN outcome = 'Grant Confirmed'  THEN 1 ELSE 0 END) AS grant_confirmed,
        SUM(CASE WHEN outcome = 'Matter Adjourned' THEN 1 ELSE 0 END) AS adjourned,
        SUM(CASE WHEN outcome = 'Withdrawn'        THEN 1 ELSE 0 END) AS withdrawn,
        SUM(CASE WHEN outcome = 'Dismissed'        THEN 1 ELSE 0 END) AS dismissed
      FROM ${tableName}
      WHERE ${conditions.join(' AND ')}
      GROUP BY judge, hearing_date::date
      ORDER BY judge;
    `, values);
    return rows;
  },

  getJudgePeriodSummary: async (filters: {
    judge?: string;
    station?: string;
    session_type: SessionType;
  }): Promise<IJudgePeriodSummary[]> => {
    const conditions: string[] = [];
    const values: unknown[]    = [];
    let idx = 1;

    if (filters.judge)   { conditions.push(`judge   = $${idx++}`); values.push(filters.judge); }
    if (filters.station) { conditions.push(`station = $${idx++}`); values.push(filters.station); }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    if (filters.session_type === 'rri') {
      const { rows } = await db.query(`
        SELECT
          judge, station,
          COUNT(DISTINCT COALESCE(related_matter_id, id))               AS total_matters,
          SUM(CASE WHEN outcome = 'Grant Confirmed'  THEN 1 ELSE 0 END) AS grant_confirmed,
          SUM(CASE WHEN outcome = 'Matter Adjourned' THEN 1 ELSE 0 END) AS adjourned,
          SUM(CASE WHEN outcome = 'Withdrawn'        THEN 1 ELSE 0 END) AS withdrawn,
          SUM(CASE WHEN outcome = 'Dismissed'        THEN 1 ELSE 0 END) AS dismissed
        FROM rri_matters ${where}
        GROUP BY judge, station
        ORDER BY judge, station;
      `, values);
      return rows;
    }

    const { rows } = await db.query(`
      SELECT
        judge, station,
        COUNT(*)                                                        AS total_matters,
        SUM(CASE WHEN outcome = 'Grant Confirmed'  THEN 1 ELSE 0 END)  AS grant_confirmed,
        SUM(CASE WHEN outcome = 'Matter Adjourned' THEN 1 ELSE 0 END)  AS adjourned,
        SUM(CASE WHEN outcome = 'Withdrawn'        THEN 1 ELSE 0 END)  AS withdrawn,
        SUM(CASE WHEN outcome = 'Dismissed'        THEN 1 ELSE 0 END)  AS dismissed
      FROM (
        SELECT judge, station, outcome FROM uncontested_matters
        UNION ALL
        SELECT judge, station, outcome FROM appeal_matters
      ) sw ${where}
      GROUP BY judge, station
      ORDER BY judge, station;
    `, values);
    return rows;
  },
};