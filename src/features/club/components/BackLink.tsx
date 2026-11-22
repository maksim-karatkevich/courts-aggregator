import Link from "next/link";

export function BackLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="shrink-0 text-sm text-muted-foreground hover:text-foreground"
    >
      ← Wyniki
    </Link>
  );
}
