import Skeleton from './Skeleton';
import './HomeGallerySkeleton.css';

function HomeGallerySkeleton({ count = 6 }) {
  return (
    <div className="row g-4 align-items-stretch" aria-label="Loading fabrication works">
      {Array.from({ length: count }).map((_, index) => (
        <div className="col-12 col-md-6 col-lg-4" key={index}>
          <div className="bfab-skeleton-card">
            <Skeleton variant="rect" height="auto" radius="0" className="bfab-skeleton-media" />
            <div className="bfab-skeleton-body">
              <div className="bfab-skeleton-header-row">
                <Skeleton variant="text" width="58%" height="22px" />
                <Skeleton variant="pill" width="84px" height="24px" />
              </div>
              <div className="bfab-skeleton-dims">
                <div className="bfab-skeleton-dim-col">
                  <Skeleton variant="text" width="46px" height="12px" />
                  <Skeleton variant="text" width="60px" height="18px" />
                </div>
                <div className="bfab-skeleton-dim-col bfab-skeleton-dim-col-right">
                  <Skeleton variant="text" width="48px" height="12px" />
                  <Skeleton variant="text" width="60px" height="18px" />
                </div>
              </div>
              <Skeleton variant="rect" width="100%" height="40px" className="mt-auto" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function OurWorksSkeleton({ count = 6 }) {
  return (
    <div className="row g-4" aria-label="Loading latest projects">
      {Array.from({ length: count }).map((_, index) => (
        <div className="col-12 col-sm-6 col-lg-4" key={index}>
          <div className="ourworks-skeleton-card">
            <Skeleton variant="rect" height="250px" radius="0" className="ourworks-skeleton-img" />
            <div className="ourworks-skeleton-details">
              <Skeleton variant="text" width="62%" height="22px" />
              <Skeleton variant="text" width="48%" height="15px" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function PhotoManagerCategoryChipsSkeleton({ count = 6 }) {
  return (
    <div className="d-flex flex-wrap gap-2 mb-3" aria-label="Loading categories">
      {Array.from({ length: count }).map((_, idx) => (
        <Skeleton
          key={idx}
          variant="pill"
          width={`${96 + (idx % 3) * 26}px`}
          height="34px"
        />
      ))}
    </div>
  );
}

export function PhotoManagerRecordsSkeleton({ count = 3 }) {
  return (
    <div className="d-flex flex-column gap-3" aria-label="Loading photo records">
      {Array.from({ length: count }).map((_, idx) => (
        <div className="pm-card p-4" key={idx}>
          <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
            <div className="d-flex flex-column gap-2" style={{ flex: '1 1 240px' }}>
              <Skeleton variant="text" width="48%" height="22px" />
              <div className="d-flex flex-wrap gap-2">
                <Skeleton variant="pill" width="78px" height="22px" />
                <Skeleton variant="pill" width="104px" height="22px" />
                <Skeleton variant="pill" width="84px" height="22px" />
              </div>
            </div>
            <div className="d-flex gap-2">
              <Skeleton variant="rect" width="82px" height="31px" />
              <Skeleton variant="rect" width="54px" height="31px" />
              <Skeleton variant="rect" width="66px" height="31px" />
            </div>
          </div>
          <Skeleton variant="text" width="78%" height="15px" className="mb-3" />
          <div className="pm-skeleton-thumbs mb-3">
            <Skeleton variant="rect" height="auto" radius="8px" className="pm-skeleton-thumb" />
            <Skeleton variant="rect" height="auto" radius="8px" className="pm-skeleton-thumb" />
            <Skeleton variant="rect" height="auto" radius="8px" className="pm-skeleton-thumb" />
          </div>
          <div className="d-flex justify-content-between">
            <Skeleton variant="text" width="84px" height="12px" />
            <Skeleton variant="text" width="140px" height="12px" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PhotoManagerDashboardSkeleton() {
  return (
    <div className="container-fluid px-4 px-lg-5" aria-label="Loading admin dashboard">
      <div className="row g-4 align-items-start">
        <div className="col-12 col-lg-4">
          <div className="pm-card p-4 d-flex flex-column gap-3">
            <Skeleton variant="text" width="58%" height="24px" />
            <Skeleton variant="rect" width="100%" height="115px" radius="10px" />
            <Skeleton variant="rect" width="100%" height="38px" />
            <Skeleton variant="rect" width="100%" height="38px" />
            <Skeleton variant="rect" width="100%" height="68px" />
            <div className="row g-2">
              <div className="col-6">
                <Skeleton variant="rect" width="100%" height="38px" />
              </div>
              <div className="col-6">
                <Skeleton variant="rect" width="100%" height="38px" />
              </div>
            </div>
            <Skeleton variant="rect" width="100%" height="40px" />
          </div>
        </div>

        <div className="col-12 col-lg-8 d-flex flex-column gap-3">
          <div className="pm-card p-4">
            <Skeleton variant="text" width="38%" height="24px" className="mb-3" />
            <PhotoManagerCategoryChipsSkeleton count={6} />
            <div className="row g-2">
              <div className="col-12 col-md-5">
                <Skeleton variant="rect" width="100%" height="38px" />
              </div>
              <div className="col-6 col-md-3">
                <Skeleton variant="rect" width="100%" height="38px" />
              </div>
              <div className="col-6 col-md-2">
                <Skeleton variant="rect" width="100%" height="38px" />
              </div>
              <div className="col-12 col-md-2">
                <Skeleton variant="rect" width="100%" height="38px" />
              </div>
            </div>
          </div>
          <PhotoManagerRecordsSkeleton count={2} />
        </div>
      </div>
    </div>
  );
}

export default HomeGallerySkeleton;
