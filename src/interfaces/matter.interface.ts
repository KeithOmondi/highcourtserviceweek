/**
 * Shared enums & interfaces for the High Court Service Week & RRI Reporting Portal.
 *
 * session_type discriminates between the two modes:
 *   - 'service_week' → Uncontested matters & Succession P&A Appeals
 *   - 'rri'          → Regional Resident Judge appeals from selected stations
 */

// ─── SESSION TYPE ────────────────────────────────────────────────────────────

export type SessionType = 'service_week' | 'rri';

// ─── MATTER NATURE ───────────────────────────────────────────────────────────

/**
 * Service Week — four specific dropdown options (Hon. Clara, 22:20).
 */
export type ServiceWeekNature =
  | 'Uncontested Confirmation'
  | 'Application for Rectification'
  | 'Succession Appeal'
  | 'Adoption of Succession Mediation File';

/**
 * RRI — what the matter is coming up for on that sitting day.
 * Replaces "nature of matter" for RRI sessions (Hon. Clara, 22:04).
 */
export type RRINature =
  | 'Ruling'
  | 'Judgment'
  | 'Mention'
  | 'Hearing'
  | 'Directions';

/** Union used wherever either session type can be stored. */
export type MatterNature = ServiceWeekNature | RRINature;

// ─── APPROVAL STATUS ─────────────────────────────────────────────────────────

export type MatterStatus = 'pending' | 'approved' | 'rejected';

// ─── OUTCOMES ────────────────────────────────────────────────────────────────

/**
 * Exactly four outcomes — no more, no less (Hon. Clara, 21:47).
 */
export type MatterOutcome =
  | 'Grant Confirmed'
  | 'Matter Adjourned'
  | 'Withdrawn'
  | 'Dismissed';

// ─── CORE MATTER ─────────────────────────────────────────────────────────────

/**
 * Base fields shared by every matter regardless of session type or nature.
 * Both the uncontested and appeal tables share this shape.
 */
interface IBaseMatter {
  id: number;
  session_type: SessionType;        // Determines which portal mode recorded this
  station: string;
  judge: string;
  hearing_date: Date;
  court_assistant: string;
  case_number: string;
  citation: string;
  nature: MatterNature;             // Dropdown selection — varies by session_type
  activity: string;                 // What happened / what it came up for
  outcome: MatterOutcome;
  next_hearing_date?: Date | null;  // Mandatory when outcome = 'Matter Adjourned'
  remarks?: string | null;
  status: MatterStatus;             // pending → approved → (rejected → resubmit)
  rejection_reason?: string | null; // Set by DR when rejecting; cleared on resubmit
  created_by: number;               // FK → users.id
  created_at?: Date;
  updated_at?: Date;
}

/**
 * Service Week — Uncontested Matters table row.
 * nature is restricted to ServiceWeekNature at the app layer.
 */
export interface IUncontestedMatter extends IBaseMatter {
  session_type: 'service_week';
  nature: ServiceWeekNature;
}

/**
 * Service Week — P&A Appeals table row.
 * nature is restricted to ServiceWeekNature at the app layer.
 */
export interface IAppealMatter extends IBaseMatter {
  session_type: 'service_week';
  nature: ServiceWeekNature;
}

/**
 * RRI — appeal matters from selected stations only.
 * nature represents what the matter is listed for (replaces SW nature dropdown).
 * station is restricted to the approved RRI station list at the app layer.
 */
export interface IRRIMatter extends IBaseMatter {
  session_type: 'rri';
  nature: RRINature;
  /**
   * RRI matters can appear on multiple days with different outcomes.
   * A case heard today and given a mention on Monday then judgment later
   * is ONE case — related_matter_id links the subsequent sitting back to
   * the original entry instead of creating a duplicate (Hon. Clara, 22:06).
   */
  related_matter_id?: number | null; // FK → rri_matters.id (self-referencing)
}

// ─── DTOs ────────────────────────────────────────────────────────────────────

/**
 * Payload for creating a Service Week matter.
 * `table` routes the controller to the correct DB table.
 */
