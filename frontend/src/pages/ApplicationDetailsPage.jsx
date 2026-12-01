{/* Visual Approval Chain Tracker */ }
<ApprovalChainTracker
  assignments={application.assignments}
  applicationStatus={application.status}
  correctionActionSlot={
    canEdit ? (
      <Link
        to={`/personnel/apply?edit=${application.id}`}
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold border border-army-mossDark text-army-mossDark hover:bg-army-mossDark hover:text-white transition-colors"
      >
        <Edit3 className="w-4 h-4" />
        Edit & Resubmit
      </Link>
    ) : null
  }
/>

{/* Remarks & Activity Log */ }
          <div className="bg-white rounded-2xl border border-army-gray/60 p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <MessageSquare className="w-4 h-4 text-army-mossDark" />
              <h3 className="text-base font-bold text-army-dark">
                Verification & Officer Remarks Log
              </h3>
            </div>

            {!visibleRemarks || visibleRemarks.length === 0 ? (
              <p className="text-sm text-army-dark/65">
                No remarks recorded yet.
              </p>
            ) : (
              <div className="space-y-3">
                {visibleRemarks.map((rem) => (
                  <div
                    key={rem.id}
                    className="rounded-xl border border-army-gray/45 bg-[#F6F7F4] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-bold text-army-dark">
                          {rem.author_name}
                        </span>
                        <span className="mx-1.5 text-army-gray">·</span>
                        <span className="text-army-dark/70">
                          {formatRole(rem.author_role)}
                        </span>
                        <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-army-moss/25 text-army-dark">
                          {rem.remark_type.replace('_', ' ')}
                        </span>
                      </div>
                      <span className="text-army-dark/60">
                        {formatDateTime(rem.created_at)}
                      </span>
                    </div>
                    <p className="text-sm text-army-dark mt-2 whitespace-pre-wrap">
                      {rem.content}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <ConfirmDialog
            isOpen={cancelOpen}
            onClose={() => setCancelOpen(false)}
            onConfirm={handleCancel}
            loading={actionLoading}
            title="Cancel Leave Application"
            message={`Are you sure you want to cancel leave application ${application.application_id}? This action will record the cancellation in the audit log.`}
            confirmLabel="Yes, Cancel Application"
          />

          <RejectionReasonModal
            isOpen={rejectionBannerModalOpen}
            onClose={() => setRejectionBannerModalOpen(false)}
            selectedAssignment={rejectedAssignments[0]}
            allRejections={rejectedAssignments}
          />
        </div >
      )}
    </DashboardLayout >

  {/* Leave Certificate Modal – rendered outside DashboardLayout */ }
{
  certOpen && application && (
    <LeaveCertificate
      application={application}
      onClose={() => setCertOpen(false)}
    />
  )
}

{/* Applicant Profile Modal */ }
{
  application && (
    <ApplicantProfileModal
      isOpen={applicantProfileOpen}
      onClose={() => setApplicantProfileOpen(false)}
      personnelId={application.personnel_id}
      fallbackApplicant={{
        full_name: application.applicant_name,
        personnel_id: application.applicant_personnel_id,
        designation: application.applicant_designation,
        unit: application.applicant_unit,
        contact_number: application.applicant_contact,
        permanent_address: application.applicant_permanent_address,
      }}
    />
  )
}
    </>
  );
