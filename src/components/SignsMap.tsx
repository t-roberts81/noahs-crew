import React, { useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { SIGNS_LIST, SIGN_BY_ID, type Sighting, type SignType } from '../types';
import { SignIcon } from './SignIcon';

interface SignsMapProps {
  sightings: Sighting[];
  activeFilter: SignType | 'all';
  onFilterChange: (filter: SignType | 'all') => void;
  draftCoords: { lat: number; lng: number } | null;
  pickMode: boolean;
  onTogglePickMode: (enabled: boolean) => void;
  onPickLocation: (coords: { lat: number; lng: number }) => void;
}

const DEFAULT_CENTER = { lat: 39.8283, lng: -95.5795 };
const DEFAULT_ZOOM = 3;

function formatDateDisplay(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const parsed = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function SignsMap({
  sightings,
  activeFilter,
  onFilterChange,
  draftCoords,
  pickMode,
  onTogglePickMode,
  onPickLocation,
}: SignsMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID';
  const [selected, setSelected] = useState<Sighting | null>(null);
  const [mapsError, setMapsError] = useState<string | null>(null);

  useEffect(() => {
    const win = window as unknown as { gm_authFailure?: () => void };
    const previous = win.gm_authFailure;
    win.gm_authFailure = () => {
      setMapsError(
        'The community map could not authenticate right now. Please refresh or check Google Maps API key restrictions.'
      );
    };
    return () => {
      win.gm_authFailure = previous;
    };
  }, []);

  const filteredSightings = useMemo(() => {
    if (activeFilter === 'all') return sightings;
    return sightings.filter((item) => item.signType === activeFilter);
  }, [sightings, activeFilter]);

  useEffect(() => {
    if (selected && !filteredSightings.some((s) => s.id === selected.id)) {
      setSelected(null);
    }
  }, [filteredSightings, selected]);

  const handleMapClick = (event: MapMouseEvent) => {
    const latLng = event.detail?.latLng;
    if (!latLng) return;
    if (pickMode) {
      // Round slightly (~1 km granularity) to encourage approximate locations rather than exact addresses
      const approxLat = Math.round(latLng.lat * 100) / 100;
      const approxLng = Math.round(latLng.lng * 100) / 100;
      onPickLocation({ lat: approxLat, lng: approxLng });
      onTogglePickMode(false);
    } else {
      setSelected(null);
    }
  };

  return (
    <div className="map-panel" id="signs-map-panel">
      <div className="map-top">
        <div>
          <div className="kicker">A growing community</div>
          <h3>Signs shared near and far</h3>
          <p className="note map-subtitle">
            {filteredSightings.length > 0
              ? `Showing ${filteredSightings.length} approved ${
                  filteredSightings.length === 1 ? 'sighting' : 'sightings'
                } on our community map.`
              : 'Approved Signs of Noah sightings will appear here as our community shares moments around the world.'}
          </p>
        </div>

        <div className="map-top-actions">
          <button
            type="button"
            className={`btn ${pickMode ? 'accent-btn' : 'secondary'}`}
            onClick={() => onTogglePickMode(!pickMode)}
            id="toggle-map-pick-btn"
          >
            {pickMode ? 'Cancel pin placement' : 'Drop approximate pin'}
          </button>
          <a className="btn" href="#share-sign">
            Share your sighting
          </a>
        </div>
      </div>

      <div className="map-filter-bar" role="toolbar" aria-label="Filter Signs of Noah on map">
        <button
          type="button"
          className={`filter-chip ${activeFilter === 'all' ? 'active' : ''}`}
          onClick={() => onFilterChange('all')}
        >
          All signs ({sightings.length})
        </button>
        {SIGNS_LIST.map((sign) => {
          const count = sightings.filter((s) => s.signType === sign.id).length;
          return (
            <button
              key={sign.id}
              type="button"
              className={`filter-chip ${activeFilter === sign.id ? 'active' : ''}`}
              onClick={() => onFilterChange(sign.id)}
            >
              <span className="filter-chip-icon">
                <SignIcon type={sign.id} size={18} />
              </span>
              <span>
                {sign.plural} ({count})
              </span>
            </button>
          );
        })}
      </div>

      {pickMode && (
        <div className="map-pick-banner" role="status">
          <strong>Pin placement active:</strong> Click anywhere on the map near the general city or
          region where you saw your sign (please avoid exact home addresses).
        </div>
      )}

      {(!apiKey || mapsError) ? (
        <div className="map-alert" role="alert">
          <strong>Interactive map unavailable:</strong>{' '}
          {mapsError ??
            'Google Maps is not configured for this environment yet. You can still share a sign using the form below.'}
        </div>
      ) : (
        <APIProvider apiKey={apiKey} language="en" region="US">
          <div className={`map-canvas-wrap ${pickMode ? 'picking' : ''}`}>
            <GoogleMap
              defaultCenter={DEFAULT_CENTER}
              defaultZoom={DEFAULT_ZOOM}
              mapId={mapId}
              internalUsageAttributionIds={['gmp_git_agentskills_v1']}
              gestureHandling="cooperative"
              minZoom={2}
              streetViewControl={false}
              mapTypeControl={false}
              fullscreenControl={true}
              onClick={handleMapClick}
              style={{ width: '100%', height: '100%' }}
            >
              {filteredSightings.map((sighting) => {
                const meta = SIGN_BY_ID[sighting.signType];
                const isSelected = selected?.id === sighting.id;
                return (
                  <AdvancedMarker
                    key={sighting.id}
                    position={{ lat: sighting.lat, lng: sighting.lng }}
                    title={`${meta.label} — ${sighting.locationLabel}`}
                    onClick={() => setSelected(sighting)}
                  >
                    <div
                      className={`custom-map-pin ${isSelected ? 'selected' : ''}`}
                      style={{ borderColor: meta.accent }}
                    >
                      <SignIcon type={sighting.signType} size={22} />
                    </div>
                  </AdvancedMarker>
                );
              })}

              {draftCoords && (
                <AdvancedMarker
                  position={draftCoords}
                  title="Your selected approximate sighting location"
                >
                  <div className="draft-map-pin" aria-label="Selected approximate pin">
                    <span>♡</span>
                  </div>
                </AdvancedMarker>
              )}

              {selected && (
                <InfoWindow
                  position={{ lat: selected.lat, lng: selected.lng }}
                  onCloseClick={() => setSelected(null)}
                  maxWidth={300}
                >
                  <div className="map-infowindow">
                    <div className="infowindow-head">
                      <span
                        className="infowindow-badge"
                        style={{
                          background: SIGN_BY_ID[selected.signType].bgTint,
                          color: SIGN_BY_ID[selected.signType].accent,
                        }}
                      >
                        <SignIcon type={selected.signType} size={18} />
                        {SIGN_BY_ID[selected.signType].label}
                      </span>
                      {selected.sightingDate && (
                        <span className="infowindow-date">
                          {formatDateDisplay(selected.sightingDate)}
                        </span>
                      )}
                    </div>
                    <h4>{selected.locationLabel}</h4>
                    {selected.photoDataUrl && (
                      <img
                        src={selected.photoDataUrl}
                        alt={`${SIGN_BY_ID[selected.signType].label} shared from ${selected.locationLabel}`}
                        className="infowindow-photo"
                      />
                    )}
                    <p className="infowindow-story">{selected.story}</p>
                    <div className="infowindow-footer">
                      Shared by {selected.displayName ? selected.displayName : 'a member of Noah’s Crew'}
                    </div>
                  </div>
                </InfoWindow>
              )}
            </GoogleMap>

            {filteredSightings.length === 0 && !pickMode && (
              <div className="map-empty-pill">
                No published {activeFilter === 'all' ? 'sightings' : SIGN_BY_ID[activeFilter].plural.toLowerCase()} yet — be the first to share a moment below.
              </div>
            )}
          </div>
        </APIProvider>
      )}

      <div className="map-foot">
        <span>
          All pins are reviewed by Noah’s Crew before appearing publicly and display approximate
          city or region locations only.
        </span>
        {draftCoords && (
          <span className="pin-ready-tag">
            Approximate pin selected ({draftCoords.lat.toFixed(2)}, {draftCoords.lng.toFixed(2)})
          </span>
        )}
      </div>
    </div>
  );
}
