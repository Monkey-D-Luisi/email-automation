import type { WorkItem } from "../lib/api";
import { formatDate } from "./review-shared";

export function MessageSummary({ item }: { item: WorkItem }) {
  const classification = item.originalClassification;
  return (
    <>
      <section className="panel section-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">SOURCE MESSAGE</p>
            <h3>Original email</h3>
          </div>
          <span className="small-meta">Received {formatDate(item.receivedAt)}</span>
        </div>
        <div className="email-body">{item.bodyText || "(No plain-text body)"}</div>
      </section>

      <section className="panel section-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">AI ANALYSIS</p>
            <h3>Original classification</h3>
          </div>
          <span
            className={`status-badge ${classification?.requiresReview ? "status-attention" : "status-done"}`}
          >
            {classification?.requiresReview ? "Review required" : "No warning"}
          </span>
        </div>
        {classification ? (
          <>
            <p className="classification-summary">{classification.summary}</p>
            <div className="classification-chips">
              <span>{classification.category}</span>
              <span>{classification.priority}</span>
              <span>{classification.language}</span>
            </div>
            {classification.reviewReasons.length > 0 && (
              <div className="reason-list">
                <strong>Review reasons</strong>
                <ul>
                  {classification.reviewReasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            )}
            {classification.warnings.length > 0 && (
              <div className="reason-list">
                <strong>Warnings</strong>
                <ul>
                  {classification.warnings.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <p className="muted">No completed classification is available.</p>
        )}
        <div className="diagnostics">
          <strong>Processing</strong>
          <span>
            {item.processingStatus} · {item.processingAttemptCount} attempt(s)
            {item.processingFailureKind ? ` · ${item.processingFailureKind}` : ""}
          </span>
          {item.processingFailureMessage && <span className="muted">{item.processingFailureMessage}</span>}
        </div>
      </section>
    </>
  );
}
