import { Request, Response } from 'express';
import { catchAsync } from '../utils/catchAsync';
import { ApiError } from '../utils/ApiError';
import { matterService } from '../services/matter.service';
import { userService } from '../services/user.service';
import { sendRejectionMail } from '../utils/sendMail';
import { UserRole } from '../config/roles';
import {
  ICreateMatterDTO,
  ICreateServiceWeekMatterDTO,
  ICreateRRIMatterDTO,
  IUpdateMatterDTO,
  MatterOutcome,
  ServiceWeekNature,
  RRINature,
  SessionType,
  MatterStatus,
} from '../interfaces/matter.interface';

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
    role: UserRole;
    email: string;
    station: string | null;
  };
}

// ─── CONSTANTS ───────────────────────────────────────────────────────────────

const VALID_OUTCOMES: MatterOutcome[] = [
  'Grant Confirmed',
  'Matter Adjourned',
  'Withdrawn',
  'Dismissed',
];

const VALID_SW_NATURES: ServiceWeekNature[] = [
  'Uncontested Confirmation',
  'Application for Rectification',
  'Succession Appeal',
  'Adoption of Succession Mediation File',
];

const VALID_RRI_NATURES: RRINature[] = [
  'Ruling',
  'Judgment',
  'Mention',
  'Hearing',
  'Directions',
];

const TABLE_SLUG: Record<'uncontested' | 'appeal' | 'rri', string> = {
  uncontested: 'uncontested',
  appeal:      'appeals',
  rri:         'rri',
};

// ─── SCOPE HELPER ────────────────────────────────────────────────────────────

/**
 * Resolves the correct filters based on the caller's role.
 * 
 * Role-based access:
 *   court_assistant → only their own entries (created_by = their id)
 *   dr              → ALL matters (no restrictions) but can optionally filter by station
 *   admin           → ALL matters (no restrictions) but can optionally filter by station
 */
const resolveScope = (
  authReq: AuthenticatedRequest,
  queryStation?: string,
): { station?: string; created_by?: number } => {
  const { role, id } = authReq.user;

  switch (role) {
    case 'court_assistant':
      // Court assistants: only their own entries
      return { created_by: Number(id) };

    case 'dr':
      // DRs: see ALL matters (no filter)
      // Optional: allow DR to filter by station if query param provided
      if (queryStation) {
        return { station: queryStation };
      }
      return {};

    case 'admin':
      // Admins: see ALL matters, optional station filter
      if (queryStation) {
        return { station: queryStation };
      }
      return {};

    default:
      return {};
  }
};

// ─── SHARED VALIDATION HELPERS ───────────────────────────────────────────────

const validateBaseFields = (body: Record<string, unknown>): void => {
  const required = [
    'station', 'judge', 'hearing_date', 'court_assistant',
    'case_number', 'citation', 'nature', 'activity', 'outcome',
  ];

  for (const field of required) {
    if (!body[field]) {
      throw new ApiError(400, `${field.replace(/_/g, ' ')} is required`);
    }
  }

  if (!VALID_OUTCOMES.includes(body.outcome as MatterOutcome)) {
    throw new ApiError(400, `outcome must be one of: ${VALID_OUTCOMES.join(', ')}`);
  }

  if (body.outcome === 'Matter Adjourned' && !body.next_hearing_date) {
    throw new ApiError(400, 'next_hearing_date is required when outcome is "Matter Adjourned"');
  }
};

const validateServiceWeekPayload = (body: ICreateServiceWeekMatterDTO): void => {
  if (!['uncontested', 'appeal'].includes(body.table)) {
    throw new ApiError(400, 'table must be "uncontested" or "appeal" for service_week matters');
  }

  if (!VALID_SW_NATURES.includes(body.nature)) {
    throw new ApiError(400, `nature for service_week must be one of: ${VALID_SW_NATURES.join(', ')}`);
  }
};

