"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { useCategories } from "@/lib/categories";
import ProductCard from "@/components/ProductCard";
import { Empty, ProductCatalogSkeleton } from "@/components/ui";

import { SlidersHorizontal, RotateCcw, ArrowDown, ArrowUp, BadgePercent, Check, ChevronDown, ChevronLeft, ChevronRight, Flame, Search } from "lucide-react";

const PRODUCTS_PER_PAGE = 30;

const PRICE = [
  ["all", "Mọi mức giá"],
  ["0-5", "Dưới 5 triệu"],
  ["5-10", "5 – 10 triệu"],
  ["10-20", "10 – 20 triệu"],
  ["20-999", "Trên 20 triệu"],
];

const SORT_OPTIONS = [
  { value: "popular", label: "Bán chạy nhất", hint: "Sản phẩm được mua nhiều", Icon: Flame },
  { value: "sale", label: "Giảm giá nhiều nhất", hint: "Ưu đãi nổi bật trước", Icon: BadgePercent },
  { value: "asc", label: "Giá thấp đến cao", hint: "Từ mức giá dễ mua", Icon: ArrowUp },
  { value: "desc", label: "Giá cao đến thấp", hint: "Từ cao cấp đến phổ thông", Icon: ArrowDown },
];

function normalizeSearchText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .trim();
}

function CheckboxSelect({ label, placeholder, options, values, onChange, open, setOpen, pickerRef }) {
  const [search, setSearch] = useState("");
  const toggleValue = (value) => onChange(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  const normalizedSearch = search.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().trim();
  const visibleOptions = normalizedSearch
    ? options.filter((option) => option.label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().includes(normalizedSearch))
    : options;

  useEffect(() => {
    if (!open) setSearch("");
  }, [open]);

  return (
    <div className={`catalog-filter-select${open ? " is-open" : ""}`} ref={pickerRef}>
      <button
        type="button"
        className={`catalog-filter-select-trigger${open ? " is-open" : ""}`}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((value) => !value)}
      >
        <span>{values.length ? `${label} (${values.length})` : placeholder}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="catalog-filter-select-menu catalog-filter-checkbox-menu" aria-label={label}>
          <label className="catalog-filter-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={`Tìm ${label}…`}
              aria-label={`Tìm ${label}`}
            />
          </label>
          {visibleOptions.map((option) => (
            <label key={option.value} className="catalog-filter-option">
              <input
                type="checkbox"
                checked={values.includes(option.value)}
                onChange={() => toggleValue(option.value)}
              />
              <span>{option.label}</span>
              {Number.isFinite(option.count) && <small>{option.count}</small>}
            </label>
          ))}
          {!visibleOptions.length && <p className="catalog-filter-no-options">Không tìm thấy {label} phù hợp</p>}
        </div>
      )}
    </div>
  );
}

