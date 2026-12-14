import styles from "./initials-avatar.module.css";

export function InitialsAvatar({
  name,
  division,
}: {
  name: string;
  division?: string;
}) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const initials = [words[0], words.length > 1 ? words.at(-1) : undefined]
    .filter((word): word is string => Boolean(word))
    .map((word) => Array.from(word)[0])
    .join("")
    .toLocaleUpperCase("es");
  return (
    <span className={styles.avatar} data-division={division} aria-hidden="true">
      {initials}
    </span>
  );
}
