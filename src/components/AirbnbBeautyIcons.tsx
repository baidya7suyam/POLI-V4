import React from 'react';

interface IconProps {
  className?: string;
}

/** Cozy boutique beauty salon storefront with scalloped rose awning & golden door */
export const StudioStoreIcon: React.FC<IconProps> = ({ className = 'h-9 w-9' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <ellipse cx="24" cy="41.5" rx="16" ry="3" fill="#000000" fillOpacity="0.09" />
    <rect x="9" y="18" width="30" height="22" rx="4" fill="#FFF2F6" stroke="#E8C6D3" strokeWidth="1.2" />
    <rect x="19" y="27" width="10" height="13" rx="3" fill="#C81858" />
    <circle cx="26.5" cy="34" r="1.1" fill="#FDE68A" />
    <rect x="12" y="27" width="5" height="6" rx="1.5" fill="#FBCFE8" />
    <rect x="31" y="27" width="5" height="6" rx="1.5" fill="#FBCFE8" />
    <path d="M6 19.5C6 15.5 9.5 11 12.5 11H35.5C38.5 11 42 15.5 42 19.5C42 21.5 40 23 38 23C36 23 34.5 21.5 34 20C33.5 21.5 32 23 30 23C28 23 26.5 21.5 26 20C25.5 21.5 24 23 22 23C20 23 18.5 21.5 18 20C17.5 21.5 16 23 14 23C12 23 10.5 21.5 10 20C9.5 21.5 8 23 6.8 22C6.2 21.3 6 20.4 6 19.5Z" fill="#E11D62" />
    <path d="M12.5 11H21L18.5 21C18.2 22 17 22.8 15.5 22.8C13.5 22.8 12 21.3 11.5 19.8L12.5 11Z" fill="#FF6B9C" fillOpacity="0.55" />
    <path d="M27 11H35.5L36.5 19.8C36 21.3 34.5 22.8 32.5 22.8C31 22.8 29.8 22 29.5 21L27 11Z" fill="#FF6B9C" fillOpacity="0.55" />
    <path d="M15 11C15 8.2 19 6 24 6C29 6 33 8.2 33 11H15Z" fill="#FDE68A" />
    <circle cx="24" cy="6.5" r="2" fill="#F59E0B" />
  </svg>
);

/** Warm coral-peach at-home beauty house & vanity kit */
export const AtHomeKitIcon: React.FC<IconProps> = ({ className = 'h-9 w-9' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <ellipse cx="24" cy="41.5" rx="15" ry="3" fill="#000000" fillOpacity="0.09" />
    <path d="M9 21L24 9L39 21V37C39 39.2 37.2 41 35 41H13C10.8 41 9 39.2 9 37V21Z" fill="#FFF7ED" stroke="#F0D2BA" strokeWidth="1.2" />
    <path d="M6 22.5L22.2 9.2C23.2 8.4 24.8 8.4 25.8 9.2L42 22.5C42.9 23.2 42.3 24.6 41.2 24.6H6.8C5.7 24.6 5.1 23.2 6 22.5Z" fill="#EA580C" />
    <path d="M24 9L38 20.5H24V9Z" fill="#FB923C" fillOpacity="0.65" />
    <rect x="17" y="27" width="14" height="14" rx="4" fill="#F59E0B" />
    <circle cx="27.2" cy="34.5" r="1.2" fill="#FFFBEB" />
    <circle cx="24" cy="18" r="2.6" fill="#FDE68A" />
  </svg>
);

/** Colorful multi-expert team visits trio (plum, coral, gold brushes & mirror) */
export const TeamVisitIcon: React.FC<IconProps> = ({ className = 'h-9 w-9' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <ellipse cx="24" cy="41.5" rx="16" ry="3" fill="#000000" fillOpacity="0.09" />
    <circle cx="15" cy="20" r="6" fill="#7C3AED" />
    <path d="M7 36C7 30.8 10.6 27 15 27C19.4 27 23 30.8 23 36V38H7V36Z" fill="#8B5CF6" />
    <circle cx="33" cy="20" r="6" fill="#0D9488" />
    <path d="M25 36C25 30.8 28.6 27 33 27C37.4 27 41 30.8 41 36V38H25V36Z" fill="#14B8A6" />
    <circle cx="24" cy="16.5" r="7" fill="#E11D62" stroke="#FFFFFF" strokeWidth="1.5" />
    <path d="M14.5 39C14.5 32.5 18.8 28 24 28C29.2 28 33.5 32.5 33.5 39V40H14.5V39Z" fill="#C81858" stroke="#FFFFFF" strokeWidth="1.5" />
    <path d="M21 15C21.8 13.5 23 12.8 24.5 12.8" stroke="#FFD0E2" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="36" cy="11" r="2.2" fill="#FBBF24" />
  </svg>
);

/** Golden-rose sparkle compass for All studios */
export const AllStudiosIcon: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <ellipse cx="20" cy="35" rx="11" ry="2.2" fill="#000000" fillOpacity="0.08" />
    <path d="M20 5L23.8 15.6L34.5 19L23.8 22.8L20 33.5L16.2 22.8L5.5 19L16.2 15.6L20 5Z" fill="#F59E0B" />
    <path d="M20 5L23.8 15.6L34.5 19L20 19V5Z" fill="#FCD34D" />
    <path d="M20 19L23.8 22.8L20 33.5V19Z" fill="#E11D62" />
    <circle cx="30" cy="10" r="2.4" fill="#EC4899" />
    <circle cx="10" cy="28" r="1.8" fill="#8B5CF6" />
  </svg>
);

/** Glossy crimson-magenta nail polish bottle */
export const NailPolishIcon: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <ellipse cx="20" cy="35.5" rx="10" ry="2.2" fill="#000000" fillOpacity="0.09" />
    <rect x="16" y="4.5" width="8" height="12.5" rx="2.5" fill="#230715" />
    <rect x="17.5" y="6" width="1.8" height="9" rx="0.9" fill="#FFFFFF" fillOpacity="0.28" />
    <rect x="11" y="16.5" width="18" height="18" rx="5.5" fill="#E11D62" />
    <rect x="13" y="18.5" width="14" height="14" rx="4" fill="#F43F5E" fillOpacity="0.45" />
    <rect x="13.5" y="21" width="3" height="9.5" rx="1.5" fill="#FFFFFF" fillOpacity="0.55" />
    <rect x="17.5" y="27" width="8.5" height="4" rx="1.5" fill="#FFF1F5" fillOpacity="0.85" />
  </svg>
);

/** Lush teal & gold hair & spa brush with gloss drops */
export const HairSpaIcon: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <ellipse cx="20" cy="35.5" rx="10" ry="2.2" fill="#000000" fillOpacity="0.08" />
    <path d="M12 24C12 16 15.5 7 20 7C24.5 7 28 16 28 24C28 29.5 24.4 33 20 33C15.6 33 12 29.5 12 24Z" fill="#0D9488" />
    <path d="M20 7C24.5 7 28 16 28 24C28 29.5 24.4 33 20 33V7Z" fill="#2DD4BF" fillOpacity="0.65" />
    <path d="M14.5 22C14.5 17 16.5 12.5 18.8 11" stroke="#CCFBF1" strokeWidth="2" strokeLinecap="round" />
    <circle cx="31" cy="14" r="3" fill="#FBBF24" />
    <circle cx="9.5" cy="16" r="2.2" fill="#5EEAD4" />
  </svg>
);

