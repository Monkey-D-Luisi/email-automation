using FluentValidation;
using MediatR;
using SmartInbox.Application.WorkItems.Models;
using SmartInbox.Application.WorkItems.Ports;
using SmartInbox.Domain.Messages;
using SmartInbox.Domain.WorkItems;

namespace SmartInbox.Application.WorkItems.Commands;

public sealed record StartReviewCommand(Guid WorkItemId, int ExpectedVersion, string ReviewerId) : IRequest<int>;

public sealed record UpdateReviewCommand(
    Guid WorkItemId,
    int ExpectedVersion,
    EmailCategory Category,
    EmailPriority Priority,
    string? Notes,
    IReadOnlyList<string> MissingInformation,
    string ReviewerId) : IRequest<int>;

public enum ReviewFactAction
{
    Verify,
    Correct,
    Reject,
}

public sealed record ReviewFactCommand(
    Guid WorkItemId,
    Guid FactId,
    int ExpectedVersion,
    ReviewFactAction Action,
    string? Value,
    string ReviewerId) : IRequest<int>;

public sealed record ApproveResponseDraftCommand(
    Guid WorkItemId,
    int ExpectedVersion,
    int Revision,
    string ReviewerId) : IRequest<int>;

public sealed record RejectResponseDraftCommand(
    Guid WorkItemId,
    int ExpectedVersion,
    int Revision,
    string? Feedback,
    string ReviewerId) : IRequest<int>;

public sealed record ResolveWorkItemCommand(Guid WorkItemId, int ExpectedVersion, string ReviewerId) : IRequest<int>;

public sealed class StartReviewCommandValidator : AbstractValidator<StartReviewCommand>
{
    public StartReviewCommandValidator()
    {
        RuleFor(command => command.WorkItemId).NotEmpty();
        RuleFor(command => command.ExpectedVersion).GreaterThanOrEqualTo(0);
        RuleFor(command => command.ReviewerId).NotEmpty().MaximumLength(128);
    }
}

public sealed class UpdateReviewCommandValidator : AbstractValidator<UpdateReviewCommand>
{
    public UpdateReviewCommandValidator()
    {
        RuleFor(command => command.WorkItemId).NotEmpty();
        RuleFor(command => command.ExpectedVersion).GreaterThanOrEqualTo(0);
        RuleFor(command => command.Category).IsInEnum();
        RuleFor(command => command.Priority).IsInEnum();
        RuleFor(command => command.Notes).MaximumLength(WorkItem.MaximumNotesLength);
        RuleFor(command => command.MissingInformation).Cascade(CascadeMode.Stop).NotNull()
            .Must(items => items is { Count: <= WorkItem.MaximumMissingInformationItems });
        RuleForEach(command => command.MissingInformation).NotEmpty().MaximumLength(WorkItem.MaximumMissingInformationLength);
        RuleFor(command => command.ReviewerId).NotEmpty().MaximumLength(128);
    }
}

public sealed class ReviewFactCommandValidator : AbstractValidator<ReviewFactCommand>
{
    public ReviewFactCommandValidator()
    {
        RuleFor(command => command.WorkItemId).NotEmpty();
        RuleFor(command => command.FactId).NotEmpty();
        RuleFor(command => command.ExpectedVersion).GreaterThanOrEqualTo(0);
        RuleFor(command => command.Action).IsInEnum();
        RuleFor(command => command.ReviewerId).NotEmpty().MaximumLength(128);
        RuleFor(command => command.Value)
            .NotEmpty().MaximumLength(300)
            .When(command => command.Action == ReviewFactAction.Correct);
    }
}

public sealed class DraftDecisionCommandValidator : AbstractValidator<ApproveResponseDraftCommand>
{
    public DraftDecisionCommandValidator()
    {
        RuleFor(command => command.WorkItemId).NotEmpty();
        RuleFor(command => command.ExpectedVersion).GreaterThanOrEqualTo(0);
        RuleFor(command => command.Revision).GreaterThan(0);
        RuleFor(command => command.ReviewerId).NotEmpty().MaximumLength(128);
    }
}

