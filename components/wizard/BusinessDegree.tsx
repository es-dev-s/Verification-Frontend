import type { BusinessDegreeFlag, DurationUnknownFlag, FieldNotListedFlag } from "@/lib/types";
import {
  BUSINESS_DEGREE_NOTE,
  businessManualReviewCopy,
  nonEngineeringTagLabel,
  type BusinessTagKind,
} from "@/lib/businessDegree";

const ORANGE = "bg-[#fff7ed] text-[#b45309] ring-1 ring-[#fdba74]/60";

/**
 * Orange non-engineering tag next to a qualification, named by its
 * NON_ENGINEERING_DEGREE category: "Non-engineering degree (Computer Science)
 * – manual review" (the note is shown with `withNote`) or "… – not used for
 * assessment".
 */
export function BusinessDegreeTag({
  kind = "manual_review",
  category,
  withNote = false,
}: {
  kind?: BusinessTagKind;
  category?: string | null;
  withNote?: boolean;
}) {
  const manual = kind === "manual_review";
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${ORANGE}`}>
        {nonEngineeringTagLabel(category, kind)}
      </span>
      {withNote && manual ? <span className="text-xs text-[#b45309]">{BUSINESS_DEGREE_NOTE}</span> : null}
    </span>
  );
}

/** Small "Manual review" badge (Clients list). */
export function ManualReviewBadge({ title }: { title?: string }) {
  return (
    <span title={title} className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${ORANGE}`}>
      Manual review
    </span>
  );
}

function WarningIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"
      />
    </svg>
  );
}

/**
 * Shared manual-review banner (business degree, unknown programme duration,
 * and the same shell field-not-listed uses). `compact` keeps the headline
 * and reason only.
 */
export function ManualReviewBanner({
  headline,
  body,
  compact = false,
  details,
}: {
  headline: string;
  body: string;
  compact?: boolean;
  details?: Array<{ label: string; value: string }>;
}) {
  return (
    <section
      role="status"
      aria-label="Manual review required"
      className="overflow-hidden rounded-2xl border border-[#fdba74] bg-[#fff7ed] text-[#9a3412] shadow-[0_1px_0_rgba(154,52,18,0.06)]"
    >
      <div className="flex items-start gap-3 px-4 py-3.5 sm:px-5 sm:py-4">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ffedd5] text-[#b45309] ring-1 ring-[#fdba74]/70">
          <WarningIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#b45309]">
            Manual review
          </p>
          <h2 className="mt-1 text-base font-semibold leading-snug text-[#9a3412] sm:text-[17px]">
            {headline}
          </h2>
          <p className="mt-1.5 text-sm leading-snug text-[#9a3412]">{body}</p>
          {compact || !details?.length ? null : (
            <dl
              className={`mt-3 grid gap-x-6 gap-y-2 border-t border-[#fdba74]/50 pt-3 text-xs ${
                details.length >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"
              }`}
            >
              {details.map((item) => (
                <div key={item.label}>
                  <dt className="text-[#b45309]">{item.label}</dt>
                  <dd className="mt-0.5 font-medium break-words">{item.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * Business-degree banner: the qualification's title, field of study, the
 * keyword that matched and the reason. `compact` (Final review, Approval)
 * keeps it to the flag and the reason.
 */
export function BusinessDegreeBanner({
  flag,
  compact = false,
}: {
  flag: BusinessDegreeFlag;
  compact?: boolean;
}) {
  const copy = businessManualReviewCopy(flag);
  return (
    <ManualReviewBanner
      headline={copy.headline}
      body={copy.body}
      compact={compact}
      details={[
        { label: "Matched on", value: copy.matchedOn },
        { label: "Title", value: flag.title || "—" },
        { label: "Field of study", value: flag.field || "—" },
      ]}
    />
  );
}

/** Same banner as a business degree, for an unreadable programme duration. */
export function DurationUnknownBanner({
  flag,
  compact = false,
}: {
  flag: DurationUnknownFlag;
  compact?: boolean;
}) {
  return (
    <ManualReviewBanner
      headline="Manual review required"
      body={flag.reasonMessage || flag.reason}
      compact={compact}
      details={[
        { label: "Reason code", value: flag.reasonCode },
        { label: "Qualification", value: flag.qualification || "—" },
      ]}
    />
  );
}

/**
 * Amber banner when field of study is "Others" (FIELD_NOT_LISTED).
 */
export function FieldNotListedBanner({
  flag,
  compact = false,
}: {
  flag: FieldNotListedFlag;
  compact?: boolean;
}) {
  return (
    <ManualReviewBanner
      headline="Manual review required: Field of study not listed"
      body={flag.reasonMessage || flag.reason}
      compact={compact}
      details={[
        { label: "Reason code", value: flag.reasonCode },
        { label: "Field of study", value: flag.fieldOfStudy || "Others" },
      ]}
    />
  );
}

/**
 * Info note on Assessment: a qualification Gate 1 set aside next to the
 * engineering qualification that is scored (no manual-review block).
 */
export function NotUsedForAssessmentNote({
  title,
  reason,
}: {
  title: string;
  reason: string;
}) {
  return (
    <p
      role="note"
      className="rounded-xl border border-[#fdba74]/70 bg-[#fff7ed] px-3 py-2 text-xs leading-snug text-[#9a3412]"
    >
      <span className="font-semibold">{title} not used for assessment.</span> {reason}
    </p>
  );
}
