using MediatR;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using SmartInbox.API.Authentication;
using SmartInbox.API.V1.Gmail.Contracts;
using SmartInbox.API.V1.WorkItems.Contracts;
using SmartInbox.Application.WorkItems.Commands;
using SmartInbox.Application.WorkItems.Queries;
using SmartInbox.Domain.WorkItems;

namespace SmartInbox.API.V1.WorkItems.Endpoints;

internal static class DraftExportEndpoints
{
    internal static void Map(RouteGroupBuilder workItems)
    {
        workItems.MapGet("/{id:guid}/draft-exports", ListDraftExportsAsync);
        workItems.MapPost("/{id:guid}/draft-exports", CreateDraftExportAsync);
        workItems.MapPost("/{id:guid}/draft-exports/{exportId:guid}/retry", RetryDraftExportAsync);
        workItems.MapPost("/{id:guid}/draft-exports/{exportId:guid}/reconcile", ReconcileDraftExportAsync);
    }

    private static async Task<IResult> ListDraftExportsAsync(
        Guid id,
        ISender sender,
        IOptions<GmailIntegrationOptions> options,
        IOptions<OutlookIntegrationOptions> outlookOptions,
        CancellationToken cancellationToken)
    {
        var exports = await sender.Send(new ListGmailDraftExportsQuery(id), cancellationToken);
        return exports is null
            ? WorkItemEndpoints.NotFound()
            : Results.Ok(new GmailDraftExportListResponseV1(
                options.Value.Enabled,
                options.Value.Enabled ? options.Value.MailboxId : null,
                exports.Select(ToGmailDraftExportResponse).ToArray(),
                outlookOptions.Value.DraftExportConfigured,
                outlookOptions.Value.DraftExportConfigured ? outlookOptions.Value.MailboxId : null));
    }

    private static async Task<IResult> CreateDraftExportAsync(
        Guid id,
        CreateGmailDraftExportRequestV1 request,
        HttpContext context,
        ISender sender,
        IOptions<GmailIntegrationOptions> options,
        IOptions<OutlookIntegrationOptions> outlookOptions,
        CancellationToken cancellationToken)
    {
        var (enabled, mailboxId) = GetDestination(request.Provider, options.Value, outlookOptions.Value);
        if (!enabled)
            return DraftExportDisabled(request.Provider);
        if (!string.Equals(request.DestinationMailboxId, mailboxId, StringComparison.Ordinal))
            return Results.Conflict(new ProblemDetails
            {
                Type = $"https://smartinbox.local/problems/{request.Provider.ToString().ToLowerInvariant()}-export-mailbox-mismatch",
                Title = $"The confirmed destination does not match the configured {request.Provider} mailbox",
                Status = StatusCodes.Status409Conflict,
            });

        var result = await sender.Send(new CreateGmailDraftExportCommand(
            id,
            request.ExpectedVersion,
            request.Revision,
            mailboxId!,
            request.RecipientEmail,
            WorkItemEndpoints.ReviewerId(context),
            request.Provider), cancellationToken);
        var response = ToGmailDraftExportResponse(result.Export);
        return result.Created
            ? Results.Created($"/api/v1/work-items/{id:D}/draft-exports", response)
            : Results.Ok(response);
    }

    private static async Task<IResult> RetryDraftExportAsync(
        Guid id,
        Guid exportId,
        RetryGmailDraftExportRequestV1 request,
        HttpContext context,
        ISender sender,
        IOptions<GmailIntegrationOptions> options,
        IOptions<OutlookIntegrationOptions> outlookOptions,
        CancellationToken cancellationToken)
    {
        var (enabled, mailboxId) = GetDestination(request.Provider, options.Value, outlookOptions.Value);
        if (!enabled)
            return DraftExportDisabled(request.Provider);
        var export = await sender.Send(new RetryGmailDraftExportCommand(
            id,
            exportId,
            request.ExpectedVersion,
            mailboxId!,
            request.ConfirmedNoDraftExists,
            WorkItemEndpoints.ReviewerId(context),
            request.Provider), cancellationToken);
        return Results.Ok(ToGmailDraftExportResponse(export));
    }

    private static async Task<IResult> ReconcileDraftExportAsync(
        Guid id,
        Guid exportId,
        ReconcileGmailDraftExportRequestV1 request,
        HttpContext context,
        ISender sender,
        IOptions<GmailIntegrationOptions> options,
        IOptions<OutlookIntegrationOptions> outlookOptions,
        CancellationToken cancellationToken)
    {
        var (enabled, mailboxId) = GetDestination(request.Provider, options.Value, outlookOptions.Value);
        if (!enabled)
            return DraftExportDisabled(request.Provider);
        var export = await sender.Send(new ReconcileGmailDraftExportCommand(
            id,
            exportId,
            request.ExpectedVersion,
            mailboxId!,
            request.ExternalDraftId ?? request.GmailDraftId ?? string.Empty,
            WorkItemEndpoints.ReviewerId(context),
            request.Provider), cancellationToken);
        return Results.Ok(ToGmailDraftExportResponse(export));
    }

    private static (bool Enabled, string? MailboxId) GetDestination(
        DraftExportProvider provider,
        GmailIntegrationOptions gmail,
        OutlookIntegrationOptions outlook) => provider switch
    {
        DraftExportProvider.Gmail => (gmail.Enabled, gmail.Enabled ? gmail.MailboxId : null),
        DraftExportProvider.Outlook => (outlook.DraftExportConfigured, outlook.DraftExportConfigured ? outlook.MailboxId : null),
        _ => (false, null),
    };

    private static IResult DraftExportDisabled(DraftExportProvider provider) => Results.Problem(
        type: $"https://smartinbox.local/problems/{provider.ToString().ToLowerInvariant()}-export-disabled",
        title: $"{provider} draft export is disabled",
        statusCode: StatusCodes.Status409Conflict);

    private static GmailDraftExportResponseV1 ToGmailDraftExportResponse(GmailDraftExport export) => new(
        export.Id,
        export.ApprovedRevision,
        export.DestinationMailboxId,
        export.RecipientEmail,
        export.ContentFingerprint,
        export.RequestedBy,
        export.CreatedAt,
        export.UpdatedAt,
        export.CompletedAt,
        export.Status.ToString(),
        export.AttemptCount,
        export.GmailDraftId,
        export.FailureKind?.ToString(),
        export.Provider,
        export.ExternalDraftId);
}
