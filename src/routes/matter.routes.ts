import { Router } from 'express';
import {
  createMatter,
  getUncontestedMatters,
  getAppealMatters,
  getRRIMatters,
  getUncontestedById,
  getAppealById,
  getRRIMatterById,
  updateUncontested,
  updateAppeal,
  updateRRIMatter,
  approveUncontested,
  approveAppeal,
  approveRRIMatter,
  rejectUncontested,
  rejectAppeal,
  rejectRRIMatter,
  resubmitUncontested,
  resubmitAppeal,
  resubmitRRIMatter,
  deleteUncontested,
  deleteAppeal,
  deleteRRIMatter,
  checkCauseList,
  getAnalyticsSummary,
  getOutcomeBreakdown,
  getStationBreakdown,
  getPerStationBreakdown,
  getJudgeDailyReturn,
  getJudgePeriodSummary,
} from '../controller/matter.controller';
import { auth, restrictTo } from '../middlewares/auth';

const router = Router();

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  MATTER ROUTES  —  /api/matters
 *
 *  Role hierarchy:
 *    court_assistant  → CREATE + READ OWN + RESUBMIT OWN
 *    dr               → CREATE + READ STATION + UPDATE + APPROVE + REJECT + analytics
 *    admin            → full access including DELETE
 * ─────────────────────────────────────────────────────────────────────────────
 */

// ─── CREATE ──────────────────────────────────────────────────────────────────

router
  .route('/')
  .post(
    auth(),
    restrictTo('court_assistant', 'dr', 'admin'),
    createMatter                           // POST   /api/matters
  );

// ─── UNCONTESTED MATTERS ─────────────────────────────────────────────────────

router
  .route('/uncontested')
  .get(
    auth(),
    restrictTo('court_assistant', 'dr', 'admin'), // ← court_assistant added
    getUncontestedMatters                  // GET    /api/matters/uncontested
                                           //   court_assistant → own entries only (created_by = me)
                                           //   dr              → station-scoped
                                           //   admin           → all
  );

router
  .route('/uncontested/:id')
  .get(
    auth(),
    restrictTo('court_assistant', 'dr', 'admin'), // ← court_assistant added
    getUncontestedById                     // GET    /api/matters/uncontested/:id
                                           //   assertRecordAccess enforces ownership/station in controller
  )
  .patch(
    auth(),
    restrictTo('dr', 'admin'),             // clerks cannot edit — only resubmit
    updateUncontested                      // PATCH  /api/matters/uncontested/:id
  )
  .delete(
    auth(),
    restrictTo('admin'),
    deleteUncontested                      // DELETE /api/matters/uncontested/:id
  );

router
  .route('/uncontested/:id/approve')
  .patch(
    auth(),
    restrictTo('dr'),
    approveUncontested                     // PATCH  /api/matters/uncontested/:id/approve
  );

router
  .route('/uncontested/:id/reject')
  .patch(
    auth(),
    restrictTo('dr'),
    rejectUncontested                      // PATCH  /api/matters/uncontested/:id/reject
  );

router
  .route('/uncontested/:id/resubmit')
  .patch(
    auth(),
    restrictTo('court_assistant'),
    resubmitUncontested                    // PATCH  /api/matters/uncontested/:id/resubmit
  );

// ─── P&A APPEAL MATTERS ──────────────────────────────────────────────────────

router
  .route('/appeals')
  .get(
    auth(),
    restrictTo('court_assistant', 'dr', 'admin'), // ← court_assistant added
    getAppealMatters                       // GET    /api/matters/appeals
  );

router
  .route('/appeals/:id')
  .get(
    auth(),
    restrictTo('court_assistant', 'dr', 'admin'), // ← court_assistant added
    getAppealById                          // GET    /api/matters/appeals/:id
  )
  .patch(
    auth(),
    restrictTo('dr', 'admin'),
    updateAppeal                           // PATCH  /api/matters/appeals/:id
  )
  .delete(
    auth(),
    restrictTo('admin'),
    deleteAppeal                           // DELETE /api/matters/appeals/:id
  );

router
  .route('/appeals/:id/approve')
  .patch(
    auth(),
    restrictTo('dr'),
    approveAppeal                          // PATCH  /api/matters/appeals/:id/approve
  );

router
  .route('/appeals/:id/reject')
  .patch(
    auth(),
    restrictTo('dr'),
    rejectAppeal                           // PATCH  /api/matters/appeals/:id/reject
  );

router
  .route('/appeals/:id/resubmit')
  .patch(
    auth(),
    restrictTo('court_assistant'),
    resubmitAppeal                         // PATCH  /api/matters/appeals/:id/resubmit
  );

// ─── RRI MATTERS ─────────────────────────────────────────────────────────────

router
  .route('/rri')
  .get(
    auth(),
    restrictTo('court_assistant', 'dr', 'admin'), // ← court_assistant added
    getRRIMatters                          // GET    /api/matters/rri
  );

router
  .route('/rri/:id')
  .get(
    auth(),
    restrictTo('court_assistant', 'dr', 'admin'), // ← court_assistant added
    getRRIMatterById                       // GET    /api/matters/rri/:id
  )
  .patch(
    auth(),
    restrictTo('dr', 'admin'),
    updateRRIMatter                        // PATCH  /api/matters/rri/:id
  )
  .delete(
    auth(),
    restrictTo('admin'),
    deleteRRIMatter                        // DELETE /api/matters/rri/:id
  );

router
  .route('/rri/:id/approve')
  .patch(
    auth(),
    restrictTo('dr'),
    approveRRIMatter                       // PATCH  /api/matters/rri/:id/approve
  );

router
  .route('/rri/:id/reject')
  .patch(
    auth(),
    restrictTo('dr'),
    rejectRRIMatter                        // PATCH  /api/matters/rri/:id/reject
  );

router
  .route('/rri/:id/resubmit')
  .patch(
    auth(),
    restrictTo('court_assistant'),
    resubmitRRIMatter                      // PATCH  /api/matters/rri/:id/resubmit
  );

// ─── CAUSE LIST CROSS-CHECK ───────────────────────────────────────────────────

router
  .route('/causelist/check')
  .post(
    auth(),
    restrictTo('court_assistant', 'dr', 'admin'),
    checkCauseList                         // POST   /api/matters/causelist/check
  );

// ─── ANALYTICS ───────────────────────────────────────────────────────────────

router
  .route('/analytics/summary')
  .get(
    auth(),
    restrictTo('dr', 'admin'),             // analytics stay dr/admin only
    getAnalyticsSummary
  );

router
  .route('/analytics/outcomes')
  .get(
    auth(),
    restrictTo('dr', 'admin'),
    getOutcomeBreakdown
  );

router
  .route('/analytics/stations')
  .get(
    auth(),
    restrictTo('dr', 'admin'),
    getStationBreakdown
  );

router
  .route('/analytics/per-station')
  .get(
    auth(),
    restrictTo('dr', 'admin'),
    getPerStationBreakdown
  );

router
  .route('/analytics/judge-daily')
  .get(
    auth(),
    restrictTo('dr', 'admin'),
    getJudgeDailyReturn
  );

router
  .route('/analytics/judge-period')
  .get(
    auth(),
    restrictTo('dr', 'admin'),
    getJudgePeriodSummary
  );

export default router;