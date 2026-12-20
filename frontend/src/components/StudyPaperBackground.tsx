export function StudyPaperBackground() {
  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#F4F6FA] transition-colors duration-200 dark:bg-[#111827]"
    >
      {/* Subtle pale-blue and soft lavender edge gradients */}
      <div className="study-paper-ambient absolute inset-0" />

      {/* Repeating 31px horizontal notebook ruling via pure CSS gradient */}
      <div className="study-paper-rules absolute inset-0" />

      {/* Subtle outer-margin academic vectors (desktop/tablet margins only; reduced on mobile) */}
      <div className="hidden md:block">
        {/* Top-left margin: Geometrical triangle + Pythagorean equation */}
        <svg
          className="absolute top-24 left-4 h-44 w-44 text-[#6366F1]/22 dark:text-[#A5B4FC]/14 xl:left-10 xl:h-52 xl:w-52"
          viewBox="0 0 200 200"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
        >
          <polygon points="28,148 152,148 64,46" />
          <line x1="64" y1="46" x2="64" y2="148" strokeDasharray="4 4" />
          <rect x="64" y="134" width="14" height="14" />
          <path d="M126 148 A 26 26 0 0 0 135 129" />
          <text
            x="114"
            y="138"
            fill="currentColor"
            stroke="none"
            fontSize="11"
            fontFamily="serif"
            fontStyle="italic"
          >
            θ
          </text>
          <text
            x="28"
            y="176"
            fill="currentColor"
            stroke="none"
            fontSize="12"
            fontFamily="serif"
            fontStyle="italic"
          >
            a² + b² = c²
          </text>
        </svg>

        {/* Mid-left margin: Sine-wave coordinate graph */}
        <svg
          className="absolute top-[54%] left-3 h-40 w-44 -translate-y-1/2 text-[#6366F1]/18 dark:text-[#A5B4FC]/12 xl:left-8 xl:w-48"
          viewBox="0 0 200 150"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
        >
          <line x1="16" y1="78" x2="184" y2="78" />
          <line x1="42" y1="22" x2="42" y2="132" />
          <path d="M 20 78 Q 42 28, 66 78 T 114 78 T 162 78 T 186 78" />
          <text
            x="118"
            y="38"
            fill="currentColor"
            stroke="none"
            fontSize="11"
            fontFamily="serif"
            fontStyle="italic"
          >
            y = A sin(ωx)
          </text>
        </svg>

        {/* Top-right margin: Electrical resistor + EMF circuit loop */}
        <svg
          className="absolute top-28 right-4 h-44 w-44 text-[#8B5CF6]/20 dark:text-[#C4B5FD]/14 xl:right-10 xl:h-52 xl:w-52"
          viewBox="0 0 200 180"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
        >
          <path d="M 38 50 H 72 L 79 38 L 91 62 L 103 38 L 115 62 L 125 50 H 164 V 126 H 38 Z" />
          <line x1="28" y1="80" x2="48" y2="80" />
          <line x1="33" y1="90" x2="43" y2="90" />
          <circle cx="164" cy="88" r="10" />
          <text
            x="159"
            y="92"
            fill="currentColor"
            stroke="none"
            fontSize="10"
            fontFamily="sans-serif"
          >
            A
          </text>
          <text
            x="76"
            y="150"
            fill="currentColor"
            stroke="none"
            fontSize="12"
            fontFamily="serif"
            fontStyle="italic"
          >
            V = I · R
          </text>
        </svg>

        {/* Mid-right margin: Integral & scientific symbols */}
        <svg
          className="hidden xl:block absolute top-[58%] right-8 h-36 w-44 -translate-y-1/2 text-[#6366F1]/18 dark:text-[#A5B4FC]/12"
          viewBox="0 0 180 140"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
        >
          <text
            x="24"
            y="52"
            fill="currentColor"
            stroke="none"
            fontSize="14"
            fontFamily="serif"
            fontStyle="italic"
          >
            ∫ f(x) dx = F(x)
          </text>
          <text
            x="44"
            y="96"
            fill="currentColor"
            stroke="none"
            fontSize="12"
            fontFamily="serif"
            fontStyle="italic"
          >
            ΔE = hν · Σ nᵢ
          </text>
          <circle cx="136" cy="96" r="18" strokeDasharray="3 3" />
          <circle cx="136" cy="96" r="3" fill="currentColor" stroke="none" />
        </svg>
      </div>
    </div>
  );
}
