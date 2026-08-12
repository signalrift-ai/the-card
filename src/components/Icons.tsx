interface IconProps {
  size?: number;
  strokeWidth?: number;
}

function base(size: number, strokeWidth: number) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
}

export const HomeIcon = ({ size = 22, strokeWidth = 1.8 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5.5 9.5V20h13V9.5" />
  </svg>
);

export const ListIcon = ({ size = 22, strokeWidth = 1.8 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M8 6h13M8 12h13M8 18h13" />
    <circle cx="3.5" cy="6" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="3.5" cy="12" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="3.5" cy="18" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

export const CardIcon = ({ size = 22, strokeWidth = 1.8 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <rect x="2.5" y="5" width="19" height="14" rx="3" />
    <path d="M2.5 9.5h19" />
  </svg>
);

export const GearIcon = ({ size = 22, strokeWidth = 1.8 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M19.4 13.5a1.6 1.6 0 0 0 .33 1.77l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.6 1.6 0 0 0-1.77-.33 1.6 1.6 0 0 0-1 1.47V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1.05-1.47 1.6 1.6 0 0 0-1.77.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.6 1.6 0 0 0 .33-1.77 1.6 1.6 0 0 0-1.47-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.47-1.05 1.6 1.6 0 0 0-.33-1.77l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.6 1.6 0 0 0 1.77.33H9a1.6 1.6 0 0 0 1-1.47V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.47 1.6 1.6 0 0 0 1.77-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.6 1.6 0 0 0-.33 1.77V9a1.6 1.6 0 0 0 1.47 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z" />
  </svg>
);

export const PlusIcon = ({ size = 26, strokeWidth = 2.2 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const BackIcon = ({ size = 22, strokeWidth = 2 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
);

export const CheckIcon = ({ size = 18, strokeWidth = 2.4 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M4.5 12.5l5 5 10-11" />
  </svg>
);

export const CloseIcon = ({ size = 20, strokeWidth = 2 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const SearchIcon = ({ size = 18, strokeWidth = 2 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M16 16l4.5 4.5" />
  </svg>
);

export const FilterIcon = ({ size = 20, strokeWidth = 1.9 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M3.5 6h17M6.5 12h11M10 18h4" />
  </svg>
);

export const CameraIcon = ({ size = 20, strokeWidth = 1.8 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M3 8.5A2 2 0 0 1 5 6.5h1.8l1.3-2h7.8l1.3 2H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <circle cx="12" cy="13" r="3.4" />
  </svg>
);

export const TrashIcon = ({ size = 19, strokeWidth = 1.9 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l1 12.2h9l1-12.2" />
  </svg>
);

export const SplitIcon = ({ size = 19, strokeWidth = 1.9 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M4 7h4l4 5 4 5h4M4 17h4l3-3.7M20 7h-4l-1.6 2" />
    <path d="M17.5 4.5L20 7l-2.5 2.5M17.5 14.5L20 17l-2.5 2.5" />
  </svg>
);

export const CalendarIcon = ({ size = 19, strokeWidth = 1.8 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <rect x="3.2" y="5" width="17.6" height="16" rx="3" />
    <path d="M3.2 9.6h17.6M8 3v3.6M16 3v3.6" />
  </svg>
);

export const LockIcon = ({ size = 22, strokeWidth = 1.8 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <rect x="4.5" y="10.5" width="15" height="10.5" rx="3" />
    <path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" />
  </svg>
);

export const FaceIdIcon = ({ size = 22, strokeWidth = 1.8 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M3.5 8.5v-2a3 3 0 0 1 3-3h2M15.5 3.5h2a3 3 0 0 1 3 3v2M20.5 15.5v2a3 3 0 0 1-3 3h-2M8.5 20.5h-2a3 3 0 0 1-3-3v-2" />
    <path d="M9 10v1.6M15 10v1.6M12 10v3.4h-1M9.4 15.8a4 4 0 0 0 5.2 0" />
  </svg>
);

export const BellIcon = ({ size = 20, strokeWidth = 1.8 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M6 9.5a6 6 0 1 1 12 0c0 4 1.4 5.4 2 6.2H4c.6-.8 2-2.2 2-6.2z" />
    <path d="M10 19a2 2 0 0 0 4 0" />
  </svg>
);

export const HandshakeIcon = ({ size = 20, strokeWidth = 1.8 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M12 7.5 9.7 9.8a1.7 1.7 0 0 0 0 2.4 1.7 1.7 0 0 0 2.4 0l1.2-1.2 3.4 3.4a1.6 1.6 0 0 1-2.3 2.3l-.5-.5" />
    <path d="M13.9 16.2a1.6 1.6 0 0 1-2.3 2.3l-.6-.6M11 17.9a1.6 1.6 0 0 1-2.3 2.3L4.5 16V8l3-2 4.5 1.5L16.5 6l3 2v8l-1.6 1.6" />
  </svg>
);

export const ChevronIcon = ({ size = 18, strokeWidth = 2 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M9.5 5l7 7-7 7" />
  </svg>
);

export const ShareIcon = ({ size = 19, strokeWidth = 1.9 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M12 3.5v11M8.5 7 12 3.5 15.5 7" />
    <path d="M5.5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-6.5" />
  </svg>
);

export const TagIcon = ({ size = 20, strokeWidth = 1.8 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <path d="M11.4 3.5H19a1.5 1.5 0 0 1 1.5 1.5v7.6a2 2 0 0 1-.6 1.4l-6 6a2 2 0 0 1-2.8 0l-6.1-6.1a2 2 0 0 1 0-2.8l6-6a2 2 0 0 1 1.4-.6z" />
    <circle cx="16" cy="8" r="1.4" />
  </svg>
);

export const ClockIcon = ({ size = 20, strokeWidth = 1.8 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <circle cx="12" cy="12" r="8.8" />
    <path d="M12 7.2V12l3.2 2" />
  </svg>
);

export const InfoIcon = ({ size = 18, strokeWidth = 1.9 }: IconProps) => (
  <svg {...base(size, strokeWidth)}>
    <circle cx="12" cy="12" r="8.8" />
    <path d="M12 11v5.2M12 7.9v.1" />
  </svg>
);
