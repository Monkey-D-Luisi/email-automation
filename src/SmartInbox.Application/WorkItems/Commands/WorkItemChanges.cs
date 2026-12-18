using SmartInbox.Application.WorkItems.Models;
using SmartInbox.Application.WorkItems.Ports;
using SmartInbox.Domain.WorkItems;

namespace SmartInbox.Application.WorkItems.Commands;

internal static class WorkItemChanges
{
    internal static async Task<WorkItem> GetExpectedAsync(
        this IWorkItemRepository workItems,
        Guid id,
        int expectedVersion,
        CancellationToken cancellationToken)
    {
        var item = await workItems.GetByIdAsync(id, cancellationToken) ?? throw new WorkItemNotFoundException();
        if (item.Version != expectedVersion)
            throw new WorkItemConcurrencyException();
        return item;
    }

    internal static void Apply(Action change)
    {
        try
        {
            change();
        }
        catch (KeyNotFoundException)
        {
            throw new WorkItemFactNotFoundException();
        }
        catch (InvalidOperationException exception)
        {
            throw new WorkItemStateConflictException(exception.Message, exception);
        }
        catch (ArgumentException exception)
        {
            throw new WorkItemValidationException(exception.Message, exception);
        }
    }
}
