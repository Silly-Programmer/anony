const paths = {
  like: "M12 20s-8-4.6-8-10.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8 2.500C20 15.400 12 20 12 20z",
  reply: "M4 5h16v11H10l-5 4v-4H4z",
  trash: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13",
  flag: "M6 21V4h11l-2 4 2 4H6",
  back: "M11 5l-7 7 7 7M4 12h16",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4",
  scale: "M12 4v16M7 20h10M5 7h14M5 7l-3 6h6zM19 7l-3 6h6z",
  pause: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM10 9v6M14 9v6",
  list: "M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1",
  history: "M4 12a8 8 0 1 0 2.500-5.800M4 4v5h5M12 8v5l3 2",
  megaphone: "M4 10v4h3l9 5V5l-9 5zM19 9v6",
  refresh: "M20 12a8 8 0 1 1-2.500-5.800M20 4v5h-5",
};

export function Icon({ name, filled }: { name: keyof typeof paths; filled?: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={`size-5 stroke-current stroke-[1.75] ${filled ? "fill-current" : "fill-none"}`}>
      <path d={paths[name]} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
