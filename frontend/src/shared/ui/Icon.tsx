const paths = {
  like: "M12 20s-8-4.6-8-10.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8 2.500C20 15.400 12 20 12 20z",
  reply: "M4 5h16v11H10l-5 4v-4H4z",
  trash: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13",
  flag: "M6 21V4h11l-2 4 2 4H6",
  back: "M11 5l-7 7 7 7M4 12h16",
};

export function Icon({ name, filled }: { name: keyof typeof paths; filled?: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={`size-5 stroke-current stroke-[1.75] ${filled ? "fill-current" : "fill-none"}`}>
      <path d={paths[name]} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
