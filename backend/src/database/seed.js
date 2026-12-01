const { getDb, initializeDatabase } = require('./db');
const { hashPasswordSync } = require('../utils/password');

function seedIfEmpty(forceReset = false) {
  const db = initializeDatabase();

  if (!forceReset) {
    const existing = db.prepare('SELECT COUNT(*) AS count FROM users').get();
    if (existing && existing.count > 0) {
      // Auto-migration 1: Update Annual Leave (AL) category limit & balances to 30 days
      const alCat = db
        .prepare(`SELECT id, default_annual_limit, max_consecutive_days FROM leave_categories WHERE code = 'AL'`)
        .get();
      if (alCat && (alCat.default_annual_limit !== 30 || alCat.max_consecutive_days !== 30)) {
        db.transaction(() => {
          db.prepare(
            `UPDATE leave_categories
             SET default_annual_limit = 30, max_consecutive_days = 30, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
             WHERE id = ?`
          ).run(alCat.id);
          db.prepare(
            `UPDATE leave_balances
             SET entitled_days = 30, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
             WHERE category_id = ? AND entitled_days > 30`
          ).run(alCat.id);
        })();
      }

      // Auto-migration 2: Backfill permanent address for existing fictional soldier accounts if missing
      try {
        db.prepare(
          `UPDATE personnel SET permanent_address = 'Vill. Rampur, Post Office Kotdwar, Distt. Pauri Garhwal, Uttarakhand - 246149'
           WHERE personnel_id = 'SOL-DEV-301' AND (permanent_address IS NULL OR permanent_address = '')`
        ).run();
        db.prepare(
          `UPDATE personnel SET permanent_address = 'H.No. 42, Ward 7, Tehsil Sadar, Distt. Kangra, Himachal Pradesh - 176001'
           WHERE personnel_id = 'SOL-DEV-302' AND (permanent_address IS NULL OR permanent_address = '')`
        ).run();
        db.prepare(
          `UPDATE personnel SET permanent_address = 'Vill. Khedi, Post Mandi, Distt. Jhajjar, Haryana - 124103'
           WHERE personnel_id = 'SOL-DEV-303' AND (permanent_address IS NULL OR permanent_address = '')`
        ).run();
        db.prepare(
          `UPDATE personnel SET permanent_address = 'Vill. Dholakpur, Tehsil Alwar, Distt. Alwar, Rajasthan - 301001'
           WHERE personnel_id = 'SOL-DEV-304' AND (permanent_address IS NULL OR permanent_address = '')`
        ).run();
      } catch (_) {}

      // Auto-migration 3: Ensure soldier1 has at least one approved leave for instant certificate testing
      try {
        const s1Pers = db.prepare(`SELECT id, user_id FROM personnel WHERE personnel_id = 'SOL-DEV-301'`).get();
        if (s1Pers) {
          const hasApproved = db
            .prepare(`SELECT id FROM leave_applications WHERE personnel_id = ? AND status = 'Approved'`)
            .get(s1Pers.id);
          if (!hasApproved) {
            const currentYear = new Date().getUTCFullYear();
            const alCategory = db.prepare(`SELECT id FROM leave_categories WHERE code = 'AL'`).get();
            const off1 = db.prepare(`SELECT id, username FROM users WHERE username = 'officer1'`).get();
            const off2 = db.prepare(`SELECT id, username FROM users WHERE username = 'officer2'`).get();
            const wf = db.prepare(`SELECT id FROM approval_workflows LIMIT 1`).get();
            const staff = db.prepare(`SELECT id FROM users WHERE username = 'staff1'`).get();

            if (alCategory && off1 && off2) {
              const newAppId = db
                .prepare(
                  `INSERT INTO leave_applications (
                    application_id, personnel_id, category_id, workflow_id, start_date, end_date, total_days,
                    reason, contact_during_leave, status, verified_by, verified_at, verification_remarks,
                    submitted_at, completed_at, created_at, updated_at
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', ?, ?, ?, ?, ?, ?, ?)`
                )
                .run(
                  `LVE-${currentYear}-0007`,
                  s1Pers.id,
                  alCategory.id,
                  wf ? wf.id : null,
                  `${currentYear}-10-05`,
                  `${currentYear}-10-14`,
                  10,
                  'Annual agricultural harvesting and family maintenance in home village.',
                  '90000-40001 / Vill. Rampur, Kotdwar, Uttarakhand',
                  staff ? staff.id : null,
                  `${currentYear}-10-01T09:00:00Z`,
                  'Service record verified. Annual leave entitled days valid.',
                  `${currentYear}-09-30T10:00:00Z`,
                  `${currentYear}-10-03T16:00:00Z`,
                  `${currentYear}-09-30T10:00:00Z`,
                  `${currentYear}-10-03T16:00:00Z`
                ).lastInsertRowid;

              const asg1 = db
                .prepare(
                  `INSERT INTO application_officer_assignments (
                    application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation,
                    is_required, forwarded_status, forwarded_at, forwarded_by, decision_status, decision_at, officer_remarks
                  ) VALUES (?, 1, 'Stage 1: Platoon Commander', ?, 'Capt. Vikram Rathore (Dev)', 'Platoon Commander',
                    1, 'Forwarded', ?, ?, 'Approved', ?, 'Recommended for annual leave.')`
                )
                .run(
                  newAppId,
                  off1.id,
                  `${currentYear}-10-01T09:10:00Z`,
                  staff ? staff.id : null,
                  `${currentYear}-10-02T11:00:00Z`
                ).lastInsertRowid;

              const asg2 = db
                .prepare(
                  `INSERT INTO application_officer_assignments (
                    application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation,
                    is_required, forwarded_status, forwarded_at, forwarded_by, decision_status, decision_at, officer_remarks
                  ) VALUES (?, 2, 'Stage 2: Company Commander', ?, 'Maj. Meera Deshmukh (Dev)', 'Company Commander',
                    1, 'Forwarded', ?, ?, 'Approved', ?, 'Sanctioned. 10 days Annual Leave granted.')`
                )
                .run(
                  newAppId,
                  off2.id,
                  `${currentYear}-10-02T11:00:00Z`,
                  off1.id,
                  `${currentYear}-10-03T16:00:00Z`
                ).lastInsertRowid;

              db.prepare(
                `INSERT INTO officer_decisions (assignment_id, application_id, officer_user_id, officer_name, officer_designation, decision, remarks, decided_at)
                 VALUES (?, ?, ?, 'Capt. Vikram Rathore (Dev)', 'Platoon Commander', 'Approved', 'Recommended for annual leave.', ?)`
              ).run(asg1, newAppId, off1.id, `${currentYear}-10-02T11:00:00Z`);

              db.prepare(
                `INSERT INTO officer_decisions (assignment_id, application_id, officer_user_id, officer_name, officer_designation, decision, remarks, decided_at)
                 VALUES (?, ?, ?, 'Maj. Meera Deshmukh (Dev)', 'Company Commander', 'Approved', 'Sanctioned. 10 days Annual Leave granted.', ?)`
              ).run(asg2, newAppId, off2.id, `${currentYear}-10-03T16:00:00Z`);

              // Update used_days on leave_balance
              db.prepare(
                `UPDATE leave_balances SET used_days = 10 WHERE personnel_id = ? AND category_id = ? AND year = ?`
              ).run(s1Pers.id, alCategory.id, currentYear);
            }
          }
        }
      } catch (_) {}

      // Auto-migration 4: Remove Unit Administrative Staff accounts (admin_staff) — single admin only
      try {
        db.transaction(() => {
          db.prepare(`DELETE FROM application_remarks WHERE author_role = 'admin_staff'`).run();
          db.prepare(`DELETE FROM users WHERE role = 'admin_staff'`).run();
        })();
      } catch (_) {}

      // Auto-migration 5: Restrict leave categories to Annual, Casual, Sick, and Emergency Leave only
      try {
        db.transaction(() => {
          const currentYear = new Date().getUTCFullYear();
          const elCat = db.prepare(`SELECT id FROM leave_categories WHERE code = 'EL'`).get();
          let elId = elCat?.id;
          if (!elId) {
            elId = db
              .prepare(
                `INSERT INTO leave_categories (code, name, description, default_annual_limit, max_consecutive_days, requires_document_note, is_active)
                 VALUES ('EL', 'Emergency Leave', 'Urgent emergency leave for critical family or personal situations.', 15, 15, 0, 1)`
              )
              .run().lastInsertRowid;
          } else {
            db.prepare(`UPDATE leave_categories SET is_active = 1 WHERE id = ?`).run(elId);
          }

          // Initialize Emergency Leave balances for all personnel if missing
          const allPers = db.prepare(`SELECT id FROM personnel`).all();
          const insBal = db.prepare(
            `INSERT OR IGNORE INTO leave_balances (personnel_id, category_id, year, entitled_days, used_days)
             VALUES (?, ?, ?, 15, 0)`
          );
          for (const p of allPers) {
            insBal.run(p.id, elId, currentYear);
          }

          // Reassign any applications using removed categories (FL, SPL, OTH) to EL and remove old categories
          const removedCats = db
            .prepare(`SELECT id FROM leave_categories WHERE code NOT IN ('AL', 'CL', 'SL', 'EL')`)
            .all();
          for (const rc of removedCats) {
            db.prepare(`UPDATE leave_applications SET category_id = ? WHERE category_id = ?`).run(elId, rc.id);
            db.prepare(`UPDATE approval_workflows SET category_id = NULL WHERE category_id = ?`).run(rc.id);
            db.prepare(`DELETE FROM leave_balances WHERE category_id = ?`).run(rc.id);
            db.prepare(`DELETE FROM leave_categories WHERE id = ?`).run(rc.id);
          }
        })();
      } catch (_) {}

      return { seeded: false, reason: 'Database already contains user records.' };
    }
  }

  const runSeed = db.transaction(() => {
    if (forceReset) {
      db.exec(`
        DELETE FROM audit_logs;
        DELETE FROM application_remarks;
        DELETE FROM officer_decisions;
        DELETE FROM application_officer_assignments;
        DELETE FROM leave_applications;
        DELETE FROM workflow_stages;
        DELETE FROM approval_workflows;
        DELETE FROM leave_balances;
        DELETE FROM leave_categories;
        DELETE FROM personnel;
        DELETE FROM users;
      `);
    }

    const currentYear = new Date().getUTCFullYear();

    const insertUser = db.prepare(
      `INSERT INTO users (username, password_hash, role, is_active) VALUES (?, ?, ?, ?)`
    );
    const insertPersonnel = db.prepare(
      `INSERT INTO personnel (user_id, personnel_id, full_name, designation, unit, contact_number, permanent_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    const createAccount = ({
      username,
      password,
      role,
      personnelId,
      fullName,
      designation,
      unit,
      contactNumber,
      permanentAddress = '',
      isActive = 1,
    }) => {
      const userRes = insertUser.run(username, hashPasswordSync(password), role, isActive);
      const userId = userRes.lastInsertRowid;
      const persRes = insertPersonnel.run(
        userId,
        personnelId,
        fullName,
        designation,
        unit,
        contactNumber,
        permanentAddress || null
      );
      return { userId, personnelRowId: persRes.lastInsertRowid };
    };

    // Seed accounts across Administrator, Approving Officers, and Personnel / Soldiers
    const admin = createAccount({
      username: 'admin',
      password: 'Admin@1234',
      role: 'administrator',
      personnelId: 'ADM-DEV-001',
      fullName: 'Col. Arvind Sharma (Dev)',
      designation: 'System Administrator',
      unit: 'HQ Support Wing',
      contactNumber: '90000-10001',
    });

    const officer1 = createAccount({
      username: 'officer1',
      password: 'Officer@1234',
      role: 'approving_officer',
      personnelId: 'OFF-DEV-201',
      fullName: 'Capt. Vikram Rathore (Dev)',
      designation: 'Platoon Commander',
      unit: '101 Signals Prototype Unit',
      contactNumber: '90000-30001',
    });

    const officer2 = createAccount({
      username: 'officer2',
      password: 'Officer@1234',
      role: 'approving_officer',
      personnelId: 'OFF-DEV-202',
      fullName: 'Maj. Meera Deshmukh (Dev)',
      designation: 'Company Commander',
      unit: '101 Signals Prototype Unit',
      contactNumber: '90000-30002',
    });

    const officer3 = createAccount({
      username: 'officer3',
      password: 'Officer@1234',
      role: 'approving_officer',
      personnelId: 'OFF-DEV-203',
      fullName: 'Lt. Col. Harpreet Gill (Dev)',
      designation: 'Unit Adjutant',
      unit: '101 Signals Prototype Unit',
      contactNumber: '90000-30003',
    });

    const officer4 = createAccount({
      username: 'officer4',
      password: 'Officer@1234',
      role: 'approving_officer',
      personnelId: 'OFF-DEV-204',
      fullName: 'Col. Devendra Menon (Dev)',
      designation: 'Commanding Officer',
      unit: '101 Signals Prototype Unit',
      contactNumber: '90000-30004',
    });

    const soldier1 = createAccount({
      username: 'soldier1',
      password: 'Soldier@1234',
      role: 'personnel',
      personnelId: 'SOL-DEV-301',
      fullName: 'Sep. Amitabh Tiwari (Dev)',
      designation: 'Signalman',
      unit: '101 Signals Prototype Unit',
      contactNumber: '90000-40001',
      permanentAddress: 'Vill. Rampur, Post Office Kotdwar, Distt. Pauri Garhwal, Uttarakhand - 246149',
    });

    const soldier2 = createAccount({
      username: 'soldier2',
      password: 'Soldier@1234',
      role: 'personnel',
      personnelId: 'SOL-DEV-302',
      fullName: 'L/Nk. Pradeep Kulkarni (Dev)',
      designation: 'Radio Operator',
      unit: '101 Signals Prototype Unit',
      contactNumber: '90000-40002',
      permanentAddress: 'H.No. 42, Ward 7, Tehsil Sadar, Distt. Kangra, Himachal Pradesh - 176001',
    });

    const soldier3 = createAccount({
      username: 'soldier3',
      password: 'Soldier@1234',
      role: 'personnel',
      personnelId: 'SOL-DEV-303',
      fullName: 'Hav. Manish Bisht (Dev)',
      designation: 'Technical Supervisor',
      unit: '204 Logistics Training Wing',
      contactNumber: '90000-40003',
      permanentAddress: 'Vill. Khedi, Post Mandi, Distt. Jhajjar, Haryana - 124103',
    });

    const soldier4 = createAccount({
      username: 'soldier4',
      password: 'Soldier@1234',
      role: 'personnel',
      personnelId: 'SOL-DEV-304',
      fullName: 'Sep. Karthik Subramanian (Dev)',
      designation: 'Driver MT',
      unit: '204 Logistics Training Wing',
      contactNumber: '90000-40004',
      permanentAddress: 'Vill. Dholakpur, Tehsil Alwar, Distt. Alwar, Rajasthan - 301001',
      isActive: 0,
    });

    // Leave Categories
    const insertCat = db.prepare(
      `INSERT INTO leave_categories (code, name, description, default_annual_limit, max_consecutive_days, requires_document_note, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    );
    const categories = [
      { code: 'AL', name: 'Annual Leave', desc: 'Planned annual privilege leave as configured by unit policy.', limit: 30, maxDays: 30, doc: 0 },
      { code: 'CL', name: 'Casual Leave', desc: 'Short-duration leave for urgent personal or family matters.', limit: 20, maxDays: 10, doc: 0 },
      { code: 'SL', name: 'Sick Leave', desc: 'Medical recovery leave supported by medical documentation.', limit: 30, maxDays: 30, doc: 1 },
      { code: 'EL', name: 'Emergency Leave', desc: 'Urgent emergency leave for critical family or personal situations.', limit: 15, maxDays: 15, doc: 0 },
    ];
    const catIds = {};
    for (const c of categories) {
      const res = insertCat.run(c.code, c.name, c.desc, c.limit, c.maxDays, c.doc);
      catIds[c.code] = res.lastInsertRowid;
    }

    // Leave Balances for all personnel
    const insertBal = db.prepare(
      `INSERT INTO leave_balances (personnel_id, category_id, year, entitled_days, used_days)
       VALUES (?, ?, ?, ?, ?)`
    );
    const allPersonnelIds = [
      soldier1.personnelRowId,
      soldier2.personnelRowId,
      soldier3.personnelRowId,
      soldier4.personnelRowId,
      officer1.personnelRowId,
      officer2.personnelRowId,
      officer3.personnelRowId,
      officer4.personnelRowId,
    ];
    for (const pId of allPersonnelIds) {
      for (const c of categories) {
        const used = pId === soldier2.personnelRowId && c.code === 'CL' ? 4 : 0;
        insertBal.run(pId, catIds[c.code], currentYear, c.limit, used);
      }
    }

    // Configurable Approval Workflows
    const insertWf = db.prepare(
      `INSERT INTO approval_workflows (name, description, category_id, completion_rule, terminate_on_rejection, is_default, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    );
    const insertStage = db.prepare(
      `INSERT INTO workflow_stages (workflow_id, stage_order, stage_label, officer_user_id, is_required, is_optional)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    const wfStandard = insertWf.run(
      'Standard 4-Stage Sequential Chain',
      'Default sequential approval across Platoon Commander, Company Commander, Adjutant, and Commanding Officer.',
      null,
      'sequential_required',
      1,
      1
    ).lastInsertRowid;

    insertStage.run(wfStandard, 1, 'Stage 1: Platoon Commander', officer1.userId, 1, 0);
    insertStage.run(wfStandard, 2, 'Stage 2: Company Commander', officer2.userId, 1, 0);
    insertStage.run(wfStandard, 3, 'Stage 3: Unit Adjutant', officer3.userId, 1, 0);
    insertStage.run(wfStandard, 4, 'Stage 4: Commanding Officer', officer4.userId, 1, 0);

    const wfShort = insertWf.run(
      'Short 2-Stage Casual Leave Chain',
      'Streamlined sequential chain for short Casual Leave applications.',
      catIds.CL,
      'sequential_required',
      1,
      0
    ).lastInsertRowid;

    insertStage.run(wfShort, 1, 'Stage 1: Platoon Commander', officer1.userId, 1, 0);
    insertStage.run(wfShort, 2, 'Stage 2: Company Commander', officer2.userId, 1, 0);

    // Sample Leave Applications demonstrating real DB-backed tracker states
    const insertApp = db.prepare(
      `INSERT INTO leave_applications (
        application_id, personnel_id, category_id, workflow_id, start_date, end_date, total_days,
        reason, contact_during_leave, status, verified_by, verified_at, verification_remarks,
        submitted_at, completed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const insertAssign = db.prepare(
      `INSERT INTO application_officer_assignments (
        application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation,
        is_required, forwarded_status, forwarded_at, forwarded_by, decision_status, decision_at,
        rejection_reason, officer_remarks
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const insertDecision = db.prepare(
      `INSERT INTO officer_decisions (
        assignment_id, application_id, officer_user_id, officer_name, officer_designation,
        decision, rejection_reason, remarks, decided_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const insertRemark = db.prepare(
      `INSERT INTO application_remarks (
        application_id, author_user_id, author_name, author_role, remark_type, content, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    // Application 1: Forwarded for Approval (Officer 1 Approved, Officer 2 Pending Review, Officer 3 & 4 Not Forwarded)
    const app1Id = insertApp.run(
      `LVE-${currentYear}-0001`,
      soldier1.personnelRowId,
      catIds.AL,
      wfStandard,
      `${currentYear}-12-10`,
      `${currentYear}-12-19`,
      10,
      'Annual family visit and scheduled ancestral property registration.',
      '90000-40001 / Village Rampur, Dist. Lucknow (Dev)',
      'Forwarded for Approval',
      null,
      `${currentYear}-11-26T09:15:00Z`,
      'Forwarded directly to approval chain.',
      `${currentYear}-11-25T14:20:00Z`,
      null,
      `${currentYear}-11-25T14:20:00Z`,
      `${currentYear}-11-27T11:05:00Z`
    ).lastInsertRowid;

    const a1s1 = insertAssign.run(
      app1Id, 1, 'Stage 1: Platoon Commander', officer1.userId, 'Capt. Vikram Rathore (Dev)', 'Platoon Commander',
      1, 'Forwarded', `${currentYear}-11-26T09:16:00Z`, null,
      'Approved', `${currentYear}-11-27T11:05:00Z`, null, 'Recommended; unit handover duty arranged.'
    ).lastInsertRowid;
    insertAssign.run(
      app1Id, 2, 'Stage 2: Company Commander', officer2.userId, 'Maj. Meera Deshmukh (Dev)', 'Company Commander',
      1, 'Forwarded', `${currentYear}-11-27T11:05:00Z`, officer1.userId,
      'Pending Review', null, null, null
    );
    insertAssign.run(
      app1Id, 3, 'Stage 3: Unit Adjutant', officer3.userId, 'Lt. Col. Harpreet Gill (Dev)', 'Unit Adjutant',
      1, 'Not Forwarded', null, null,
      'Not Forwarded', null, null, null
    );
    insertAssign.run(
      app1Id, 4, 'Stage 4: Commanding Officer', officer4.userId, 'Col. Devendra Menon (Dev)', 'Commanding Officer',
      1, 'Not Forwarded', null, null,
      'Not Forwarded', null, null, null
    );
    insertDecision.run(
      a1s1, app1Id, officer1.userId, 'Capt. Vikram Rathore (Dev)', 'Platoon Commander',
      'Approved', null, 'Recommended; unit handover duty arranged.', `${currentYear}-11-27T11:05:00Z`
    );
    insertRemark.run(app1Id, officer1.userId, 'Capt. Vikram Rathore (Dev)', 'approving_officer', 'approval', 'Recommended; unit handover duty arranged.', `${currentYear}-11-27T11:05:00Z`);

    // Application 2: Rejected (Officer 1 Approved, Officer 2 Rejected with detailed DB reason, Officer 3 & 4 Not Forwarded)
    const app2Id = insertApp.run(
      `LVE-${currentYear}-0002`,
      soldier1.personnelRowId,
      catIds.CL,
      wfStandard,
      `${currentYear}-12-02`,
      `${currentYear}-12-06`,
      5,
      'Attending cousin wedding in home district.',
      '90000-40001 / Sector 4, Bhopal (Dev)',
      'Rejected',
      null,
      `${currentYear}-11-21T10:00:00Z`,
      'Casual leave balance available.',
      `${currentYear}-11-20T16:30:00Z`,
      `${currentYear}-11-22T15:40:00Z`,
      `${currentYear}-11-20T16:30:00Z`,
      `${currentYear}-11-22T15:40:00Z`
    ).lastInsertRowid;

    const a2s1 = insertAssign.run(
      app2Id, 1, 'Stage 1: Platoon Commander', officer1.userId, 'Capt. Vikram Rathore (Dev)', 'Platoon Commander',
      1, 'Forwarded', `${currentYear}-11-21T10:02:00Z`, null,
      'Approved', `${currentYear}-11-21T16:10:00Z`, null, 'Cleared from platoon duty roster.'
    ).lastInsertRowid;
    const a2s2 = insertAssign.run(
      app2Id, 2, 'Stage 2: Company Commander', officer2.userId, 'Maj. Meera Deshmukh (Dev)', 'Company Commander',
      1, 'Forwarded', `${currentYear}-11-21T16:10:00Z`, officer1.userId,
      'Rejected', `${currentYear}-11-22T15:40:00Z`,
      'Annual communication readiness exercise is scheduled from 01 Dec to 07 Dec. Please reapply after 08 Dec once minimum company strength is restored.',
      'Resubmit for dates after 08 Dec.'
    ).lastInsertRowid;
    insertAssign.run(
      app2Id, 3, 'Stage 3: Unit Adjutant', officer3.userId, 'Lt. Col. Harpreet Gill (Dev)', 'Unit Adjutant',
      1, 'Not Forwarded', null, null,
      'Not Forwarded', null, null, null
    );
    insertAssign.run(
      app2Id, 4, 'Stage 4: Commanding Officer', officer4.userId, 'Col. Devendra Menon (Dev)', 'Commanding Officer',
      1, 'Not Forwarded', null, null,
      'Not Forwarded', null, null, null
    );
    insertDecision.run(
      a2s1, app2Id, officer1.userId, 'Capt. Vikram Rathore (Dev)', 'Platoon Commander',
      'Approved', null, 'Cleared from platoon duty roster.', `${currentYear}-11-21T16:10:00Z`
    );
    insertDecision.run(
      a2s2, app2Id, officer2.userId, 'Maj. Meera Deshmukh (Dev)', 'Company Commander',
      'Rejected',
      'Annual communication readiness exercise is scheduled from 01 Dec to 07 Dec. Please reapply after 08 Dec once minimum company strength is restored.',
      'Resubmit for dates after 08 Dec.',
      `${currentYear}-11-22T15:40:00Z`
    );
    insertRemark.run(app2Id, officer2.userId, 'Maj. Meera Deshmukh (Dev)', 'approving_officer', 'rejection', 'Annual communication readiness exercise is scheduled from 01 Dec to 07 Dec. Please reapply after 08 Dec once minimum company strength is restored.', `${currentYear}-11-22T15:40:00Z`);

    // Application 3: Correction Required (Officer 1 Requested Correction, Officer 2..4 Not Forwarded)
    const app3Id = insertApp.run(
      `LVE-${currentYear}-0003`,
      soldier1.personnelRowId,
      catIds.SL,
      wfStandard,
      `${currentYear}-12-15`,
      `${currentYear}-12-20`,
      6,
      'Post-dental surgery recovery advised by clinic.',
      '90000-40001',
      'Correction Required',
      null,
      `${currentYear}-11-24T08:45:00Z`,
      'Forwarded for initial review.',
      `${currentYear}-11-23T12:10:00Z`,
      null,
      `${currentYear}-11-23T12:10:00Z`,
      `${currentYear}-11-24T17:20:00Z`
    ).lastInsertRowid;

    const a3s1 = insertAssign.run(
      app3Id, 1, 'Stage 1: Platoon Commander', officer1.userId, 'Capt. Vikram Rathore (Dev)', 'Platoon Commander',
      1, 'Forwarded', `${currentYear}-11-24T08:46:00Z`, null,
      'Correction Required', `${currentYear}-11-24T17:20:00Z`, null,
      'Please specify full residential recovery address in contact details and note the MI Room reference number in your leave reason.'
    ).lastInsertRowid;
    insertAssign.run(app3Id, 2, 'Stage 2: Company Commander', officer2.userId, 'Maj. Meera Deshmukh (Dev)', 'Company Commander', 1, 'Not Forwarded', null, null, 'Not Forwarded', null, null, null);
    insertAssign.run(app3Id, 3, 'Stage 3: Unit Adjutant', officer3.userId, 'Lt. Col. Harpreet Gill (Dev)', 'Unit Adjutant', 1, 'Not Forwarded', null, null, 'Not Forwarded', null, null, null);
    insertAssign.run(app3Id, 4, 'Stage 4: Commanding Officer', officer4.userId, 'Col. Devendra Menon (Dev)', 'Commanding Officer', 1, 'Not Forwarded', null, null, 'Not Forwarded', null, null, null);
    insertDecision.run(
      a3s1, app3Id, officer1.userId, 'Capt. Vikram Rathore (Dev)', 'Platoon Commander',
      'Correction Required', null,
      'Please specify full residential recovery address in contact details and note the MI Room reference number in your leave reason.',
      `${currentYear}-11-24T17:20:00Z`
    );
    insertRemark.run(app3Id, officer1.userId, 'Capt. Vikram Rathore (Dev)', 'approving_officer', 'correction_request', 'Please specify full residential recovery address in contact details and note the MI Room reference number in your leave reason.', `${currentYear}-11-24T17:20:00Z`);

    // Application 4: Fully Approved (4-stage completed)
    const app4Id = insertApp.run(
      `LVE-${currentYear}-0004`,
      soldier2.personnelRowId,
      catIds.CL,
      wfShort,
      `${currentYear}-11-10`,
      `${currentYear}-11-13`,
      4,
      'Parents medical checkup accompaniment.',
      '90000-40002 / Pune Residence (Dev)',
      'Approved',
      null,
      `${currentYear}-11-05T09:00:00Z`,
      'Eligible casual leave days confirmed.',
      `${currentYear}-11-04T11:30:00Z`,
      `${currentYear}-11-07T14:00:00Z`,
      `${currentYear}-11-04T11:30:00Z`,
      `${currentYear}-11-07T14:00:00Z`
    ).lastInsertRowid;

    const a4s1 = insertAssign.run(
      app4Id, 1, 'Stage 1: Platoon Commander', officer1.userId, 'Capt. Vikram Rathore (Dev)', 'Platoon Commander',
      1, 'Forwarded', `${currentYear}-11-05T09:05:00Z`, null,
      'Approved', `${currentYear}-11-06T10:15:00Z`, null, 'Recommended.'
    ).lastInsertRowid;
    const a4s2 = insertAssign.run(
      app4Id, 2, 'Stage 2: Company Commander', officer2.userId, 'Maj. Meera Deshmukh (Dev)', 'Company Commander',
      1, 'Forwarded', `${currentYear}-11-06T10:15:00Z`, officer1.userId,
      'Approved', `${currentYear}-11-07T14:00:00Z`, null, 'Sanctioned.'
    ).lastInsertRowid;
    insertDecision.run(a4s1, app4Id, officer1.userId, 'Capt. Vikram Rathore (Dev)', 'Platoon Commander', 'Approved', null, 'Recommended.', `${currentYear}-11-06T10:15:00Z`);
    insertDecision.run(a4s2, app4Id, officer2.userId, 'Maj. Meera Deshmukh (Dev)', 'Company Commander', 'Approved', null, 'Sanctioned.', `${currentYear}-11-07T14:00:00Z`);

    // Application 5: Submitted
    insertApp.run(
      `LVE-${currentYear}-0005`,
      soldier3.personnelRowId,
      catIds.EL,
      wfStandard,
      `${currentYear}-12-22`,
      `${currentYear}-12-31`,
      10,
      'Year-end home visit and family agricultural maintenance.',
      '90000-40003 / Haldwani (Dev)',
      'Submitted',
      null,
      null,
      null,
      `${currentYear}-11-28T09:30:00Z`,
      null,
      `${currentYear}-11-28T09:30:00Z`,
      `${currentYear}-11-28T09:30:00Z`
    );

    // Application 6: Under Verification
    insertApp.run(
      `LVE-${currentYear}-0006`,
      soldier2.personnelRowId,
      catIds.AL,
      wfStandard,
      `${currentYear}-12-18`,
      `${currentYear}-12-27`,
      10,
      'Winter family travel.',
      '90000-40002 / Pune Residence (Dev)',
      'Submitted',
      null,
      null,
      null,
      `${currentYear}-11-28T13:15:00Z`,
      null,
      `${currentYear}-11-28T13:15:00Z`,
      `${currentYear}-11-29T08:00:00Z`
    );

    // Application 7: Fully Approved Annual Leave for soldier1 (for immediate Leave Certificate testing)
    const app7Id = insertApp.run(
      `LVE-${currentYear}-0007`,
      soldier1.personnelRowId,
      catIds.AL,
      wfShort,
      `${currentYear}-10-05`,
      `${currentYear}-10-14`,
      10,
      'Annual agricultural harvesting and family maintenance in home village.',
      '90000-40001 / Vill. Rampur, Kotdwar, Uttarakhand',
      'Approved',
      null,
      `${currentYear}-10-01T09:00:00Z`,
      'Service record verified. Annual leave entitled days valid.',
      `${currentYear}-09-30T10:00:00Z`,
      `${currentYear}-10-03T16:00:00Z`,
      `${currentYear}-09-30T10:00:00Z`,
      `${currentYear}-10-03T16:00:00Z`
    ).lastInsertRowid;

    const a7s1 = insertAssign.run(
      app7Id, 1, 'Stage 1: Platoon Commander', officer1.userId, 'Capt. Vikram Rathore (Dev)', 'Platoon Commander',
      1, 'Forwarded', `${currentYear}-10-01T09:10:00Z`, null,
      'Approved', `${currentYear}-10-02T11:00:00Z`, null, 'Recommended for annual leave.'
    ).lastInsertRowid;
    const a7s2 = insertAssign.run(
      app7Id, 2, 'Stage 2: Company Commander', officer2.userId, 'Maj. Meera Deshmukh (Dev)', 'Company Commander',
      1, 'Forwarded', `${currentYear}-10-02T11:00:00Z`, officer1.userId,
      'Approved', `${currentYear}-10-03T16:00:00Z`, null, 'Sanctioned. 10 days Annual Leave granted.'
    ).lastInsertRowid;
    insertDecision.run(a7s1, app7Id, officer1.userId, 'Capt. Vikram Rathore (Dev)', 'Platoon Commander', 'Approved', null, 'Recommended for annual leave.', `${currentYear}-10-02T11:00:00Z`);
    insertDecision.run(a7s2, app7Id, officer2.userId, 'Maj. Meera Deshmukh (Dev)', 'Company Commander', 'Approved', null, 'Sanctioned. 10 days Annual Leave granted.', `${currentYear}-10-03T16:00:00Z`);

    // Update used days for soldier1 on AL
    db.prepare(`UPDATE leave_balances SET used_days = 10 WHERE personnel_id = ? AND category_id = ? AND year = ?`).run(
      soldier1.personnelRowId,
      catIds.AL,
      currentYear
    );

    // Initial Audit Logs
    const insertAudit = db.prepare(
      `INSERT INTO audit_logs (actor_user_id, actor_username, actor_role, action, target_type, target_id, details, ip_address, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertAudit.run(admin.userId, 'admin', 'administrator', 'SYSTEM_SEED', 'database', 'initial', JSON.stringify({ note: 'Initialized system dataset' }), '127.0.0.1', `${currentYear}-11-20T08:00:00Z`);
    insertAudit.run(admin.userId, 'admin', 'administrator', 'APPLICATION_FORWARDED', 'leave_application', `LVE-${currentYear}-0001`, JSON.stringify({ stage: 1, officer: 'officer1' }), '127.0.0.1', `${currentYear}-11-26T09:16:00Z`);
    insertAudit.run(officer2.userId, 'officer2', 'approving_officer', 'OFFICER_REJECTED', 'leave_application', `LVE-${currentYear}-0002`, JSON.stringify({ stage: 2, reason_recorded: true }), '127.0.0.1', `${currentYear}-11-22T15:40:00Z`);
  });

  runSeed();
  return { seeded: true };
}

module.exports = {
  seedIfEmpty,
};
