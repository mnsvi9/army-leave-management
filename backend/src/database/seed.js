const { initializeDatabase, queryOne, execute, withTransaction } = require('./db');
const { hashPasswordSync } = require('../utils/password');
const { nowIso } = require('../utils/dateUtils');

async function seedIfEmpty(forceReset = false) {
  await initializeDatabase();

  if (!forceReset) {
    const existing = await queryOne('SELECT COUNT(*) AS count FROM users');
    if (existing && Number(existing.count) > 0) {
      return { seeded: false, reason: 'Database already contains user records.' };
    }
  }

  await withTransaction(async (conn) => {
    if (forceReset) {
      await execute('SET FOREIGN_KEY_CHECKS = 0', [], conn);
      await execute('TRUNCATE TABLE audit_logs', [], conn);
      await execute('TRUNCATE TABLE application_remarks', [], conn);
      await execute('TRUNCATE TABLE officer_decisions', [], conn);
      await execute('TRUNCATE TABLE application_officer_assignments', [], conn);
      await execute('TRUNCATE TABLE leave_applications', [], conn);
      await execute('TRUNCATE TABLE workflow_stages', [], conn);
      await execute('TRUNCATE TABLE approval_workflows', [], conn);
      await execute('TRUNCATE TABLE leave_balances', [], conn);
      await execute('TRUNCATE TABLE leave_categories', [], conn);
      await execute('TRUNCATE TABLE personnel', [], conn);
      await execute('TRUNCATE TABLE users', [], conn);
      await execute('SET FOREIGN_KEY_CHECKS = 1', [], conn);
    }

    const currentYear = new Date().getUTCFullYear();
    const now = nowIso();

    const createAccount = async ({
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
      rankCategory = role === 'approving_officer' ? 'OFFR' : 'OR',
    }) => {
      const userRes = await execute(
        `INSERT INTO users (username, password_hash, role, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [username, hashPasswordSync(password), role, isActive, now, now],
        conn
      );
      const userId = userRes.insertId;

      const persRes = await execute(
        `INSERT INTO personnel (user_id, personnel_id, full_name, designation, rank_category, unit, contact_number, permanent_address, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [userId, personnelId, fullName, designation, rankCategory, unit, contactNumber, permanentAddress || null, now, now],
        conn
      );
      return { userId, personnelRowId: persRes.insertId };
    };

    // Single Administrator account
    const admin = await createAccount({
      username: 'admin',
      password: 'Admin@1234',
      role: 'administrator',
      personnelId: 'ADM-DEV-001',
      fullName: 'Col. Arvind Sharma',
      designation: 'System Administrator',
      unit: 'HQ Support Wing',
      contactNumber: '90000-10001',
    });

    // Approving Officers (Stage 1..4)
    const officer1 = await createAccount({
      username: 'officer1',
      password: 'Officer@1234',
      role: 'approving_officer',
      personnelId: 'OFF-DEV-201',
      fullName: 'Capt. Vikram Rathore',
      designation: 'Platoon Commander',
      unit: '101 Signals Unit',
      contactNumber: '90000-30001',
    });

    const officer2 = await createAccount({
      username: 'officer2',
      password: 'Officer@1234',
      role: 'approving_officer',
      personnelId: 'OFF-DEV-202',
      fullName: 'Maj. Meera Deshmukh',
      designation: 'Company Commander',
      unit: '101 Signals Unit',
      contactNumber: '90000-30002',
    });

    const officer3 = await createAccount({
      username: 'officer3',
      password: 'Officer@1234',
      role: 'approving_officer',
      personnelId: 'OFF-DEV-203',
      fullName: 'Lt. Col. Harpreet Gill',
      designation: 'Unit Adjutant',
      unit: '101 Signals Unit',
      contactNumber: '90000-30003',
    });

    const officer4 = await createAccount({
      username: 'officer4',
      password: 'Officer@1234',
      role: 'approving_officer',
      personnelId: 'OFF-DEV-204',
      fullName: 'Col. Devendra Menon',
      designation: 'Commanding Officer',
      unit: '101 Signals Unit',
      contactNumber: '90000-30004',
    });

    // Soldiers / Personnel
    const soldier1 = await createAccount({
      username: 'soldier1',
      password: 'Soldier@1234',
      role: 'personnel',
      personnelId: 'SOL-DEV-301',
      fullName: 'Sep. Amitabh Tiwari',
      designation: 'Signalman',
      unit: '101 Signals Unit',
      contactNumber: '90000-40001',
      permanentAddress: 'Vill. Rampur, Post Office Kotdwar, Distt. Pauri Garhwal, Uttarakhand - 246149',
    });

    const soldier2 = await createAccount({
      username: 'soldier2',
      password: 'Soldier@1234',
      role: 'personnel',
      personnelId: 'SOL-DEV-302',
      fullName: 'L/Nk. Pradeep Kulkarni',
      designation: 'Radio Operator',
      unit: '101 Signals Unit',
      contactNumber: '90000-40002',
      permanentAddress: 'H.No. 42, Ward 7, Tehsil Sadar, Distt. Kangra, Himachal Pradesh - 176001',
    });

    const soldier3 = await createAccount({
      username: 'soldier3',
      password: 'Soldier@1234',
      role: 'personnel',
      personnelId: 'SOL-DEV-303',
      fullName: 'Hav. Manish Bisht',
      designation: 'Technical Supervisor',
      unit: '204 Logistics Wing',
      contactNumber: '90000-40003',
      permanentAddress: 'Vill. Khedi, Post Mandi, Distt. Jhajjar, Haryana - 124103',
    });

    const soldier4 = await createAccount({
      username: 'soldier4',
      password: 'Soldier@1234',
      role: 'personnel',
      personnelId: 'SOL-DEV-304',
      fullName: 'Sep. Karthik Subramanian',
      designation: 'Driver MT',
      unit: '204 Logistics Wing',
      contactNumber: '90000-40004',
      permanentAddress: 'Vill. Dholakpur, Tehsil Alwar, Distt. Alwar, Rajasthan - 301001',
      isActive: 0,
    });

    // Junior Commissioned Officers apply like soldiers
    const jco1 = await createAccount({
      username: 'jco1',
      password: 'Jco@1234',
      role: 'personnel',
      rankCategory: 'JCO',
      personnelId: 'JCO-DEV-501',
      fullName: 'Sub. Rajesh Yadav',
      designation: 'Subedar (Platoon 2IC)',
      unit: '101 Signals Unit',
      contactNumber: '90000-50001',
      permanentAddress: 'Vill. Bhojpur, Post Ara, Distt. Bhojpur, Bihar - 802301',
    });

    const jco2 = await createAccount({
      username: 'jco2',
      password: 'Jco@1234',
      role: 'personnel',
      rankCategory: 'JCO',
      personnelId: 'JCO-DEV-502',
      fullName: 'Nb Sub. Gurpreet Singh',
      designation: 'Naib Subedar (Signals Supervisor)',
      unit: '101 Signals Unit',
      contactNumber: '90000-50002',
      permanentAddress: 'Vill. Kot Fatta, Distt. Bathinda, Punjab - 151101',
    });

    // S/O and home address parts used on the leave certificate (sample data)
    const homeDetails = [
      ['OFF-DEV-201', 'Mahendra Singh Rathore', 'Khimsar', 'Khimsar', 'Nagaur', 'Nagaur', 'Rajasthan', '341025'],
      ['OFF-DEV-202', 'Prakash Deshmukh', 'Wadgaon', 'Wadgaon Sheri', 'Haveli', 'Pune', 'Maharashtra', '411014'],
      ['OFF-DEV-203', 'Balwinder Singh Gill', 'Dhuri', 'Dhuri', 'Dhuri', 'Sangrur', 'Punjab', '148024'],
      ['OFF-DEV-204', 'Raghavan Menon', 'Ottapalam', 'Ottapalam', 'Ottapalam', 'Palakkad', 'Kerala', '679101'],
      ['SOL-DEV-301', 'Ram Prakash Tiwari', 'Rampur', 'Kotdwar', 'Kotdwar', 'Pauri Garhwal', 'Uttarakhand', '246149'],
      ['SOL-DEV-302', 'Vasant Kulkarni', 'Sidhbari', 'Dharamshala', 'Sadar', 'Kangra', 'Himachal Pradesh', '176001'],
      ['SOL-DEV-303', 'Govind Singh Bisht', 'Khedi', 'Mandi', 'Jhajjar', 'Jhajjar', 'Haryana', '124103'],
      ['SOL-DEV-304', 'R. Subramanian', 'Dholakpur', 'Alwar', 'Alwar', 'Alwar', 'Rajasthan', '301001'],
      ['JCO-DEV-501', 'Ramesh Yadav', 'Bhojpur', 'Ara', 'Ara Sadar', 'Bhojpur', 'Bihar', '802301'],
      ['JCO-DEV-502', 'Harbans Singh', 'Kot Fatta', 'Kot Fatta', 'Bathinda', 'Bathinda', 'Punjab', '151101'],
    ];
    for (const [pid, father, vill, po, teh, dist, state, pin] of homeDetails) {
      const addr = `Vill. ${vill}, PO ${po}, Teh. ${teh}, Distt. ${dist}, ${state} - ${pin}`;
      await execute(
        `UPDATE personnel SET father_name = ?, addr_village = ?, addr_po = ?, addr_tehsil = ?, addr_district = ?, addr_state = ?, addr_pin = ?, permanent_address = ?
         WHERE personnel_id = ?`,
        [father, vill, po, teh, dist, state, pin, addr, pid],
        conn
      );
    }

    // Leave Categories: ONLY Annual, Casual, Sick, and Emergency Leave
    const categories = [
      { code: 'AL', name: 'Annual Leave', desc: 'Planned annual privilege leave as configured by unit policy.', limit: 30, maxDays: 30, doc: 0 },
      { code: 'CL', name: 'Casual Leave', desc: 'Short-duration leave for urgent personal or family matters.', limit: 20, maxDays: 10, doc: 0 },
      { code: 'SL', name: 'Sick Leave', desc: 'Medical recovery leave supported by medical documentation.', limit: 30, maxDays: 30, doc: 1 },
      { code: 'EL', name: 'Emergency Leave', desc: 'Urgent emergency leave for critical family or personal situations.', limit: 15, maxDays: 15, doc: 0 },
    ];
    const catIds = {};
    for (const c of categories) {
      const res = await execute(
        `INSERT INTO leave_categories (code, name, description, default_annual_limit, max_consecutive_days, requires_document_note, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [c.code, c.name, c.desc, c.limit, c.maxDays, c.doc, now, now],
        conn
      );
      catIds[c.code] = res.insertId;
    }

    // Leave Balances for all personnel
    const allPersonnelIds = [
      soldier1.personnelRowId,
      soldier2.personnelRowId,
      soldier3.personnelRowId,
      soldier4.personnelRowId,
      jco1.personnelRowId,
      jco2.personnelRowId,
      officer1.personnelRowId,
      officer2.personnelRowId,
      officer3.personnelRowId,
      officer4.personnelRowId,
    ];
    for (const pId of allPersonnelIds) {
      for (const c of categories) {
        const used = pId === soldier2.personnelRowId && c.code === 'CL' ? 4 : pId === soldier1.personnelRowId && c.code === 'AL' ? 10 : 0;
        await execute(
          `INSERT INTO leave_balances (personnel_id, category_id, year, entitled_days, used_days, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [pId, catIds[c.code], currentYear, c.limit, used, now],
          conn
        );
      }
    }

    // Approval Workflows
    const wfStandardRes = await execute(
      `INSERT INTO approval_workflows (name, description, category_id, completion_rule, terminate_on_rejection, is_default, is_active, created_at, updated_at)
       VALUES (?, ?, NULL, 'sequential_required', 1, 1, 1, ?, ?)`,
      [
        'Standard 4-Stage Command Approval Chain',
        'Platoon Commander -> Company Commander -> Unit Adjutant -> Commanding Officer.',
        now,
        now,
      ],
      conn
    );
    const wfStandard = wfStandardRes.insertId;

    await execute(
      `INSERT INTO workflow_stages (workflow_id, stage_order, stage_label, officer_user_id, is_required, is_optional) VALUES (?, 1, 'Stage 1: Platoon Commander', ?, 1, 0)`,
      [wfStandard, officer1.userId],
      conn
    );
    await execute(
      `INSERT INTO workflow_stages (workflow_id, stage_order, stage_label, officer_user_id, is_required, is_optional) VALUES (?, 2, 'Stage 2: Company Commander', ?, 1, 0)`,
      [wfStandard, officer2.userId],
      conn
    );
    await execute(
      `INSERT INTO workflow_stages (workflow_id, stage_order, stage_label, officer_user_id, is_required, is_optional) VALUES (?, 3, 'Stage 3: Unit Adjutant', ?, 1, 0)`,
      [wfStandard, officer3.userId],
      conn
    );
    await execute(
      `INSERT INTO workflow_stages (workflow_id, stage_order, stage_label, officer_user_id, is_required, is_optional) VALUES (?, 4, 'Stage 4: Commanding Officer', ?, 1, 0)`,
      [wfStandard, officer4.userId],
      conn
    );

    const wfShortRes = await execute(
      `INSERT INTO approval_workflows (name, description, category_id, completion_rule, terminate_on_rejection, is_default, is_active, created_at, updated_at)
       VALUES (?, ?, ?, 'sequential_required', 1, 0, 1, ?, ?)`,
      ['Short Casual Leave Chain (2-Stage)', 'Two-stage review for Casual Leave.', catIds.CL, now, now],
      conn
    );
    const wfShort = wfShortRes.insertId;

    await execute(
      `INSERT INTO workflow_stages (workflow_id, stage_order, stage_label, officer_user_id, is_required, is_optional) VALUES (?, 1, 'Stage 1: Platoon Commander', ?, 1, 0)`,
      [wfShort, officer1.userId],
      conn
    );
    await execute(
      `INSERT INTO workflow_stages (workflow_id, stage_order, stage_label, officer_user_id, is_required, is_optional) VALUES (?, 2, 'Stage 2: Company Commander', ?, 1, 0)`,
      [wfShort, officer2.userId],
      conn
    );

    // Officers' own leave: stage order is seniority, so each officer is approved by those after them.
    const wfOfficersRes = await execute(
      `INSERT INTO approval_workflows (name, description, category_id, applies_to, completion_rule, terminate_on_rejection, is_default, is_active, created_at, updated_at)
       VALUES (?, ?, NULL, 'officers', 'sequential_required', 1, 1, 1, ?, ?)`,
      ["Officers' Leave Chain", 'Junior to senior. An officer\'s leave is approved by the officers in the stages above them.', now, now],
      conn
    );
    const officerChain = [
      ['Stage 1: Platoon Commander', officer1.userId],
      ['Stage 2: Company Commander', officer2.userId],
      ['Stage 3: Unit Adjutant', officer3.userId],
      ['Stage 4: Commanding Officer', officer4.userId],
    ];
    for (let i = 0; i < officerChain.length; i += 1) {
      await execute(
        `INSERT INTO workflow_stages (workflow_id, stage_order, stage_label, officer_user_id, is_required, is_optional) VALUES (?, ?, ?, ?, 1, 0)`,
        [wfOfficersRes.insertId, i + 1, officerChain[i][0], officerChain[i][1]],
        conn
      );
    }

    // Application 1: Forwarded for Approval (Officer 1 Approved, Officer 2 Pending Review)
    const app1Id = (
      await execute(
        `INSERT INTO leave_applications (
          application_id, personnel_id, category_id, workflow_id, start_date, end_date, total_days,
          reason, contact_during_leave, status, submitted_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Forwarded for Approval', ?, ?, ?)`,
        [
          `LVE-${currentYear}-0001`,
          soldier1.personnelRowId,
          catIds.AL,
          wfStandard,
          `${currentYear}-12-10`,
          `${currentYear}-12-19`,
          10,
          'Annual family visit and scheduled ancestral property registration.',
          '90000-40001 | Village Rampur, Dist. Lucknow',
          `${currentYear}-11-25T14:20:00Z`,
          `${currentYear}-11-25T14:20:00Z`,
          `${currentYear}-11-27T11:05:00Z`,
        ],
        conn
      )
    ).insertId;

    const a1s1 = (
      await execute(
        `INSERT INTO application_officer_assignments (
          application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation,
          is_required, forwarded_status, forwarded_at, decision_status, decision_at, officer_remarks
        ) VALUES (?, 1, 'Stage 1: Platoon Commander', ?, 'Capt. Vikram Rathore', 'Platoon Commander', 1, 'Forwarded', ?, 'Approved', ?, ?)`,
        [app1Id, officer1.userId, `${currentYear}-11-26T09:16:00Z`, `${currentYear}-11-27T11:05:00Z`, 'Recommended; unit handover duty arranged.'],
        conn
      )
    ).insertId;
    await execute(
      `INSERT INTO application_officer_assignments (
        application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation,
        is_required, forwarded_status, forwarded_at, forwarded_by, decision_status
      ) VALUES (?, 2, 'Stage 2: Company Commander', ?, 'Maj. Meera Deshmukh', 'Company Commander', 1, 'Forwarded', ?, ?, 'Pending Review')`,
      [app1Id, officer2.userId, `${currentYear}-11-27T11:05:00Z`, officer1.userId],
      conn
    );
    await execute(
      `INSERT INTO application_officer_assignments (application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation, is_required, forwarded_status, decision_status)
       VALUES (?, 3, 'Stage 3: Unit Adjutant', ?, 'Lt. Col. Harpreet Gill', 'Unit Adjutant', 1, 'Not Forwarded', 'Not Forwarded')`,
      [app1Id, officer3.userId],
      conn
    );
    await execute(
      `INSERT INTO application_officer_assignments (application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation, is_required, forwarded_status, decision_status)
       VALUES (?, 4, 'Stage 4: Commanding Officer', ?, 'Col. Devendra Menon', 'Commanding Officer', 1, 'Not Forwarded', 'Not Forwarded')`,
      [app1Id, officer4.userId],
      conn
    );
    await execute(
      `INSERT INTO officer_decisions (assignment_id, application_id, officer_user_id, officer_name, officer_designation, decision, remarks, decided_at)
       VALUES (?, ?, ?, 'Capt. Vikram Rathore', 'Platoon Commander', 'Approved', 'Recommended; unit handover duty arranged.', ?)`,
      [a1s1, app1Id, officer1.userId, `${currentYear}-11-27T11:05:00Z`],
      conn
    );
    await execute(
      `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
       VALUES (?, ?, 'Capt. Vikram Rathore', 'approving_officer', 'approval', 'Recommended; unit handover duty arranged.', ?)`,
      [app1Id, officer1.userId, `${currentYear}-11-27T11:05:00Z`],
      conn
    );

    // Application 2: Rejected
    const app2Id = (
      await execute(
        `INSERT INTO leave_applications (
          application_id, personnel_id, category_id, workflow_id, start_date, end_date, total_days,
          reason, contact_during_leave, status, submitted_at, completed_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Rejected', ?, ?, ?, ?)`,
        [
          `LVE-${currentYear}-0002`,
          soldier1.personnelRowId,
          catIds.CL,
          wfStandard,
          `${currentYear}-12-02`,
          `${currentYear}-12-06`,
          5,
          'Attending cousin wedding in home district.',
          '90000-40001 | Sector 4, Bhopal',
          `${currentYear}-11-20T16:30:00Z`,
          `${currentYear}-11-22T15:40:00Z`,
          `${currentYear}-11-20T16:30:00Z`,
          `${currentYear}-11-22T15:40:00Z`,
        ],
        conn
      )
    ).insertId;

    const a2s1 = (
      await execute(
        `INSERT INTO application_officer_assignments (application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation, is_required, forwarded_status, forwarded_at, decision_status, decision_at, officer_remarks)
         VALUES (?, 1, 'Stage 1: Platoon Commander', ?, 'Capt. Vikram Rathore', 'Platoon Commander', 1, 'Forwarded', ?, 'Approved', ?, 'Cleared from platoon duty roster.')`,
        [app2Id, officer1.userId, `${currentYear}-11-21T10:02:00Z`, `${currentYear}-11-21T16:10:00Z`],
        conn
      )
    ).insertId;
    const a2s2 = (
      await execute(
        `INSERT INTO application_officer_assignments (application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation, is_required, forwarded_status, forwarded_at, forwarded_by, decision_status, decision_at, rejection_reason, officer_remarks)
         VALUES (?, 2, 'Stage 2: Company Commander', ?, 'Maj. Meera Deshmukh', 'Company Commander', 1, 'Forwarded', ?, ?, 'Rejected', ?, ?, ?)`,
        [
          app2Id,
          officer2.userId,
          `${currentYear}-11-21T16:10:00Z`,
          officer1.userId,
          `${currentYear}-11-22T15:40:00Z`,
          'Annual communication readiness exercise is scheduled from 01 Dec to 07 Dec. Please reapply after 08 Dec once minimum company strength is restored.',
          'Resubmit for dates after 08 Dec.',
        ],
        conn
      )
    ).insertId;
    await execute(
      `INSERT INTO application_officer_assignments (application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation, is_required, forwarded_status, decision_status)
       VALUES (?, 3, 'Stage 3: Unit Adjutant', ?, 'Lt. Col. Harpreet Gill', 'Unit Adjutant', 1, 'Not Forwarded', 'Not Forwarded')`,
      [app2Id, officer3.userId],
      conn
    );
    await execute(
      `INSERT INTO application_officer_assignments (application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation, is_required, forwarded_status, decision_status)
       VALUES (?, 4, 'Stage 4: Commanding Officer', ?, 'Col. Devendra Menon', 'Commanding Officer', 1, 'Not Forwarded', 'Not Forwarded')`,
      [app2Id, officer4.userId],
      conn
    );
    await execute(
      `INSERT INTO officer_decisions (assignment_id, application_id, officer_user_id, officer_name, officer_designation, decision, remarks, decided_at)
       VALUES (?, ?, ?, 'Capt. Vikram Rathore', 'Platoon Commander', 'Approved', 'Cleared from platoon duty roster.', ?)`,
      [a2s1, app2Id, officer1.userId, `${currentYear}-11-21T16:10:00Z`],
      conn
    );
    await execute(
      `INSERT INTO officer_decisions (assignment_id, application_id, officer_user_id, officer_name, officer_designation, decision, rejection_reason, remarks, decided_at)
       VALUES (?, ?, ?, 'Maj. Meera Deshmukh', 'Company Commander', 'Rejected', ?, 'Resubmit for dates after 08 Dec.', ?)`,
      [
        a2s2,
        app2Id,
        officer2.userId,
        'Annual communication readiness exercise is scheduled from 01 Dec to 07 Dec. Please reapply after 08 Dec once minimum company strength is restored.',
        `${currentYear}-11-22T15:40:00Z`,
      ],
      conn
    );

    // Application 3: Forwarded for Approval (Stage 1 Pending Review)
    const app3Id = (
      await execute(
        `INSERT INTO leave_applications (
          application_id, personnel_id, category_id, workflow_id, start_date, end_date, total_days,
          reason, contact_during_leave, status, submitted_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Forwarded for Approval', ?, ?, ?)`,
        [
          `LVE-${currentYear}-0003`,
          soldier1.personnelRowId,
          catIds.SL,
          wfStandard,
          `${currentYear}-12-15`,
          `${currentYear}-12-20`,
          6,
          'Post-dental surgery recovery advised by clinic.',
          '90000-40001 | Kotdwar Residence, Uttarakhand',
          `${currentYear}-11-23T12:10:00Z`,
          `${currentYear}-11-23T12:10:00Z`,
          `${currentYear}-11-24T17:20:00Z`,
        ],
        conn
      )
    ).insertId;
    await execute(
      `INSERT INTO application_officer_assignments (application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation, is_required, forwarded_status, forwarded_at, decision_status)
       VALUES (?, 1, 'Stage 1: Platoon Commander', ?, 'Capt. Vikram Rathore', 'Platoon Commander', 1, 'Forwarded', ?, 'Pending Review')`,
      [app3Id, officer1.userId, `${currentYear}-11-24T08:46:00Z`],
      conn
    );
    await execute(
      `INSERT INTO application_officer_assignments (application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation, is_required, forwarded_status, decision_status)
       VALUES (?, 2, 'Stage 2: Company Commander', ?, 'Maj. Meera Deshmukh', 'Company Commander', 1, 'Not Forwarded', 'Not Forwarded')`,
      [app3Id, officer2.userId],
      conn
    );
    await execute(
      `INSERT INTO application_officer_assignments (application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation, is_required, forwarded_status, decision_status)
       VALUES (?, 3, 'Stage 3: Unit Adjutant', ?, 'Lt. Col. Harpreet Gill', 'Unit Adjutant', 1, 'Not Forwarded', 'Not Forwarded')`,
      [app3Id, officer3.userId],
      conn
    );
    await execute(
      `INSERT INTO application_officer_assignments (application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation, is_required, forwarded_status, decision_status)
       VALUES (?, 4, 'Stage 4: Commanding Officer', ?, 'Col. Devendra Menon', 'Commanding Officer', 1, 'Not Forwarded', 'Not Forwarded')`,
      [app3Id, officer4.userId],
      conn
    );

    // Application 4: Approved Casual Leave for soldier2
    const app4Id = (
      await execute(
        `INSERT INTO leave_applications (
          application_id, personnel_id, category_id, workflow_id, start_date, end_date, total_days,
          reason, contact_during_leave, status, submitted_at, completed_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', ?, ?, ?, ?)`,
        [
          `LVE-${currentYear}-0004`,
          soldier2.personnelRowId,
          catIds.CL,
          wfShort,
          `${currentYear}-11-10`,
          `${currentYear}-11-13`,
          4,
          'Parents medical checkup accompaniment.',
          '90000-40002 | Pune Residence',
          `${currentYear}-11-04T11:30:00Z`,
          `${currentYear}-11-07T14:00:00Z`,
          `${currentYear}-11-04T11:30:00Z`,
          `${currentYear}-11-07T14:00:00Z`,
        ],
        conn
      )
    ).insertId;
    const a4s1 = (
      await execute(
        `INSERT INTO application_officer_assignments (application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation, is_required, forwarded_status, forwarded_at, decision_status, decision_at, officer_remarks)
         VALUES (?, 1, 'Stage 1: Platoon Commander', ?, 'Capt. Vikram Rathore', 'Platoon Commander', 1, 'Forwarded', ?, 'Approved', ?, 'Recommended.')`,
        [app4Id, officer1.userId, `${currentYear}-11-05T09:05:00Z`, `${currentYear}-11-06T10:15:00Z`],
        conn
      )
    ).insertId;
    const a4s2 = (
      await execute(
        `INSERT INTO application_officer_assignments (application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation, is_required, forwarded_status, forwarded_at, forwarded_by, decision_status, decision_at, officer_remarks)
         VALUES (?, 2, 'Stage 2: Company Commander', ?, 'Maj. Meera Deshmukh', 'Company Commander', 1, 'Forwarded', ?, ?, 'Approved', ?, 'Sanctioned.')`,
        [app4Id, officer2.userId, `${currentYear}-11-06T10:15:00Z`, officer1.userId, `${currentYear}-11-07T14:00:00Z`],
        conn
      )
    ).insertId;
    await execute(
      `INSERT INTO officer_decisions (assignment_id, application_id, officer_user_id, officer_name, officer_designation, decision, remarks, decided_at)
       VALUES (?, ?, ?, 'Capt. Vikram Rathore', 'Platoon Commander', 'Approved', 'Recommended.', ?)`,
      [a4s1, app4Id, officer1.userId, `${currentYear}-11-06T10:15:00Z`],
      conn
    );
    await execute(
      `INSERT INTO officer_decisions (assignment_id, application_id, officer_user_id, officer_name, officer_designation, decision, remarks, decided_at)
       VALUES (?, ?, ?, 'Maj. Meera Deshmukh', 'Company Commander', 'Approved', 'Sanctioned.', ?)`,
      [a4s2, app4Id, officer2.userId, `${currentYear}-11-07T14:00:00Z`],
      conn
    );

    // Application 5: Approved Annual Leave for soldier1 (for Leave Certificate)
    const app5Id = (
      await execute(
        `INSERT INTO leave_applications (
          application_id, personnel_id, category_id, workflow_id, start_date, end_date, total_days,
          reason, contact_during_leave, status, submitted_at, completed_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', ?, ?, ?, ?)`,
        [
          `LVE-${currentYear}-0005`,
          soldier1.personnelRowId,
          catIds.AL,
          wfShort,
          `${currentYear}-10-05`,
          `${currentYear}-10-14`,
          10,
          'Annual agricultural harvesting and family maintenance in home village.',
          '90000-40001 | Vill. Rampur, Kotdwar, Uttarakhand',
          `${currentYear}-09-30T10:00:00Z`,
          `${currentYear}-10-03T16:00:00Z`,
          `${currentYear}-09-30T10:00:00Z`,
          `${currentYear}-10-03T16:00:00Z`,
        ],
        conn
      )
    ).insertId;
    const a5s1 = (
      await execute(
        `INSERT INTO application_officer_assignments (application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation, is_required, forwarded_status, forwarded_at, decision_status, decision_at, officer_remarks)
         VALUES (?, 1, 'Stage 1: Platoon Commander', ?, 'Capt. Vikram Rathore', 'Platoon Commander', 1, 'Forwarded', ?, 'Approved', ?, 'Recommended for annual leave.')`,
        [app5Id, officer1.userId, `${currentYear}-10-01T09:10:00Z`, `${currentYear}-10-02T11:00:00Z`],
        conn
      )
    ).insertId;
    const a5s2 = (
      await execute(
        `INSERT INTO application_officer_assignments (application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation, is_required, forwarded_status, forwarded_at, forwarded_by, decision_status, decision_at, officer_remarks)
         VALUES (?, 2, 'Stage 2: Company Commander', ?, 'Maj. Meera Deshmukh', 'Company Commander', 1, 'Forwarded', ?, ?, 'Approved', ?, 'Sanctioned. 10 days Annual Leave granted.')`,
        [app5Id, officer2.userId, `${currentYear}-10-02T11:00:00Z`, officer1.userId, `${currentYear}-10-03T16:00:00Z`],
        conn
      )
    ).insertId;
    await execute(
      `INSERT INTO officer_decisions (assignment_id, application_id, officer_user_id, officer_name, officer_designation, decision, remarks, decided_at)
       VALUES (?, ?, ?, 'Capt. Vikram Rathore', 'Platoon Commander', 'Approved', 'Recommended for annual leave.', ?)`,
      [a5s1, app5Id, officer1.userId, `${currentYear}-10-02T11:00:00Z`],
      conn
    );
    await execute(
      `INSERT INTO officer_decisions (assignment_id, application_id, officer_user_id, officer_name, officer_designation, decision, remarks, decided_at)
       VALUES (?, ?, ?, 'Maj. Meera Deshmukh', 'Company Commander', 'Approved', 'Sanctioned. 10 days Annual Leave granted.', ?)`,
      [a5s2, app5Id, officer2.userId, `${currentYear}-10-03T16:00:00Z`],
      conn
    );

    // Nearest railway station on the sample applications
    const sampleNrs = { 'SOL-DEV-301': 'Kotdwar', 'SOL-DEV-302': 'Pathankot', 'SOL-DEV-303': 'Jhajjar', 'SOL-DEV-304': 'Alwar' };
    for (const [pid, station] of Object.entries(sampleNrs)) {
      await execute(
        `UPDATE leave_applications la JOIN personnel p ON p.id = la.personnel_id SET la.nrs = ? WHERE p.personnel_id = ?`,
        [station, pid],
        conn
      );
    }

    // Initial Audit Log
    await execute(
      `INSERT INTO audit_logs (actor_user_id, actor_username, actor_role, action, target_type, target_id, details, ip_address, created_at)
       VALUES (?, 'admin', 'administrator', 'SYSTEM_SEED', 'database', 'initial', ?, '127.0.0.1', ?)`,
      [admin.userId, JSON.stringify({ note: 'Initialized MySQL database' }), now],
      conn
    );
  });

  return { seeded: true };
}

module.exports = {
  seedIfEmpty,
};