const validateRRIPayload = (body: ICreateRRIMatterDTO): void => {
  if (!VALID_RRI_NATURES.includes(body.nature)) {
    throw new ApiError(400, `nature for rri must be one of: ${VALID_RRI_NATURES.join(', ')}`);
  }

  if (
    body.related_matter_id !== undefined &&
    body.related_matter_id !== null &&
    (!Number.isInteger(body.related_matter_id) || body.related_matter_id < 1)
  ) {
    throw new ApiError(400, 'related_matter_id must be a positive integer');
  }
};

const validateAdjournmentOnUpdate = (
  updateData: IUpdateMatterDTO,
  existing: { outcome: string; next_hearing_date?: Date | null },
): void => {
  const resolvedOutcome  = updateData.outcome ?? existing.outcome;
  const resolvedNextDate = updateData.next_hearing_date ?? existing.next_hearing_date;

  if (resolvedOutcome === 'Matter Adjourned' && !resolvedNextDate) {
    throw new ApiError(400, 'next_hearing_date is required when outcome is "Matter Adjourned"');
  }

  if (updateData.outcome && updateData.outcome !== 'Matter Adjourned') {
    updateData.next_hearing_date = null;
  }
};

// ─── APPROVAL HELPERS ────────────────────────────────────────────────────────

const notifyClerkOfRejection = async (
  createdBy: number,
  caseNumber: string,
  citation: string,
  rejectionReason: string,
  tableSlug: string,
  matterId: number,
): Promise<void> => {
  try {
    const clerk = await userService.getUserById(createdBy);
    if (!clerk) return;

    const resubmitUrl = `${process.env.FRONTEND_URL}/ca/matters/${tableSlug}/${matterId}/resubmit`;

    await sendRejectionMail({
      to:              clerk.email,
      clerkName:       clerk.name,
      caseNumber,
      citation,
      rejectionReason,
      resubmitUrl,
    });
  } catch (err) {
    console.error('[REJECTION MAIL] Failed to notify clerk:', err);
  }
};

// ─── CREATE ──────────────────────────────────────────────────────────────────

export const createMatter = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const body    = req.body as ICreateMatterDTO;
  const userId  = Number(authReq.user.id);

  if (!body.session_type || !['service_week', 'rri'].includes(body.session_type)) {
    throw new ApiError(400, 'session_type must be "service_week" or "rri"');
  }

  validateBaseFields(body as unknown as Record<string, unknown>);

  if (body.session_type === 'service_week') {
    const swBody = body as ICreateServiceWeekMatterDTO;
    validateServiceWeekPayload(swBody);

    const matter =
      swBody.table === 'uncontested'
        ? await matterService.createUncontested(swBody, userId)
        : await matterService.createAppeal(swBody, userId);

    return res.status(201).json({
      success: true,
      message: `${swBody.table === 'uncontested' ? 'Uncontested matter' : 'P&A Appeal'} recorded — pending DR approval`,
      data: matter,
    });
  }

  const rriBody = body as ICreateRRIMatterDTO;
  validateRRIPayload(rriBody);

  const matter = await matterService.createRRIMatter(rriBody, userId);

  return res.status(201).json({
    success: true,
    message: 'RRI matter recorded — pending DR approval',
    data: matter,
  });
});

// ─── GET LIST — SERVICE WEEK ──────────────────────────────────────────────────

/**
 * GET /api/matters/uncontested
 *
 * Access:
 *   court_assistant → their own entries only
 *   dr              → ALL matters (unrestricted)
 *   admin           → ALL matters (unrestricted)
 */
export const getUncontestedMatters = catchAsync(async (req: Request, res: Response) => {
  const authReq              = req as AuthenticatedRequest;
  const { outcome, status, search, station } = req.query;

  const scope = resolveScope(authReq, station as string | undefined);

  const matters = await matterService.getAllUncontested({
    ...scope,
    outcome: outcome as string       | undefined,
    status:  status  as MatterStatus | undefined,
    search:  search  as string       | undefined,
  });

  res.status(200).json({ success: true, count: matters.length, data: matters });
});

/**
 * GET /api/matters/appeals
 *
 * Access: same rules as getUncontestedMatters
 */
