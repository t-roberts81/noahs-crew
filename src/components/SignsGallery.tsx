import React, { useMemo, useState } from 'react';
import { SIGN_BY_ID, type Sighting, type SignType } from '../types';
import { SignIcon } from './SignIcon';
import { trackEvent } from '../utils/analytics';
import { useDialogAccessibility } from '../utils/useDialogAccessibility';

interface SignsGalleryProps {
  sightings: Sighting[];
  activeFilter: SignType | 'all';
}

export function SignsGallery({ sightings, activeFilter }: SignsGalleryProps) {
  const [selectedItem, setSelectedItem] = useState<Sighting | null>(null);
  const lightboxRef = useDialogAccessibility(Boolean(selectedItem), () => setSelectedItem(null));

  const allPhotoSightings = useMemo(
    () => sightings.filter((item) => Boolean(item.photoDataUrl)),
    [sightings]
  );

  const visiblePhotos = useMemo(() => {
    if (activeFilter === 'all') return allPhotoSightings;
    return allPhotoSightings.filter((item) => item.signType === activeFilter);
  }, [allPhotoSightings, activeFilter]);

  const activeSignLabel = activeFilter === 'all' ? null : SIGN_BY_ID[activeFilter].plural;

  return (
    <div className="signs-gallery" aria-label="Signs of Noah photo gallery">
      <div className="signs-gallery-head">
        <div>
          <div className="kicker">Community Moments</div>
          <h3>
            {activeSignLabel ? `${activeSignLabel} Photo Gallery` : 'Signs of Noah Photo Gallery'}
          </h3>
          <p className="body-copy">
            Browse photos shared by friends, family, and neighbors whenever a sign reminds them of
            Noah.
          </p>
        </div>
        <a className="btn secondary small" href="#share-sign">
          Share a Photo
        </a>
      </div>

      {allPhotoSightings.length === 0 ? (
        <div className="gallery-empty-card">
          <div className="gallery-empty-icon" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              width="28"
              height="28"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
          </div>
          <h4>Community photos will appear here</h4>
          <p>
            Spotted a whale, teddy bear, cardinal, rainbow, or fox? Add an optional photo when you
            share your Sign of Noah and it will appear right here in our gallery.
          </p>
          <a className="btn small" href="#share-sign">
            Share the first photo
          </a>
        </div>
      ) : visiblePhotos.length === 0 ? (
        <div className="gallery-empty-card">
          <h4>No {activeSignLabel?.toLowerCase()} photos yet</h4>
          <p>
            Select &ldquo;All signs&rdquo; above to view other community photos, or share the first{' '}
            {SIGN_BY_ID[activeFilter as SignType].label.toLowerCase()} photo below.
          </p>
          <a className="btn small" href="#share-sign">
            Share a photo
          </a>
        </div>
      ) : (
        <div className="gallery-grid">
          {visiblePhotos.map((item) => {
            const meta = SIGN_BY_ID[item.signType];
            return (
              <button
                key={item.id}
                type="button"
                className="gallery-card"
                onClick={() => {
                  setSelectedItem(item);
                  trackEvent('sign_gallery_view', { sign_type: item.signType });
                }}
                aria-label={`View ${meta.label} photo from ${item.locationLabel}`}
              >
                <div className="gallery-card-media">
                  <img
                    src={item.photoDataUrl}
                    alt={`${meta.label} sighting in ${item.locationLabel}`}
                    loading="lazy"
                  />
                </div>
                <div className="gallery-card-body">
                  <div className="gallery-card-meta">
                    <span
                      className="infowindow-badge"
                      style={{ background: meta.bgTint, color: meta.accent }}
                    >
                      <SignIcon type={item.signType} size={16} decorative />
                      {meta.label}
                    </span>
                    {item.sightingDate && (
                      <span className="infowindow-date">{item.sightingDate}</span>
                    )}
                  </div>
                  <h4>{item.locationLabel}</h4>
                  <p className="gallery-card-story">{item.story}</p>
                  <span className="gallery-card-author">
                    Shared by {item.displayName || 'Noah’s Crew community'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {selectedItem && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${SIGN_BY_ID[selectedItem.signType].label} photo from ${selectedItem.locationLabel}`}
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="story-modal gallery-lightbox"
            ref={lightboxRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-header">
              <div>
                <div className="kicker">
                  {SIGN_BY_ID[selectedItem.signType].label}
                  {selectedItem.sightingDate ? ` • ${selectedItem.sightingDate}` : ''}
                </div>
                <h3>{selectedItem.locationLabel}</h3>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                aria-label="Close photo"
                onClick={() => setSelectedItem(null)}
              >
                ✕
              </button>
            </div>
            <div className="story-modal-body">
              <img
                src={selectedItem.photoDataUrl}
                alt={`${SIGN_BY_ID[selectedItem.signType].label} sighting in ${selectedItem.locationLabel}`}
                className="gallery-lightbox-img"
              />
              <p className="gallery-lightbox-story">{selectedItem.story}</p>
              <p className="note">
                Shared by {selectedItem.displayName || 'Noah’s Crew community'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
