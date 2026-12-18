import { useState, type FormEvent } from "react";
import type { WorkItem } from "../lib/api";
import { canVerifyFact } from "../lib/review-state";
import { categories, priorities, formatDate, type SaveChange } from "./review-shared";

type Props = { current: WorkItem; canEdit: boolean; save: SaveChange };

export function HumanReview({ current, canEdit, save }: Props) {
  const [category, setCategory] = useState(current.effectiveCategory);
  const [priority, setPriority] = useState(current.effectivePriority);
  const [notes, setNotes] = useState(current.reviewerNotes ?? "");
  const [missingInformation, setMissingInformation] = useState(current.missingInformation.join("\n"));
  const [factValues, setFactValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(current.facts.map((fact) => [fact.id, fact.value])),
  );
  const unverifiedCount = current.facts.filter((fact) => fact.status === "Unverified").length;

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit) return;

    await save(
      "review",
      {
        category,
        priority,
        notes,
        missingInformation: missingInformation
          .split(/\r?\n/)
          .map((value) => value.trim())
          .filter(Boolean),
      },
      "PATCH",
      "Review details saved.",
    );
  }

  return (
    <section className="panel section-card">
      <div className="section-heading">
        <div>
          <p className="eyebrow">HUMAN REVIEW</p>
          <h3>Effective information</h3>
        </div>
        <span className="small-meta">Version {current.version}</span>
      </div>
      {current.status === "PendingReview" && (
        <p className="muted callout">Start review to claim this item before making changes.</p>
      )}
      {current.status === "Resolved" && (
        <p className="success-box callout">
          Resolved by {current.resolvedBy} · {current.resolvedAt ? formatDate(current.resolvedAt) : ""}
        </p>
      )}
      <form onSubmit={submitReview}>
        <div className="form-row">
          <label>
            Category
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              disabled={!canEdit}
            >
              {categories.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
              disabled={!canEdit}
            >
              {priorities.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Reviewer notes
          <textarea
            rows={3}
            maxLength={2000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            disabled={!canEdit}
            placeholder="Add a bounded internal note…"
          />
        </label>
        <label>
          Missing information <span className="label-hint">One item per line</span>
          <textarea
            rows={3}
            maxLength={2400}
            value={missingInformation}
            onChange={(event) => setMissingInformation(event.target.value)}
            disabled={!canEdit}
            placeholder="What still needs clarification?"
          />
        </label>
        <div className="facts-heading">
          <strong>Extracted business facts</strong>
          <span className="muted">Verify values before downstream use.</span>
        </div>
        {current.facts.length === 0 && <p className="muted">No business facts were extracted.</p>}
        <div className="facts-list">
          {current.facts.map((fact) => {
            const visibleValue = factValues[fact.id] ?? fact.value;
            return (
              <div className="fact-row" key={fact.id}>
                <div className="fact-meta">
                  <span className={`fact-state fact-${fact.status.toLowerCase()}`}>{fact.status}</span>
                  <strong>{fact.type}</strong>
                  <small>AI: {fact.originalValue}</small>
                </div>
                <input
                  aria-label={`Reviewed ${fact.type}`}
                  value={visibleValue}
                  maxLength={300}
                  disabled={!canEdit || fact.status === "Rejected"}
                  onChange={(event) => setFactValues({ ...factValues, [fact.id]: event.target.value })}
                />
                {fact.value !== visibleValue && (
                  <small className="label-hint" role="status">
                    Save the correction before verifying this fact.
                  </small>
                )}
                {fact.status !== "Rejected" && (
                  <div className="fact-actions">
                    <button
                      type="button"
                      className="mini-button"
                      disabled={!canEdit || !canVerifyFact(fact.status, fact.value, visibleValue)}
                      onClick={() => void save(`facts/${fact.id}/verify`, {}, "POST", "Fact verified.")}
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      className="mini-button"
                      disabled={!canEdit || !visibleValue.trim()}
                      onClick={() =>
                        void save(
                          `facts/${fact.id}`,
                          { value: visibleValue },
                          "PATCH",
                          "Fact correction saved. Verify the corrected value.",
                        )
                      }
                    >
                      Correct
                    </button>
                    <button
                      type="button"
                      className="mini-button danger-text"
                      disabled={!canEdit || fact.status !== "Unverified"}
                      onClick={() =>
                        void save(`facts/${fact.id}/reject`, {}, "POST", "Unsupported fact rejected.")
                      }
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="form-actions">
          <button className="secondary" type="submit" disabled={!canEdit}>
            Save review
          </button>
          <span className="muted">Changes are recorded with your reviewer identity.</span>
        </div>
      </form>
      {current.status === "InReview" && (
        <div className="resolve-row">
          <span>
            {unverifiedCount
              ? `${unverifiedCount} fact(s) still need a decision.`
              : "All extracted facts have a review decision."}
          </span>
          <button
            className="secondary"
            disabled={!canEdit || unverifiedCount > 0}
            onClick={() => void save("resolve", {}, "POST", "Work item resolved.")}
          >
            Resolve item
          </button>
        </div>
      )}
    </section>
  );
}
