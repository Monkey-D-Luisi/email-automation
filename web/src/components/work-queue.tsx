import type { WorkItemFilters, WorkItemPage } from "../lib/api";
import type { LoadState } from "../lib/review-state";
import { categories, priorities, formatDate } from "./review-shared";

const statuses = ["PendingReview", "InReview", "Resolved"];

type Props = {
  inbox: LoadState<WorkItemPage>;
  filters: WorkItemFilters;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onFilter: (filters: WorkItemFilters) => void;
  onRefresh: () => void;
};

export function WorkQueue({ inbox, filters, selectedId, onSelect, onFilter, onRefresh }: Props) {
  const pages =
    inbox.status === "ready" ? Math.max(1, Math.ceil(inbox.value.totalCount / inbox.value.pageSize)) : 1;

  function filterBy(field: "category" | "status" | "priority", value: string) {
    onFilter({ ...filters, [field]: value || undefined, pageNumber: 1 });
  }

  return (
    <aside className="inbox-panel panel">
      <div className="panel-heading">
        <div>
          <h2>Work queue</h2>
          <p className="muted">
            {inbox.status === "ready" ? `${inbox.value.totalCount} items` : "Classified messages"}
          </p>
        </div>
        <button className="icon-button" aria-label="Refresh inbox" onClick={onRefresh}>
          ↻
        </button>
      </div>
      <div className="filter-grid">
        <label>
          Status
          <select value={filters.status ?? ""} onChange={(event) => filterBy("status", event.target.value)}>
            <option value="">All statuses</option>
            {statuses.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label>
          Priority
          <select
            value={filters.priority ?? ""}
            onChange={(event) => filterBy("priority", event.target.value)}
          >
            <option value="">All priorities</option>
            {priorities.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label>
          Category
          <select
            value={filters.category ?? ""}
            onChange={(event) => filterBy("category", event.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
      </div>
      {inbox.status === "loading" && <div className="list-state">Loading work items…</div>}
      {inbox.status === "error" && (
        <div className="list-state error-box" role="alert">
          {inbox.message}
          <button className="text-button" onClick={onRefresh}>
            Try again
          </button>
        </div>
      )}
      {inbox.status === "ready" && inbox.value.items.length === 0 && (
        <div className="list-state">
          <span className="empty-icon">✓</span>
          <strong>Nothing in this view</strong>
          <span className="muted">Try a different filter or check back later.</span>
        </div>
      )}
      {inbox.status === "ready" && inbox.value.items.length > 0 && (
        <div className="work-list">
          {inbox.value.items.map((item) => (
            <button
              key={item.id}
              className={`work-list-item ${selectedId === item.id ? "selected" : ""}`}
              onClick={() => onSelect(item.id)}
            >
              <span className="work-item-top">
                <strong>{item.subject || "(No subject)"}</strong>
                <span className={`priority priority-${item.priority.toLowerCase()}`}>{item.priority}</span>
              </span>
              <span className="work-item-sender">
                {item.senderName || item.senderEmail || "Unknown sender"}
              </span>
              <span className="work-item-bottom">
                <span>{item.category}</span>
                <span>{formatDate(item.receivedAt)}</span>
              </span>
              {item.requiresReview && <span className="review-flag">Needs attention</span>}
            </button>
          ))}
        </div>
      )}
      {inbox.status === "ready" && (
        <div className="pagination">
          <button
            className="quiet-button"
            disabled={filters.pageNumber <= 1}
            onClick={() => onFilter({ ...filters, pageNumber: filters.pageNumber - 1 })}
          >
            ← Previous
          </button>
          <span>
            Page {filters.pageNumber} of {pages}
          </span>
          <button
            className="quiet-button"
            disabled={filters.pageNumber >= pages}
            onClick={() => onFilter({ ...filters, pageNumber: filters.pageNumber + 1 })}
          >
            Next →
          </button>
        </div>
      )}
    </aside>
  );
}
