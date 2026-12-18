export const categories = [
  "SalesInquiry",
  "SupportRequest",
  "BillingDocument",
  "GeneralInquiry",
  "Irrelevant",
  "Unknown",
];
export const priorities = ["Low", "Normal", "High", "Urgent"];

export function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(value),
  );
}

export type RunAction = (send: () => Promise<unknown>, success: string) => Promise<void>;
export type SaveChange = (
  path: string,
  payload: Record<string, unknown>,
  method: "POST" | "PATCH",
  success: string,
) => Promise<void>;
