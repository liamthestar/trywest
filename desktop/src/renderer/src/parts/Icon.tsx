const PATHS = {
  bots: "M7 9.5h10a3 3 0 013 3V17a3 3 0 01-3 3H7a3 3 0 01-3-3v-4.5a3 3 0 013-3zM12 9.5V5.5M12 5.5a1 1 0 100-2 1 1 0 000 2zM9 14v1.5M15 14v1.5", send: "M12 19V5.5M6 11.5l6-6 6 6", edit: "M5 19l1-4L16 5l3 3L9 18zM14 7l3 3", check: "M5 12.5l4.5 4.5L19 7.5",
  today: "M4 12.5l5 5L20 7", mail: "M3 6h18v12H3zM3.5 7l8.5 6 8.5-6", meetings: "M4 5h16v11h-9l-4 4v-4H4z", journey: "M6 21V4M6 5h12l-3 4 3 4H6",
  usage: "M5 20v-6M12 20V5M19 20v-9", settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5", close: "M6 6l12 12M18 6L6 18", moon: "M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z",
  chat: "M12 4.5c4.7 0 8.5 3.1 8.5 7s-3.8 7-8.5 7c-1 0-2-.1-2.9-.4L4.5 20l1.2-3.7C4.3 15 3.5 13.3 3.5 11.500c0-3.9 3.8-7 8.5-7z", accounts: "M9 7V3.500M15 7V3.500M6.5 7h11v4.500a5.5 5.5 0 01-11 0zM12 17v3.5",
  calendar: "M4 6h16v14H4zM4 10.500h16M8.5 3.500V8M15.5 3.500V8", page: "M6 3.500h8l4 4v13H6zM14 3.500v4h4M9 12h6M9 16h4", issue: "M12 3.500a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM8.5 12.200l2.4 2.4 4.6-4.9",
  down: "M12 5v13M6.500 12.500L12 18l5.500-5.500", more: "M5.500 11.500v1M12 11.500v1M18.500 11.500v1", right: "M9.5 6l6 6-6 6", upgrade: "M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM12 16V8.5M8.8 11.5L12 8.300l3.200 3.200", people: "M9 11.500a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM3 19.500c0-3 2.700-5 6-5s6 2 6 5M16 5a3.500 3.500 0 010 6.500M17.500 14.800c2.100.6 3.500 2.300 3.500 4.700",
  copy: "M9 9h11v11H9zM15 9V4H4v11h5", lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3", talk: "M4 5h16v11h-9l-4 4v-4H4zM8 10.5h8", open: "M14 4h6v6M20 4l-9 9M10 5H4v15h15v-6", plus: "M12 5v14M5 12h14", globe: "M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17",
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name, size = 22 }: { name: IconName; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
);
