"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  getSession,
  listWorkItems,
  signOut,
  type ReviewerSession,
  type WorkItemFilters,
  type WorkItemPage,
} from "../lib/api";
import { loadFailed, loading, type LoadState } from "../lib/review-state";
import { WorkQueue } from "./work-queue";
import { ReviewDetail } from "./review-detail";

const emptyFilters: WorkItemFilters = { pageNumber: 1, pageSize: 20 };

export default function ReviewWorkspace() {
  const router = useRouter();
  const [session, setSession] = useState<ReviewerSession | null | undefined>(undefined);
  const [inbox, setInbox] = useState<LoadState<WorkItemPage>>(loading());
  const [filters, setFilters] = useState<WorkItemFilters>(emptyFilters);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [queueRefresh, setQueueRefresh] = useState(0);

  function refreshQueue() {
    setQueueRefresh((value) => value + 1);
  }

  useEffect(() => {
    let active = true;
    getSession()
      .then((value) => {
        if (active) setSession(value);
      })
      .catch(() => {
        if (active) setSession(null);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (session === null) router.replace("/login");
  }, [router, session]);

  useEffect(() => {
    if (!session) return;
    let active = true;
    setInbox(loading());
    listWorkItems(filters)
      .then((value) => {
        if (active) setInbox({ status: "ready", value });
      })
      .catch((error) => {
        if (active) setInbox(loadFailed(error));
      });
    return () => {
      active = false;
    };
  }, [filters, session, queueRefresh]);

  async function logout() {
    try {
      await signOut();
    } finally {
      setSession(null);
    }
  }

  if (session === undefined) return <main className="center-state">Loading reviewer session…</main>;
  if (session === null) {
    return <main className="center-state">Opening sign in…</main>;
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Smart Inbox home">
          <span className="brand-mark">SI</span>
          <span>
            <strong>Smart Inbox</strong>
            <small>Human review</small>
          </span>
        </a>
        <div className="account">
          <span className="reviewer-avatar" aria-hidden="true">
            {session.displayName.slice(0, 1).toUpperCase()}
          </span>
          <span className="reviewer-name">{session.displayName}</span>
          <button className="quiet-button" onClick={logout}>
            Sign out
          </button>
        </div>
      </header>

      <section className="page-heading">
        <div>
          <p className="eyebrow">REVIEW WORKSPACE</p>
          <h1>Inbox</h1>
          <p className="muted">
            Review classified messages, verify facts, and prepare internal response drafts.
          </p>
        </div>
        <div className="privacy-pill">
          <span className="status-dot" />
          Local reviewer session
        </div>
      </section>

      <div className="workspace-grid">
        <WorkQueue
          inbox={inbox}
          filters={filters}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onFilter={setFilters}
          onRefresh={refreshQueue}
        />
        <section className="detail-panel">
          {!selectedId && (
            <div className="panel empty-detail">
              <span className="empty-icon">✉</span>
              <h2>Select a message</h2>
              <p className="muted">
                Choose an item from the work queue to review its classification and response draft.
              </p>
            </div>
          )}

          {selectedId && (
            <ReviewDetail key={selectedId} selectedId={selectedId} session={session} onSaved={refreshQueue} />
          )}
        </section>
      </div>
    </main>
  );
}
