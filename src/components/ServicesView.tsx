import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileText,
  GripVertical,
  Image as ImageIcon,
  MoreVertical,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  api,
  type SalonOutlet,
  type ServiceCategoryRecord,
  type ServiceOffering,
} from '../lib/api';
import { formatCurrency } from '../lib/i18n';

interface ServicesViewProps {
  salon: SalonOutlet;
  searchQuery: string;
  refreshTick: number;
  onNotify: (message: string, kind?: 'info' | 'error') => void;
}

type ImportStage = 'idle' | 'processing' | 'done' | 'error';

const SAMPLE_MENU_CSV = `Category,Service Name,Price,Duration (min),Description
Bridal & Events,Bridal Trial Glam,6500,120,Full bridal makeup consultation with lash application and skin prep.
Bridal & Events,Party Soft Glam,3200,75,Luminous evening glam finished for photography.
Hair & Styling,Hair Gloss & Blowout,2200,60,Mirror shine glaze treatment with signature bouncy blowout.
Facials & Skin,Glass Skin Hydra Facial,3500,75,Deep pore cleansing hydration infusion and calming LED mask.
Lashes,Classic Lash Extensions,3000,90,Natural one-to-one silk lash extensions tailored to eye shape.`;

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function ImageThumb({ src, alt, className = '' }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[#F9F2F7] text-[#C02D73] ${className}`}
        aria-label={alt}
      >
        <ImageIcon className="h-5 w-5" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}

export function ServicesView({ salon, searchQuery, refreshTick, onNotify }: ServicesViewProps) {
  const [categories, setCategories] = useState<ServiceCategoryRecord[]>([]);
  const [services, setServices] = useState<ServiceOffering[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | 'all'>('all');

  // Add dropdown
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const addMenuRef = useRef<HTMLDivElement | null>(null);

  // Category / Service overflow menus
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);

  // Modals & Drawers
  const [previewOpen, setPreviewOpen] = useState(false);
  const [addServiceOpen, setAddServiceOpen] = useState(false);
  const [addCategoryOpen, setAddCategoryOpen] = useState(false);
  const [importDrawerOpen, setImportDrawerOpen] = useState(false);

  // Add Service form
  const [svcName, setSvcName] = useState('');
  const [svcCategoryId, setSvcCategoryId] = useState<string>('');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcPrice, setSvcPrice] = useState('2200');
  const [svcDuration, setSvcDuration] = useState('60');
  const [savingForm, setSavingForm] = useState(false);

  // Add Category form
  const [catName, setCatName] = useState('');

  // AI Import drawer state
  const [importStage, setImportStage] = useState<ImportStage>('idle');
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<{
    addedCategories: ServiceCategoryRecord[];
    addedServices: ServiceOffering[];
    skippedDuplicates: number;
  } | null>(null);
  const [importProgress, setImportProgress] = useState(14);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .getServiceCatalog(salon.id)
      .then((res) => {
        setCategories(res.categories);
        setServices(res.services);
        setSelectedCategoryId('all');
        if (res.categories.length > 0) {
          setSvcCategoryId(String(res.categories[0].id));
        }
      })
      .catch((err) => onNotify(err instanceof Error ? err.message : 'Failed to load services.', 'error'))
      .finally(() => setLoading(false));
  }, [salon.id, refreshTick]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
      setOpenMenuId(null);
    }
    window.addEventListener('click', handleOutside);
    return () => window.removeEventListener('click', handleOutside);
  }, []);

  useEffect(() => {
    if (importStage !== 'processing') return;
    setImportProgress(18);
    const timer = window.setInterval(() => {
      setImportProgress((p) => (p >= 88 ? 88 : p + Math.floor(Math.random() * 11 + 5)));
    }, 650);
    return () => window.clearInterval(timer);
  }, [importStage]);

  const q = searchQuery.trim().toLowerCase();
  const filteredCategories = categories.filter((c) => {
    if (!q) return true;
    const catMatches = c.name.toLowerCase().includes(q);
    const hasMatchingSvc = services.some(
      (s) => s.category_id === c.id && s.name.toLowerCase().includes(q),
    );
    return catMatches || hasMatchingSvc;
  });

  const visibleServices = services.filter((s) => {
    const matchesCat = selectedCategoryId === 'all' || s.category_id === selectedCategoryId;
    const matchesSearch =
      !q || s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  async function runMenuImport(files: Array<{ name: string; mimeType: string; base64Data: string }>) {
    setImportError(null);
    setImportResult(null);
    setImportStage('processing');

    try {
      const res = await api.importMenuFiles({ salonId: salon.id, files });
      setCategories(res.categories);
      setServices(res.services);
      setImportProgress(100);
      setImportResult({
        addedCategories: res.addedCategories,
        addedServices: res.addedServices,
        skippedDuplicates: res.skippedDuplicates,
      });
      setImportStage('done');
      onNotify(
        `Added ${res.addedServices.length} service(s) across ${res.addedCategories.length} new categories.`,
      );
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'AI menu import failed.');
      setImportStage('error');
    }
  }

  async function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    try {
      const encoded = await Promise.all(
        Array.from(fileList)
          .slice(0, 6)
          .map(async (f) => ({
            name: f.name,
            mimeType: f.type || (f.name.endsWith('.csv') ? 'text/csv' : 'application/octet-stream'),
            base64Data: await fileToBase64(f),
          })),
      );
      await runMenuImport(encoded);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to read uploaded file.');
      setImportStage('error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleSampleImport() {
    const base64Data = btoa(unescape(encodeURIComponent(SAMPLE_MENU_CSV)));
    await runMenuImport([
      { name: 'sample-studio-menu.csv', mimeType: 'text/csv', base64Data },
    ]);
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catName.trim()) return;
    setSavingForm(true);
    try {
      const res = await api.createServiceCategory({ salonId: salon.id, name: catName.trim() });
      setCategories((prev) => [...prev, res.category]);
      setSvcCategoryId(String(res.category.id));
      setCatName('');
      setAddCategoryOpen(false);
      onNotify(`Created category "${res.category.name}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create category.', 'error');
    } finally {
      setSavingForm(false);
    }
  }

  async function handleCreateService(e: React.FormEvent) {
    e.preventDefault();
    if (!svcName.trim() || !svcCategoryId) return;
    setSavingForm(true);
    try {
      const res = await api.createServiceItem({
        salonId: salon.id,
        categoryId: Number(svcCategoryId),
        name: svcName.trim(),
        description: svcDesc.trim(),
        priceAmount: Number(svcPrice) || 0,
        durationMin: Number(svcDuration) || 60,
      });
      setServices((prev) => [...prev, res.service]);
      setSvcName('');
      setSvcDesc('');
      setAddServiceOpen(false);
      onNotify(`Added service "${res.service.name}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create service.', 'error');
    } finally {
      setSavingForm(false);
    }
  }

  async function handleDeleteCategory(cat: ServiceCategoryRecord) {
    try {
      await api.deleteServiceCategory(cat.id);
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      setServices((prev) => prev.filter((s) => s.category_id !== cat.id));
      if (selectedCategoryId === cat.id) setSelectedCategoryId('all');
      onNotify(`Deleted category "${cat.name}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete category.', 'error');
    }
  }

  async function handleDeleteService(svc: ServiceOffering) {
    try {
      await api.deleteServiceItem(svc.id);
      setServices((prev) => prev.filter((s) => s.id !== svc.id));
      onNotify(`Removed service "${svc.name}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to remove service.', 'error');
    }
  }

  function openImportDrawer() {
    setImportStage('idle');
    setImportError(null);
    setImportResult(null);
    setAddMenuOpen(false);
    setImportDrawerOpen(true);
  }

  return (
    <div className="relative h-full overflow-y-auto bg-white">
      <div className="mx-auto max-w-[1040px] px-6 py-8 lg:px-10">
        {/* Header row matching Poli Services screenshot */}
        <div className="mb-6 flex items-center justify-between gap-4">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1F1B20]">
            Services
          </h1>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="whitespace-nowrap rounded-lg border border-[#D46298] bg-white px-5 py-2 text-sm font-medium text-[#C02D73] transition-colors hover:bg-[#F9F2F7]"
            >
              Preview
            </button>

            <div className="relative" ref={addMenuRef}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setAddMenuOpen((o) => !o);
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#C02D73] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#A52261]"
              >
                Add
                <ChevronDown className="h-4 w-4" />
              </button>

              {addMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-30 mt-2 w-44 overflow-hidden rounded-xl border border-[#ECE7EC] bg-white py-1.5 shadow-[0_12px_32px_-8px_rgba(31,27,32,0.14)]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAddMenuOpen(false);
                      if (selectedCategoryId !== 'all') {
                        setSvcCategoryId(String(selectedCategoryId));
                      } else if (categories[0]) {
                        setSvcCategoryId(String(categories[0].id));
                      }
                      setAddServiceOpen(true);
                    }}
                    className="flex w-full items-center px-4 py-2.5 text-left text-sm font-medium text-[#1F1B20] transition-colors hover:bg-[#F9F2F7] hover:text-[#C02D73]"
                  >
                    Service
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAddMenuOpen(false);
                      setAddCategoryOpen(true);
                    }}
                    className="flex w-full items-center px-4 py-2.5 text-left text-sm font-medium text-[#1F1B20] transition-colors hover:bg-[#F9F2F7] hover:text-[#C02D73]"
                  >
                    Category
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={openImportDrawer}
                    className="flex w-full items-center px-4 py-2.5 text-left text-sm font-medium text-[#1F1B20] transition-colors hover:bg-[#F9F2F7] hover:text-[#C02D73]"
                  >
                    Import
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Main 2-column Services Panel matching screenshot */}
        <div className="grid min-h-[540px] grid-cols-1 rounded-2xl border border-[#ECE7EC] bg-white md:grid-cols-[230px_minmax(0,1fr)]">
          {/* Left Category Rail */}
          <aside className="border-b border-[#ECE7EC] py-5 md:border-b-0 md:border-r">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={`relative flex w-full items-center justify-between px-6 py-2.5 text-left text-sm transition-colors ${
                selectedCategoryId === 'all'
                  ? 'font-medium text-[#C02D73]'
                  : 'text-[#1F1B20] hover:bg-[#FAF8FA]'
              }`}
            >
              <span>All categories</span>
              {selectedCategoryId === 'all' && (
                <span
                  aria-hidden="true"
                  className="absolute right-0 top-1 bottom-1 w-[2px] rounded-full bg-[#C02D73]"
                />
              )}
            </button>

            <div className="mt-1 space-y-0.5">
              {categories.map((cat) => {
                const active = selectedCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`relative flex w-full items-center justify-between px-6 py-2.5 text-left text-sm transition-colors ${
                      active
                        ? 'font-medium text-[#C02D73]'
                        : 'text-[#1F1B20] hover:bg-[#FAF8FA]'
                    }`}
                  >
                    <span className="truncate">{cat.name}</span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute right-0 top-1 bottom-1 w-[2px] rounded-full bg-[#C02D73]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Category / Service Cards */}
          <div className="p-5 md:p-6">
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="flex h-[82px] items-center gap-4 rounded-xl border border-[#ECE7EC] px-4"
                  >
                    <div className="h-[58px] w-[90px] animate-pulse rounded-lg bg-[#F3EFF3]" />
                    <div className="h-4 w-44 animate-pulse rounded bg-[#F3EFF3]" />
                  </div>
                ))}
              </div>
            ) : selectedCategoryId === 'all' ? (
              filteredCategories.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <p className="text-sm font-medium text-[#1F1B20]">No categories yet</p>
                  <p className="mt-1 text-xs text-[#6E6570]">
                    Add a category manually or upload a PDF/image menu with AI import.
                  </p>
                  <button
                    type="button"
                    onClick={openImportDrawer}
                    className="mt-4 rounded-lg bg-[#C02D73] px-4 py-2 text-xs font-medium text-white hover:bg-[#A52261]"
                  >
                    Import menu with AI
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredCategories.map((cat) => {
                    const count = services.filter((s) => s.category_id === cat.id).length;
                    return (
                      <div
                        key={cat.id}
                        className="group relative flex items-center gap-3 rounded-xl border border-[#ECE7EC] bg-white px-3 py-2.5 transition-colors hover:border-[#D9CED9]"
                      >
                        <GripVertical className="h-4 w-4 shrink-0 text-[#C5BCC6]" />

                        <button
                          type="button"
                          onClick={() => setSelectedCategoryId(cat.id)}
                          className="flex min-w-0 flex-1 items-center gap-4 text-left"
                        >
                          <ImageThumb
                            src={cat.image_url}
                            alt={cat.name}
                            className="h-[58px] w-[88px] shrink-0 rounded-lg"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[15px] font-medium text-[#1F1B20]">
                              {cat.name}
                            </p>
                            <p className="mt-0.5 text-xs tabular-nums text-[#6E6570]">
                              {count} {count === 1 ? 'service' : 'services'}
                            </p>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-[#8F8691] transition-transform group-hover:translate-x-0.5" />
                        </button>

                        <div className="relative">
                          <button
                            type="button"
                            aria-label={`Options for ${cat.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuId((id) => (id === cat.id ? null : cat.id));
                            }}
                            className="rounded-lg p-1.5 text-[#8F8691] hover:bg-[#F7F5F8] hover:text-[#1F1B20]"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>
                          {openMenuId === cat.id && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-0 z-20 mt-1 w-40 rounded-xl border border-[#ECE7EC] bg-white py-1 shadow-lg"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setSvcCategoryId(String(cat.id));
                                  setAddServiceOpen(true);
                                }}
                                className="flex w-full px-3.5 py-2 text-left text-xs font-medium text-[#1F1B20] hover:bg-[#F9F2F7]"
                              >
                                Add service
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  void handleDeleteCategory(cat);
                                }}
                                className="flex w-full px-3.5 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50"
                              >
                                Delete category
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              <div>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#1F1B20]">
                      {categories.find((c) => c.id === selectedCategoryId)?.name}
                    </h2>
                    <p className="mt-0.5 text-xs tabular-nums text-[#6E6570]">
                      {visibleServices.length} {visibleServices.length === 1 ? 'service' : 'services'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSvcCategoryId(String(selectedCategoryId));
                      setAddServiceOpen(true);
                    }}
                    className="whitespace-nowrap rounded-lg border border-[#ECE7EC] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1F1B20] hover:border-[#C02D73] hover:text-[#C02D73]"
                  >
                    + Add service
                  </button>
                </div>

                {visibleServices.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#DFD8E0] py-14 text-center text-xs text-[#6E6570]">
                    No services in this category yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visibleServices.map((svc) => (
                      <div
                        key={svc.id}
                        className="flex items-center gap-4 rounded-xl border border-[#ECE7EC] bg-white px-3.5 py-3 transition-colors hover:border-[#D9CED9]"
                      >
                        <ImageThumb
                          src={svc.image_url}
                          alt={svc.name}
                          className="h-[60px] w-[90px] shrink-0 rounded-lg"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-[#1F1B20]">{svc.name}</p>
                          {svc.description && (
                            <p className="mt-0.5 line-clamp-1 text-xs text-[#6E6570]">
                              {svc.description}
                            </p>
                          )}
                          <p className="mt-1 font-mono text-xs tabular-nums text-[#6E6570]">
                            {svc.duration_min} min
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-mono text-sm font-semibold tabular-nums text-[#1F1B20]">
                            {formatCurrency(svc.price_amount, salon.currency_code)}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${svc.name}`}
                          onClick={() => void handleDeleteService(svc)}
                          className="rounded-lg p-1.5 text-[#8F8691] transition-colors hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right-Side Automatic Menu Import Drawer (matching screenshots 3 & 4) */}
      {importDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#1F1B20]/30">
          <div
            className="flex h-full w-full max-w-[440px] flex-col bg-white shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label="Automatic menu import"
          >
            {importStage === 'processing' ? (
              <>
                <div className="flex h-14 items-center justify-between border-b border-[#ECE7EC] px-5">
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={() => setImportDrawerOpen(false)}
                    className="rounded-lg p-1.5 text-[#6E6570] hover:bg-[#F7F5F8] hover:text-[#1F1B20]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <span className="text-sm font-semibold text-[#1F1B20]">Services</span>
                  <span className="w-7" />
                </div>

                {/* Thin green progress bar matching screenshot 4 */}
                <div className="h-[3px] w-full bg-[#ECE7EC]">
                  <div
                    className="h-full bg-[#2E9B47] transition-all duration-500 ease-out"
                    style={{ width: `${importProgress}%` }}
                  />
                </div>

                <div className="flex flex-1 flex-col items-center px-8 pt-12 text-center">
                  <h2 className="font-display text-lg font-semibold text-[#1F1B20]">
                    AI is preparing your service menu...
                  </h2>
                  <p className="mt-2 max-w-[290px] text-sm leading-relaxed text-[#6E6570]">
                    When it&apos;s ready, you can fine-tune it manually in Services.
                  </p>

                  {/* Crisp wireframe skeleton matching screenshot 4 */}
                  <div className="mt-10 w-full max-w-[340px] overflow-hidden rounded-2xl border border-[#ECE7EC] bg-white shadow-sm">
                    <div className="grid grid-cols-[110px_minmax(0,1fr)]">
                      <div className="space-y-3 border-r border-[#F2EDF2] px-3 py-4">
                        {[1, 2, 3, 4, 5].map((i) => (
                          <div key={i} className="flex items-center gap-2">
                            <div className="h-2.5 w-2.5 rounded-sm bg-[#E6E0E7]" />
                            <div className="h-2 flex-1 rounded-full bg-[#EEEAEF]" />
                          </div>
                        ))}
                        <div className="flex items-center gap-2 rounded-lg bg-[#EEF4FF] px-2 py-1.5">
                          <div className="h-2.5 w-2.5 rounded-sm bg-[#3B82F6]" />
                          <span className="text-[10px] font-medium text-[#2563EB]">Services</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="h-2.5 w-2.5 rounded-sm bg-[#E6E0E7]" />
                          <div className="h-2 flex-1 rounded-full bg-[#EEEAEF]" />
                        </div>
                      </div>
                      <div className="space-y-3 p-3.5">
                        {[1, 2, 3].map((row) => (
                          <div
                            key={row}
                            className="flex items-center gap-2.5 rounded-xl border border-[#F0EBF0] p-2"
                          >
                            <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg bg-[#F4F2F5] text-[#C5BCC6]">
                              <ImageIcon className="h-4 w-4" />
                            </div>
                            <div className="flex-1 space-y-1.5">
                              <div className="h-2 w-20 rounded-full bg-[#ECE8ED]" />
                              <div className="h-2 w-28 rounded-full bg-[#F3EFF3]" />
                            </div>
                            <MoreVertical className="h-3.5 w-3.5 text-[#D2C9D3]" />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : importStage === 'done' && importResult ? (
              <>
                <div className="flex h-14 items-center justify-between border-b border-[#ECE7EC] px-5">
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={() => setImportDrawerOpen(false)}
                    className="rounded-lg p-1.5 text-[#6E6570] hover:bg-[#F7F5F8]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <span className="text-sm font-semibold text-[#1F1B20]">Import complete</span>
                  <span className="w-7" />
                </div>

                <div className="h-[3px] w-full bg-[#2E9B47]" />

                <div className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#1F1B20]">
                      Your menu is ready
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#6E6570]">
                      Added <strong className="text-[#1F1B20]">{importResult.addedServices.length}</strong> new service(s) across{' '}
                      <strong className="text-[#1F1B20]">{importResult.addedCategories.length}</strong> new categories with matched studio photography.
                      {importResult.skippedDuplicates > 0
                        ? ` Skipped ${importResult.skippedDuplicates} existing duplicate(s).`
                        : ' Existing services were left unchanged.'}
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {importResult.addedServices.map((svc) => (
                      <div
                        key={svc.id}
                        className="flex items-center gap-3 rounded-xl border border-[#ECE7EC] p-2.5"
                      >
                        <ImageThumb
                          src={svc.image_url}
                          alt={svc.name}
                          className="h-12 w-16 shrink-0 rounded-lg"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-[#1F1B20]">{svc.name}</p>
                          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#6E6570]">
                            {svc.duration_min} min · {formatCurrency(svc.price_amount, salon.currency_code)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border-t border-[#ECE7EC] px-6 py-4">
                  <button
                    type="button"
                    onClick={() => {
                      setImportDrawerOpen(false);
                      setSelectedCategoryId('all');
                    }}
                    className="w-full rounded-lg bg-[#C02D73] py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#A52261]"
                  >
                    View in Services
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex h-14 items-center justify-end px-4">
                  <button
                    type="button"
                    aria-label="Close drawer"
                    onClick={() => setImportDrawerOpen(false)}
                    className="rounded-lg p-1.5 text-[#6E6570] hover:bg-[#F7F5F8] hover:text-[#1F1B20]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    void handleFilesSelected(e.dataTransfer.files);
                  }}
                  className="mx-6 flex flex-col items-center rounded-2xl border border-[#ECE7EC] bg-white px-7 py-10 text-center"
                >
                  <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#ECE7EC] bg-[#FAF8FA] text-[#8F8691]">
                    <FileText className="h-6 w-6" />
                  </div>

                  <h2 className="mt-5 font-display text-base font-semibold text-[#1F1B20]">
                    Automatic menu import
                  </h2>
                  <p className="mt-2 max-w-[300px] text-sm leading-relaxed text-[#6E6570]">
                    Upload your menu (images, PDFs, CSVs, Excel). We&apos;ll add new services to your menu. Existing services won&apos;t be changed.
                  </p>

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="application/pdf,image/png,image/jpeg,image/webp,text/csv,.csv,.txt"
                    className="hidden"
                    onChange={(e) => void handleFilesSelected(e.target.files)}
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#C02D73] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#A52261]"
                  >
                    <Upload className="h-4 w-4" />
                    Upload files
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSampleImport()}
                    className="mt-4 text-xs font-medium text-[#C02D73] hover:underline"
                  >
                    Or try with a sample studio menu
                  </button>

                  {importStage === 'error' && importError && (
                    <div className="mt-5 w-full rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-left text-xs text-red-700">
                      {importError}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Add Service Modal */}
      {addServiceOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1B20]/35 p-4">
          <form
            onSubmit={handleCreateService}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#ECE7EC] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#1F1B20]">Add Service</h2>
              <button
                type="button"
                onClick={() => setAddServiceOpen(false)}
                className="rounded-lg p-1 text-[#6E6570] hover:bg-[#F7F5F8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="block text-xs font-medium text-[#1F1B20]">
              Category
              <select
                value={svcCategoryId}
                onChange={(e) => setSvcCategoryId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#ECE7EC] bg-white px-3 py-2 text-sm focus:border-[#C02D73] focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-[#1F1B20]">
              Service name
              <input
                type="text"
                required
                placeholder="e.g., Chrome French Almond Set"
                value={svcName}
                onChange={(e) => setSvcName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#ECE7EC] px-3 py-2 text-sm focus:border-[#C02D73] focus:outline-none"
              />
            </label>

            <label className="block text-xs font-medium text-[#1F1B20]">
              Description
              <textarea
                rows={2}
                value={svcDesc}
                onChange={(e) => setSvcDesc(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#ECE7EC] px-3 py-2 text-sm focus:border-[#C02D73] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-[#1F1B20]">
                Price ({salon.currency_code})
                <input
                  type="number"
                  min={0}
                  value={svcPrice}
                  onChange={(e) => setSvcPrice(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#ECE7EC] px-3 py-2 font-mono text-sm focus:border-[#C02D73] focus:outline-none"
                />
              </label>
              <label className="block text-xs font-medium text-[#1F1B20]">
                Duration (min)
                <input
                  type="number"
                  min={15}
                  step={15}
                  value={svcDuration}
                  onChange={(e) => setSvcDuration(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#ECE7EC] px-3 py-2 font-mono text-sm focus:border-[#C02D73] focus:outline-none"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddServiceOpen(false)}
                className="rounded-lg px-4 py-2 text-xs font-medium text-[#6E6570] hover:bg-[#F7F5F8]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingForm || !svcName.trim()}
                className="rounded-lg bg-[#C02D73] px-4 py-2 text-xs font-medium text-white hover:bg-[#A52261] disabled:opacity-50"
              >
                {savingForm ? 'Saving...' : 'Save service'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Category Modal */}
      {addCategoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1B20]/35 p-4">
          <form
            onSubmit={handleCreateCategory}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-[#ECE7EC] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#1F1B20]">Add Category</h2>
              <button
                type="button"
                onClick={() => setAddCategoryOpen(false)}
                className="rounded-lg p-1 text-[#6E6570] hover:bg-[#F7F5F8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="block text-xs font-medium text-[#1F1B20]">
              Category name
              <input
                type="text"
                required
                placeholder="e.g., Bridal & Events"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#ECE7EC] px-3 py-2 text-sm focus:border-[#C02D73] focus:outline-none"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddCategoryOpen(false)}
                className="rounded-lg px-4 py-2 text-xs font-medium text-[#6E6570] hover:bg-[#F7F5F8]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingForm || !catName.trim()}
                className="rounded-lg bg-[#C02D73] px-4 py-2 text-xs font-medium text-white hover:bg-[#A52261] disabled:opacity-50"
              >
                {savingForm ? 'Creating...' : 'Create category'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Client-Facing Online Booking Menu Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1B20]/35 p-4">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#ECE7EC] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#ECE7EC] px-6 py-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[#1F1B20]">
                  {salon.name} — Booking Menu Preview
                </h2>
                <p className="mt-0.5 text-xs text-[#6E6570]">
                  {salon.name.toLowerCase().replace(/[^a-z0-9]/g, '')}.book-me.link
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="rounded-lg p-1.5 text-[#6E6570] hover:bg-[#F7F5F8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {categories.map((cat) => {
                const items = services.filter((s) => s.category_id === cat.id);
                if (items.length === 0) return null;
                return (
                  <section key={cat.id}>
                    <h3 className="mb-3 font-display text-sm font-semibold text-[#1F1B20]">
                      {cat.name}
                    </h3>
                    <div className="space-y-2.5">
                      {items.map((svc) => (
                        <div
                          key={svc.id}
                          className="flex items-center gap-3.5 rounded-xl border border-[#ECE7EC] p-3"
                        >
                          <ImageThumb
                            src={svc.image_url}
                            alt={svc.name}
                            className="h-14 w-20 shrink-0 rounded-lg"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-[#1F1B20]">{svc.name}</p>
                            <p className="mt-0.5 text-xs text-[#6E6570]">{svc.duration_min} min</p>
                          </div>
                          <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-[#C02D73]">
                            {formatCurrency(svc.price_amount, salon.currency_code)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
