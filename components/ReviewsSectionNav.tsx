import Link from "next/link";

const COLORS = {
  panel: "#FDFAF6",
  body: "#2F2A22",
  line: "#E4D7B4",
  green: "#517228",
} as const;

export function ReviewsSectionNav({
  current,
  archiveCount,
}: {
  current: "queue" | "archive";
  archiveCount: number;
}) {
  const items = [
    { id: "queue" as const, href: "/admin/reviews", label: "Reviews" },
    {
      id: "archive" as const,
      href: "/admin/reviews/archive",
      label: "Archive",
      count: archiveCount,
    },
  ];

  return (
    <nav className="mb-5 flex flex-wrap gap-2" aria-label="CV reviews">
      {items.map((item) => {
        const active = current === item.id;
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className="rounded-full px-3.5 py-2 text-sm font-semibold"
            style={
              active
                ? { background: COLORS.green, color: "#fff" }
                : {
                    background: COLORS.panel,
                    color: COLORS.body,
                    boxShadow: `inset 0 0 0 1.5px ${COLORS.line}`,
                  }
            }
          >
            {item.label}
            {typeof item.count === "number" && item.count > 0 && (
              <span className="ml-1.5 opacity-75 tabular-nums">{item.count}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
