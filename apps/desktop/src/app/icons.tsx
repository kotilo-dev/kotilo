/**
 * App icon set (DESIGN_SYSTEM §5): 24px grid, 2px round strokes, no fill. Decorative by
 * default (`aria-hidden`); the surrounding button carries the accessible label.
 */
import type { SVGProps } from "react";

export type IconName =
  | "appMark"
  | "workspace"
  | "overview"
  | "usage"
  | "reports"
  | "projects"
  | "tasks"
  | "sessions"
  | "dictation"
  | "settings"
  | "railExpand"
  | "railCollapse"
  | "outline"
  | "follow"
  | "widen";

const PATHS: Record<IconName, JSX.Element> = {
  appMark: (
    <>
      <path d="M4 17l6-6-6-6" />
      <path d="M12 19h8" />
    </>
  ),
  workspace: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 9l3 3-3 3" />
      <path d="M13 15h4" />
    </>
  ),
  overview: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="3" width="8" height="5" rx="1.5" />
      <rect x="13" y="10" width="8" height="11" rx="1.5" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" />
    </>
  ),
  usage: (
    <>
      <path d="M4 20h16" />
      <path d="M7 16v-5" />
      <path d="M12 16V6" />
      <path d="M17 16v-8" />
    </>
  ),
  // D-067: a list with a resume arrow.
  sessions: (
    <>
      <path d="M4 6h10M4 12h7M4 18h10" />
      <path d="M16 9l4 3-4 3z" />
    </>
  ),
  reports: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M15 3v4h4" />
      <path d="M9 12h7M9 16h7" />
    </>
  ),
  projects: (
    <>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="M8 13h8" />
    </>
  ),
  tasks: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 12l3 3 7-7" />
    </>
  ),
  dictation: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
    </>
  ),
  railExpand: <path d="M6 17l5-5-5-5M13 17l5-5-5-5" />,
  outline: <path d="M4 6h16M8 12h12M8 18h12" />,
  follow: (
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  widen: <path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />,
  railCollapse: <path d="M18 17l-5-5 5-5M11 17l-5-5 5-5" />,
};

export function Icon({ name, size = 18, strokeWidth = 2, ...rest }: { name: IconName; size?: number; strokeWidth?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}
