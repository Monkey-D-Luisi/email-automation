import { useState, type FormEvent } from "react";
import type { ReviewerSession, WorkItem, GmailDraftExportList } from "../lib/api";
import { canApproveDraft, type LoadState } from "../lib/review-state";
import { formatDate, type SaveChange, type RunAction } from "./review-shared";
import { DraftExportPanel } from "./draft-export-panel";

type Props = {
  current: WorkItem;
  session: ReviewerSession;
  canEdit: boolean;
  exportState: LoadState<GmailDraftExportList>;
  save: SaveChange;
  runAction: RunAction;
};

export function ResponseDraft({ current, session, canEdit, exportState, save, runAction }: Props) {
  const revision = current.draft?.revisions.at(-1);
  const [draftSubject, setDraftSubject] = useState(revision?.subject ?? "");
  const [draftBody, setDraftBody] = useState(revision?.body ?? "");
  const [draftFeedback, setDraftFeedback] = useState(revision?.feedback ?? "");
  const canApprove =
    revision && canApproveDraft(revision.status, revision.subject, revision.body, draftSubject, draftBody);

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit) return;

    await save(
      "draft",
      { subject: draftSubject, body: draftBody },
      "POST",
      "A new unapproved draft revision was saved.",
    );
  }

  return (
    <>
      <section className="panel section-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">INTERNAL ONLY</p>
            <h3>Response draft</h3>
          </div>
          {revision && (
            <span className={`status-badge status-${revision.status.toLowerCase()}`}>
              {revision.status} · v{revision.revision}
            </span>
          )}
        </div>
        <p className="muted draft-notice">Approval does not send an email or create an external draft.</p>
        {current.draft && (
          <p className="recipient-line">
            Prepared for <strong>{current.draft.recipientEmail}</strong> from the original sender.
          </p>
        )}
        <form onSubmit={saveDraft}>
          <label>
            Subject
            <input
              value={draftSubject}
              onChange={(event) => setDraftSubject(event.target.value)}
              maxLength={998}
              disabled={!canEdit}
              placeholder="Response subject"
            />
          </label>
          <label>
            Body
            <textarea
              rows={8}
              value={draftBody}
              onChange={(event) => setDraftBody(event.target.value)}
              maxLength={20000}
              disabled={!canEdit}
              placeholder="Write a response for reviewer approval…"
            />
          </label>
          <div className="draft-actions">
            <button
              className="secondary"
              type="submit"
              disabled={!canEdit || !draftSubject.trim() || !draftBody.trim()}
            >
              Save new revision
            </button>
            {session.aiDraftingEnabled && (
              <button
                className="secondary"
                type="button"
                disabled={!canEdit}
                onClick={() =>
                  void save(
                    "draft/generate",
                    {},
                    "POST",
                    "AI proposal saved as an unapproved draft revision.",
                  )
                }
              >
                Propose with AI
              </button>
            )}
          </div>
        </form>
        {revision && revision.status === "Draft" && !canApprove && (
          <p className="muted callout" role="status">
            Unsaved changes are not part of the saved revision. Save a new revision before approval.
          </p>
        )}
        {revision && (
          <div className="decision-box">
            <label>
              Decision feedback
              <textarea
                rows={2}
                maxLength={500}
                value={draftFeedback}
                onChange={(event) => setDraftFeedback(event.target.value)}
                disabled={!canEdit || revision.status !== "Draft"}
                placeholder="Optional reason for rejection"
              />
            </label>
            <div className="draft-actions">
              <button
                className="primary"
                disabled={!canEdit || !canApprove}
                onClick={() =>
                  void save(
                    "draft/approve",
                    { revision: revision.revision },
                    "POST",
                    "Draft approved for a future separately controlled workflow.",
                  )
                }
              >
                Approve revision
              </button>
              <button
                className="danger-button"
                disabled={!canEdit || revision.status !== "Draft"}
                onClick={() =>
                  void save(
                    "draft/reject",
                    { revision: revision.revision, feedback: draftFeedback },
                    "POST",
                    "Draft rejected.",
                  )
                }
              >
                Reject revision
              </button>
            </div>
            {revision.decidedAt && (
              <p className="small-meta">
                {revision.status} by {revision.decidedBy} · {formatDate(revision.decidedAt)}
                {revision.feedback ? ` · ${revision.feedback}` : ""}
              </p>
            )}
            {revision.generationMetrics && (
              <p className="small-meta">
                Generated with {revision.generationMetrics.providerId} / {revision.generationMetrics.model}
                {revision.generationMetrics.outputTokens !== null
                  ? ` · ${revision.generationMetrics.outputTokens} output tokens`
                  : ""}
                {revision.generationMetrics.estimatedCostUsd !== null
                  ? ` · estimated $${revision.generationMetrics.estimatedCostUsd.toFixed(4)}`
                  : ""}
              </p>
            )}
          </div>
        )}
      </section>

      {(session.gmailDraftExportEnabled || session.outlookDraftExportEnabled) && (
        <DraftExportPanel
          current={current}
          session={session}
          canEdit={canEdit}
          exportState={exportState}
          draftSubject={draftSubject}
          draftBody={draftBody}
          runAction={runAction}
        />
      )}
    </>
  );
}
