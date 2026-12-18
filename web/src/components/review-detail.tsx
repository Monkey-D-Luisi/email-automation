import { useEffect, useState } from "react";
import {
  getGmailDraftExports,
  getHistory,
  getWorkItem,
  mutateWorkItem,
  type WorkItem,
  type ReviewerSession,
  type AuditEntry,
  type GmailDraftExportList,
} from "../lib/api";
import { loadFailed, loading, mutationFailure, type LoadState } from "../lib/review-state";
import { HumanReview } from "./human-review";
import { MessageSummary } from "./message-summary";
import { ResponseDraft } from "./response-draft";
import { ReviewHistory } from "./review-history";
import { formatDate, type RunAction, type SaveChange } from "./review-shared";

type Props = { selectedId: string; session: ReviewerSession; onSaved: () => void };

export function ReviewDetail({ selectedId, session, onSaved }: Props) {
  const [detail, setDetail] = useState<LoadState<WorkItem>>(loading());
  const [history, setHistory] = useState<LoadState<AuditEntry[]>>(loading());
  const [exportState, setExportState] = useState<LoadState<GmailDraftExportList>>(loading());
  const [refreshNumber, setRefreshNumber] = useState(0);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");

  function reload() {
    setDetail(loading());
    setRefreshNumber((value) => value + 1);
  }

  useEffect(() => {
    let active = true;
    setHistory(loading());
    setExportState(loading());
    Promise.all([getWorkItem(selectedId), getHistory(selectedId)])
      .then(([item, audit]) => {
        if (!active) return;
        setDetail({ status: "ready", value: item });
        setHistory({ status: "ready", value: audit.entries });
        setStale(false);
        setFailure("");
      })
      .catch((error) => {
        if (active) setDetail(loadFailed(error));
      });
    getGmailDraftExports(selectedId)
      .then((value) => {
        if (active) setExportState({ status: "ready", value });
      })
      .catch((error) => {
        if (active) setExportState(loadFailed(error));
      });
    return () => {
      active = false;
    };
  }, [selectedId, refreshNumber]);

  const runAction: RunAction = async (send, success) => {
    setBusy(true);
    setFailure("");
    setNotice("");
    try {
      await send();
      setNotice(success);
      reload();
      onSaved();
    } catch (error) {
      const outcome = mutationFailure(error);
      setFailure(outcome.message);
      setStale(outcome.stale);
    } finally {
      setBusy(false);
    }
  };

  if (detail.status === "loading") return <div className="panel list-state">Loading message details…</div>;
  if (detail.status === "error")
    return (
      <div className="panel error-box" role="alert">
        {detail.message}
        <button className="text-button" onClick={reload}>
          Try again
        </button>
      </div>
    );

  const current = detail.value;
  const canEdit = current.status === "InReview" && !stale && !busy;
  const save: SaveChange = (path, payload, method, success) => {
    const url = `/api/v1/work-items/${current.id}/${path}`;
    return runAction(
      () => mutateWorkItem(url, { ...payload, expectedVersion: current.version }, method),
      success,
    );
  };

  return (
    <>
      <div className="detail-header panel">
        <div>
          <div className="detail-title-row">
            <span className={`status-badge status-${current.status.toLowerCase()}`}>{current.status}</span>
            {current.originalClassification?.requiresReview && (
              <span className="review-flag">Needs attention</span>
            )}
          </div>
          <h2>{current.subject || "(No subject)"}</h2>
          <p className="muted">
            {current.senderName ? `${current.senderName} · ` : ""}
            {current.senderEmail ?? "Unknown sender"} · {formatDate(current.receivedAt)}
          </p>
        </div>
        <div className="detail-header-actions">
          {current.status === "PendingReview" && (
            <button
              className="primary"
              disabled={busy || stale}
              onClick={() => void save("start-review", {}, "POST", "Review assigned to you.")}
            >
              Start review
            </button>
          )}
          {stale && (
            <button className="secondary" onClick={reload}>
              Reload latest version
            </button>
          )}
        </div>
      </div>
      {(failure || notice) && (
        <div
          className={failure ? "error-box inline-message" : "success-box inline-message"}
          role={failure ? "alert" : "status"}
        >
          {failure || notice}
        </div>
      )}
      <div className="detail-columns">
        <div className="detail-main">
          <MessageSummary item={current} />
          <HumanReview current={current} canEdit={canEdit} save={save} />
          <ResponseDraft
            current={current}
            session={session}
            canEdit={canEdit}
            exportState={exportState}
            save={save}
            runAction={runAction}
          />
        </div>
        <ReviewHistory history={history} onRefresh={reload} />
      </div>
    </>
  );
}