/** Rose-quartz & amber facial serum dropper bottle */
export const FacialSerumIcon: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <ellipse cx="20" cy="35.5" rx="10" ry="2.2" fill="#000000" fillOpacity="0.08" />
    <rect x="17" y="4" width="6" height="6.5" rx="3" fill="#3B1A2A" />
    <rect x="15" y="10" width="10" height="4.5" rx="1.5" fill="#FBBF24" />
    <rect x="11.5" y="14.5" width="17" height="20" rx="6" fill="#F59E0B" />
    <rect x="13" y="16" width="14" height="17" rx="4.5" fill="#FCD34D" fillOpacity="0.55" />
    <rect x="14" y="21" width="12" height="8" rx="2" fill="#FFFBEB" />
    <circle cx="20" cy="25" r="2" fill="#FB7185" />
    <rect x="13.8" y="16.5" width="2.2" height="12" rx="1.1" fill="#FFFFFF" fillOpacity="0.55" />
  </svg>
);

/** Plum-violet lash & brow wand and sculpted arch */
export const LashBrowIcon: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <ellipse cx="20" cy="34.5" rx="11" ry="2.2" fill="#000000" fillOpacity="0.08" />
    <path d="M7 19C10.5 13 15 10 20 10C25 10 29.5 13 33 19C29.5 24 25 26.5 20 26.5C15 26.5 10.5 24 7 19Z" fill="#EDE9FE" stroke="#8B5CF6" strokeWidth="1.6" />
    <circle cx="20" cy="18.5" r="5" fill="#6D28D9" />
    <circle cx="20" cy="18.5" r="2.2" fill="#1E1B4B" />
    <circle cx="18.2" cy="16.8" r="1.2" fill="#FFFFFF" />
    <path d="M10 11L12.5 13.8M16 7.5L17 11M24 7.5L23 11M30 11L27.5 13.8" stroke="#7C3AED" strokeWidth="2.1" strokeLinecap="round" />
    <circle cx="31" cy="27" r="2.2" fill="#F472B6" />
  </svg>
);

