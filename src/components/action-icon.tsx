export function ActionIcon({
  name,
}: {
  name:
    | "previous"
    | "next"
    | "inspect"
    | "trophy"
    | "download"
    | "info"
    | "plus"
    | "filter";
}) {
  const paths = {
    previous: "m15 18-6-6 6-6",
    next: "m9 18 6-6-6-6",
    inspect: "M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
    trophy:
      "M7 3h10v5a5 5 0 0 1-10 0z M7 5H3v3a4 4 0 0 0 4 4 M17 5h4v3a4 4 0 0 1-4 4 M12 13v7 M7 21h10",
    download: "M12 3v12 m-5-5 5 5 5-5 M4 16v5h16v-5",
    info: "M12 11v6 M12 7v1 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
    plus: "M12 5v14 M5 12h14",
    filter: "M3 5h18 M6 12h12 M10 19h4",
  };
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      style={{ verticalAlign: "text-bottom", flexShrink: 0 }}
    >
      <path d={paths[name]} />
    </svg>
  );
}
