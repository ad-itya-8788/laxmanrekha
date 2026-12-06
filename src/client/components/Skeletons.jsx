import React from 'react';

export function ProductCardSkeleton() {
  return <div className="lr-card lr-skeleton-card" aria-hidden="true">
    <div className="lr-skeleton lr-skeleton-photo" />
    <div className="lr-skeleton lr-skeleton-line w-80" />
    <div className="lr-skeleton lr-skeleton-line w-40" />
    <div className="lr-skeleton lr-skeleton-button" />
  </div>;
}

export function ProductGridSkeleton({ count = 8 }) {
  return <div className="lr-grid" aria-busy="true" aria-label="Loading products">
    {Array.from({ length: count }, (_, index) => <ProductCardSkeleton key={index} />)}
  </div>;
}

export function ProductDetailSkeleton() {
  return <div className="lr-product-skeleton" aria-busy="true" aria-label="Loading product">
    <div className="lr-skeleton lr-skeleton-gallery" />
    <div className="lr-product-skeleton-copy">
      <div className="lr-skeleton lr-skeleton-line w-30" />
      <div className="lr-skeleton lr-skeleton-title" />
      <div className="lr-skeleton lr-skeleton-line w-40" />
      <div className="lr-skeleton lr-skeleton-line w-100" />
      <div className="lr-skeleton lr-skeleton-line w-90" />
      <div className="lr-skeleton lr-skeleton-button lg" />
    </div>
  </div>;
}
