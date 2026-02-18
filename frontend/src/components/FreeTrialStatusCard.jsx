import React from "react";

/**
 * FreeTrialStatusCard
 *
 * Props:
 * - daysRemaining: number
 * - severity: "info" | "warning" | "urgent"  // controls colour
 * - onSubscribe: () => void
 * - onRemindLater?: () => void
 * - onClose?: () => void
 * - showRemindLater?: boolean
 */
function FreeTrialStatusCard({
  daysRemaining,
  severity = "info",
  onSubscribe,
  onRemindLater,
  onClose,
  showRemindLater = true,
}) {
  const clampedDays =
    typeof daysRemaining === "number" && daysRemaining >= 0 ? daysRemaining : 0;

  const headerGradient =
    {
      info: "bg-gradient-to-b from-emerald-500 to-emerald-600",
      warning: "bg-gradient-to-b from-amber-400 to-amber-500",
      urgent: "bg-gradient-to-b from-rose-500 to-rose-600",
    }[severity] || "bg-gradient-to-b from-emerald-500 to-emerald-600";

  const badgeRingColour =
    {
      info: "ring-emerald-400 text-emerald-600",
      warning: "ring-amber-300 text-amber-600",
      urgent: "ring-rose-300 text-rose-600",
    }[severity] || "ring-emerald-400 text-emerald-600";

  const warningBoxColour =
    {
      info: "bg-emerald-50 border-emerald-100 text-emerald-800",
      warning: "bg-amber-50 border-amber-200 text-amber-800",
      urgent: "bg-rose-50 border-rose-200 text-rose-800",
    }[severity] || "bg-emerald-50 border-emerald-100 text-emerald-800";

  const titleText =
    clampedDays > 0 ? "Your Free Trial Status" : "Your Free Trial Has Ended";
  const subTitleText =
    clampedDays > 0
      ? `You have ${clampedDays} day${clampedDays === 1 ? "" : "s"} left in your free trial. Subscribe to ensure uninterrupted note generation.`
      : "Your 30-day free trial has expired. To continue generating patient notes, please subscribe to DentalNote.AI.";

  const primaryButtonLabel = "Subscribe Now";
  const secondaryLabel = clampedDays > 0 ? "I'll subscribe later" : "Log Out";

  const handleSecondary = () => {
    if (clampedDays > 0) {
      onRemindLater && onRemindLater();
    } else {
      // When trial is expired, consumer can pass logout handler via onRemindLater
      onRemindLater && onRemindLater();
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
      <div className="relative w-full max-w-sm rounded-3xl bg-white shadow-2xl shadow-black/25">
        {/* Header - extra vertical padding so the days-left badge sits correctly */}
        <div
          className={`${headerGradient} rounded-t-3xl px-6 pt-6 pb-10 text-white relative overflow-hidden`}
        >
          <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_top,_#ffffff_0,_transparent_60%)]" />
          <div className="relative flex items-start justify-between">
            <div className="flex flex-col gap-1">
              <p className="text-xs font-semibold tracking-[0.2em] uppercase opacity-80">
                DentalNote AI
              </p>
              {/* Trial status badge */}
              <span className="inline-flex w-max items-center rounded-full bg-white/20 px-3 py-0.5 text-[10px] font-semibold tracking-wide uppercase text-white shadow-sm">
                {clampedDays > 0 ? "Free Trial" : "Trial Ended"}
              </span>
              <h2 className="mt-1 text-xl font-semibold leading-tight">
                {titleText}
              </h2>
            </div>
            {onClose && clampedDays > 0 && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white transition"
                aria-label="Close"
              >
                ×
              </button>
            )}
          </div>
        </div>

        {/* Content - slight negative margin so the days badge overlaps header cleanly */}
        <div className="mt-0 px-6 pb-6 pt-0">
          {/* Days badge */}
          <div className="mt-6 flex justify-center">
            <div
              className={`flex h-24 w-24 flex-col items-center justify-center rounded-full bg-white shadow-lg ring-4 ${badgeRingColour}`}
            >
              <span className="text-3xl font-bold leading-none">
                {clampedDays}
              </span>
              <span className="mt-1 text-[10px] font-semibold tracking-[0.18em] uppercase opacity-70">
                {clampedDays === 1 ? "Day Left" : "Days Left"}
              </span>
            </div>
          </div>

          {/* Description */}
          <p className="mt-6 text-center text-sm text-slate-600">
            {subTitleText}
          </p>

          {/* Warning box */}
          <div
            className={`mt-4 flex items-start gap-3 rounded-2xl border px-3.5 py-3 text-xs ${warningBoxColour}`}
          >
            <div className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white/60 text-[13px] font-bold">
              !
            </div>
            <p className="leading-relaxed">
              When your trial ends, you won&apos;t be able to generate new
              clinical notes until you subscribe.
            </p>
          </div>

          {/* Primary button */}
          <button
            type="button"
            onClick={onSubscribe}
            className="mt-6 inline-flex w-full items-center justify-center rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-white shadow-md shadow-emerald-500/40 hover:bg-emerald-600 transition"
          >
            <span className="mr-2 text-base">▢</span>
            {primaryButtonLabel}
          </button>

          {/* Secondary text button */}
          {showRemindLater && onRemindLater && (
            <button
              type="button"
              onClick={handleSecondary}
              className="mt-3 flex w-full items-center justify-center text-xs font-medium text-slate-400 hover:text-slate-600"
            >
              {secondaryLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default FreeTrialStatusCard;
