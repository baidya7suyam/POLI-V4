import React from 'react';

interface PartnerLogo {
  name: string;
  src: string;
  /** Visual framing tailored to each uploaded asset's background/shape */
  frameClass: string;
  imgClass: string;
}

export const TRUSTED_CUSTOMER_LOGOS: PartnerLogo[] = [
  {
    name: 'PrettyNails by PrettyClick',
    src: '/assets/aistudio/image_575ac45c.png',
    frameClass: 'h-12 w-28 overflow-hidden rounded-xl bg-[#FADAF0] px-2 sm:h-14 sm:w-32',
    imgClass: 'h-full w-full object-contain',
  },
  {
    name: 'Sparsha Wellness',
    src: '/assets/aistudio/image_8d67fa00.png',
    frameClass: 'h-14 w-24 sm:h-16 sm:w-28',
    imgClass: 'h-full w-full object-contain mix-blend-multiply',
  },
  {
    name: 'Zen Spa & Healing Center',
    src: '/assets/aistudio/image_bcdeb27c.png',
    frameClass: 'h-14 w-24 sm:h-16 sm:w-28',
    imgClass: 'h-full w-full object-contain',
  },
  {
    name: 'Nectar Spa',
    src: '/assets/aistudio/image_6c46cbaa.png',
    frameClass: 'h-12 w-32 sm:h-14 sm:w-36',
    imgClass: 'h-full w-full object-contain mix-blend-multiply',
  },
  {
    name: 'Kaya Spa',
    src: '/assets/aistudio/image_c6e08f4b.png',
    frameClass: 'h-14 w-14 overflow-hidden rounded-full sm:h-16 sm:w-16',
    imgClass: 'h-full w-full scale-[1.22] object-cover',
  },
  {
    name: 'Crystal Beauty Studio',
    src: '/assets/aistudio/crystal_beauty_studio_logo_transparent_853e339a.png',
    frameClass: 'h-14 w-32 sm:h-16 sm:w-36',
    imgClass: 'h-full w-full object-contain',
  },
  {
    name: "Sonye's Beauty Care Center",
    src: '/assets/aistudio/Sonyes_Full_Logo_Blue_Transparent_2d2f897f.png',
    frameClass: 'h-14 w-28 sm:h-16 sm:w-32',
    imgClass: 'h-full w-full object-contain',
  },
  {
    name: 'Shrisaen Makeup and Nails Studio',
    src: '/assets/aistudio/image_4db6ac8e.png',
    frameClass: 'h-14 w-24 sm:h-16 sm:w-28',
    imgClass: 'h-full w-full object-contain mix-blend-multiply',
  },
];

interface TrustedStudiosMarqueeProps {
  label?: string;
  className?: string;
}

export const TrustedStudiosMarquee: React.FC<TrustedStudiosMarqueeProps> = ({
  label = 'Trusted by',
  className = '',
}) => {
  const track = [...TRUSTED_CUSTOMER_LOGOS, ...TRUSTED_CUSTOMER_LOGOS];

  return (
    <section
      aria-label="Trusted by partner beauty studios"
      className={`w-full overflow-hidden border-y border-[#EFE6EC] bg-white py-8 ${className}`}
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <p className="text-center text-xs font-semibold tracking-[0.06em] uppercase text-[#7A5C6E]">
          {label}
        </p>
      </div>

      {/* Seamless horizontal marquee with soft edge fades */}
      <div className="relative mt-6 w-full overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-white to-transparent sm:w-28"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-white to-transparent sm:w-28"
        />

        <div className="animate-logo-marquee flex w-max items-center gap-12 px-6 hover:[animation-play-state:paused] sm:gap-16">
          {track.map((logo, idx) => (
            <div
              key={`${logo.name}-${idx}`}
              title={logo.name}
              className={`flex shrink-0 items-center justify-center opacity-90 transition-all duration-300 hover:scale-105 hover:opacity-100 ${logo.frameClass}`}
            >
              <img
                src={logo.src}
                alt={logo.name}
                loading="lazy"
                decoding="async"
                className={logo.imgClass}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
