export function ActionIcon({
  name,
}: {
  name:
    | "camera"
    | "lock"
    | "play"
    | "edit"
    | "trash"
    | "scales"
    | "upload"
    | "previous"
    | "next"
    | "inspect"
    | "trophy"
    | "star"
    | "download"
    | "info"
    | "plus"
    | "filter"
    | "users"
    | "userCheck"
    | "userMinus"
    | "calendar"
    | "check"
    | "alert"
    | "sliders"
    | "globe"
    | "list"
    | "clock"
    | "eye"
    | "eyeOff";
}) {
  const paths = {
    camera: "M3 6h4l2-3h6l2 3h4v15H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
    lock: "M4 11h16v11H4z M7 11V7a5 5 0 0 1 10 0v4",
    play: "m8 4 12 8-12 8z",
    edit: "m16 3 5 5 M4 20l4-1L21 6a2 2 0 0 0-3-3L5 16z M12 21h9",
    trash: "M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7",
    scales: "M12 3v18 M7 21h10 M4 7h16 M5 7l-4 8h8z M19 7l-4 8h8z",
    upload: "M12 16V3 m-5 5 5-5 5 5 M4 16v5h16v-5",
    users:
      "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 3a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
    userCheck:
      "M15 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M16 11l2 2 4-4",
    userMinus:
      "M15 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M16 11h6",
    calendar: "M8 2v4 M16 2v4 M3 10h18 M3 4h18v18H3z",
    check: "m5 12 4 4L19 6",
    alert: "M12 8v5 M12 17v.1 M12 3 1 21h22z",
    sliders: "M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6",
    globe:
      "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M2 12h20 M12 2c6 6 6 14 0 20 M12 2c-6 6-6 14 0 20",
    list: "M8 6h13 M8 12h13 M8 18h13 M3 6h.1 M3 12h.1 M3 18h.1",
    clock: "M12 8v4l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
    eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
    eyeOff:
      "M9.9 5.2A9.6 9.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-2.7 3.6 M6.3 6.5A16.5 16.5 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5-1.4 M9.9 9.9a3 3 0 0 0 4.2 4.2 M3 3l18 18",

    previous: "m15 18-6-6 6-6",
    next: "m9 18 6-6-6-6",
    inspect: "M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
    trophy:
      "M7 3h10v5a5 5 0 0 1-10 0z M7 5H3v3a4 4 0 0 0 4 4 M17 5h4v3a4 4 0 0 1-4 4 M12 13v7 M7 21h10",
    star: "m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z",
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