/** Ivory & gold bridal tiara with blush gem */
export const BridalTiaraIcon: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <ellipse cx="20" cy="34.5" rx="12" ry="2.2" fill="#000000" fillOpacity="0.08" />
    <path d="M6 27L9.5 14L15.5 20.5L20 10L24.5 20.5L30.5 14L34 27C34 29.2 32.2 31 30 31H10C7.8 31 6 29.2 6 27Z" fill="#F59E0B" />
    <path d="M20 10L24.5 20.5L30.5 14L34 27C34 29.2 32.2 31 30 31H20V10Z" fill="#FCD34D" fillOpacity="0.55" />
    <circle cx="20" cy="9" r="2.4" fill="#FB7185" />
    <circle cx="9.2" cy="13" r="1.8" fill="#FDE68A" />
    <circle cx="30.8" cy="13" r="1.8" fill="#FDE68A" />
    <rect x="10" y="25.5" width="20" height="3.2" rx="1.6" fill="#FEF3C7" fillOpacity="0.8" />
  </svg>
);

/** Sapphire & gold corporate headquarters tower icon */
export const CorporateBuildingIcon: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <ellipse cx="20" cy="35.5" rx="13" ry="2.4" fill="#000000" fillOpacity="0.1" />
    <rect x="8" y="8" width="16" height="27" rx="3" fill="#2563EB" />
    <rect x="8" y="8" width="8" height="27" rx="2" fill="#3B82F6" fillOpacity="0.65" />
    <rect x="21" y="15" width="11" height="20" rx="2.5" fill="#1E3A8A" />
    <rect x="11.5" y="12" width="3.5" height="3.5" rx="0.8" fill="#DBEAFE" />
    <rect x="17" y="12" width="3.5" height="3.5" rx="0.8" fill="#DBEAFE" />
    <rect x="11.5" y="18" width="3.5" height="3.5" rx="0.8" fill="#DBEAFE" />
    <rect x="17" y="18" width="3.5" height="3.5" rx="0.8" fill="#DBEAFE" />
    <rect x="11.5" y="24" width="3.5" height="3.5" rx="0.8" fill="#FEF3C7" />
    <rect x="17" y="24" width="3.5" height="3.5" rx="0.8" fill="#FEF3C7" />
    <rect x="24" y="19" width="2.8" height="3" rx="0.7" fill="#93C5FD" />
    <rect x="28" y="19" width="2.8" height="3" rx="0.7" fill="#93C5FD" />
    <rect x="24" y="24.5" width="2.8" height="3" rx="0.7" fill="#FDE68A" />
    <rect x="28" y="24.5" width="2.8" height="3" rx="0.7" fill="#93C5FD" />
    <rect x="13.5" y="29.5" width="5" height="5.5" rx="1.2" fill="#F59E0B" />
    <circle cx="31" cy="9.5" r="3" fill="#FBBF24" />
  </svg>
);

