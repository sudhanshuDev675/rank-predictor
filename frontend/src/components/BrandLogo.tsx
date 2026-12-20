interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2 sm:gap-2.5">
      <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#101B33] shadow-sm ring-1 ring-white/10 dark:bg-[#17274A] sm:h-9 sm:w-9">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect x="3" y="13" width="4.5" height="8" rx="1.5" fill="#60A5FA" />
          <rect x="9.75" y="8" width="4.5" height="13" rx="1.5" fill="#3478F6" />
          <rect x="16.5" y="3" width="4.5" height="18" rx="1.5" fill="#16A36A" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-[13.5px] font-extrabold tracking-tight text-[#101B33] dark:text-white sm:text-[17px]">
          ExamRank<span className="text-[#3478F6]">Predictor</span>
        </span>
        {!compact ? (
          <span className="mt-0.5 hidden text-[11px] font-medium text-[#5A677D] dark:text-slate-400 xl:block">
            Intelligent All-India Rank &amp; Percentile Engine
          </span>
        ) : null}
      </span>
    </span>
  );
}
