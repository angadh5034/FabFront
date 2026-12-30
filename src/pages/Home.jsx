import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import apiClient, { extractErrorMessage } from "../api/apiClient";
import { API_ENDPOINTS, resolveApiUrl } from "../api/config";
import CachedLazyImage from "../components/CachedLazyImage";
import HomeGallerySkeleton from "../components/HomeGallerySkeleton";
import Skeleton from "../components/Skeleton";
import {
  buildPhotoVersionKey,
  getCachedGalleryData,
  saveCachedGalleryData,
} from "../utils/homeImageCache";
import "./Home.css";

const CATALOG_PAGE_SIZE = 6;
const RETRY_DELAYS_MS = [4000, 8000, 15000, 20000, 30000];
const TAB_REVALIDATE_MIN_AGE_MS = 30000;

function buildPaginationItems(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx);
  }
  const items = [0];
  const windowStart = Math.max(1, currentPage - 1);
  const windowEnd = Math.min(totalPages - 2, currentPage + 1);

  if (windowStart > 1) {
    items.push("ellipsis-left");
  }
  for (let p = windowStart; p <= windowEnd; p += 1) {
    items.push(p);
  }
  if (windowEnd < totalPages - 2) {
    items.push("ellipsis-right");
  }
  items.push(totalPages - 1);
  return items;
}

