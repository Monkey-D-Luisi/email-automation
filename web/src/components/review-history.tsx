import type { AuditEntry } from "../lib/api";
import type { LoadState } from "../lib/review-state";
import { formatDate } from "./review-shared";

type Props = { history: LoadState<AuditEntry[]>; onRefresh: () => void };

export function ReviewHistory({ history, onRefresh }: Props) {
  return (
    <aside className="history-column">
      <section className="panel section-card history-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">ACCOUNTABILITY</p>
            <h3>Review history</h3>
          </div>
          <button className="icon-button" aria-label="Refresh review history" onClick={onRefresh}>
            ↻
          </button>
        </div>
        {history.status === "loading" && <p className="muted">Loading history…</p>}
        {history.status === "error" && <p className="form-error">{history.message}</p>}
        {history.status === "ready" && history.value.length === 0 && (
          <p className="muted">No review actions recorded yet.</p>
        )}
        {history.status === "ready" && (
          <ol className="timeline">
            {history.value.map((entry) => (
              <li key={entry.id}>
                <span className="timeline-dot" />
                <div>
                  <strong>{entry.action.replaceAll(/([a-z])([A-Z])/g, "$1 $2")}</strong>
                  <p>{entry.summary}</p>
                  <small>
                    {entry.actorId} · {formatDate(entry.occurredAt)}
                  </small>
                  {entry.revision && <small>Revision {entry.revision}</small>}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </aside>
  );
}
