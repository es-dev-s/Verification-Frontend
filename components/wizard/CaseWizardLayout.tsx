"use client";

import {
  WIZARD_STEPS,
  wizardStepState,
  type WizardStepId,
} from "@/lib/wizard";

export function CaseWizardLayout({
  currentStep,
  children,
  /** Step ids that cannot be opened yet (e.g. Assessment while duration is uncertain). */
  disabledSteps,
  disabledReason,
}: {
  currentStep: WizardStepId;
  children: React.ReactNode;
  disabledSteps?: ReadonlyArray<WizardStepId>;
  /** Tooltip shown on disabled steps. */
  disabledReason?: string | null;
}) {
  const locked = new Set(disabledSteps ?? []);
  return (
    <div className="min-h-full px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
        <aside className="w-full shrink-0 lg:sticky lg:top-8 lg:w-64 print:hidden">
          <p className="mb-1 text-sm font-medium tracking-wide text-ink-muted">
            Verification Engine
          </p>
          <h1 className="mb-5 text-xl font-semibold tracking-tight text-ink">
            Case workflow
          </h1>
          <nav aria-label="Case steps" className="flex flex-col gap-2.5">
            {WIZARD_STEPS.map((step) => {
              const state = wizardStepState(step.id, currentStep);
              const isDisabled = locked.has(step.id) && state !== "active";
              return (
                <div
                  key={step.id}
                  aria-current={state === "active" ? "step" : undefined}
                  aria-disabled={isDisabled || undefined}
                  title={isDisabled ? disabledReason ?? undefined : undefined}
                  className={
                    isDisabled
                      ? "cursor-not-allowed rounded-2xl border border-transparent bg-surface/50 px-4 py-3.5 text-ink-faint opacity-60"
                      : state === "active"
                        ? "rounded-2xl border border-brand bg-brand px-4 py-3.5 text-white shadow-[0_8px_24px_rgba(146,86,169,0.28)]"
                        : state === "completed"
                          ? "rounded-2xl border border-line bg-card px-4 py-3.5 text-ink"
                          : "rounded-2xl border border-transparent bg-surface/70 px-4 py-3.5 text-ink-faint"
                  }
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      className={
                        isDisabled
                          ? "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[11px] font-bold text-ink-faint"
                          : state === "completed"
                            ? "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success-soft text-[11px] font-bold text-success"
                            : state === "active"
                              ? "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/20 text-[11px] font-bold"
                              : "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[11px] font-bold text-ink-faint"
                      }
                      aria-hidden
                    >
                      {state === "completed" && !isDisabled ? "✓" : step.id}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-semibold leading-snug ${
                          state === "active" && !isDisabled ? "text-white" : ""
                        }`}
                      >
                        {step.title}
                      </p>
                      <p
                        className={`mt-0.5 text-xs leading-relaxed ${
                          state === "active" && !isDisabled
                            ? "text-white/80"
                            : state === "completed" && !isDisabled
                              ? "text-ink-muted"
                              : "text-ink-faint"
                        }`}
                      >
                        {isDisabled && disabledReason
                          ? disabledReason
                          : step.description}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