export const getAppealMatters = catchAsync(async (req: Request, res: Response) => {
  const authReq              = req as AuthenticatedRequest;
  const { outcome, status, search, station } = req.query;

  const scope = resolveScope(authReq, station as string | undefined);

  const matters = await matterService.getAllAppeals({
    ...scope,
    outcome: outcome as string       | undefined,
    status:  status  as MatterStatus | undefined,
    search:  search  as string       | undefined,
  });

  res.status(200).json({ success: true, count: matters.length, data: matters });
});

/**
 * GET /api/matters/rri
 *
 * Access: same rules as getUncontestedMatters
 */
export const getRRIMatters = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const { judge, outcome, status, search, date, station } = req.query;

  const scope = resolveScope(authReq, station as string | undefined);

  const matters = await matterService.getAllRRIMatters({
    ...scope,
    judge:   judge   as string       | undefined,
    outcome: outcome as string       | undefined,
    status:  status  as MatterStatus | undefined,
    search:  search  as string       | undefined,
    date:    date    as string       | undefined,
  });

  res.status(200).json({ success: true, count: matters.length, data: matters });
});

// ─── GET ONE ─────────────────────────────────────────────────────────────────

/**
 * Access check for single-record fetches.
 *   court_assistant → must be the creator
 *   dr              → can access ANY matter (no restrictions)
 *   admin           → can access ANY matter (no restrictions)
 */
const assertRecordAccess = (
  authReq: AuthenticatedRequest,
  matter: { created_by: number; station: string },
): void => {
  const { role, id } = authReq.user;

  switch (role) {
    case 'court_assistant':
      if (matter.created_by !== Number(id)) {
        throw new ApiError(403, 'Access denied');
      }
      break;
    case 'dr':
    case 'admin':
      // DRs and Admins can access ANY matter
      // No restrictions - they can view/edit all matters
      break;
    default:
      throw new ApiError(403, 'Access denied');
  }
};

export const getUncontestedById = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const id      = Number(req.params.id);
  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');

  const matter = await matterService.getUncontestedById(id);
  if (!matter) throw new ApiError(404, 'Uncontested matter not found');

  assertRecordAccess(authReq, matter);

  res.status(200).json({ success: true, data: matter });
});

export const getAppealById = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const id      = Number(req.params.id);
  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');

  const matter = await matterService.getAppealById(id);
  if (!matter) throw new ApiError(404, 'Appeal matter not found');

  assertRecordAccess(authReq, matter);

  res.status(200).json({ success: true, data: matter });
});

export const getRRIMatterById = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const id      = Number(req.params.id);
  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');

  const matter = await matterService.getRRIMatterById(id);
  if (!matter) throw new ApiError(404, 'RRI matter not found');

  assertRecordAccess(authReq, matter);

  res.status(200).json({ success: true, data: matter });
});

// ─── UPDATE ──────────────────────────────────────────────────────────────────

export const updateUncontested = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const id      = Number(req.params.id);
  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');

  const existing = await matterService.getUncontestedById(id);
  if (!existing) throw new ApiError(404, 'Uncontested matter not found');

  assertRecordAccess(authReq, existing);

  const updateData = req.body as IUpdateMatterDTO;

  if (updateData.nature && !VALID_SW_NATURES.includes(updateData.nature as ServiceWeekNature)) {
    throw new ApiError(400, `nature must be one of: ${VALID_SW_NATURES.join(', ')}`);
  }

  validateAdjournmentOnUpdate(updateData, existing);

  const updated = await matterService.updateUncontested(id, updateData);
  res.status(200).json({ success: true, message: 'Matter updated successfully', data: updated });
});

export const updateAppeal = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const id      = Number(req.params.id);
  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');

  const existing = await matterService.getAppealById(id);
  if (!existing) throw new ApiError(404, 'Appeal matter not found');

  assertRecordAccess(authReq, existing);

  const updateData = req.body as IUpdateMatterDTO;

  if (updateData.nature && !VALID_SW_NATURES.includes(updateData.nature as ServiceWeekNature)) {
    throw new ApiError(400, `nature must be one of: ${VALID_SW_NATURES.join(', ')}`);
  }

  validateAdjournmentOnUpdate(updateData, existing);

  const updated = await matterService.updateAppeal(id, updateData);
  res.status(200).json({ success: true, message: 'Appeal updated successfully', data: updated });
});