/** Crisp rose & ivory reservation pass / ticket icon */
export const BookingPassIcon: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <ellipse cx="20" cy="35" rx="13" ry="2.2" fill="#000000" fillOpacity="0.09" />
    <rect x="6" y="10" width="28" height="21" rx="4" fill="#FFF1F5" stroke="#F472B6" strokeWidth="1.4" />
    <rect x="6" y="10" width="28" height="7.5" rx="3.5" fill="#E11D62" />
    <rect x="12" y="6.5" width="3" height="6.5" rx="1.5" fill="#9D174D" />
    <rect x="25" y="6.5" width="3" height="6.5" rx="1.5" fill="#9D174D" />
    <rect x="11" y="21.5" width="9" height="2.4" rx="1.2" fill="#F9A8D4" />
    <rect x="11" y="25.5" width="6" height="2.4" rx="1.2" fill="#FBCFE8" />
    <circle cx="27" cy="24.5" r="4.2" fill="#16A34A" />
    <path d="M25.2 24.5L26.5 25.8L29 23.2" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Glossy ruby heart for saved studios */
export const HeartSavedIcon: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <ellipse cx="20" cy="34.5" rx="10" ry="2.2" fill="#000000" fillOpacity="0.08" />
    <path d="M20 32C20 32 7 24.2 7 15.2C7 10.7 10.5 7.5 14.5 7.5C17 7.5 19.1 8.8 20 10.7C20.9 8.8 23 7.5 25.5 7.5C29.5 7.5 33 10.7 33 15.2C33 24.2 20 32 20 32Z" fill="#E11D62" />
    <path d="M11.5 13C12 11.2 13.5 10.2 15.2 10.2" stroke="#FFD1E1" strokeWidth="2.1" strokeLinecap="round" />
    <circle cx="28" cy="13.5" r="1.8" fill="#FDA4AF" fillOpacity="0.7" />
  </svg>
);

/** Emerald & gold shared corporate cash pool wallet */
export const CashPoolVaultIcon: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <ellipse cx="20" cy="35" rx="13" ry="2.2" fill="#000000" fillOpacity="0.09" />
    <rect x="6" y="13" width="28" height="19" rx="4.5" fill="#059669" />
    <rect x="6" y="13" width="28" height="8" rx="4" fill="#10B981" />
    <circle cx="17" cy="10.5" r="5" fill="#FBBF24" stroke="#FFFBEB" strokeWidth="1.2" />
    <circle cx="24" cy="11.5" r="4.2" fill="#F59E0B" stroke="#FFFBEB" strokeWidth="1.2" />
    <rect x="23" y="20" width="11" height="6.5" rx="2.5" fill="#ECFDF5" />
    <circle cx="26.5" cy="23.2" r="1.6" fill="#059669" />
  </svg>
);

/** Warm plum & gold studio host crown badge */
export const HostBadgeIcon: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <ellipse cx="20" cy="35" rx="11" ry="2.2" fill="#000000" fillOpacity="0.09" />
    <rect x="7" y="9" width="26" height="23" rx="6" fill="#3B0B24" />
    <rect x="7" y="9" width="13" height="23" rx="6" fill="#6D133C" fillOpacity="0.55" />
    <path d="M12.5 24.5L14.5 16L18 19.5L20 14L22 19.5L25.5 16L27.5 24.5H12.5Z" fill="#FBBF24" />
    <circle cx="20" cy="12.5" r="1.8" fill="#FDE68A" />
  </svg>
);

/** Teal & coral employee corporate ID lanyard badge */
export const EmployeePassIcon: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <ellipse cx="20" cy="35.5" rx="11" ry="2.2" fill="#000000" fillOpacity="0.09" />
    <path d="M15 6L18.5 13H21.5L25 6" stroke="#0D9488" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="9.5" y="11" width="21" height="23" rx="4" fill="#F0FDFA" stroke="#5EEAD4" strokeWidth="1.4" />
    <rect x="16" y="13.2" width="8" height="2.4" rx="1.2" fill="#0D9488" />
    <circle cx="20" cy="21" r="3.6" fill="#0D9488" />
    <path d="M14 29.2C14 26.8 16.6 25.2 20 25.2C23.4 25.2 26 26.8 26 29.2V30.5H14V29.2Z" fill="#14B8A6" />
    <circle cx="28" cy="14" r="2.6" fill="#F97316" />
  </svg>
);