export interface ICreateServiceWeekMatterDTO {
  session_type: 'service_week';
  table: 'uncontested' | 'appeal';  // Which SW table to write to
  station: string;
  judge: string;
  hearing_date: string;             // ISO date string from client
  court_assistant: string;
  case_number: string;
  citation: string;
  nature: ServiceWeekNature;
  activity: string;
  outcome: MatterOutcome;
  next_hearing_date?: string | null;
  remarks?: string | null;
}

/**
 * Payload for creating an RRI matter.
 */
export interface ICreateRRIMatterDTO {
  session_type: 'rri';
  station: string;                  // Must be in the approved RRI station list
  judge: string;
  hearing_date: string;
  court_assistant: string;
  case_number: string;
  citation: string;
  nature: RRINature;
  activity: string;
  outcome: MatterOutcome;
  next_hearing_date?: string | null;
  remarks?: string | null;
  related_matter_id?: number | null;
}

/** Discriminated union — controller narrows on session_type. */
export type ICreateMatterDTO = ICreateServiceWeekMatterDTO | ICreateRRIMatterDTO;

/**
 * Partial update DTO — all fields optional.
 * Controller re-validates adjournment rule after merging with existing record.
 */
export interface IUpdateMatterDTO {
  station?: string;
  judge?: string;
  hearing_date?: string;
  court_assistant?: string;
  case_number?: string;
  citation?: string;
  nature?: MatterNature;
  activity?: string;
  outcome?: MatterOutcome;
  next_hearing_date?: string | null;
  remarks?: string | null;
  related_matter_id?: number | null; // RRI only — ignored for SW updates
  // Approval — DR sets these; clerk cannot send them
  status?: MatterStatus;
  rejection_reason?: string | null;
}

// ─── CAUSE LIST ───────────────────────────────────────────────────────────────

/**
 * Payload for the cause list cross-check endpoint.
 * Clerks upload the cause list; system flags which matters have no data entry.
 */
export interface ICauseListCheckRequest {
  case_numbers: string[];
  station?: string;
  session_type?: SessionType;
  table?: 'uncontested' | 'appeal'; // Only relevant for service_week
}

export interface ICauseListCheckResult {
  case_number: string;
  entered: boolean;
}

export interface ICauseListCheckResponse {
  summary: {
    total: number;
    entered: number;
    missing: number;
  };
  data: ICauseListCheckResult[];
}

// ─── ANALYTICS ───────────────────────────────────────────────────────────────

export interface IOutcomeCount {
  outcome: MatterOutcome;
  count: string; // pg returns numeric aggregates as strings
}

export interface IStationCount {
  station: string;
  count: string;
}

/**
 * Per-judge daily return — supports RRI daily extraction per judge (Hon. Clara, 22:07).
 */
export interface IJudgeDailyReturn {
  judge: string;
  hearing_date: string;             // ISO date string
  total_matters: string;
  grant_confirmed: string;
  adjourned: string;
  withdrawn: string;
  dismissed: string;
}

/**
 * Per-judge aggregate over an entire RRI / Service Week period.
 */
export interface IJudgePeriodSummary {
  judge: string;
  station: string;
  total_matters: string;            // Unique cases — related_matter_id collapses duplicates
  grant_confirmed: string;
  adjourned: string;
  withdrawn: string;
  dismissed: string;
}

/**
 * High-level summary card — covers both session types.
 */
export interface IAnalyticsSummary {
  // Service Week
  total_uncontested: string;
  total_appeals: string;
  // RRI
  total_rri_matters: string;
  // Shared outcomes
  total_confirmed: string;
  total_adjourned: string;
  total_withdrawn: string;
  total_dismissed: string;
  // Dimensions
  total_stations: string;
  total_judges: string;
}

/**
 * Per-station card that powers the analytics dashboard.
 * Shows both SW and RRI counts side by side for a given station.
 */
export interface IPerStationBreakdown {
  station: string;
  uncontested_count: string;
  appeal_count: string;
  rri_count: string;
  confirmed: string;
  adjourned: string;
  withdrawn: string;
  dismissed: string;
}