public sealed class RejectResponseDraftCommandValidator : AbstractValidator<RejectResponseDraftCommand>
{
    public RejectResponseDraftCommandValidator()
    {
        RuleFor(command => command.WorkItemId).NotEmpty();
        RuleFor(command => command.ExpectedVersion).GreaterThanOrEqualTo(0);
        RuleFor(command => command.Revision).GreaterThan(0);
        RuleFor(command => command.Feedback).MaximumLength(500);
        RuleFor(command => command.ReviewerId).NotEmpty().MaximumLength(128);
    }
}

public sealed class ResolveWorkItemCommandValidator : AbstractValidator<ResolveWorkItemCommand>
{
    public ResolveWorkItemCommandValidator()
    {
        RuleFor(command => command.WorkItemId).NotEmpty();
        RuleFor(command => command.ExpectedVersion).GreaterThanOrEqualTo(0);
        RuleFor(command => command.ReviewerId).NotEmpty().MaximumLength(128);
    }
}

public sealed class WorkItemCommandHandlers(
    IWorkItemRepository workItems,
    TimeProvider timeProvider) :
    IRequestHandler<StartReviewCommand, int>,
    IRequestHandler<UpdateReviewCommand, int>,
    IRequestHandler<ReviewFactCommand, int>,
    IRequestHandler<ApproveResponseDraftCommand, int>,
    IRequestHandler<RejectResponseDraftCommand, int>,
    IRequestHandler<ResolveWorkItemCommand, int>
{
    public Task<int> Handle(StartReviewCommand command, CancellationToken cancellationToken) =>
        MutateAsync(command.WorkItemId, command.ExpectedVersion, item =>
            item.StartReview(command.ReviewerId, timeProvider.GetUtcNow()), cancellationToken);

    public Task<int> Handle(UpdateReviewCommand command, CancellationToken cancellationToken) =>
        MutateAsync(command.WorkItemId, command.ExpectedVersion, item => item.UpdateReview(
            command.Category,
            command.Priority,
            command.Notes,
            command.MissingInformation,
            command.ReviewerId,
            timeProvider.GetUtcNow()), cancellationToken);

    public Task<int> Handle(ReviewFactCommand command, CancellationToken cancellationToken) =>
        MutateAsync(command.WorkItemId, command.ExpectedVersion, item =>
        {
            var now = timeProvider.GetUtcNow();
            switch (command.Action)
            {
                case ReviewFactAction.Verify:
                    item.VerifyFact(command.FactId, command.ReviewerId, now);
                    break;
                case ReviewFactAction.Correct:
                    item.CorrectFact(command.FactId, command.Value!, command.ReviewerId, now);
                    break;
                case ReviewFactAction.Reject:
                    item.RejectFact(command.FactId, command.ReviewerId, now);
                    break;
                default:
                    throw new ArgumentOutOfRangeException(nameof(command.Action));
            }
        }, cancellationToken);

    public Task<int> Handle(ApproveResponseDraftCommand command, CancellationToken cancellationToken) =>
        MutateAsync(command.WorkItemId, command.ExpectedVersion, item =>
            item.ApproveDraft(command.Revision, command.ReviewerId, timeProvider.GetUtcNow()), cancellationToken);

    public Task<int> Handle(RejectResponseDraftCommand command, CancellationToken cancellationToken) =>
        MutateAsync(command.WorkItemId, command.ExpectedVersion, item =>
            item.RejectDraft(command.Revision, command.Feedback, command.ReviewerId, timeProvider.GetUtcNow()), cancellationToken);

    public Task<int> Handle(ResolveWorkItemCommand command, CancellationToken cancellationToken) =>
        MutateAsync(command.WorkItemId, command.ExpectedVersion, item =>
            item.Resolve(command.ReviewerId, timeProvider.GetUtcNow()), cancellationToken);

    private async Task<int> MutateAsync(
        Guid id,
        int expectedVersion,
        Action<WorkItem> mutation,
        CancellationToken cancellationToken)
    {
        var item = await workItems.GetExpectedAsync(id, expectedVersion, cancellationToken);
        var version = item.Version;
        WorkItemChanges.Apply(() => mutation(item));
        if (item.Version == version)
            return version;
        await workItems.SaveAsync(item, cancellationToken);
        return item.Version;
    }

}
