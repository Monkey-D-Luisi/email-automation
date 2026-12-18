using SmartInbox.Domain.WorkItems;

namespace SmartInbox.Application.WorkItems.Ports;

public interface IGmailDraftExportRepository
{
    // A missing work item returns null. An existing item with no exports returns an empty list.
    Task<IReadOnlyList<GmailDraftExport>?> ListByWorkItemAsync(Guid workItemId, CancellationToken cancellationToken = default);
    Task<(GmailDraftExport Export, bool Created)> CreateOrGetAsync(
        GmailDraftExport export,
        int expectedWorkItemVersion,
        CancellationToken cancellationToken = default);
    Task<GmailDraftExport?> ClaimPendingAsync(string destinationMailboxId, TimeSpan leaseDuration, DateTimeOffset now, CancellationToken cancellationToken = default);
    Task<GmailDraftExport?> ClaimPendingAsync(DraftExportProvider provider, string destinationMailboxId, TimeSpan leaseDuration, DateTimeOffset now, CancellationToken cancellationToken = default);
    Task<GmailDraftExportTransition> CompleteAsync(
        Guid exportId,
        Guid attemptId,
        string gmailDraftId,
        DateTimeOffset now,
        CancellationToken cancellationToken = default);
    Task<GmailDraftExportTransition> CompleteAsync(
        DraftExportProvider provider,
        Guid exportId,
        Guid attemptId,
        string externalDraftId,
        DateTimeOffset now,
        CancellationToken cancellationToken = default);
    Task<GmailDraftExportTransition> FailAsync(
        Guid exportId,
        Guid attemptId,
        GmailDraftExportFailureKind failureKind,
        DateTimeOffset now,
        CancellationToken cancellationToken = default);
    Task<GmailDraftExportTransition> FailAsync(
        DraftExportProvider provider,
        Guid exportId,
        Guid attemptId,
        GmailDraftExportFailureKind failureKind,
        DateTimeOffset now,
        CancellationToken cancellationToken = default);
    Task<GmailDraftExport?> RetryAfterManualCheckAsync(
        Guid workItemId,
        Guid exportId,
        int expectedWorkItemVersion,
        string destinationMailboxId,
        string reviewerId,
        DateTimeOffset now,
        CancellationToken cancellationToken = default);
    Task<GmailDraftExport?> RetryAfterManualCheckAsync(
        Guid workItemId,
        Guid exportId,
        int expectedWorkItemVersion,
        string destinationMailboxId,
        string reviewerId,
        DraftExportProvider provider,
        DateTimeOffset now,
        CancellationToken cancellationToken = default);
    Task<GmailDraftExport?> ReconcileAsync(
        Guid workItemId,
        Guid exportId,
        int expectedWorkItemVersion,
        string destinationMailboxId,
        string reviewerId,
        string gmailDraftId,
        DateTimeOffset now,
        CancellationToken cancellationToken = default);
    Task<GmailDraftExport?> ReconcileAsync(
        Guid workItemId,
        Guid exportId,
        int expectedWorkItemVersion,
        string destinationMailboxId,
        string reviewerId,
        string externalDraftId,
        DraftExportProvider provider,
        DateTimeOffset now,
        CancellationToken cancellationToken = default);
}
