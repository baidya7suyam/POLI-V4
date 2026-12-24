import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Brush,
  Calendar,
  CheckCircle2,
  Crown,
  Droplets,
  Eye,
  Globe,
  Heart,
  Home,
  MapPin,
  Menu,
  Search,
  Sparkles,
  Star,
  Store,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  AllStudiosIcon,
  AtHomeKitIcon,
  BookingPassIcon,
  BridalTiaraIcon,
  CorporateBuildingIcon,
  FacialSerumIcon,
  HairSpaIcon,
  HeartSavedIcon,
  HostBadgeIcon,
  LashBrowIcon,
  NailPolishIcon,
  StudioStoreIcon,
  TeamVisitIcon,
} from './AirbnbBeautyIcons';
import {BookingDetailsModal} from './BookingDetailsModal';
import {TrustedStudiosMarquee} from './TrustedStudiosMarquee';
import {Appointment, CorporateState, ServiceCategory, ServiceItem} from '../types';
import {TIME_SLOTS, formatNpr, generateUpcomingDates, todayISO} from '../data/studioData';
import {computeCorporateSplit} from '../data/corporateData';

interface MarketplaceViewProps {
  services: ServiceItem[];
  appointments: Appointment[];
  studioName: string;
  studioBranch: string;
  studioSlug: string;
  onSwitchToHost: () => void;
  onGoLanding: () => void;
  onCreateBooking: (payload: {
    serviceId: string;
    serviceMode: 'salon' | 'home';
    salonName: string;
    dateISO: string;
    timeSlot: string;
    customerName: string;
    customerPhone: string;
    homeAddress?: string;
    homeArea?: string;
    homeTravelFeeNpr?: number;
  }) => void;
  onNotify: (msg: string) => void;
  userInvitesSent?: number;
  onShareUserReferral?: () => void;
  corporateState?: CorporateState;
  onOpenCorporatePortal?: (tab?: 'employee' | 'signup' | 'how') => void;
  onRedeemCorporateVisit?: (payload: {
    studioName: string;
    studioCity: string;
    serviceName: string;
    grossAmountUsd: number;
    channel: 'marketplace' | 'pos';
  }) => void;
  onRescheduleBooking?: (aptId: string, newDateISO: string, newTimeSlot: string) => void;
  onCancelBooking?: (aptId: string) => void;
}

type CurrencyCode = 'USD' | 'GBP' | 'EUR' | 'SGD' | 'NPR';
type ExperienceTab = 'salon' | 'home' | 'team';
type CategoryFilter = 'all' | ServiceCategory | 'multi_expert' | 'at_home';

interface CurrencyConfig {
  code: CurrencyCode;
  label: string;
  symbol: string;
  ratePerUsd: number;
}

const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  USD: {code: 'USD', label: 'USD ($)', symbol: '$', ratePerUsd: 1},
  GBP: {code: 'GBP', label: 'GBP (£)', symbol: '£', ratePerUsd: 0.79},
  EUR: {code: 'EUR', label: 'EUR (€)', symbol: '€', ratePerUsd: 0.92},
  SGD: {code: 'SGD', label: 'SGD (S$)', symbol: 'S$', ratePerUsd: 1.34},
  NPR: {code: 'NPR', label: 'NPR (Rs.)', symbol: 'Rs. ', ratePerUsd: 134},
};

function formatPrice(usd: number, currency: CurrencyCode): string {
  const cfg = CURRENCIES[currency];
  const converted = Math.round(usd * cfg.ratePerUsd);
  return `${cfg.symbol}${converted.toLocaleString('en-US')}`;
}

interface GlobalStudio {
  id: string;
  name: string;
  neighborhood: string;
  city: string;
  country: string;
  rating: number;
  reviews: number;
  startingUsd: number;
  offersHome: boolean;
  homeTravelUsd: number;
  multiExpert: boolean;
  expertsCount: number;
  nextSlot: string;
  specialty: string;
  guestFavorite?: boolean;
  image: string;
  categories: ServiceCategory[];
  isFlagship?: boolean;
}