export const updateRRIMatter = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const id      = Number(req.params.id);
  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');

  const existing = await matterService.getRRIMatterById(id);
  if (!existing) throw new ApiError(404, 'RRI matter not found');

  assertRecordAccess(authReq, existing);

  const updateData = req.body as IUpdateMatterDTO;

  if (updateData.nature && !VALID_RRI_NATURES.includes(updateData.nature as RRINature)) {
    throw new ApiError(400, `nature for rri must be one of: ${VALID_RRI_NATURES.join(', ')}`);
  }

  if (updateData.related_matter_id === id) {
    throw new ApiError(400, 'A matter cannot be linked to itself');
  }

  validateAdjournmentOnUpdate(updateData, existing);

  const updated = await matterService.updateRRIMatter(id, updateData);
  res.status(200).json({ success: true, message: 'RRI matter updated successfully', data: updated });
});

// ─── APPROVE ─────────────────────────────────────────────────────────────────

export const approveUncontested = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const id      = Number(req.params.id);
  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');

  const existing = await matterService.getUncontestedById(id);
  if (!existing) throw new ApiError(404, 'Uncontested matter not found');
  if (existing.status === 'approved') throw new ApiError(409, 'Matter is already approved');

  assertRecordAccess(authReq, existing);

  const updated = await matterService.approveUncontested(id);
  res.status(200).json({ success: true, message: 'Matter approved', data: updated });
});

export const approveAppeal = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const id      = Number(req.params.id);
  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');

  const existing = await matterService.getAppealById(id);
  if (!existing) throw new ApiError(404, 'Appeal matter not found');
  if (existing.status === 'approved') throw new ApiError(409, 'Matter is already approved');

  assertRecordAccess(authReq, existing);

  const updated = await matterService.approveAppeal(id);
  res.status(200).json({ success: true, message: 'Appeal approved', data: updated });
});

export const approveRRIMatter = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const id      = Number(req.params.id);
  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');

  const existing = await matterService.getRRIMatterById(id);
  if (!existing) throw new ApiError(404, 'RRI matter not found');
  if (existing.status === 'approved') throw new ApiError(409, 'Matter is already approved');

  assertRecordAccess(authReq, existing);

  const updated = await matterService.approveRRIMatter(id);
  res.status(200).json({ success: true, message: 'RRI matter approved', data: updated });
});

// ─── REJECT ──────────────────────────────────────────────────────────────────

export const rejectUncontested = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const id      = Number(req.params.id);
  const reason  = (req.body.rejection_reason ?? '').toString().trim();

  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');
  if (!reason)   throw new ApiError(400, 'rejection_reason is required');

  const existing = await matterService.getUncontestedById(id);
  if (!existing) throw new ApiError(404, 'Uncontested matter not found');
  if (existing.status === 'rejected') throw new ApiError(409, 'Matter is already rejected');

  assertRecordAccess(authReq, existing);

  const updated = await matterService.rejectUncontested(id, reason);

  await notifyClerkOfRejection(
    existing.created_by,
    existing.case_number,
    existing.citation,
    reason,
    TABLE_SLUG.uncontested,
    id,
  );

  res.status(200).json({ success: true, message: 'Matter returned to clerk for correction', data: updated });
});

export const rejectAppeal = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const id      = Number(req.params.id);
  const reason  = (req.body.rejection_reason ?? '').toString().trim();

  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');
  if (!reason)   throw new ApiError(400, 'rejection_reason is required');

  const existing = await matterService.getAppealById(id);
  if (!existing) throw new ApiError(404, 'Appeal matter not found');
  if (existing.status === 'rejected') throw new ApiError(409, 'Matter is already rejected');

  assertRecordAccess(authReq, existing);

  const updated = await matterService.rejectAppeal(id, reason);

  await notifyClerkOfRejection(
    existing.created_by,
    existing.case_number,
    existing.citation,
    reason,
    TABLE_SLUG.appeal,
    id,
  );

  res.status(200).json({ success: true, message: 'Appeal returned to clerk for correction', data: updated });
});

