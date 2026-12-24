import React, { useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
} from '@vis.gl/react-google-maps';
import { SIGNS_LIST, SIGN_BY_ID, type Sighting, type SignType } from '../types';
import { SignIcon } from './SignIcon';

interface SignsMapProps {
  sightings: Sighting[];
  activeFilter: SignType | 'all';
  onFilterChange: (filter: SignType | 'all') => void;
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

interface PositionedSighting {
  sighting: Sighting;
  displayPosition: { lat: number; lng: number };
}

export function SignsMap({
  sightings,
  activeFilter,
  onFilterChange,
}: SignsMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID';
  const [selected, setSelected] = useState<PositionedSighting | null>(null);
  const [mapsError, setMapsError] = useState<string | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);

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

  const positionedSightings = useMemo<PositionedSighting[]>(() => {
    const groups = new globalThis.Map<string, Sighting[]>();
    for (const s of filteredSightings) {
      const key = `${s.lat.toFixed(2)},${s.lng.toFixed(2)}`;
      const bucket = groups.get(key) || [];
      bucket.push(s);
      groups.set(key, bucket);
    }

    const result: PositionedSighting[] = [];
    for (const group of groups.values()) {
      group.forEach((sighting, index) => {
        if (group.length === 1) {
          result.push({
            sighting,
            displayPosition: { lat: sighting.lat, lng: sighting.lng },
          });
          return;
        }
        const angle = index * 2.39996;
        const radius = 0.008 * Math.sqrt(index + 1);
        result.push({
          sighting,
          displayPosition: {
            lat: sighting.lat + radius * Math.cos(angle),
            lng: sighting.lng + radius * Math.sin(angle),
          },
        });
      });
    }
    return result;
  }, [filteredSightings]);

  useEffect(() => {
    if (selected && !filteredSightings.some((s) => s.id === selected.sighting.id)) {
      setSelected(null);
    }
  }, [filteredSightings, selected]);

  const showCounts = sightings.length > 0;

  return (
    <div className="map-panel" id="signs-map-panel">
      <div className="map-top">
        <div>
          <div className="kicker">A growing community</div>
          <h3>Signs shared near and far</h3>
          <p className="note map-subtitle">
            {filteredSightings.length > 0
              ? `Showing ${filteredSightings.length} ${
                  filteredSightings.length === 1 ? 'sign' : 'signs'
                } shared by Noah’s Crew around the world.`
              : 'Signs of Noah shared below appear automatically on our live community map.'}
          </p>
        </div>

        <div className="map-top-actions">
          <a className="btn" href="#share-sign">
            Share a Sign
          </a>
        </div>
      </div>

      <div className="map-filter-bar" role="toolbar" aria-label="Filter Signs of Noah on map">
        <button
          type="button"
          aria-pressed={activeFilter === 'all'}
          className={`filter-chip ${activeFilter === 'all' ? 'active' : ''}`}
          onClick={() => onFilterChange('all')}
        >
          {showCounts ? `All signs (${sightings.length})` : 'All signs'}
        </button>
        {SIGNS_LIST.map((sign) => {
          const count = sightings.filter((s) => s.signType === sign.id).length;
          return (
            <button
              key={sign.id}
              type="button"
              aria-pressed={activeFilter === sign.id}
              className={`filter-chip ${activeFilter === sign.id ? 'active' : ''}`}
              onClick={() => onFilterChange(sign.id)}
            >
              <span className="filter-chip-icon">
                <SignIcon type={sign.id} size={18} decorative />
              </span>
              <span>{showCounts ? `${sign.plural} (${count})` : sign.plural}</span>
            </button>
          );
        })}
      </div>

      {(!apiKey || mapsError) ? (
        <div className="map-alert" role="alert">
          <strong>Interactive map unavailable:</strong>{' '}
          {mapsError ??
            'Google Maps is not configured for this environment yet. You can still share a sign using the form below.'}
        </div>
      ) : (
        <APIProvider
          apiKey={apiKey}
          language="en"
          region="US"
          onLoad={() => setMapLoaded(true)}
          onError={() =>
            setMapsError(
              'The interactive map could not load on this network. You can still share a Sign of Noah below.'
            )
          }
        >
          <div className="map-canvas-wrap">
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
              onClick={() => setSelected(null)}
              style={{ width: '100%', height: '100%' }}
            >
              {positionedSightings.map((entry) => {
                const { sighting, displayPosition } = entry;
                const meta = SIGN_BY_ID[sighting.signType];
                const isSelected = selected?.sighting.id === sighting.id;
                return (
                  <AdvancedMarker
                    key={sighting.id}
                    position={displayPosition}
                    title={`${meta.label} — ${sighting.locationLabel}`}
                    onClick={() => setSelected(entry)}
                  >
                    <div
                      className={`custom-map-pin ${isSelected ? 'selected' : ''}`}
                      style={{ borderColor: meta.accent }}
                    >
                      <SignIcon type={sighting.signType} size={22} decorative />
                    </div>
                  </AdvancedMarker>
                );
              })}

              {selected && (
                <InfoWindow
                  position={selected.displayPosition}
                  onCloseClick={() => setSelected(null)}
                  maxWidth={300}
                >
                  <div className="map-infowindow">
                    <div className="infowindow-head">
                      <span
                        className="infowindow-badge"
                        style={{
                          background: SIGN_BY_ID[selected.sighting.signType].bgTint,
                          color: SIGN_BY_ID[selected.sighting.signType].accent,
                        }}
                      >
                        <SignIcon type={selected.sighting.signType} size={18} decorative />
                        {SIGN_BY_ID[selected.sighting.signType].label}
                      </span>
                      {selected.sighting.sightingDate && (
                        <span className="infowindow-date">
                          {formatDateDisplay(selected.sighting.sightingDate)}
                        </span>
                      )}
                    </div>
                    <h4>{selected.sighting.locationLabel}</h4>
                    {selected.sighting.photoDataUrl && (
                      <img
                        src={selected.sighting.photoDataUrl}
                        alt={`${SIGN_BY_ID[selected.sighting.signType].label} shared from ${selected.sighting.locationLabel}`}
                        className="infowindow-photo"
                      />
                    )}
                    <p className="infowindow-story">{selected.sighting.story}</p>
                    <div className="infowindow-footer">
                      Shared by{' '}
                      {selected.sighting.displayName
                        ? selected.sighting.displayName
                        : 'a member of Noah’s Crew'}
                    </div>
                  </div>
                </InfoWindow>
              )}
            </GoogleMap>

            {!mapLoaded && (
              <div className="map-loading-hint" role="status">
                Loading community map…
              </div>
            )}

            {mapLoaded && filteredSightings.length === 0 && (
              <div className="map-empty-pill">
                No {activeFilter === 'all' ? 'signs' : SIGN_BY_ID[activeFilter].plural.toLowerCase()} shared yet — be the first to add a moment below.
              </div>
            )}
          </div>
        </APIProvider>
      )}

      <div className="map-foot">
        <span>
          Pins are placed automatically from the city/state shared and show approximate areas only.
        </span>
      </div>
    </div>
  );
}
