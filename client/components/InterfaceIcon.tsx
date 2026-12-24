const paths = {
  share: "M4 10v11h16V10M12 15V2m-5 5 5-5 5 5",
  add: "M3 3h18v18H3ZM12 7v10M7 12h10",
  menu: "M2 5h20M2 12h20M2 19h20",
  close: "M4 4l16 16M4 20 20 4",
  calendar: "M3 5h18v16H3ZM7 2v6m10-6v6M3 11h18m-14 5h4",
  person: "M3 22v-2a9 7 0 0 1 18 0v2M12 2a4 4 0 1 1 0 8 4 4 0 1 1 0-8",
  house: "M2 9l10-6 10 6H2Zm3 3v6m7-6v6m7-6v6M2 21h20",
  filter: "M2 6h5m4 0h11M7 2v8m10 4v8M2 18h15m4 0h1",
  bell: "M6 16V10a6 6 0 1 1 12 0v6l2 2H4l2-2Zm4 5h4",
  back: "M3 12h18m-8-8 8 8-8 8",
  exit: "M10 3H3v18h7m-2-9h13m-6-6 6 6-6 6",
};
export function InterfaceIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      focusable="false"
    >
      <path d={paths[name]} />
    </svg>
  );
}
