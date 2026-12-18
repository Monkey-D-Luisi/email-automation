import { useState } from "react";
import {
  createGmailDraftExport,
  reconcileGmailDraftExport,
  retryGmailDraftExport,
  type ReviewerSession,
  type WorkItem,
  type DraftExportProvider,
  type GmailDraftExport,
  type GmailDraftExportList,
} from "../lib/api";
import {
  canRequestDraftExport,
  canManuallyResolveGmailDraftExport,
  type LoadState,
} from "../lib/review-state";
import type { RunAction } from "./review-shared";

type Props = {
  current: WorkItem;
  session: ReviewerSession;
  canEdit: boolean;
  exportState: LoadState<GmailDraftExportList>;
  draftSubject: string;
  draftBody: string;
  runAction: RunAction;
};

export function DraftExportPanel({
  current,
  session,
  canEdit,
  exportState,
  draftSubject,
  draftBody,
  runAction,
}: Props) {
  const revision = current.draft?.revisions.at(-1);
  const [exportRecipient, setExportRecipient] = useState(current.draft?.recipientEmail ?? "");
  const [exportProvider, setExportProvider] = useState<DraftExportProvider>(
    session.gmailDraftExportEnabled ? "Gmail" : "Outlook",
  );
  const [recipientConfirmed, setRecipientConfirmed] = useState(false);

  const listedExports = exportState.status === "ready" ? exportState.value.exports : [];
  const selectedDestination =
    exportProvider === "Gmail"
      ? {
          enabled:
            session.gmailDraftExportEnabled && exportState.status === "ready" && exportState.value.enabled,
          mailboxId: session.gmailDraftExportMailboxId ?? null,
        }
      : {
          enabled:
            session.outlookDraftExportEnabled &&
            exportState.status === "ready" &&
            exportState.value.outlookEnabled,
          mailboxId: session.outlookDraftExportMailboxId ?? null,
        };
  const canCreateExternalDraft = canRequestDraftExport({
    provider: exportProvider,
    enabled: selectedDestination.enabled,
    workItemStatus: current.status,
    reviewerOwnsItem: current.assignedReviewerId === session.reviewerId,
    revision: revision?.revision ?? null,
    revisionStatus: revision?.status ?? null,
    persistedSubject: revision?.subject ?? null,
    persistedBody: revision?.body ?? null,
    visibleSubject: draftSubject,
    visibleBody: draftBody,
    savedRecipient: current.draft?.recipientEmail ?? null,
    confirmedRecipient: exportRecipient,
    recipientConfirmed,
    exports: listedExports,
    mailboxId: selectedDestination.mailboxId,
  });

  async function createExternalDraft() {
    if (!canEdit || !revision || !canCreateExternalDraft || !selectedDestination.mailboxId) return;
    const request = {
      expectedVersion: current.version,
      revision: revision.revision,
      destinationMailboxId: selectedDestination.mailboxId,
      recipientEmail: exportRecipient,
      provider: exportProvider,
    };

    await runAction(
      () => createGmailDraftExport(current.id, request),
      `${exportProvider} draft export requested.`,
    );
  }

  return (
    <section className="panel section-card gmail-export-card">
      <div className="section-heading">
        <div>
          <p className="eyebrow">EXTERNAL DRAFT</p>
          <h3>Create {exportProvider} Draft</h3>
        </div>
      </div>
      <p className="muted">This creates an unsent draft in {exportProvider}. It never sends a message.</p>
      <label>
        Destination provider
        <select
          value={exportProvider}
          onChange={(event) => {
            setExportProvider(event.target.value as DraftExportProvider);
            setRecipientConfirmed(false);
          }}
          disabled={!canEdit}
        >
          {session.gmailDraftExportEnabled && session.gmailDraftExportMailboxId && (
            <option value="Gmail">Gmail</option>
          )}
          {session.outlookDraftExportEnabled && session.outlookDraftExportMailboxId && (
            <option value="Outlook">Outlook</option>
          )}
        </select>
      </label>
      <p className="recipient-line">
        Destination mailbox: <strong>{selectedDestination.mailboxId}</strong>
      </p>
      {revision?.status !== "Approved" && (
        <p className="muted callout">
          The current response revision must be approved before it can be exported.
        </p>
      )}
      {current.draft && (
        <>
          <label>
            Confirm recipient
            <input
              value={exportRecipient}
              onChange={(event) => {
                setExportRecipient(event.target.value);
                setRecipientConfirmed(false);
              }}
              disabled={!canEdit}
            />
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={recipientConfirmed}
              onChange={(event) => setRecipientConfirmed(event.target.checked)}
              disabled={!canEdit}
            />{" "}
            I confirm this recipient, destination mailbox, and approved revision, and authorize creation of
            the unsent {exportProvider} draft.
          </label>
          <button
            className="primary"
            type="button"
            disabled={!canEdit || !canCreateExternalDraft}
            onClick={() => void createExternalDraft()}
          >
            Create {exportProvider} Draft
          </button>
        </>
      )}
      {exportState.status === "loading" && <p className="muted">Loading export status…</p>}
      {exportState.status === "error" && (
        <p className="form-error" role="alert">
          {exportState.message}
        </p>
      )}
      {exportState.status === "ready" && exportState.value.exports.length === 0 && (
        <p className="muted">No external draft exports have been requested.</p>
      )}
      {exportState.status === "ready" && (
        <div className="gmail-export-list" key={exportProvider}>
          {exportState.value.exports.map((exported) => (
            <div className="gmail-export-item" key={exported.id}>
              <div>
                <strong>
                  {exported.provider} · {exported.status}
                </strong>
                <span>
                  Revision {exported.approvedRevision} · {exported.destinationMailboxId} ·{" "}
                  {exported.recipientEmail}
                </span>
                {exported.externalDraftId && (
                  <span>
                    {exported.provider} draft ID: <code>{exported.externalDraftId}</code>
                  </span>
                )}
                {exported.failureKind && (
                  <span className="muted">
                    {exported.failureKind === "ProviderOutcomeUnknown"
                      ? `${exported.provider} may have created the draft; check its Drafts folder before retrying.`
                      : "The provider call did not start."}
                  </span>
                )}
              </div>

              {canManuallyResolveGmailDraftExport(exported.status) && (
                <ExportResolution
                  exported={exported}
                  current={current}
                  canEdit={canEdit}
                  runAction={runAction}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// Each failed export requires its own mailbox check, even on the same message.
type ResolutionProps = {
  exported: GmailDraftExport;
  current: WorkItem;
  canEdit: boolean;
  runAction: RunAction;
};

function ExportResolution({ exported, current, canEdit, runAction }: ResolutionProps) {
  const [noDraftExistsConfirmed, setNoDraftExistsConfirmed] = useState(false);
  const [reconciledDraftId, setReconciledDraftId] = useState("");

  async function retryExternalDraft() {
    if (!canEdit || !noDraftExistsConfirmed) return;
    const request = {
      expectedVersion: current.version,
      confirmedNoDraftExists: true,
      provider: exported.provider,
    };
    await runAction(
      () => retryGmailDraftExport(current.id, exported.id, request),
      `${exported.provider} draft export queued after manual verification.`,
    );
  }

  async function recordFoundDraft() {
    if (!canEdit || !reconciledDraftId.trim()) return;
    const request = {
      expectedVersion: current.version,
      provider: exported.provider,
      externalDraftId: reconciledDraftId.trim(),
    };
    await runAction(
      () => reconcileGmailDraftExport(current.id, exported.id, request),
      `Found ${exported.provider} draft recorded.`,
    );
  }

  return (
    <div className="gmail-export-resolution">
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={noDraftExistsConfirmed}
          onChange={(event) => setNoDraftExistsConfirmed(event.target.checked)}
          disabled={!canEdit}
        />{" "}
        I checked the configured {exported.provider} mailbox and confirmed no matching draft exists.
      </label>
      <button
        className="secondary"
        type="button"
        disabled={!canEdit || !noDraftExistsConfirmed}
        onClick={() => void retryExternalDraft()}
      >
        Retry after checking {exported.provider}
      </button>
      <label>
        Found {exported.provider} draft ID
        <input
          value={reconciledDraftId}
          onChange={(event) => setReconciledDraftId(event.target.value)}
          disabled={!canEdit}
        />
      </label>
      <button
        className="secondary"
        type="button"
        disabled={!canEdit || !reconciledDraftId.trim()}
        onClick={() => void recordFoundDraft()}
      >
        Record found draft
      </button>
    </div>
  );
}