const GLOBAL_STUDIOS: GlobalStudio[] = [
  {
    id: 'studio-poli-flagship',
    name: 'Poli Signature Atelier',
    neighborhood: 'Marylebone',
    city: 'London',
    country: 'UK',
    rating: 4.96,
    reviews: 342,
    startingUsd: 65,
    offersHome: true,
    homeTravelUsd: 18,
    multiExpert: true,
    expertsCount: 4,
    nextSlot: 'Today · 2:00 PM',
    specialty: 'Nails, hair gloss & brow bar',
    guestFavorite: true,
    image: '/src/assets/images/poli_sanctuary_interior_1798113785708.jpg',
    categories: ['nails', 'hair', 'skin', 'lash_brow', 'bridal'],
    isFlagship: true,
  },
  {
    id: 'studio-glaze-sg',
    name: 'Glaze Nail Bar',
    neighborhood: 'Tiong Bahru',
    city: 'Singapore',
    country: 'SG',
    rating: 4.95,
    reviews: 278,
    startingUsd: 58,
    offersHome: true,
    homeTravelUsd: 16,
    multiExpert: true,
    expertsCount: 3,
    nextSlot: 'Today · 3:30 PM',
    specialty: 'Russian manicure & BIAB art',
    guestFavorite: true,
    image: '/src/assets/images/service_gel_nails_1798110709269.jpg',
    categories: ['nails', 'lash_brow'],
  },
  {
    id: 'studio-petal-nyc',
    name: 'Petal & Polish Studio',
    neighborhood: 'SoHo',
    city: 'New York',
    country: 'US',
    rating: 4.93,
    reviews: 249,
    startingUsd: 78,
    offersHome: true,
    homeTravelUsd: 24,
    multiExpert: true,
    expertsCount: 3,
    nextSlot: 'Today · 4:15 PM',
    specialty: 'Gel extensions & at-home team',
    guestFavorite: true,
    image: '/src/assets/images/poli_silk_ritual_1798113787914.jpg',
    categories: ['nails', 'skin', 'lash_brow'],
  },
  {
    id: 'studio-muse-tokyo',
    name: 'Muse Nails & Gel Lab',
    neighborhood: 'Aoyama',
    city: 'Tokyo',
    country: 'JP',
    rating: 4.94,
    reviews: 215,
    startingUsd: 62,
    offersHome: false,
    homeTravelUsd: 0,
    multiExpert: true,
    expertsCount: 2,
    nextSlot: 'Tomorrow · 10:30 AM',
    specialty: 'Structured gel & minimalist art',
    guestFavorite: true,
    image: '/src/assets/images/poli_beauty_tech_studio_1798121220504.jpg',
    categories: ['nails', 'skin'],
  },
  {
    id: 'studio-velvet-paris',
    name: 'Velvet Glow Lounge',
    neighborhood: 'Le Marais',
    city: 'Paris',
    country: 'FR',
    rating: 4.89,
    reviews: 186,
    startingUsd: 72,
    offersHome: false,
    homeTravelUsd: 0,
    multiExpert: true,
    expertsCount: 3,
    nextSlot: 'Today · 5:00 PM',
    specialty: 'Hair ritual & luminous facial',
    image: '/src/assets/images/poli_beauty_hero_1798113785249.jpg',
    categories: ['hair', 'skin', 'bridal'],
  },
  {
    id: 'studio-lotus-syd',
    name: 'Lotus Beauty Atelier',
    neighborhood: 'Paddington',
    city: 'Sydney',
    country: 'AU',
    rating: 4.91,
    reviews: 164,
    startingUsd: 55,
    offersHome: true,
    homeTravelUsd: 15,
    multiExpert: false,
    expertsCount: 1,
    nextSlot: 'Tomorrow · 11:00 AM',
    specialty: 'Chrome nails & lash lift',
    image: '/src/assets/images/service_lash_brow_1798110710537.jpg',
    categories: ['nails', 'lash_brow', 'bridal'],
  },
  {
    id: 'studio-saffron-dubai',
    name: 'Saffron Bridal & Glow',
    neighborhood: 'Jumeirah',
    city: 'Dubai',
    country: 'AE',
    rating: 4.97,
    reviews: 231,
    startingUsd: 110,
    offersHome: true,
    homeTravelUsd: 28,
    multiExpert: true,
    expertsCount: 4,
    nextSlot: 'Tomorrow · 1:00 PM',
    specialty: 'Bridal glam & multi-expert suite',
    guestFavorite: true,
    image: '/src/assets/images/service_bridal_glam_1798110711511.jpg',
    categories: ['bridal', 'nails', 'hair', 'lash_brow'],
  },
  {
    id: 'studio-aura-tor',
    name: 'Aura Skin House',
    neighborhood: 'Yorkville',
    city: 'Toronto',
    country: 'CA',
    rating: 4.88,
    reviews: 147,
    startingUsd: 82,
    offersHome: false,
    homeTravelUsd: 0,
    multiExpert: false,
    expertsCount: 1,
    nextSlot: 'Today · 6:00 PM',
    specialty: 'Hydra facial & brow sculpting',
    image: '/src/assets/images/service_facial_glow_1798110711222.jpg',
    categories: ['skin', 'lash_brow'],
  },
  {
    id: 'studio-rosewood-ktm',
    name: 'Rosewood Nail Sanctuary',
    neighborhood: 'Jhamsikhel',
    city: 'Kathmandu',
    country: 'NP',
    rating: 4.92,
    reviews: 194,
    startingUsd: 24,
    offersHome: true,
    homeTravelUsd: 6,
    multiExpert: true,
    expertsCount: 3,
    nextSlot: 'Today · 1:30 PM',
    specialty: 'Gel extensions & spa pedicure',
    guestFavorite: true,
    image: '/src/assets/images/hero_poli_studio_1798110710106.jpg',
    categories: ['nails', 'skin'],
  },
  {
    id: 'studio-boho-bali',
    name: 'Boho Nail & Brow Co.',
    neighborhood: 'Canggu',
    city: 'Bali',
    country: 'ID',
    rating: 4.9,
    reviews: 178,
    startingUsd: 32,
    offersHome: true,
    homeTravelUsd: 8,
    multiExpert: true,
    expertsCount: 2,
    nextSlot: 'Today · 4:00 PM',
    specialty: 'Villa manicure & brow lamination',
    image: '/src/assets/images/poli_beauty_tech_desk_1798121202793.jpg',
    categories: ['nails', 'lash_brow', 'hair'],
  },
  {
    id: 'studio-cloud9-seoul',
    name: 'Cloud9 Hair & Gloss Bar',
    neighborhood: 'Hannam-dong',
    city: 'Seoul',
    country: 'KR',
    rating: 4.91,
    reviews: 162,
    startingUsd: 68,
    offersHome: false,
    homeTravelUsd: 0,
    multiExpert: true,
    expertsCount: 2,
    nextSlot: 'Tomorrow · 12:30 PM',
    specialty: 'Scalp spa, gloss & gel nails',
    image: '/src/assets/images/service_hair_gloss_1798110710271.jpg',
    categories: ['hair', 'nails', 'skin'],
  },
  {
    id: 'studio-milan-atelier',
    name: 'Atelier Brera Beauty',
    neighborhood: 'Brera',
    city: 'Milan',
    country: 'IT',
    rating: 4.87,
    reviews: 138,
    startingUsd: 64,
    offersHome: true,
    homeTravelUsd: 16,
    multiExpert: true,
    expertsCount: 2,
    nextSlot: 'Tomorrow · 3:00 PM',
    specialty: 'Editorial nails & glow facials',
    image: '/src/assets/images/service_gel_nails_1798110709269.jpg',
    categories: ['nails', 'skin', 'bridal'],
  },
];

const SAVED_STORAGE_KEY = 'poli_saved_studios_v1';
const CURRENCY_STORAGE_KEY = 'poli_currency_v1';

const CATEGORY_TABS: {
  id: CategoryFilter;
  label: string;
  icon: React.FC<{className?: string}>;
}[] = [
  {id: 'all', label: 'All', icon: AllStudiosIcon},
  {id: 'nails', label: 'Nails', icon: NailPolishIcon},
  {id: 'hair', label: 'Hair & spa', icon: HairSpaIcon},
  {id: 'skin', label: 'Facials', icon: FacialSerumIcon},
  {id: 'lash_brow', label: 'Lash & brow', icon: LashBrowIcon},
  {id: 'bridal', label: 'Bridal', icon: BridalTiaraIcon},
  {id: 'multi_expert', label: 'Team visits', icon: TeamVisitIcon},
  {id: 'at_home', label: 'At-home', icon: AtHomeKitIcon},
];