export const rejectRRIMatter = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const id      = Number(req.params.id);
  const reason  = (req.body.rejection_reason ?? '').toString().trim();

  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');
  if (!reason)   throw new ApiError(400, 'rejection_reason is required');

  const existing = await matterService.getRRIMatterById(id);
  if (!existing) throw new ApiError(404, 'RRI matter not found');
  if (existing.status === 'rejected') throw new ApiError(409, 'Matter is already rejected');

  assertRecordAccess(authReq, existing);

  const updated = await matterService.rejectRRIMatter(id, reason);

  await notifyClerkOfRejection(
    existing.created_by,
    existing.case_number,
    existing.citation,
    reason,
    TABLE_SLUG.rri,
    id,
  );

  res.status(200).json({ success: true, message: 'RRI matter returned to clerk for correction', data: updated });
});

// ─── RESUBMIT ────────────────────────────────────────────────────────────────

export const resubmitUncontested = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const id      = Number(req.params.id);
  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');

  const existing = await matterService.getUncontestedById(id);
  if (!existing) throw new ApiError(404, 'Uncontested matter not found');

  if (existing.created_by !== Number(authReq.user.id)) {
    throw new ApiError(403, 'You can only resubmit entries you created');
  }

  if (existing.status !== 'rejected') {
    throw new ApiError(409, 'Only rejected matters can be resubmitted');
  }

  const updateData = req.body as IUpdateMatterDTO;
  validateAdjournmentOnUpdate(updateData, existing);

  const updated = await matterService.resubmitUncontested(id, updateData);
  res.status(200).json({ success: true, message: 'Matter resubmitted for DR review', data: updated });
});

export const resubmitAppeal = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const id      = Number(req.params.id);
  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');

  const existing = await matterService.getAppealById(id);
  if (!existing) throw new ApiError(404, 'Appeal matter not found');

  if (existing.created_by !== Number(authReq.user.id)) {
    throw new ApiError(403, 'You can only resubmit entries you created');
  }

  if (existing.status !== 'rejected') {
    throw new ApiError(409, 'Only rejected matters can be resubmitted');
  }

  const updateData = req.body as IUpdateMatterDTO;
  validateAdjournmentOnUpdate(updateData, existing);

  const updated = await matterService.resubmitAppeal(id, updateData);
  res.status(200).json({ success: true, message: 'Appeal resubmitted for DR review', data: updated });
});

export const resubmitRRIMatter = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const id      = Number(req.params.id);
  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');

  const existing = await matterService.getRRIMatterById(id);
  if (!existing) throw new ApiError(404, 'RRI matter not found');

  if (existing.created_by !== Number(authReq.user.id)) {
    throw new ApiError(403, 'You can only resubmit entries you created');
  }

  if (existing.status !== 'rejected') {
    throw new ApiError(409, 'Only rejected matters can be resubmitted');
  }

  const updateData = req.body as IUpdateMatterDTO;

  if (updateData.related_matter_id === id) {
    throw new ApiError(400, 'A matter cannot be linked to itself');
  }

  validateAdjournmentOnUpdate(updateData, existing);

  const updated = await matterService.resubmitRRIMatter(id, updateData);
  res.status(200).json({ success: true, message: 'RRI matter resubmitted for DR review', data: updated });
});

// ─── DELETE ──────────────────────────────────────────────────────────────────

export const deleteUncontested = catchAsync(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');

  const existing = await matterService.getUncontestedById(id);
  if (!existing) throw new ApiError(404, 'Uncontested matter not found');

  await matterService.deleteUncontested(id);
  res.status(200).json({ success: true, message: 'Matter deleted successfully' });
});

export const deleteAppeal = catchAsync(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');

  const existing = await matterService.getAppealById(id);
  if (!existing) throw new ApiError(404, 'Appeal matter not found');

  await matterService.deleteAppeal(id);
  res.status(200).json({ success: true, message: 'Appeal deleted successfully' });
});

