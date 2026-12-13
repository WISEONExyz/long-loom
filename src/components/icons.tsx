// Stroke icons from the design canvas. Decorative: always aria-hidden.
const P = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
type S = { size?: number };
const svg = (size: number, children: React.ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...P}>{children}</svg>
);

export const Logo = ({ size = 26 }: S) => (
  <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden="true">
    <rect x="1" y="1" width="6" height="24" rx="1.5" fill="#E3A916" />
    <rect x="10" y="1" width="6" height="24" rx="1.5" fill="#B3261E" />
    <rect x="19" y="1" width="6" height="24" rx="1.5" fill="#1D7A3E" />
    <rect x="1" y="9" width="24" height="4" fill="#2B1A12" />
  </svg>
);
export const IconPaste = ({ size = 18 }: S) => svg(size, <><rect x="8" y="3" width="8" height="4" rx="1" /><path d="M16 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2" /></>);
export const IconScan = ({ size = 18 }: S) => svg(size, <><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" /><path d="M8 12h8" /></>);
export const IconArrow = ({ size = 18 }: S) => svg(size, <path d="M5 12h14M13 6l6 6-6 6" />);
export const IconCheck = ({ size = 22 }: S) => svg(size, <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>);
export const IconBell = ({ size = 22 }: S) => svg(size, <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>);
export const IconReceipt = ({ size = 22 }: S) => svg(size, <><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z" /><path d="M9 8h6M9 12h6" /></>);
export const IconMe = ({ size = 22 }: S) => svg(size, <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></>);
export const IconPen = ({ size = 18 }: S) => svg(size, <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>);
export const IconShare = ({ size = 18 }: S) => svg(size, <><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7" /><path d="M12 3v12M7 8l5-5 5 5" /></>);