export const MarketplaceView: React.FC<MarketplaceViewProps> = ({
  services,
  appointments,
  studioName,
  onSwitchToHost,
  onGoLanding,
  onCreateBooking,
  onNotify,
  corporateState,
  onOpenCorporatePortal,
  onRedeemCorporateVisit,
  onRescheduleBooking,
  onCancelBooking,
}) => {
  const [experience, setExperience] = useState<ExperienceTab>('salon');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [locationQuery, setLocationQuery] = useState('');
  const [serviceFilter, setServiceFilter] = useState<'all' | ServiceCategory>('all');
  const [whenFilter, setWhenFilter] = useState<'any' | 'today' | 'tomorrow'>('any');
  const [menuOpen, setMenuOpen] = useState(false);
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [showMyBookings, setShowMyBookings] = useState(false);
  const [bookingFilter, setBookingFilter] = useState<'all' | 'upcoming' | 'home' | 'confirmed'>('all');
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [currency, setCurrency] = useState<CurrencyCode>(() => {
    try {
      const saved = window.localStorage.getItem(CURRENCY_STORAGE_KEY) as CurrencyCode | null;
      return saved && CURRENCIES[saved] ? saved : 'USD';
    } catch {
      return 'USD';
    }
  });

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  // Booking modal state
  const [selectedStudio, setSelectedStudio] = useState<GlobalStudio | null>(null);
  const [bookingMode, setBookingMode] = useState<'salon' | 'home'>('salon');
  const [serviceId, setServiceId] = useState<string>(services[0]?.id || '');
  const [dateISO, setDateISO] = useState(todayISO());
  const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[2] || '11:00 AM');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [homeAddress, setHomeAddress] = useState('');
  const [applyCorporate, setApplyCorporate] = useState(true);

  const activeCorpMember = useMemo(
    () =>
      corporateState?.members.find((m) => m.id === corporateState.activeMemberId) || null,
    [corporateState]
  );
  const activeCorpCompany = useMemo(
    () =>
      activeCorpMember && corporateState
        ? corporateState.accounts.find((a) => a.id === activeCorpMember.companyId) || null
        : null,
    [activeCorpMember, corporateState]
  );

  const upcomingDates = useMemo(() => generateUpcomingDates(5), []);

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIds));
    } catch {
      // ignore storage errors
    }
  }, [savedIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CURRENCY_STORAGE_KEY, currency);
    } catch {
      // ignore storage errors
    }
  }, [currency]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [menuOpen]);

  const toggleSave = (id: string, name: string) => {
    setSavedIds((prev) => {
      const exists = prev.includes(id);
      onNotify(exists ? `Removed ${name} from saved` : `Saved ${name} to favorites`);
      return exists ? prev.filter((item) => item !== id) : [...prev, id];
    });
  };

  const studios = useMemo(() => {
    const list = GLOBAL_STUDIOS.map((s) =>
      s.isFlagship ? {...s, name: `${studioName} · Marylebone`} : s
    );
    const q = locationQuery.trim().toLowerCase();
    return list.filter((s) => {
      if (showSavedOnly && !savedIds.includes(s.id)) return false;
      if (experience === 'home' && !s.offersHome) return false;
      if (experience === 'team' && !s.multiExpert) return false;

      if (category === 'multi_expert' && !s.multiExpert) return false;
      if (category === 'at_home' && !s.offersHome) return false;
      if (
        category !== 'all' &&
        category !== 'multi_expert' &&
        category !== 'at_home' &&
        !s.categories.includes(category)
      ) {
        return false;
      }

      if (serviceFilter !== 'all' && !s.categories.includes(serviceFilter)) return false;
      if (whenFilter === 'today' && !s.nextSlot.startsWith('Today')) return false;
      if (whenFilter === 'tomorrow' && !s.nextSlot.startsWith('Tomorrow')) return false;

      if (!q) return true;
      return `${s.name} ${s.city} ${s.neighborhood} ${s.country} ${s.specialty}`
        .toLowerCase()
        .includes(q);
    });
  }, [
    studioName,
    locationQuery,
    showSavedOnly,
    savedIds,
    experience,
    category,
    serviceFilter,
    whenFilter,
  ]);

  const allUserBookings = useMemo(
    () =>
      appointments.filter(
        (a) => a.source === 'online' || a.status === 'confirmed' || a.status === 'checked_in'
      ),
    [appointments]
  );

  const userBookings = useMemo(() => {
    return allUserBookings.filter((b) => {
      if (bookingFilter === 'upcoming') {
        return b.status !== 'cancelled' && b.status !== 'completed';
      }
      if (bookingFilter === 'home') {
        return b.serviceMode === 'home';
      }
      if (bookingFilter === 'confirmed') {
        return b.status === 'confirmed' || b.status === 'checked_in';
      }
      return true;
    });
  }, [allUserBookings, bookingFilter]);

  const selectedBooking = useMemo(
    () => appointments.find((a) => a.id === selectedBookingId) || null,
    [appointments, selectedBookingId]
  );

  const getBookingCover = (b: Appointment): string => {
    if (b.category === 'hair') return '/src/assets/images/service_hair_gloss_1798110710271.jpg';
    if (b.category === 'lash_brow') return '/src/assets/images/service_lash_brow_1798110710537.jpg';
    if (b.category === 'bridal') return '/src/assets/images/service_bridal_glam_1798110711511.jpg';
    if (b.category === 'skin') return '/src/assets/images/poli_silk_ritual_1798113787914.jpg';
    return '/src/assets/images/service_gel_nails_1798110709269.jpg';
  };

  const selectedService = services.find((s) => s.id === serviceId) || services[0];
  const travelFeeUsd =
    bookingMode === 'home' ? selectedStudio?.homeTravelUsd || 15 : 0;
  const serviceUsd = useMemo(() => {
    if (!selectedStudio || !selectedService) return 0;
    return Math.max(20, Math.round(selectedService.priceNpr / 25));
  }, [selectedStudio, selectedService]);
  const estimatedUsd = serviceUsd + travelFeeUsd;
  const corpSplit = useMemo(() => {
    if (!applyCorporate || !activeCorpMember || !activeCorpCompany) return null;
    return computeCorporateSplit(estimatedUsd, activeCorpMember, activeCorpCompany);
  }, [applyCorporate, activeCorpMember, activeCorpCompany, estimatedUsd]);
  const dueAfterCorpUsd = corpSplit ? corpSplit.employeeCopayUsd : estimatedUsd;

  const openBookModal = (studio: GlobalStudio) => {
    const mode = experience === 'home' && studio.offersHome ? 'home' : 'salon';
    setSelectedStudio(studio);
    setBookingMode(mode);
    setApplyCorporate(true);
    if (activeCorpMember && !customerName) {
      setCustomerName(activeCorpMember.name);
    }
    const matching =
      services.find((srv) => studio.categories.includes(srv.category)) || services[0];
    if (matching) setServiceId(matching.id);
  };

  const handleConfirmBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudio || !selectedService) return;
    if (!customerName.trim() || !customerPhone.trim()) {
      onNotify('Enter your name and phone number to continue');
      return;
    }
    if (bookingMode === 'home' && !homeAddress.trim()) {
      onNotify('Add your address for at-home service');
      return;
    }
    onCreateBooking({
      serviceId: selectedService.id,
      serviceMode: bookingMode,
      salonName: selectedStudio.name,
      dateISO,
      timeSlot,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      homeAddress: bookingMode === 'home' ? homeAddress.trim() : undefined,
      homeArea: bookingMode === 'home' ? `${selectedStudio.neighborhood}, ${selectedStudio.city}` : undefined,
      homeTravelFeeNpr: bookingMode === 'home' ? Math.round(travelFeeUsd * 134) : 0,
    });
    if (corpSplit && corpSplit.companyPoolPaidUsd > 0 && onRedeemCorporateVisit) {
      onRedeemCorporateVisit({
        studioName: selectedStudio.name,
        studioCity: selectedStudio.city,
        serviceName: selectedService.name,
        grossAmountUsd: estimatedUsd,
        channel: 'marketplace',
      });
    }
    setSelectedStudio(null);
    setCustomerName('');
    setCustomerPhone('');
    setHomeAddress('');
  };

  const clearFilters = () => {
    setLocationQuery('');
    setServiceFilter('all');
    setWhenFilter('any');
    setCategory('all');
    setShowSavedOnly(false);
    setExperience('salon');
  };

  const hasActiveFilters =
    Boolean(locationQuery.trim()) ||
    serviceFilter !== 'all' ||
    whenFilter !== 'any' ||
    category !== 'all' ||
    showSavedOnly ||
    experience !== 'salon';

  return (
    <div className="min-h-screen bg-white text-[#222222] selection:bg-[#FFE3EE] selection:text-[#8F0A40]">
      {/* Airbnb-Inspired Clean Header */}
      <header className="sticky top-0 z-30 border-b border-[#EBEBEB] bg-white/96 backdrop-blur-lg">
        <div className="mx-auto flex h-[84px] max-w-[1440px] items-center justify-between gap-6 px-5 sm:px-8 lg:px-12">
          {/* Left: Prominent Poli Logo */}
          <button
            type="button"
            onClick={() => {
              clearFilters();
              onGoLanding();
            }}
            className="inline-flex items-center gap-3 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C81858] rounded-xl"
            aria-label="Poli home"
          >
            <img
              src="/poli-icon.png"
              alt="Poli"
              className="h-11 w-11 object-contain sm:h-[52px] sm:w-[52px]"
            />
            <span className="font-display text-[1.85rem] font-extrabold leading-none tracking-[-0.045em] text-[#C81858] sm:text-[2.05rem]">
              poli
            </span>
          </button>

          {/* Center: Clean Airbnb Experience Tabs with Colorful Illustrated Icons */}
          <nav
            aria-label="Experience type"
            className="hidden items-center gap-8 md:flex"
          >
            {(
              [
                {id: 'salon', label: 'Studios', icon: StudioStoreIcon},
                {id: 'home', label: 'At-home', icon: AtHomeKitIcon},
                {id: 'team', label: 'Team visits', icon: TeamVisitIcon},
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = experience === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setExperience(tab.id);
                    setShowSavedOnly(false);
                  }}
                  className={`group relative inline-flex h-[84px] items-center gap-2.5 text-[14px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-[#222222]' : 'text-[#6A6A6A] hover:text-[#222222]'
                  }`}
                >
                  <Icon className="h-9 w-9 transition-transform duration-200 group-hover:scale-105" />
                  <span>{tab.label}</span>
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-[2.5px] rounded-full bg-[#222222]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: "Corporate" + "Become a host" + Minimal Account Menu */}
          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenCorporatePortal && (
              <button
                type="button"
                onClick={() => onOpenCorporatePortal('employee')}
                className={`hidden min-h-[42px] items-center gap-2 rounded-full px-3.5 text-[14px] font-semibold transition-colors whitespace-nowrap sm:inline-flex cursor-pointer ${
                  activeCorpMember
                    ? 'bg-[#FFF3F7] text-[#C81858] hover:bg-[#FFE6EF]'
                    : 'text-[#222222] hover:bg-[#F7F7F7]'
                }`}
              >
                <CorporateBuildingIcon className="h-6 w-6 shrink-0" />
                <span>
                  {activeCorpMember
                    ? `${activeCorpMember.name.split(' ')[0]} · Benefits`
                    : 'Corporate'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onSwitchToHost}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full px-3.5 text-[14px] font-semibold text-[#222222] transition-colors hover:bg-[#F7F7F7] whitespace-nowrap cursor-pointer"
            >
              <HostBadgeIcon className="hidden h-6 w-6 shrink-0 lg:block" />
              <span>Become a host</span>
            </button>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Account and bookings menu"
                aria-expanded={menuOpen}
                className="inline-flex h-[44px] items-center gap-2.5 rounded-full border border-[#DDDDDD] bg-white pl-3.5 pr-2 text-[#222222] transition-shadow hover:shadow-[0_2px_8px_rgba(0,0,0,0.12)] cursor-pointer"
              >
                <Menu className="h-4 w-4" />
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#717171] text-white">
                  <User className="h-4 w-4" />
                </span>
              </button>

              {menuOpen && (
                <div className="animate-fade-soft absolute right-0 top-[54px] z-50 w-68 overflow-hidden rounded-2xl border border-[#EBEBEB] bg-white py-2 shadow-[0_14px_40px_rgba(0,0,0,0.16)]">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMyBookings(true);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-[13px] font-semibold text-[#222222] hover:bg-[#F7F7F7] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <BookingPassIcon className="h-6 w-6 shrink-0" />
                      <span>My bookings</span>
                    </span>
                    <span className="font-mono text-xs text-[#717171] tabular-nums">
                      {allUserBookings.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSavedOnly((v) => !v);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-[13px] font-semibold text-[#222222] hover:bg-[#F7F7F7] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <HeartSavedIcon className="h-6 w-6 shrink-0" />
                      <span>Saved studios</span>
                    </span>
                    <span className="font-mono text-xs text-[#717171] tabular-nums">
                      {savedIds.length}
                    </span>
                  </button>
                  {onOpenCorporatePortal && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenCorporatePortal('employee');
                      }}
                      className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-[13px] font-semibold text-[#222222] hover:bg-[#F7F7F7] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <CorporateBuildingIcon className="h-6 w-6 shrink-0" />
                        <span>{activeCorpMember ? 'My corporate benefit' : 'Corporate login'}</span>
                      </span>
                      <span className="font-mono text-xs font-bold text-[#2563EB]">
                        {activeCorpCompany
                          ? activeCorpCompany.subsidyMode === 'full'
                            ? '100%'
                            : '50%'
                          : '50–100%'}
                      </span>
                    </button>
                  )}
                  <div className="my-1.5 border-t border-[#EBEBEB]" />
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onSwitchToHost();
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13px] font-semibold text-[#C81858] hover:bg-[#FFF5F8] cursor-pointer"
                  >
                    <HostBadgeIcon className="h-6 w-6 shrink-0" />
                    <span>Become a host</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Centered Airbnb Floating Search Bar */}
        <div className="mx-auto max-w-[1440px] px-5 pb-5 sm:px-8 lg:px-12">
          <div className="mx-auto flex max-w-[820px] flex-col divide-y divide-[#EBEBEB] rounded-[28px] border border-[#DDDDDD] bg-white shadow-[0_6px_22px_rgba(0,0,0,0.07)] transition-shadow focus-within:shadow-[0_10px_28px_rgba(0,0,0,0.1)] sm:flex-row sm:items-center sm:divide-x sm:divide-y-0 sm:rounded-full">
            {/* Where */}
            <label className="flex flex-[1.5] cursor-text flex-col justify-center px-6 py-2.5">
              <span className="text-[11px] font-bold tracking-[0.01em] text-[#222222]">
                Where
              </span>
              <input
                type="search"
                value={locationQuery}
                onChange={(e) => setLocationQuery(e.target.value)}
                placeholder="Search cities or studios"
                className="w-full bg-transparent text-[13px] text-[#222222] placeholder:text-[#717171] focus:outline-none"
              />
            </label>

            {/* Service */}
            <label className="flex flex-1 flex-col justify-center px-6 py-2.5">
              <span className="text-[11px] font-bold tracking-[0.01em] text-[#222222]">
                Service
              </span>
              <select
                value={serviceFilter}
                onChange={(e) => setServiceFilter(e.target.value as 'all' | ServiceCategory)}
                className="w-full cursor-pointer bg-transparent text-[13px] text-[#222222] focus:outline-none"
              >
                <option value="all">Any beauty service</option>
                <option value="nails">Nails &amp; Gel</option>
                <option value="hair">Hair &amp; Spa</option>
                <option value="skin">Skin &amp; Facial</option>
                <option value="lash_brow">Lash &amp; Brow</option>
                <option value="bridal">Bridal Glam</option>
              </select>
            </label>

            {/* When + Search button */}
            <div className="flex flex-1 items-center justify-between gap-3 py-2 pl-6 pr-2.5">
              <label className="flex min-w-0 flex-1 flex-col justify-center">
                <span className="text-[11px] font-bold tracking-[0.01em] text-[#222222]">
                  When
                </span>
                <select
                  value={whenFilter}
                  onChange={(e) => setWhenFilter(e.target.value as 'any' | 'today' | 'tomorrow')}
                  className="w-full cursor-pointer bg-transparent text-[13px] text-[#222222] focus:outline-none"
                >
                  <option value="any">Add dates</option>
                  <option value="today">Today</option>
                  <option value="tomorrow">Tomorrow</option>
                </select>
              </label>

              <button
                type="button"
                aria-label="Search studios"
                onClick={() => {
                  const grid = document.getElementById('studio-grid');
                  grid?.scrollIntoView({behavior: 'smooth', block: 'start'});
                }}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#C81858] text-white transition-colors hover:bg-[#A30E46] cursor-pointer"
              >
                <Search className="h-4 w-4 stroke-[2.5]" />
              </button>
            </div>
          </div>

          {/* Mobile Experience Tabs */}
          <div className="mt-3 flex items-center justify-center gap-6 md:hidden">
            {(
              [
                {id: 'salon', label: 'Studios'},
                {id: 'home', label: 'At-home'},
                {id: 'team', label: 'Team visits'},
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setExperience(tab.id)}
                className={`border-b-2 pb-1 text-[13px] font-semibold transition-colors cursor-pointer ${
                  experience === tab.id
                    ? 'border-[#222222] text-[#222222]'
                    : 'border-transparent text-[#717171]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Classic Airbnb Icon-Over-Label Category Strip */}
      <div className="border-b border-[#EBEBEB] bg-white">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
          <div className="no-scrollbar flex items-center gap-8 overflow-x-auto py-3">
            {CATEGORY_TABS.map((cat) => {
              const Icon = cat.icon;
              const active = category === cat.id && !showSavedOnly;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategory(cat.id);
                    setShowSavedOnly(false);
                  }}
                  className={`group flex shrink-0 flex-col items-center gap-1.5 border-b-2 pb-2 pt-1 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#222222] text-[#222222]'
                      : 'border-transparent text-[#717171] hover:border-[#DDDDDD] hover:text-[#222222]'
                  }`}
                >
                  <Icon className={`h-8 w-8 transition-transform duration-200 group-hover:scale-105 ${active ? 'opacity-100' : 'opacity-85 group-hover:opacity-100'}`} />
                  <span className="text-[12px] font-semibold whitespace-nowrap">{cat.label}</span>
                </button>
              );
            })}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="hidden shrink-0 items-center gap-1.5 rounded-full border border-[#DDDDDD] px-4 py-2 text-[12px] font-semibold text-[#222222] hover:border-[#222222] sm:inline-flex cursor-pointer whitespace-nowrap"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content Canvas */}
      <main id="studio-grid" className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
        {/* Quiet Section Heading */}
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="font-display text-[22px] font-bold tracking-[-0.025em] text-[#222222] sm:text-[26px]">
            {showSavedOnly
              ? 'Your saved studios'
              : experience === 'home'
                ? 'At-home beauty specialists'
                : experience === 'team'
                  ? 'Multi-expert beauty teams'
                  : 'Explore beauty studios worldwide'}
          </h1>
          <p className="text-[13px] text-[#717171] tabular-nums">
            {studios.length} {studios.length === 1 ? 'studio' : 'studios'} available
          </p>
        </div>

        {/* World-Class Airbnb / Booking.com Trips & Reservations Section */}
        {showMyBookings && (
          <section className="animate-fade-soft mb-12 rounded-[28px] border border-[#EAE4E8] bg-gradient-to-br from-[#FCFAFB] via-white to-[#FFF7FA] p-5 shadow-[0_14px_40px_-24px_rgba(33,6,20,0.16)] sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EFE6EC] pb-4">
              <div className="flex items-center gap-3">
                <BookingPassIcon className="h-9 w-9 shrink-0" />
                <div>
                  <h2 className="font-display text-xl font-extrabold tracking-[-0.025em] text-[#222222]">
                    Your bookings ({allUserBookings.length})
                  </h2>
                  <p className="text-xs text-[#6A6A6A]">
                    Click any reservation to view your QR check-in pass, specialist team, receipt &amp; reschedule options.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMyBookings(false)}
                aria-label="Close bookings"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5DBE0] bg-white text-[#6A6A6A] hover:border-[#222222] hover:text-[#222222] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Filter Chips */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {(
                [
                  {id: 'all', label: `All (${allUserBookings.length})`},
                  {id: 'upcoming', label: 'Upcoming'},
                  {id: 'confirmed', label: 'Confirmed'},
                  {id: 'home', label: 'At-home'},
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setBookingFilter(chip.id)}
                  className={`min-h-[34px] rounded-full px-4 text-xs font-semibold transition-colors cursor-pointer ${
                    bookingFilter === chip.id
                      ? 'bg-[#210614] text-white'
                      : 'border border-[#E5DBE0] bg-white text-[#5E3A50] hover:border-[#210614]'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {userBookings.length === 0 ? (
              <p className="mt-6 text-sm text-[#717171]">
                No bookings match this filter. Pick any studio below to reserve your slot.
              </p>
            ) : (
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {userBookings.map((b) => {
                  const statusTone =
                    b.status === 'confirmed'
                      ? 'bg-[#F0FDF4] text-[#15803D]'
                      : b.status === 'checked_in'
                        ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                        : b.status === 'awaiting_advance'
                          ? 'bg-[#FFFBEB] text-[#B45309]'
                          : b.status === 'cancelled'
                            ? 'bg-[#FFF1F2] text-[#BE123C]'
                            : 'bg-[#F4F4F5] text-[#52525B]';
                  const statusText =
                    b.status === 'awaiting_advance'
                      ? 'Deposit due'
                      : b.status === 'checked_in'
                        ? 'Checked in'
                        : b.status.charAt(0).toUpperCase() + b.status.slice(1);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBookingId(b.id)}
                      className="group flex flex-col overflow-hidden rounded-2xl border border-[#EAE0E5] bg-white text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#C81858]/40 hover:shadow-[0_14px_30px_-18px_rgba(33,6,20,0.28)] cursor-pointer"
                    >
                      <div className="relative h-32 w-full overflow-hidden bg-[#F5F1F3]">
                        <img
                          src={getBookingCover(b)}
                          alt={b.serviceName}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                        <span className={`absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[11px] font-bold shadow-xs ${statusTone}`}>
                          {statusText}
                        </span>
                        <span className="absolute bottom-2.5 left-3 font-mono text-[11px] font-semibold text-white/95">
                          {b.referenceCode}
                        </span>
                        <span className="absolute bottom-2.5 right-3 text-[11px] font-medium text-white/90">
                          {b.serviceMode === 'home' ? 'At-home' : 'In-salon'}
                        </span>
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          <p className="line-clamp-1 font-display text-sm font-bold text-[#222222] group-hover:text-[#C81858] transition-colors">
                            {b.serviceName}
                          </p>
                          <p className="mt-1 text-xs text-[#6A6A6A] tabular-nums">
                            {b.dateISO} · {b.timeSlot}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#7A5C6E]">
                            {b.assignedExperts && b.assignedExperts.length > 1
                              ? `${b.assignedExperts.length} specialists assigned`
                              : b.assignedStaffName}
                          </p>
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-[#F3ECEF] pt-3">
                          <span className="font-mono text-xs font-extrabold text-[#210614] tabular-nums">
                            {formatNpr(b.totalNpr)}
                          </span>
                          <span className="text-[11px] font-bold text-[#C81858] group-hover:underline">
                            View details →
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Open-Canvas Borderless Airbnb Listing Grid */}
        {studios.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Search className="h-8 w-8 text-[#B0B0B0]" />
            <h2 className="mt-4 font-display text-lg font-bold text-[#222222]">
              No matching studios
            </h2>
            <p className="mt-1 max-w-sm text-sm text-[#717171]">
              Try clearing your filters or searching another city such as London, New York, Singapore, Dubai, or Tokyo.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-5 min-h-[42px] rounded-full bg-[#222222] px-6 text-[13px] font-semibold text-white hover:bg-[#C81858] cursor-pointer"
            >
              Show all studios
            </button>
          </div>
        ) : (
          <section className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {studios.map((studio) => {
              const saved = savedIds.includes(studio.id);
              return (
                <article
                  key={studio.id}
                  onClick={() => openBookModal(studio)}
                  className="group cursor-pointer"
                >
                  {/* Clean edge-to-edge photo */}
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[16px] bg-gradient-to-br from-[#F7F1F4] to-[#EDE5EA]">
                    <img
                      src={studio.image}
                      alt={`${studio.name} in ${studio.city}`}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                    />

                    {studio.guestFavorite && (
                      <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-[12px] font-semibold text-[#222222] shadow-[0_2px_6px_rgba(0,0,0,0.12)]">
                        Guest favorite
                      </span>
                    )}

                    <button
                      type="button"
                      aria-label={saved ? `Remove ${studio.name} from saved` : `Save ${studio.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSave(studio.id, studio.name);
                      }}
                      className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full transition-transform hover:scale-110 cursor-pointer"
                    >
                      <Heart
                        className={`h-[22px] w-[22px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.35)] transition-colors ${
                          saved
                            ? 'fill-[#C81858] stroke-white stroke-[1.75]'
                            : 'fill-black/35 stroke-white stroke-[2]'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Pure Open Typography Below Photo */}
                  <div className="mt-3 space-y-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="truncate text-[15px] font-semibold leading-snug text-[#222222]">
                        {studio.name}
                      </h2>
                      <span className="inline-flex shrink-0 items-center gap-1 text-[14px] text-[#222222] tabular-nums">
                        <Star className="h-3.5 w-3.5 fill-[#222222] text-[#222222]" />
                        {studio.rating.toFixed(2)}
                      </span>
                    </div>

                    <p className="truncate text-[14px] text-[#6A6A6A]">
                      {studio.city} · {studio.neighborhood}
                    </p>

                    <p className="truncate text-[13.5px] text-[#6A6A6A]">
                      {studio.multiExpert
                        ? `${studio.expertsCount} experts available · ${studio.nextSlot}`
                        : studio.nextSlot}
                    </p>

                    <p className="pt-1 text-[14px] text-[#222222] tabular-nums">
                      <span className="font-semibold">
                        {formatPrice(studio.startingUsd, currency)}
                      </span>{' '}
                      <span className="text-[#6A6A6A]">per session</span>
                      {studio.offersHome && (
                        <span className="text-[#6A6A6A]"> · At-home available</span>
                      )}
                    </p>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* Real Customer Logos — Slow Horizontal Social Proof Marquee */}
        <div className="mt-16 overflow-hidden rounded-[24px] border border-[#EFE6EC]">
          <TrustedStudiosMarquee label="Trusted by leading beauty studios" className="border-y-0" />
        </div>

        {/* Single Restrained Host Invitation Band */}
        <section className="mt-12 grid grid-cols-1 items-center gap-8 overflow-hidden rounded-[24px] bg-[#F7F5F6] lg:grid-cols-12">
          <div className="px-7 py-10 sm:px-12 lg:col-span-6 lg:py-14">
            <h2 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-[#222222] text-balance sm:text-[2.35rem]">
              Become a Poli host.
            </h2>
            <p className="mt-3 max-w-md text-[15px] leading-relaxed text-[#5A5A5A]">
              Run your salon, nail bar, or mobile beauty team with bookings, deposit holds, 2–4 expert revenue splits, and 1,000 free WhatsApp messages every month.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onSwitchToHost}
                className="inline-flex min-h-[46px] items-center rounded-full bg-[#C81858] px-7 text-[14px] font-semibold text-white transition-colors hover:bg-[#A30E46] cursor-pointer"
              >
                Become a host
              </button>
              <button
                type="button"
                onClick={onSwitchToHost}
                className="inline-flex min-h-[46px] items-center rounded-full px-4 text-[14px] font-semibold text-[#222222] underline underline-offset-4 hover:text-[#C81858] cursor-pointer"
              >
                Learn how it works
              </button>
            </div>
          </div>

          <div className="h-[260px] w-full sm:h-[320px] lg:col-span-6 lg:h-full lg:min-h-[340px]">
            <img
              src="/src/assets/images/poli_beauty_tech_studio_1798121220504.jpg"
              alt="Modern beauty studio counter running Poli"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </section>
      </main>

      {/* Clean Airbnb-Style Global Footer */}
      <footer className="mt-16 border-t border-[#EBEBEB] bg-[#F7F7F7]">
        <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 gap-8 border-b border-[#DDDDDD] pb-10 sm:grid-cols-3">
            <div>
              <h3 className="text-[13px] font-bold text-[#222222]">Explore</h3>
              <ul className="mt-3 space-y-2.5 text-[13px] text-[#555555]">
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setExperience('salon');
                      setCategory('all');
                      window.scrollTo({top: 0, behavior: 'smooth'});
                    }}
                    className="hover:underline cursor-pointer"
                  >
                    In-salon studios
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setExperience('home');
                      setCategory('at_home');
                      window.scrollTo({top: 0, behavior: 'smooth'});
                    }}
                    className="hover:underline cursor-pointer"
                  >
                    At-home specialists
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setExperience('team');
                      setCategory('multi_expert');
                      window.scrollTo({top: 0, behavior: 'smooth'});
                    }}
                    className="hover:underline cursor-pointer"
                  >
                    Multi-expert team visits
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-[13px] font-bold text-[#222222]">Hosting</h3>
              <ul className="mt-3 space-y-2.5 text-[13px] text-[#555555]">
                <li>
                  <button
                    type="button"
                    onClick={onSwitchToHost}
                    className="hover:underline cursor-pointer"
                  >
                    List your studio
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onSwitchToHost}
                    className="hover:underline cursor-pointer"
                  >
                    Multi-expert revenue splits
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onSwitchToHost}
                    className="hover:underline cursor-pointer"
                  >
                    WhatsApp Cloud API reminders
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-[13px] font-bold text-[#222222]">Poli</h3>
              <ul className="mt-3 space-y-2.5 text-[13px] text-[#555555]">
                <li>
                  <button
                    type="button"
                    onClick={() => setShowMyBookings(true)}
                    className="hover:underline cursor-pointer"
                  >
                    Manage bookings
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setShowSavedOnly(true)}
                    className="hover:underline cursor-pointer"
                  >
                    Saved favorites
                  </button>
                </li>
                <li>
                  <span className="text-[#717171]">London · New York · Singapore · Dubai · Tokyo · Kathmandu</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex flex-col items-start justify-between gap-4 pt-6 text-[13px] text-[#555555] sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-3">
              <span>© {new Date().getFullYear()} Poli · Global</span>
              <span aria-hidden="true">·</span>
              <span>Privacy</span>
              <span aria-hidden="true">·</span>
              <span>Terms</span>
            </div>

            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#222222]">
                <Globe className="h-4 w-4" />
                <span>English (Global)</span>
              </span>
              <label className="inline-flex items-center gap-1 font-semibold text-[#222222]">
                <span className="sr-only">Currency</span>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="cursor-pointer rounded-lg border border-transparent bg-transparent py-1 pr-1 text-[13px] font-semibold text-[#222222] hover:underline focus:outline-none"
                >
                  {(Object.keys(CURRENCIES) as CurrencyCode[]).map((code) => (
                    <option key={code} value={code}>
                      {CURRENCIES[code].label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        </div>
      </footer>

      {/* Airbnb-Style Booking Modal */}
      {selectedStudio && selectedService && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setSelectedStudio(null)}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmBooking}
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[24px] bg-white shadow-2xl sm:rounded-[24px]"
          >
            {/* Modal Header Photo */}
            <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#F5F2F4]">
              <img
                src={selectedStudio.image}
                alt={selectedStudio.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => setSelectedStudio(null)}
                aria-label="Close booking dialog"
                className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#222222] shadow-md hover:bg-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#222222]">
                    {selectedStudio.name}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-1 text-[13px] text-[#6A6A6A]">
                    <MapPin className="h-3.5 w-3.5 text-[#C81858]" />
                    <span>
                      {selectedStudio.neighborhood}, {selectedStudio.city} · {selectedStudio.specialty}
                    </span>
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-[#222222] tabular-nums">
                  <Star className="h-4 w-4 fill-[#222222] text-[#222222]" />
                  {selectedStudio.rating.toFixed(2)}
                </span>
              </div>

              {selectedStudio.multiExpert && (
                <p className="rounded-xl bg-[#F9F6F7] px-3.5 py-2.5 text-xs text-[#4A4A4A]">
                  Up to <strong>{selectedStudio.expertsCount} specialists</strong> can serve you simultaneously (e.g. hair wash, manicure &amp; pedicure together) with automatic split attribution.
                </p>
              )}

              {selectedStudio.offersHome && (
                <div className="grid grid-cols-2 rounded-full bg-[#F4F4F4] p-1">
                  <button
                    type="button"
                    onClick={() => setBookingMode('salon')}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      bookingMode === 'salon'
                        ? 'bg-white text-[#222222] shadow-xs'
                        : 'text-[#6A6A6A]'
                    }`}
                  >
                    <Store className="h-3.5 w-3.5" />
                    <span>At studio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingMode('home')}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      bookingMode === 'home'
                        ? 'bg-white text-[#222222] shadow-xs'
                        : 'text-[#6A6A6A]'
                    }`}
                  >
                    <Home className="h-3.5 w-3.5" />
                    <span>At-home (+{formatPrice(selectedStudio.homeTravelUsd, currency)})</span>
                  </button>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#222222]">
                  Service
                </label>
                <select
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#DDDDDD] bg-white px-3 text-sm text-[#222222] focus:border-[#222222] focus:outline-none"
                >
                  {services.map((srv) => (
                    <option key={srv.id} value={srv.id}>
                      {srv.name} ({srv.durationMin} min)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#222222]">
                    Date
                  </label>
                  <select
                    value={dateISO}
                    onChange={(e) => setDateISO(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#DDDDDD] bg-white px-3 text-xs font-medium text-[#222222]"
                  >
                    {upcomingDates.map((d) => (
                      <option key={d.iso} value={d.iso}>
                        {d.dayShort} · {d.dateNum}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#222222]">
                    Time
                  </label>
                  <select
                    value={timeSlot}
                    onChange={(e) => setTimeSlot(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#DDDDDD] bg-white px-3 text-xs font-medium text-[#222222]"
                  >
                    {TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {bookingMode === 'home' && (
                <input
                  type="text"
                  required
                  value={homeAddress}
                  onChange={(e) => setHomeAddress(e.target.value)}
                  placeholder="Street address, apartment & city"
                  className="min-h-[42px] w-full rounded-xl border border-[#DDDDDD] px-3 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                />
              )}

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Full name"
                  className="min-h-[42px] w-full rounded-xl border border-[#DDDDDD] px-3 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                />
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Phone (e.g. +1...)"
                  className="min-h-[42px] w-full rounded-xl border border-[#DDDDDD] px-3 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                />
              </div>

              {/* Corporate Benefit Redemption */}
              {onOpenCorporatePortal && (
                <div className="rounded-2xl border border-[#EFE2EA] bg-[#FCFAFB] p-3.5 text-xs">
                  {activeCorpMember && activeCorpCompany && corpSplit ? (
                    <div className="space-y-2">
                      <label className="flex cursor-pointer items-start justify-between gap-3">
                        <div className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={applyCorporate}
                            onChange={(e) => setApplyCorporate(e.target.checked)}
                            className="mt-0.5 h-4 w-4 accent-[#C81858]"
                          />
                          <div>
                            <p className="font-semibold text-[#222222]">
                              Redeem {activeCorpCompany.companyName} benefit
                            </p>
                            <p className="text-[11px] text-[#6A6A6A] tabular-nums">
                              {corpSplit.employerSharePct}% policy · {formatPrice(corpSplit.remainingAllowanceUsd, currency)} allowance left
                            </p>
                          </div>
                        </div>
                        <span className="font-mono font-bold text-[#15803D] tabular-nums">
                          −{formatPrice(corpSplit.companyPoolPaidUsd, currency)}
                        </span>
                      </label>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[#5E3A50]">
                        Have a corporate membership? Save 50% or 100%.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStudio(null);
                          onOpenCorporatePortal('employee');
                        }}
                        className="font-semibold text-[#C81858] hover:underline cursor-pointer"
                      >
                        Sign in to redeem
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5 border-t border-[#EBEBEB] pt-4 text-sm">
                <div className="flex items-center justify-between text-xs text-[#6A6A6A] tabular-nums">
                  <span>Service total</span>
                  <span>{formatPrice(estimatedUsd, currency)}</span>
                </div>
                {corpSplit && corpSplit.companyPoolPaidUsd > 0 && (
                  <div className="flex items-center justify-between text-xs font-semibold text-[#15803D] tabular-nums">
                    <span>Paid by corporate pool ({corpSplit.employerSharePct}%)</span>
                    <span>− {formatPrice(corpSplit.companyPoolPaidUsd, currency)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-1">
                  <span className="font-semibold text-[#222222]">You pay</span>
                  <span className="font-display text-lg font-bold text-[#222222] tabular-nums">
                    {formatPrice(dueAfterCorpUsd, currency)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#C81858] text-sm font-semibold text-white transition-colors hover:bg-[#A30E46] cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {corpSplit && dueAfterCorpUsd === 0
                    ? 'Reserve · Covered 100% by company'
                    : `Reserve · ${formatPrice(dueAfterCorpUsd, currency)}`}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* World-Class Booking Details Modal */}
      <BookingDetailsModal
        booking={selectedBooking}
        studioName={studioName}
        studioCity="London · Global Partner Network"
        studioAddress="Marylebone High St · Verified Partner"
        studioPhone="+44 20 7946 0821"
        coverImage={selectedBooking ? getBookingCover(selectedBooking) : ''}
        onClose={() => setSelectedBookingId(null)}
        onReschedule={onRescheduleBooking}
        onCancel={onCancelBooking}
        onBookAgain={() => {
          setShowMyBookings(false);
          const grid = document.getElementById('studio-grid');
          grid?.scrollIntoView({behavior: 'smooth', block: 'start'});
        }}
        onNotify={onNotify}
      />
    </div>
  );
};
