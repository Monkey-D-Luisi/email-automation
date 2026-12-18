using FluentValidation;
using MediatR;
using SmartInbox.Application.Messages.Ports;
using SmartInbox.Application.WorkItems.Models;
using SmartInbox.Application.WorkItems.Ports;
using SmartInbox.Domain.Messages;
using SmartInbox.Domain.WorkItems;

namespace SmartInbox.Application.WorkItems.Commands;

public sealed record SaveResponseDraftCommand(
    Guid WorkItemId,
    int ExpectedVersion,
    string Subject,
    string Body,
    string ReviewerId) : IRequest<int>;

public sealed record GenerateResponseDraftCommand(Guid WorkItemId, int ExpectedVersion, string ReviewerId) : IRequest<int>;

public sealed class SaveResponseDraftCommandValidator : AbstractValidator<SaveResponseDraftCommand>
{
    public SaveResponseDraftCommandValidator()
    {
        RuleFor(command => command.WorkItemId).NotEmpty();
        RuleFor(command => command.ExpectedVersion).GreaterThanOrEqualTo(0);
        RuleFor(command => command.Subject).NotEmpty().MaximumLength(998);
        RuleFor(command => command.Body).NotEmpty().MaximumLength(20_000);
        RuleFor(command => command.ReviewerId).NotEmpty().MaximumLength(128);
    }
}

public sealed class GenerateResponseDraftCommandValidator : AbstractValidator<GenerateResponseDraftCommand>
{
    public GenerateResponseDraftCommandValidator()
    {
        RuleFor(command => command.WorkItemId).NotEmpty();
        RuleFor(command => command.ExpectedVersion).GreaterThanOrEqualTo(0);
        RuleFor(command => command.ReviewerId).NotEmpty().MaximumLength(128);
    }
}

public sealed class ResponseDraftCommandHandlers(
    IWorkItemRepository workItems,
    IInboundMessageRepository messages,
    IResponseDraftProposer draftProposer,
    EmailDraftingOptions draftingOptions,
    TimeProvider timeProvider) :
    IRequestHandler<SaveResponseDraftCommand, int>,
    IRequestHandler<GenerateResponseDraftCommand, int>
{
    public Task<int> Handle(SaveResponseDraftCommand command, CancellationToken cancellationToken) =>
        SaveDraftAsync(command.WorkItemId, command.ExpectedVersion, command.Subject, command.Body,
            command.ReviewerId, null, cancellationToken);

    public async Task<int> Handle(GenerateResponseDraftCommand command, CancellationToken cancellationToken)
    {
        if (!draftingOptions.Enabled)
            throw new DraftingDisabledException();

        var item = await workItems.GetExpectedAsync(command.WorkItemId, command.ExpectedVersion, cancellationToken);
        WorkItemChanges.Apply(() => item.EnsureEditableBy(command.ReviewerId));
        var message = await messages.GetByIdAsync(item.SourceMessageId, cancellationToken)
            ?? throw new WorkItemNotFoundException();
        var context = BuildContext(item, message);
        var proposal = await RequestProposalAsync(context, cancellationToken);

        // A reviewer may have changed the work item while the provider was running.
        // SaveDraftAsync reloads the expected version before creating a revision.
        var subject = string.IsNullOrWhiteSpace(message.Subject) ? "Response" : message.Subject;
        return await SaveDraftAsync(
            command.WorkItemId,
            command.ExpectedVersion,
            subject,
            proposal.Body,
            command.ReviewerId,
            proposal.Metrics,
            cancellationToken);
    }

    private DraftProposalContext BuildContext(WorkItem item, InboundMessage message)
    {
        var classification = message.Classification ?? throw new WorkItemValidationException(
            "A completed classification is required to propose a response draft.");
        if (message.Subject.Length + message.BodyText.Length > draftingOptions.MaxInputCharacters)
            throw new WorkItemValidationException("The email exceeds the configured AI drafting input limit.");

        return new DraftProposalContext(
            message.Subject,
            message.BodyText,
            classification.Language,
            classification.Category,
            item.EffectiveCategory,
            item.EffectivePriority,
            item.Facts.Where(fact => fact.Status == ReviewedFactStatus.Verified)
                .Select(fact => new EmailFact(fact.Type, fact.Value)).ToArray(),
            item.MissingInformation,
            item.Facts.Any(fact => fact.Status == ReviewedFactStatus.Unverified));
    }

    private async Task<DraftProposalResult> RequestProposalAsync(
        DraftProposalContext context,
        CancellationToken cancellationToken)
    {
        DraftProposalResult proposal;
        try
        {
            proposal = await draftProposer.ProposeAsync(context, cancellationToken);
        }
        catch (DraftProposalException)
        {
            throw;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception exception)
        {
            throw new DraftProposalException("The response draft could not be generated.", exception);
        }
        if (string.IsNullOrWhiteSpace(proposal.Body) || proposal.Body.Length > 20_000)
            throw new DraftProposalException("The response draft provider returned invalid content.");

        return proposal;
    }

    private async Task<int> SaveDraftAsync(
        Guid id,
        int expectedVersion,
        string subject,
        string body,
        string reviewerId,
        EmailAnalysisMetrics? metrics,
        CancellationToken cancellationToken)
    {
        var item = await workItems.GetExpectedAsync(id, expectedVersion, cancellationToken);
        var message = await messages.GetByIdAsync(item.SourceMessageId, cancellationToken)
            ?? throw new WorkItemNotFoundException();
        WorkItemChanges.Apply(() => item.SaveDraft(message.SenderEmail ?? string.Empty, subject, body, reviewerId,
            timeProvider.GetUtcNow(), metrics));
        await workItems.SaveAsync(item, cancellationToken);
        return item.Version;
    }
}
