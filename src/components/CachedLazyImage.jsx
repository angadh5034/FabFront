import { useEffect, useRef, useState } from 'react';
import apiClient from '../api/apiClient';
import { getOrFetchCachedImageUrl } from '../utils/homeImageCache';
import './CachedLazyImage.css';

const DEFAULT_FALLBACK_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400">' +
      '<rect width="600" height="400" fill="#e9eff6"/>' +
      '<g fill="none" stroke="#94a3b8" stroke-width="4">' +
      '<rect x="220" y="130" width="160" height="110" rx="10"/>' +
      '<circle cx="262" cy="170" r="14"/>' +
      '<path d="M232 228 L285 182 L322 212 L345 192 L370 228"/>' +
      '</g>' +
      '<text x="300" y="282" text-anchor="middle" fill="#64748b" font-family="sans-serif" font-size="18" font-weight="600">' +
      'Image unavailable' +
      '</text>' +
      '</svg>'
  );

function CachedLazyImage({
  src,
  alt,
  versionKey = '',
  syncAttempt = 0,
  eager = false,
  useCache = true,
  fit = 'cover',
  className = '',
  style,
  fallbackSrc = DEFAULT_FALLBACK_SVG,
}) {
  const containerRef = useRef(null);
  const [inView, setInView] = useState(eager);
  const [imgState, setImgState] = useState({
    requestKey: '',
    resolvedSrc: '',
    status: 'loading', // 'loading' | 'loaded' | 'error'
  });

  useEffect(() => {
    if (eager || inView) return undefined;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      const id = requestAnimationFrame(() => setInView(true));
      return () => cancelAnimationFrame(id);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin: '220px 0px', threshold: 0.01 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [eager, inView]);

  const currentRequestKey = `${src}|${versionKey}|${syncAttempt}`;

  useEffect(() => {
    if (!inView || !src) return undefined;
    let active = true;
    let transientBlobUrl = '';

    const loader = useCache
      ? getOrFetchCachedImageUrl(src, versionKey)
      : apiClient
          .get(src, {
            ...(src.startsWith('http://') || src.startsWith('https://') ? {} : { baseURL: '' }),
            responseType: 'blob',
          })
          .then((res) => {
            transientBlobUrl = URL.createObjectURL(res.data);
            return transientBlobUrl;
          });

    loader
      .then((resolvedUrl) => {
        if (active) {
          setImgState({
            requestKey: currentRequestKey,
            resolvedSrc: resolvedUrl,
            status: 'loaded',
          });
        }
      })
      .catch(() => {
        if (active) {
          setImgState((prev) => {
            // Preserve previously loaded cached URL if a background refresh fails
            if (prev.status === 'loaded' && prev.resolvedSrc) {
              return prev;
            }
            return {
              requestKey: currentRequestKey,
              resolvedSrc: '',
              status: 'error',
            };
          });
        }
      });

    return () => {
      active = false;
      if (transientBlobUrl) {
        URL.revokeObjectURL(transientBlobUrl);
      }
    };
  }, [inView, src, versionKey, currentRequestKey, useCache]);

  const showSkeleton = !inView || (imgState.status === 'loading' && !imgState.resolvedSrc);
  const showFallback = imgState.status === 'error' && !imgState.resolvedSrc;

  return (
    <div ref={containerRef} className="cached-img-wrapper" style={style}>
      {showSkeleton && (
        <div className="cached-img-skeleton" aria-hidden="true">
          <i className="bi bi-image cached-img-skeleton-icon"></i>
        </div>
      )}

      {showFallback ? (
        <img
          src={fallbackSrc}
          alt={alt || 'Image unavailable'}
          className={`cached-img-fallback ${className}`}
          style={{ objectFit: fit }}
          decoding="async"
        />
      ) : (
        imgState.resolvedSrc && (
          <img
            src={imgState.resolvedSrc}
            alt={alt}
            className={`cached-img-el ${imgState.status === 'loaded' ? 'is-loaded' : ''} ${className}`}
            style={{ objectFit: fit }}
            decoding="async"
          />
        )
      )}
    </div>
  );
}

export default CachedLazyImage;