function FilterSelect({ label, value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const pickerRef = useRef(null);
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const selected = options[selectedIndex] || options[0];

  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = (event) => {
      if (!pickerRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    if (open) optionRefs.current[selectedIndex >= 0 ? selectedIndex : 0]?.focus();
  }, [open, selectedIndex]);

  const focusOption = (index) => {
    const nextIndex = Math.max(0, Math.min(options.length - 1, index));
    optionRefs.current[nextIndex]?.focus();
  };

  return (
    <div className={`catalog-filter-select${open ? " is-open" : ""}`} ref={pickerRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`catalog-filter-select-trigger${open ? " is-open" : ""}`}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            const nextIndex = selectedIndex < 0 ? 0 : (selectedIndex + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
            onChange(options[nextIndex]?.value);
          }
        }}
      >
        <span>{selected?.label || "Chọn"}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="catalog-filter-select-menu" role="listbox" aria-label={label}>
          {options.map((option, index) => (
            <button
              key={option.value}
              ref={(element) => { optionRefs.current[index] = element; }}
              type="button"
              role="option"
              aria-selected={option.value === value}
              className={`catalog-filter-single-option${option.value === value ? " selected" : ""}`}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
                triggerRef.current?.focus();
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
                  event.preventDefault();
                  if (event.key === "Home") focusOption(0);
                  else if (event.key === "End") focusOption(options.length - 1);
                  else focusOption(index + (event.key === "ArrowDown" ? 1 : -1));
                } else if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onChange(option.value);
                  setOpen(false);
                  triggerRef.current?.focus();
                }
              }}
            >
              <span>{option.label}</span>
              {option.value === value && <Check size={15} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Catalog() {
  const { categories } = useCategories();
  const { ready, catalogStatus, state } = useStore();
  const params = useSearchParams();
  const router = useRouter();
  const cat = params.get("cat") || "";
  const cats = params.get("cats") || "";
  const q = params.get("q") || "";
  const [brands, setBrands] = useState([]);
  const [categoryFilters, setCategoryFilters] = useState(cats ? cats.split(",").filter(Boolean) : cat ? [cat] : []);
  const [price, setPrice] = useState("all");
  const [minimumRating, setMinimumRating] = useState(0);
  const [onlyDiscounted, setOnlyDiscounted] = useState(false);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [installFilter, setInstallFilter] = useState("all");
  const [warrantyFilter, setWarrantyFilter] = useState("all");
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [brandOpen, setBrandOpen] = useState(false);
  const [sort, setSort] = useState(params.get("sort") || "popular");
  const [sortOpen, setSortOpen] = useState(false);
  const [page, setPage] = useState(1);
  const sortPickerRef = useRef(null);
  const sortTriggerRef = useRef(null);
  const sortOptionRefs = useRef([]);
  const categoryPickerRef = useRef(null);
  const brandPickerRef = useRef(null);

  useEffect(() => {
    setCategoryFilters(cats ? cats.split(",").filter(Boolean) : cat ? [cat] : []);
  }, [cat, cats]);

  useEffect(() => {
    if (!categoryOpen && !brandOpen) return undefined;
    const closeOutside = (event) => {
      if (!categoryPickerRef.current?.contains(event.target)) setCategoryOpen(false);
      if (!brandPickerRef.current?.contains(event.target)) setBrandOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setCategoryOpen(false);
        setBrandOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [categoryOpen, brandOpen]);

  useEffect(() => {
    if (!sortOpen) return undefined;
    const closeOutside = (event) => {
      if (!sortPickerRef.current?.contains(event.target)) setSortOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setSortOpen(false);
        sortTriggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [sortOpen]);

  const list = useMemo(() => {
    if (!ready) return [];
    let l = state.products.filter((p) => p.active);
    if (categoryFilters.length) l = l.filter((p) => categoryFilters.includes(p.category));
    if (q) {
      const normalizedQuery = normalizeSearchText(q);
      l = l.filter((p) => normalizeSearchText(p.name).includes(normalizedQuery));
    }
    if (brands.length) l = l.filter((p) => brands.includes(p.brand));
    if (price !== "all") {
      const [a, b] = price.split("-").map((x) => Number(x) * 1e6);
      l = l.filter((p) => p.price >= a && p.price < b);
    }
    if (minimumRating) l = l.filter((p) => Number(p.rating) >= minimumRating);
    if (onlyDiscounted) l = l.filter((p) => p.oldPrice && p.oldPrice > p.price);
    if (onlyInStock) l = l.filter((p) => Number(p.stock) > 0);
    if (installFilter === "install") l = l.filter((p) => Number(p.install) > 0);
    if (installFilter === "delivery") l = l.filter((p) => Number(p.install) <= 0);
    if (warrantyFilter !== "all") l = l.filter((p) => Number(p.warranty) >= Number(warrantyFilter));
    const sorters = {
      popular: (a, b) => b.sold - a.sold,
      asc: (a, b) => a.price - b.price,
      desc: (a, b) => b.price - a.price,
      sale: (a, b) => (b.oldPrice ? b.oldPrice - b.price : 0) - (a.oldPrice ? a.oldPrice - a.price : 0),
    };
    return [...l].sort(sorters[sort]);
  }, [ready, state, categoryFilters, q, brands, price, minimumRating, onlyDiscounted, onlyInStock, installFilter, warrantyFilter, sort]);

  useEffect(() => {
    setPage(1);
  }, [list]);

  const pageCount = Math.ceil(list.length / PRODUCTS_PER_PAGE);
  const visibleProducts = list.slice((page - 1) * PRODUCTS_PER_PAGE, page * PRODUCTS_PER_PAGE);

  const updateCategoryFilters = (nextCategories) => {
    setCategoryFilters(nextCategories);
    const nextParams = new URLSearchParams(params.toString());
    nextParams.delete("cat");
    nextParams.delete("cats");
    if (nextCategories.length === 1) nextParams.set("cat", nextCategories[0]);
    else if (nextCategories.length > 1) nextParams.set("cats", nextCategories.join(","));
    const queryString = nextParams.toString();
    router.push(`/products${queryString ? `?${queryString}` : ""}`);
  };

  if (!ready || catalogStatus === "loading") return <ProductCatalogSkeleton />;
  if (catalogStatus === "error")
    return (
      <div className="panel">
        <Empty title="Không tải được sản phẩm">Kiểm tra kết nối máy chủ và tải lại trang.</Empty>
      </div>
    );

  const activeProducts = state.products.filter((p) => p.active);
  const countsFor = (field) => activeProducts.reduce((counts, product) => {
    const value = product[field];
    counts[value] = (counts[value] || 0) + 1;
    return counts;
  }, {});
  const categoryCounts = countsFor("category");
  const brandCounts = countsFor("brand");
  const categoryOptions = categories.map((category) => ({ value: category.id, label: category.name, count: categoryCounts[category.id] || 0 }));
  const brandOptions = [...new Set(activeProducts.map((product) => product.brand).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "vi"))
    .map((brand) => ({ value: brand, label: brand, count: brandCounts[brand] || 0 }));
  const hasFilters = brands.length || categoryFilters.length !== (cat ? 1 : 0) || (cat && categoryFilters[0] !== cat) || price !== "all" || minimumRating || onlyDiscounted || onlyInStock || installFilter !== "all" || warrantyFilter !== "all" || q;
  const title = q
    ? `Kết quả cho “${q}”`
    : categoryFilters.length === 1
      ? categories.find((category) => category.id === categoryFilters[0])?.name || "Sản phẩm theo danh mục"
      : categoryFilters.length > 1
        ? "Sản phẩm theo danh mục"
        : "Tất cả sản phẩm";

  return (
    <div className="shop-layout">
      {/* Filter Sidebar */}
      <aside className="panel panel-pad filter-box stack" style={{ gap: 18 }}>
        <div className="row between" style={{ alignItems: "center" }}>
          <div className="row" style={{ gap: 8, alignItems: "center" }}>
            <SlidersHorizontal size={17} color="var(--road)" />
            <h3 style={{ fontSize: 16 }}>Bộ lọc</h3>
          </div>
          {hasFilters && (
            <button
              className="btn ghost sm row"
              style={{ gap: 4, padding: "4px 8px" }}
              onClick={() => {
                setBrands([]);
                setCategoryFilters([]);
                setPrice("all");
                setMinimumRating(0);
                setOnlyDiscounted(false);
                setOnlyInStock(false);
                setInstallFilter("all");
                setWarrantyFilter("all");
                setBrandOpen(false);
                setCategoryOpen(false);
                if (q || cats || cat) router.push("/products");
              }}
              title="Đặt lại bộ lọc"
            >
              <RotateCcw size={13} />
              <span className="small">Xoá lọc</span>
            </button>
          )}
        </div>

        <div className="stack-sm">
          <div className="small strong muted">Danh mục</div>
          <CheckboxSelect
            label="danh mục"
            placeholder="Tất cả danh mục"
            options={categoryOptions}
            values={categoryFilters}
            onChange={updateCategoryFilters}
            open={categoryOpen}
            setOpen={setCategoryOpen}
            pickerRef={categoryPickerRef}
          />
        </div>

        <div className="stack-sm">
          <div className="small strong muted">Thương hiệu</div>
          <CheckboxSelect
            label="thương hiệu"
            placeholder="Tất cả thương hiệu"
            options={brandOptions}
            values={brands}
            onChange={setBrands}
            open={brandOpen}
            setOpen={setBrandOpen}
            pickerRef={brandPickerRef}
          />
        </div>

        <div className="divider" />

        <div className="stack-sm">
          <div className="small strong muted">Mức giá</div>
          {PRICE.map(([v, l]) => (
            <label key={v} className="check">
              <input
                type="radio"
                name="price"
                checked={price === v}
                onChange={() => {

                  setPrice(v);
                }}
              />
              <span>{l}</span>
            </label>
          ))}
        </div>

        <div className="divider" />

        <div className="stack-sm">
          <div className="small strong muted">Đánh giá</div>
          <FilterSelect
            label="Lọc theo đánh giá"
            value={minimumRating}
            onChange={(value) => setMinimumRating(Number(value))}
            options={[
              { value: 0, label: "Tất cả đánh giá" },
              { value: 4, label: "Từ 4 sao" },
              { value: 3, label: "Từ 3 sao" },
              { value: 2, label: "Từ 2 sao" },
            ]}
          />
        </div>

        <div className="stack-sm">
          <div className="small strong muted">Ưu đãi & tình trạng</div>
          <label className="check"><input type="checkbox" checked={onlyDiscounted} onChange={(event) => setOnlyDiscounted(event.target.checked)} /><span>Đang giảm giá</span></label>
          <label className="check"><input type="checkbox" checked={onlyInStock} onChange={(event) => setOnlyInStock(event.target.checked)} /><span>Còn hàng</span></label>
        </div>

        <div className="stack-sm">
          <div className="small strong muted">Dịch vụ</div>
          <FilterSelect
            label="Lọc theo dịch vụ"
            value={installFilter}
            onChange={setInstallFilter}
            options={[
              { value: "all", label: "Tất cả dịch vụ" },
              { value: "install", label: "Có lắp đặt" },
              { value: "delivery", label: "Giao hàng tiêu chuẩn" },
            ]}
          />
        </div>

        <div className="stack-sm">
          <div className="small strong muted">Bảo hành</div>
          <FilterSelect
            label="Lọc theo thời hạn bảo hành"
            value={warrantyFilter}
            onChange={setWarrantyFilter}
            options={[
              { value: "all", label: "Mọi thời hạn" },
              { value: "12", label: "Từ 12 tháng" },
              { value: "24", label: "Từ 24 tháng" },
              { value: "36", label: "Từ 36 tháng" },
            ]}
          />
        </div>
      </aside>

      {/* Product List Section */}
      <section>
        <div className="row between" style={{ marginBottom: 16, alignItems: "baseline" }}>
          <div>
            <h1 style={{ fontSize: 26 }}>{title}</h1>
          </div>
          <div className="row" style={{ gap: 8, alignItems: "center" }}>
            <span className="small muted hide-sm">Sắp xếp:</span>
            <div className={`catalog-sort-picker${sortOpen ? " is-open" : ""}`} ref={sortPickerRef}>
              <button
                ref={sortTriggerRef}
                type="button"
                className="catalog-sort-trigger"
                aria-label="Sắp xếp sản phẩm"
                aria-haspopup="listbox"
                aria-expanded={sortOpen}
                onClick={() => setSortOpen((open) => !open)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    setSortOpen(true);
                    const selectedIndex = SORT_OPTIONS.findIndex((option) => option.value === sort);
                    const nextIndex = event.key === "ArrowDown"
                      ? (selectedIndex + 1) % SORT_OPTIONS.length
                      : (selectedIndex - 1 + SORT_OPTIONS.length) % SORT_OPTIONS.length;
                    setSort(SORT_OPTIONS[nextIndex].value);
                  }
                }}
              >
                <span className="catalog-sort-icon"><SlidersHorizontal size={15} /></span>
                <span className="catalog-sort-current">{SORT_OPTIONS.find((option) => option.value === sort)?.label || "Bán chạy nhất"}</span>
                <ChevronDown size={16} className="catalog-sort-chevron" />
              </button>
              {sortOpen && (
                <div className="catalog-sort-menu" role="listbox" aria-label="Sắp xếp sản phẩm">
                  {SORT_OPTIONS.map(({ value, label, hint, Icon }, index) => (
                    <button
                      key={value}
                      ref={(element) => { sortOptionRefs.current[index] = element; }}
                      type="button"
                      role="option"
                      aria-selected={sort === value}
                      className={`catalog-sort-option${sort === value ? " selected" : ""}`}
                      onClick={() => {
                        setSort(value);
                        setSortOpen(false);
                        sortTriggerRef.current?.focus();
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Home" && event.key !== "End") return;
                        event.preventDefault();
                        const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? SORT_OPTIONS.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + SORT_OPTIONS.length) % SORT_OPTIONS.length;
                        setSort(SORT_OPTIONS[nextIndex].value);
                        sortOptionRefs.current[nextIndex]?.focus();
                      }}
                    >
                      <span className="catalog-sort-option-icon"><Icon size={17} /></span>
                      <span className="catalog-sort-option-copy"><b>{label}</b><small>{hint}</small></span>
                      {sort === value && <Check size={16} className="catalog-sort-check" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {list.length ? (
          <div className="product-grid">
            {visibleProducts.map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </div>
        ) : (
          <div className="panel">
            <Empty title="Không có sản phẩm phù hợp">
              Thử bỏ bớt bộ lọc hoặc tìm kiếm bằng từ khoá khác.
            </Empty>
          </div>
        )}
        {pageCount > 1 && (
          <nav className="catalog-pagination" aria-label="Phân trang sản phẩm">
            <button
              type="button"
              className="catalog-page-button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page === 1}
              aria-label="Trang trước"
            >
              <ChevronLeft size={17} />
            </button>
            {Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => (
              <button
                key={pageNumber}
                type="button"
                className={`catalog-page-button${pageNumber === page ? " is-current" : ""}`}
                onClick={() => setPage(pageNumber)}
                aria-current={pageNumber === page ? "page" : undefined}
                aria-label={`Trang ${pageNumber}`}
              >
                {pageNumber}
              </button>
            ))}
            <button
              type="button"
              className="catalog-page-button"
              onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
              disabled={page === pageCount}
              aria-label="Trang tiếp theo"
            >
              <ChevronRight size={17} />
            </button>
          </nav>
        )}
      </section>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<ProductCatalogSkeleton />}>
      <Catalog />
    </Suspense>
  );
}
