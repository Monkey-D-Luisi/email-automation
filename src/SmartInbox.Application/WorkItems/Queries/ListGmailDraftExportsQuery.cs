using FluentValidation;
using MediatR;
using SmartInbox.Application.WorkItems.Ports;
using SmartInbox.Domain.WorkItems;

namespace SmartInbox.Application.WorkItems.Queries;

public sealed record ListGmailDraftExportsQuery(Guid WorkItemId) : IRequest<IReadOnlyList<GmailDraftExport>?>;

public sealed class ListGmailDraftExportsQueryValidator : AbstractValidator<ListGmailDraftExportsQuery>
{
    public ListGmailDraftExportsQueryValidator() => RuleFor(query => query.WorkItemId).NotEmpty();
}

public sealed class ListGmailDraftExportsQueryHandler(IGmailDraftExportRepository exports)
    : IRequestHandler<ListGmailDraftExportsQuery, IReadOnlyList<GmailDraftExport>?>
{
    public Task<IReadOnlyList<GmailDraftExport>?> Handle(
        ListGmailDraftExportsQuery query,
        CancellationToken cancellationToken) =>
        exports.ListByWorkItemAsync(query.WorkItemId, cancellationToken);
}
