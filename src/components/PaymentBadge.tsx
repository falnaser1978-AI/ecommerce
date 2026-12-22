const STATES: Record<string, { label: string; look: string }> = {
  pending: { label: "Pending", look: "bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100" },
  awaiting_payment: { label: "Awaiting payment", look: "bg-amber-200 text-amber-950 dark:bg-amber-400 dark:text-amber-950" },
  paid: { label: "Paid", look: "bg-green-700 text-white" },
  failed: { label: "Failed", look: "bg-red-700 text-white" },
  expired: { label: "Expired", look: "border border-zinc-400 text-zinc-600 dark:border-zinc-500 dark:text-zinc-300" },
  cancelled: { label: "Cancelled", look: "border border-zinc-400 text-zinc-600 dark:border-zinc-500 dark:text-zinc-300" },
  refunded: { label: "Refunded", look: "bg-blue-700 text-white" },
  refund_due: { label: "Refund due", look: "bg-purple-700 text-white" },
};

export const paymentLabel = (status: string) => STATES[status]?.label ?? status;

/** The payment_status of a PT booking: one colour per state, always with its name. */
export default function PaymentBadge({ status }: { status: string }) {
  return (
    <span
      data-status={status}
      className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${STATES[status]?.look ?? "border border-line"}`}
    >
      {paymentLabel(status)}
    </span>
  );
}
