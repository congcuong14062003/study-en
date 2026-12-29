import Link from "next/link";
import { BookOpen } from "lucide-react";
export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="Study To Master trang chủ">
      <span className="brand-icon">
        <BookOpen size={23} strokeWidth={2.3} />
      </span>
      <span>
        Study To <span className="brand-accent">Master</span>
        <small>LEARN SOMETHING NEW</small>
      </span>
    </Link>
  );
}
