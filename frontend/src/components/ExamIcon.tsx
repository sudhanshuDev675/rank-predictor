import {
  Atom,
  BookOpenCheck,
  Briefcase,
  Building2,
  Cpu,
  GraduationCap,
  Landmark,
  Scale,
  Stethoscope,
  TrendingUp,
} from "lucide-react";

interface ExamIconProps {
  shortName: string;
  conductingBody: string;
  description?: string;
  className?: string;
}

/**
 * Selects a domain-appropriate Lucide icon strictly from structural
 * text attributes without branching on exam_id values.
 */
export function ExamIcon({
  shortName,
  conductingBody,
  description = "",
  className = "h-4 w-4",
}: ExamIconProps) {
  const haystack = `${shortName} ${conductingBody} ${description}`.toLowerCase();

  if (haystack.includes("medical") || haystack.includes("dental") || haystack.includes("botany")) {
    return <Stethoscope className={className} />;
  }
  if (haystack.includes("law") || haystack.includes("nlu")) {
    return <Scale className={className} />;
  }
  if (haystack.includes("computer science") || haystack.includes("gate") || haystack.includes("engineering") && haystack.includes("aptitude")) {
    return <Cpu className={className} />;
  }
  if (haystack.includes("management") || haystack.includes("mba") || haystack.includes("iim")) {
    return <Briefcase className={className} />;
  }
  if (haystack.includes("civil services") || haystack.includes("upsc") || haystack.includes("polity")) {
    return <Landmark className={className} />;
  }
  if (haystack.includes("staff selection") || haystack.includes("ssc") || haystack.includes("graduate level")) {
    return <Building2 className={className} />;
  }
  if (haystack.includes("engineering") || haystack.includes("physics") || haystack.includes("iit")) {
    return <Atom className={className} />;
  }
  if (haystack.includes("university") || haystack.includes("domain") || haystack.includes("grants")) {
    return <BookOpenCheck className={className} />;
  }
  if (haystack.includes("percentile")) {
    return <TrendingUp className={className} />;
  }
  return <GraduationCap className={className} />;
}