function Home() {
  const [categories, setCategories] = useState([]);
  const [cachedRecords, setCachedRecords] = useState([]);
  const [livePageData, setLivePageData] = useState(null);
  const [hasDataSource, setHasDataSource] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingPage, setLoadingPage] = useState(false);
  const [backendRetrying, setBackendRetrying] = useState(false);
  const [apiError, setApiError] = useState("");
  const [syncAttempt, setSyncAttempt] = useState(0);

  const [activeCategory, setActiveCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(0);
  const [selectedProject, setSelectedProject] = useState(null);
  const [modalPhotoIdx, setModalPhotoIdx] = useState(0);

  const catalogRef = useRef(null);
  const categoriesRef = useRef([]);
  const hasDataSourceRef = useRef(false);
  const requestSeqRef = useRef(0);
  const retryFnRef = useRef(null);

  useEffect(() => {
    categoriesRef.current = categories;
  }, [categories]);

  useEffect(() => {
    hasDataSourceRef.current = hasDataSource;
  }, [hasDataSource]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchQuery.trim();
      setDebouncedSearch((prev) => {
        if (prev !== trimmed) {
          setCurrentPage(0);
          return trimmed;
        }
        return prev;
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const selectedCategoryId = useMemo(() => {
    if (activeCategory === "All") return undefined;
    const match = categories.find((cat) => cat.name === activeCategory);
    return match ? match.id : undefined;
  }, [categories, activeCategory]);

  const handleManualRetry = useCallback(() => {
    setApiError("");
    if (!hasDataSource) {
      setLoadingInitial(true);
    } else {
      setLoadingPage(true);
    }
    retryFnRef.current?.();
  }, [hasDataSource]);

  // Initial cache hydration for fast startup + offline support
  useEffect(() => {
    let mounted = true;

    getCachedGalleryData().then(({ categories: cachedCats, records: cachedRecs }) => {
      if (!mounted) return;
      if (Array.isArray(cachedCats)) {
        setCategories(cachedCats);
        categoriesRef.current = cachedCats;
      }
      if (Array.isArray(cachedRecs)) {
        setCachedRecords(cachedRecs);
        setHasDataSource(true);
        setLoadingInitial(false);
      }
    });

    return () => {
      mounted = false;
    };
  }, []);

  // Backend paginated catalog + categories sync with automatic retry on cold start
  useEffect(() => {
    let mounted = true;
    let retryTimer = null;
    let retryIndex = 0;
    let isSyncing = false;
    let lastSuccessAt = 0;

    const clearRetryTimer = () => {
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const syncPageFromBackend = async ({ showPageSkeleton = false } = {}) => {
      if (isSyncing || !mounted) return;
      isSyncing = true;
      clearRetryTimer();
      const seq = ++requestSeqRef.current;

      if (showPageSkeleton && hasDataSourceRef.current) {
        setLoadingPage(true);
      }

      try {
        const pageParams = {
          page: currentPage,
          size: CATALOG_PAGE_SIZE,
          sortBy: "updatedAt",
          sortDir: "desc",
        };
        if (selectedCategoryId !== undefined) {
          pageParams.categoryId = selectedCategoryId;
        }
        if (debouncedSearch) {
          pageParams.search = debouncedSearch;
        }

        const shouldFetchCategories = categoriesRef.current.length === 0;
        const [recRes, catRes] = await Promise.all([
          apiClient.get(API_ENDPOINTS.PUBLIC_RECORDS_PAGED, { params: pageParams }),
          shouldFetchCategories
            ? apiClient.get(API_ENDPOINTS.PUBLIC_CATEGORIES)
            : Promise.resolve(null),
        ]);

        if (!mounted || seq !== requestSeqRef.current) return;

        let latestCategories = categoriesRef.current;
        if (catRes && Array.isArray(catRes.data)) {
          latestCategories = catRes.data;
          setCategories(catRes.data);
          categoriesRef.current = catRes.data;
        }

        const pagePayload = recRes.data || {};
        const pageItems = Array.isArray(pagePayload.content) ? pagePayload.content : [];
        const totalPagesCount = Number.isFinite(pagePayload.totalPages) ? pagePayload.totalPages : 0;

        if (totalPagesCount > 0 && currentPage >= totalPagesCount) {
          setCurrentPage(totalPagesCount - 1);
          return;
        }

        setLivePageData({
          content: pageItems,
          page: Number.isFinite(pagePayload.page) ? pagePayload.page : currentPage,
          size: Number.isFinite(pagePayload.size) ? pagePayload.size : CATALOG_PAGE_SIZE,
          totalElements: Number.isFinite(pagePayload.totalElements)
            ? pagePayload.totalElements
            : pageItems.length,
          totalPages: totalPagesCount,
          first: Boolean(pagePayload.first),
          last: Boolean(pagePayload.last),
          hasNext: Boolean(pagePayload.hasNext),
          hasPrevious: Boolean(pagePayload.hasPrevious),
        });
        setHasDataSource(true);
        setLoadingInitial(false);
        setLoadingPage(false);
        setBackendRetrying(false);
        setApiError("");
        retryIndex = 0;
        lastSuccessAt = Date.now();
        setSyncAttempt((prev) => prev + 1);

        if (currentPage === 0 && selectedCategoryId === undefined && !debouncedSearch) {
          setCachedRecords(pageItems);
          await saveCachedGalleryData(latestCategories, pageItems, resolveApiUrl);
        }
      } catch (err) {
        if (!mounted || seq !== requestSeqRef.current) return;
        setLoadingInitial(false);
        setLoadingPage(false);
        setBackendRetrying(true);
        setApiError(
          extractErrorMessage(err, "Unable to connect to the server. Please try again.")
        );

        const delay = RETRY_DELAYS_MS[Math.min(retryIndex, RETRY_DELAYS_MS.length - 1)];
        retryIndex += 1;

        retryTimer = setTimeout(() => {
          if (mounted && !document.hidden) {
            syncPageFromBackend({ showPageSkeleton: false });
          }
        }, delay);
      } finally {
        isSyncing = false;
      }
    };

    retryFnRef.current = () => {
      retryIndex = 0;
      syncPageFromBackend({ showPageSkeleton: true });
    };

    syncPageFromBackend({ showPageSkeleton: hasDataSourceRef.current });

    const handleOnline = () => {
      if (mounted) {
        retryIndex = 0;
        syncPageFromBackend({ showPageSkeleton: false });
      }
    };

    const handleVisibilityChange = () => {
      if (!mounted || document.hidden) return;
      const stale = Date.now() - lastSuccessAt > TAB_REVALIDATE_MIN_AGE_MS;
      if (retryTimer || stale) {
        retryIndex = 0;
        syncPageFromBackend({ showPageSkeleton: false });
      }
    };

    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      mounted = false;
      retryFnRef.current = null;
      clearRetryTimer();
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [currentPage, selectedCategoryId, debouncedSearch]);

  const categoryTabs = useMemo(() => {
    const names = categories.map((c) => c.name);
    for (const rec of cachedRecords) {
      if (rec.categoryName && !names.includes(rec.categoryName)) {
        names.push(rec.categoryName);
      }
    }
    return ["All", ...names];
  }, [categories, cachedRecords]);

  // Offline fallback slicing when backend has not returned live paginated data yet
  const offlineCatalogSlice = useMemo(() => {
    const query = debouncedSearch.toLowerCase();
    const filtered = cachedRecords.filter((record) => {
      const matchesCat = activeCategory === "All" || record.categoryName === activeCategory;
      if (!matchesCat) return false;
      if (!query) return true;
      const haystack = `${record.title || ""} ${record.categoryName || ""} ${
        record.description || ""
      } ${record.width ?? ""} ${record.height ?? ""} ${record.unit || ""}`.toLowerCase();
      return haystack.includes(query);
    });
    const totalElements = filtered.length;
    const totalPages = totalElements > 0 ? Math.ceil(totalElements / CATALOG_PAGE_SIZE) : 0;
    const clampedPage = totalPages > 0 ? Math.min(currentPage, totalPages - 1) : 0;
    const start = clampedPage * CATALOG_PAGE_SIZE;
    return {
      content: filtered.slice(start, start + CATALOG_PAGE_SIZE),
      page: clampedPage,
      totalElements,
      totalPages,
    };
  }, [cachedRecords, activeCategory, debouncedSearch, currentPage]);

  const catalogContent = livePageData ? livePageData.content : offlineCatalogSlice.content;
  const totalWorksCount = livePageData
    ? livePageData.totalElements
    : offlineCatalogSlice.totalElements;
  const totalPages = livePageData ? livePageData.totalPages : offlineCatalogSlice.totalPages;
  const effectivePage = livePageData ? livePageData.page : offlineCatalogSlice.page;
  const paginationItems = useMemo(
    () => buildPaginationItems(effectivePage, totalPages),
    [effectivePage, totalPages]
  );

  useEffect(() => {
    if (!selectedProject) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setSelectedProject(null);
      }
      if (e.key === "ArrowLeft" && selectedProject.photos?.length > 1) {
        setModalPhotoIdx(
          (prev) => (prev - 1 + selectedProject.photos.length) % selectedProject.photos.length
        );
      }
      if (e.key === "ArrowRight" && selectedProject.photos?.length > 1) {
        setModalPhotoIdx((prev) => (prev + 1) % selectedProject.photos.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedProject]);

  const handleCategoryChange = (nextCategory) => {
    setActiveCategory(nextCategory);
    setCurrentPage(0);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (debouncedSearch !== trimmed) {
      setDebouncedSearch(trimmed);
      setCurrentPage(0);
    }
  };

  const handlePageChange = (nextPage) => {
    if (nextPage < 0 || nextPage >= totalPages || nextPage === effectivePage || loadingPage) {
      return;
    }
    setCurrentPage(nextPage);
    catalogRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleResetFilters = () => {
    setActiveCategory("All");
    setSearchQuery("");
    setDebouncedSearch("");
    setCurrentPage(0);
  };

  const openDetails = (record) => {
    setSelectedProject(record);
    setModalPhotoIdx(0);
  };

  const showErrorState = !loadingInitial && !hasDataSource && Boolean(apiError);

  return (
    <div className="bfab-page" id="home">
      {/* Framed Industrial Welding Hero */}
      <section id="top" className="bfab-hero">
        <div className="bfab-shell-container bfab-hero-content">
          <div className="bfab-hero-inner">
            <h1 className="bfab-hero-title">Precision Metal Fabrication Built to Spec</h1>
            <p className="bfab-hero-subtitle">
              Custom steel windows, aluminium frames, security grills, doors, and railings
              engineered to your exact site dimensions.
            </p>
            <div className="d-flex flex-wrap align-items-center gap-3 pt-2">
              <a href="#catalog" className="bfab-hero-cta">
                <span
                  className="material-symbols-outlined"
                  aria-hidden="true"
                  style={{ fontSize: "18px" }}
                >
                  grid_view
                </span>
                <span>Browse Our Works</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Main Catalog Section */}
      <main id="catalog" ref={catalogRef} className="bfab-shell-container bfab-main">
        {/* Section Header */}
        <div className="d-flex flex-column flex-md-row align-items-md-end justify-content-between gap-3">
          <div className="d-flex flex-column gap-1">
            <div className="d-flex flex-wrap align-items-center gap-2">
              <h2 className="bfab-section-title">Fabrication Catalog</h2>
              {backendRetrying && hasDataSource && (
                <span
                  className="bfab-sync-pill"
                  title="Showing cached data while reconnecting to backend"
                >
                  <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>
                  <span>Cached · Syncing</span>
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0 ms-1 text-decoration-underline"
                    style={{ color: "inherit", fontSize: "12px", fontWeight: 700 }}
                    onClick={handleManualRetry}
                  >
                    Retry
                  </button>
                </span>
              )}
            </div>
            <p className="bfab-section-subtitle">
              Filter by work category or search by title and specifications.
            </p>
          </div>
          {loadingInitial || loadingPage ? (
            <Skeleton variant="text" width="110px" height="20px" />
          ) : (
            <p className="bfab-section-subtitle mb-0">
              <span>Showing </span>
              <span className="bfab-count-mono">{totalWorksCount}</span>
              <span> works</span>
            </p>
          )}
        </div>

        {/* Filter & Search Toolbar */}
        <section aria-label="Catalog filters and search" className="bfab-toolbar">
          {loadingInitial && categories.length === 0 ? (
            <div className="bfab-category-control">
              <Skeleton variant="rect" width="100%" height="24px" />
            </div>
          ) : (
            <div className="bfab-category-control">
              <span className="material-symbols-outlined bfab-category-icon" aria-hidden="true">
                filter_list
              </span>
              <select
                id="catalog-category-select"
                aria-label="Filter by category"
                className="form-select bfab-category-select"
                value={activeCategory}
                onChange={(e) => handleCategoryChange(e.target.value)}
              >
                {categoryTabs.map((category) => (
                  <option key={category} value={category}>
                    {category === "All" ? "All Categories" : category}
                  </option>
                ))}
              </select>
            </div>
          )}

          <form
            role="search"
            className="bfab-search-form"
            onSubmit={handleSearchSubmit}
          >
            <input
              type="search"
              aria-label="Search title, category, description"
              placeholder="Search title, category, description..."
              className="bfab-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <button type="submit" aria-label="Submit search" className="bfab-search-submit">
              <span className="material-symbols-outlined" aria-hidden="true">
                search
              </span>
            </button>
          </form>
        </section>

        {/* Works Grid */}
        <section aria-label="Fabrication project cards">
          {loadingInitial || loadingPage ? (
            <HomeGallerySkeleton count={CATALOG_PAGE_SIZE} />
          ) : showErrorState ? (
            <div className="bfab-empty-state" role="alert">
              <div className="bfab-empty-inner">
                <span
                  className="material-symbols-outlined"
                  aria-hidden="true"
                  style={{ fontSize: "32px", color: "#ba1a1a" }}
                >
                  cloud_off
                </span>
                <h3 className="bfab-card-title">Unable to load fabrication catalog</h3>
                <p className="bfab-section-subtitle">{apiError}</p>
                <button
                  type="button"
                  className="bfab-reset-btn"
                  onClick={handleManualRetry}
                >
                  Retry
                </button>
              </div>
            </div>
          ) : catalogContent.length > 0 ? (
            <>
              <div className="row g-4 align-items-stretch">
                {catalogContent.map((project) => {
                  const photos = project.photos || [];
                  const primaryPhoto = photos[0];
                  const titleText = project.title || project.categoryName;
                  const widthText =
                    project.width != null ? `${project.width} ${project.unit || ""}`.trim() : "Custom";
                  const heightText =
                    project.height != null ? `${project.height} ${project.unit || ""}`.trim() : "Custom";

                  return (
                    <div className="col-12 col-md-6 col-lg-4" key={project.id}>
                      <article className="bfab-work-card">
                        <div
                          className="bfab-card-media position-relative"
                          style={{ cursor: "pointer" }}
                          onClick={() => openDetails(project)}
                        >
                          <CachedLazyImage
                            src={primaryPhoto ? resolveApiUrl(primaryPhoto.imageUrl) : ""}
                            alt={titleText}
                            versionKey={
                              primaryPhoto ? buildPhotoVersionKey(project, primaryPhoto) : ""
                            }
                            syncAttempt={syncAttempt}
                            className="bfab-card-img"
                          />
                          {photos.length > 1 && (
                            <span
                              className="badge position-absolute bottom-0 end-0 m-2"
                              style={{ backgroundColor: "rgba(15, 23, 42, 0.8)", zIndex: 2 }}
                            >
                              {photos.length} photos
                            </span>
                          )}
                        </div>

                        <div className="bfab-card-body">
                          <header className="bfab-card-header">
                            <h3 className="bfab-card-title">{titleText}</h3>
                            <span className="bfab-category-pill">{project.categoryName}</span>
                          </header>

                          <div className="bfab-dims-box">
                            <div className="bfab-dim-col">
                              <span className="bfab-dim-label">Width</span>
                              <span className="bfab-dim-value">{widthText}</span>
                            </div>
                            <div className="bfab-dim-col bfab-dim-col-right">
                              <span className="bfab-dim-label">Height</span>
                              <span className="bfab-dim-value">{heightText}</span>
                            </div>
                          </div>

                          <footer className="mt-auto pt-1">
                            <button
                              type="button"
                              className="bfab-details-btn"
                              onClick={() => openDetails(project)}
                            >
                              <span>View Details</span>
                            </button>
                          </footer>
                        </div>
                      </article>
                    </div>
                  );
                })}
              </div>

              {totalPages > 0 && (
                <nav
                  aria-label="Fabrication catalog pagination"
                  className="bfab-pagination-bar mt-4"
                >
                  <p className="bfab-pagination-summary">
                    Page{" "}
                    <span className="bfab-count-mono">{effectivePage + 1}</span> of{" "}
                    <span className="bfab-count-mono">{totalPages}</span>
                  </p>

                  <div className="bfab-pagination-controls">
                    <button
                      type="button"
                      className="bfab-page-btn"
                      onClick={() => handlePageChange(effectivePage - 1)}
                      disabled={effectivePage === 0 || loadingPage}
                      aria-label="Previous page"
                    >
                      <span
                        className="material-symbols-outlined"
                        aria-hidden="true"
                        style={{ fontSize: "18px" }}
                      >
                        chevron_left
                      </span>
                      <span>Previous</span>
                    </button>

                    {paginationItems.map((item) =>
                      typeof item === "string" ? (
                        <span key={item} className="bfab-page-ellipsis" aria-hidden="true">
                          &hellip;
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          className={`bfab-page-btn bfab-page-btn-num${
                            item === effectivePage ? " is-active" : ""
                          }`}
                          onClick={() => handlePageChange(item)}
                          disabled={loadingPage}
                          aria-label={`Page ${item + 1}`}
                          aria-current={item === effectivePage ? "page" : undefined}
                        >
                          {item + 1}
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      className="bfab-page-btn"
                      onClick={() => handlePageChange(effectivePage + 1)}
                      disabled={effectivePage >= totalPages - 1 || loadingPage}
                      aria-label="Next page"
                    >
                      <span>Next</span>
                      <span
                        className="material-symbols-outlined"
                        aria-hidden="true"
                        style={{ fontSize: "18px" }}
                      >
                        chevron_right
                      </span>
                    </button>
                  </div>
                </nav>
              )}
            </>
          ) : (
            <div className="bfab-empty-state">
              <div className="bfab-empty-inner">
                <span
                  className="material-symbols-outlined"
                  aria-hidden="true"
                  style={{ fontSize: "28px", color: "#45464d" }}
                >
                  search_off
                </span>
                <h3 className="bfab-card-title">No matching fabrication works</h3>
                <p className="bfab-section-subtitle">
                  {activeCategory !== "All" || searchQuery.trim()
                    ? "No projects match the selected category or search query. Reset filters to view all catalog items."
                    : "Published fabrication works will appear here automatically."}
                </p>
                {(activeCategory !== "All" || searchQuery.trim()) && (
                  <button
                    type="button"
                    className="bfab-reset-btn"
                    onClick={handleResetFilters}
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Detail Inspection Modal */}
      {selectedProject && (
        <div
          className="bfab-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          onClick={() => setSelectedProject(null)}
        >
          <div className="bfab-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="bfab-modal-header">
              <h3 id="modal-title" className="bfab-card-title">
                {selectedProject.title || selectedProject.categoryName}
              </h3>
              <button
                type="button"
                aria-label="Close dialog"
                className="bfab-modal-close"
                onClick={() => setSelectedProject(null)}
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="bfab-modal-body">
              {selectedProject.photos && selectedProject.photos.length > 0 && (
                <div>
                  <div className="bfab-modal-media">
                    <CachedLazyImage
                      src={resolveApiUrl(selectedProject.photos[modalPhotoIdx]?.imageUrl)}
                      alt={selectedProject.title || selectedProject.categoryName}
                      versionKey={buildPhotoVersionKey(
                        selectedProject,
                        selectedProject.photos[modalPhotoIdx]
                      )}
                      syncAttempt={syncAttempt}
                      eager
                      fit="cover"
                    />
                  </div>
                  {selectedProject.photos.length > 1 && (
                    <div className="d-flex justify-content-center align-items-center gap-2 mt-2">
                      <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        onClick={() =>
                          setModalPhotoIdx(
                            (prev) =>
                              (prev - 1 + selectedProject.photos.length) %
                              selectedProject.photos.length
                          )
                        }
                      >
                        Prev
                      </button>
                      <span className="bfab-section-subtitle">
                        {modalPhotoIdx + 1} / {selectedProject.photos.length}
                      </span>
                      <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        onClick={() =>
                          setModalPhotoIdx((prev) => (prev + 1) % selectedProject.photos.length)
                        }
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="d-flex align-items-center justify-content-between gap-2">
                <span className="bfab-category-pill">{selectedProject.categoryName}</span>
                <span className="bfab-dim-value">
                  {selectedProject.width != null && selectedProject.height != null
                    ? `${selectedProject.width} ${selectedProject.unit || ""} × ${selectedProject.height} ${selectedProject.unit || ""}`
                    : `Qty: ${selectedProject.quantity ?? 1}`}
                </span>
              </div>

              <p className="bfab-section-subtitle mb-0">
                {selectedProject.description ||
                  `Custom ${selectedProject.categoryName} fabrication built to site specifications.`}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Home;