export const deleteRRIMatter = catchAsync(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (isNaN(id)) throw new ApiError(400, 'Invalid matter ID');

  const existing = await matterService.getRRIMatterById(id);
  if (!existing) throw new ApiError(404, 'RRI matter not found');

  await matterService.deleteRRIMatter(id);
  res.status(200).json({ success: true, message: 'RRI matter deleted successfully' });
});

// ─── CAUSE LIST CHECK ────────────────────────────────────────────────────────

export const checkCauseList = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const { case_numbers, session_type, table } = req.body;

  if (!Array.isArray(case_numbers) || case_numbers.length === 0) {
    throw new ApiError(400, 'case_numbers must be a non-empty array of strings');
  }

  if (session_type && !['service_week', 'rri'].includes(session_type)) {
    throw new ApiError(400, 'session_type must be "service_week" or "rri"');
  }

  if (table && !['uncontested', 'appeal'].includes(table)) {
    throw new ApiError(400, 'table must be "uncontested" or "appeal"');
  }

  // Scope the cause list check based on role
  const scope = resolveScope(authReq);
  const station = scope.station ?? req.body.station;

  const enteredSet = await matterService.checkCauseList(case_numbers, {
    station,
    session_type: session_type as SessionType | undefined,
    table,
  });

  const results = case_numbers.map((cn: string) => ({
    case_number: cn,
    entered: enteredSet.has(cn.toLowerCase()),
  }));

  const entered = results.filter((r) => r.entered).length;
  const missing = results.length - entered;

  res.status(200).json({
    success: true,
    summary: { total: results.length, entered, missing },
    data: results,
  });
});

// ─── ANALYTICS ───────────────────────────────────────────────────────────────

export const getAnalyticsSummary = catchAsync(async (_req: Request, res: Response) => {
  const summary = await matterService.getAnalyticsSummary();
  res.status(200).json({ success: true, data: summary });
});

export const getOutcomeBreakdown = catchAsync(async (req: Request, res: Response) => {
  const { session_type, table } = req.query;

  if (!session_type || !['service_week', 'rri'].includes(session_type as string)) {
    throw new ApiError(400, 'session_type query param must be "service_week" or "rri"');
  }

  if (session_type === 'service_week' && table && !['uncontested', 'appeal'].includes(table as string)) {
    throw new ApiError(400, 'table must be "uncontested" or "appeal"');
  }

  const breakdown = await matterService.getOutcomeBreakdown(
    session_type as SessionType,
    table as 'uncontested' | 'appeal' | undefined,
  );

  res.status(200).json({ success: true, data: breakdown });
});

export const getStationBreakdown = catchAsync(async (req: Request, res: Response) => {
  const { session_type } = req.query;

  if (!session_type || !['service_week', 'rri'].includes(session_type as string)) {
    throw new ApiError(400, 'session_type query param must be "service_week" or "rri"');
  }

  const breakdown = await matterService.getStationBreakdown(session_type as SessionType);
  res.status(200).json({ success: true, data: breakdown });
});

export const getPerStationBreakdown = catchAsync(async (_req: Request, res: Response) => {
  const breakdown = await matterService.getPerStationBreakdown();
  res.status(200).json({ success: true, data: breakdown });
});

export const getJudgeDailyReturn = catchAsync(async (req: Request, res: Response) => {
  const { judge, date, session_type } = req.query;
  if (!date) throw new ApiError(400, 'date query param is required (ISO format)');

  const returns = await matterService.getJudgeDailyReturn({
    judge:        judge        as string | undefined,
    date:         date         as string,
    session_type: (session_type as SessionType) ?? 'rri',
  });

  res.status(200).json({ success: true, data: returns });
});

export const getJudgePeriodSummary = catchAsync(async (req: Request, res: Response) => {
  const { judge, session_type, station } = req.query;

  if (!session_type || !['service_week', 'rri'].includes(session_type as string)) {
    throw new ApiError(400, 'session_type query param must be "service_week" or "rri"');
  }

  const summary = await matterService.getJudgePeriodSummary({
    judge:        judge   as string | undefined,
    station:      station as string | undefined,
    session_type: session_type as SessionType,
  });

  res.status(200).json({ success: true, data: summary });
});