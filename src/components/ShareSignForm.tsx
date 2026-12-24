import React, { useRef, useState } from 'react';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  auth,
  db,
  getStandaloneBrowserUrl,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
} from '../firebase';
import { SIGNS_LIST, type SignType } from '../types';
import { SignIcon } from './SignIcon';
import { resizeImageToDataUrl } from '../utils/imageResize';
import { trackEvent } from '../utils/analytics';

interface ShareSignFormProps {
  user: User | null;
  onSubmitted?: () => void;
}

const MIN_HUMAN_FILL_MS = 3000;

export function ShareSignForm({ user, onSubmitted }: ShareSignFormProps) {
  const [signType, setSignType] = useState<SignType | ''>('');
  const [sightingDate, setSightingDate] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [story, setStory] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [permissionGranted, setPermissionGranted] = useState(false);

  // Invisible anti-bot honeypot & fill-time tracker
  const [honeypot, setHoneypot] = useState('');
  const mountedAtRef = useRef<number>(Date.now());

  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsStandaloneTab, setNeedsStandaloneTab] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setPhotoDataUrl('');
      return;
    }
    if (!file.type.startsWith('image/')) {
      setPhotoError('Please choose an image file (JPG, PNG, or WebP).');
      return;
    }
    try {
      const resized = await resizeImageToDataUrl(file);
      setPhotoDataUrl(resized);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to process photo.');
      setPhotoDataUrl('');
    }
  };

  const handleRemovePhoto = () => {
    setPhotoDataUrl('');
    setPhotoError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setNeedsStandaloneTab(false);

    // Silent honeypot trap for automated form bots
    if (honeypot.trim().length > 0) {
      setStatusMessage('Thank you for sharing this moment.');
      return;
    }

    if (Date.now() - mountedAtRef.current < MIN_HUMAN_FILL_MS) {
      setErrorMessage('Please take a moment to finish filling out your sighting before submitting.');
      return;
    }

    if (!signType) {
      setErrorMessage('Please choose which Sign of Noah you saw.');
      return;
    }
    const trimmedLocation = locationLabel.trim();
    if (trimmedLocation.length < 2 || trimmedLocation.length > 120) {
      setErrorMessage('Please enter an approximate city, state, or country (2–120 characters).');
      return;
    }
    const trimmedStory = story.trim();
    if (trimmedStory.length < 5 || trimmedStory.length > 2000) {
      setErrorMessage('Please share a few words about your moment (5–2000 characters).');
      return;
    }
    if (!permissionGranted) {
      setErrorMessage(
        'Please confirm permission to publish your Sign of Noah on the community map.'
      );
      return;
    }

    setSubmitting(true);
    try {
      // Prompt Google Sign-In directly inside the submit interaction for popup reliability
      let currentUser = auth.currentUser || user;
      if (!currentUser) {
        const authResult = await signInWithGoogle();
        if (!authResult.user) {
          setNeedsStandaloneTab(authResult.needsStandaloneTab);
          setErrorMessage(
            authResult.errorMessage ||
              'Please sign in with Google to share your sign on the community map.'
          );
          setSubmitting(false);
          return;
        }
        currentUser = authResult.user;
      }

      // Geocode the typed City/State on our server to get approximate coordinates
      const geoResp = await fetch(
        `/api/geocode?address=${encodeURIComponent(trimmedLocation)}`
      );
      const geoData = await geoResp.json().catch(() => null);
      if (!geoResp.ok || typeof geoData?.lat !== 'number' || typeof geoData?.lng !== 'number') {
        setErrorMessage(
          geoData?.error ||
            'We could not locate that city or state on the map. Please include a state or country (for example, "Uxbridge, MA").'
        );
        setSubmitting(false);
        return;
      }

      // Atomically record cooldown timestamp + bound sightingId + publish sighting
      const batch = writeBatch(db);
      const limitRef = doc(db, 'submissionLimits', currentUser.uid);
      const sightingRef = doc(collection(db, 'sightings'));

      batch.set(limitRef, {
        ownerId: currentUser.uid,
        lastSightingId: sightingRef.id,
        lastSubmittedAt: serverTimestamp(),
      });

      batch.set(sightingRef, {
        signType,
        sightingDate: sightingDate.trim(),
        locationLabel: trimmedLocation,
        lat: geoData.lat,
        lng: geoData.lng,
        story: trimmedStory,
        displayName: displayName.trim().slice(0, 80),
        photoDataUrl,
        permissionGranted: true,
        status: 'approved' as const,
        ownerId: currentUser.uid,
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'sightings');
      }

      trackEvent('sign_shared', {
        sign_type: signType,
        has_photo: Boolean(photoDataUrl),
      });

      setSignType('');
      setSightingDate('');
      setLocationLabel('');
      setStory('');
      setDisplayName('');
      setPhotoDataUrl('');
      setPermissionGranted(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      mountedAtRef.current = Date.now();

      setStatusMessage(
        'Thank you for sharing this moment. Your Sign of Noah is now live on the community map!'
      );
      onSubmitted?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Missing or insufficient permissions') || msg.startsWith('{')) {
        setErrorMessage(
          'Please wait a minute before sharing another sign, and make sure you are signed in with a verified Google account.'
        );
      } else {
        setErrorMessage(msg || 'Unable to submit your sign right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="form-wrap" id="signForm" onSubmit={handleSubmit} noValidate>
      {/* Hidden honeypot field for automated bots */}
      <div className="hp-field" aria-hidden="true">
        <label htmlFor="websiteField">Website</label>
        <input
          id="websiteField"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      <div className="form-grid">
        <div className="field full">
          <label>Which sign did you see? *</label>
          <div className="sign-picker-grid" role="radiogroup" aria-label="Choose a Sign of Noah">
            {SIGNS_LIST.map((sign) => {
              const checked = signType === sign.id;
              return (
                <button
                  key={sign.id}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  className={`sign-picker-option ${checked ? 'selected' : ''}`}
                  onClick={() => setSignType(sign.id)}
                  id={`pick-sign-${sign.id}`}
                >
                  <span className="sign-picker-icon" style={{ background: sign.bgTint }}>
                    <SignIcon type={sign.id} size={32} decorative />
                  </span>
                  <span className="sign-picker-label">{sign.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="field">
          <label htmlFor="location">City, state, or country *</label>
          <input
            id="location"
            type="text"
            maxLength={120}
            required
            value={locationLabel}
            onChange={(e) => setLocationLabel(e.target.value)}
            placeholder="e.g., Uxbridge, MA"
          />
          <span className="note">
            Pinned automatically to the general area—no street address needed.
          </span>
        </div>

        <div className="field">
          <label htmlFor="sightingDate">Date seen (optional)</label>
          <input
            id="sightingDate"
            type="date"
            value={sightingDate}
            onChange={(e) => setSightingDate(e.target.value)}
          />
        </div>

        <div className="field full">
          <label htmlFor="storyText">Tell us about your moment *</label>
          <textarea
            id="storyText"
            required
            maxLength={2000}
            value={story}
            onChange={(e) => setStory(e.target.value)}
            placeholder="Share what happened and why this moment felt meaningful to you..."
          />
          <span className="note char-count">{story.length} / 2000</span>
        </div>

        <div className="field">
          <label htmlFor="yourName">Your name or initials (optional)</label>
          <input
            id="yourName"
            type="text"
            maxLength={80}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="First name, initials, or blank"
          />
          <span className="note">Shown publicly on the map if filled in.</span>
        </div>

        <div className="field">
          <label htmlFor="photo">Photo (optional)</label>
          <input
            ref={fileInputRef}
            id="photo"
            type="file"
            accept="image/*"
            onChange={handlePhotoChange}
          />
          <span className="note">Automatically resized for the community map.</span>
          {photoError && (
            <span className="field-error" role="alert">
              {photoError}
            </span>
          )}
        </div>

        {photoDataUrl && (
          <div className="field full">
            <div className="photo-preview-card">
              <img src={photoDataUrl} alt="Selected sighting preview" />
              <button type="button" className="btn secondary" onClick={handleRemovePhoto}>
                Remove photo
              </button>
            </div>
          </div>
        )}

        <div className="field full">
          <label className="checkbox">
            <input
              id="permission"
              type="checkbox"
              checked={permissionGranted}
              onChange={(e) => setPermissionGranted(e.target.checked)}
              required
            />
            <span>
              I give Noah’s Crew permission to publish this sighting on the public community map. *
            </span>
          </label>
        </div>

        <div className="field full submit-row">
          <button
            className="btn"
            type="submit"
            disabled={submitting}
            id="submit-sign-btn"
          >
            {submitting
              ? 'Finding location & publishing...'
              : user
              ? 'Share sign on the map'
              : 'Sign in with Google & share sign'}
          </button>
          <p className="note">
            {!user
              ? 'You’ll be asked to sign in with Google to help keep our community map free of spam. Please avoid exact street addresses.'
              : 'Please avoid including exact home addresses or private personal details.'}
          </p>
        </div>
      </div>

      {errorMessage && (
        <div className="form-alert error" role="alert">
          <p>{errorMessage}</p>
          {needsStandaloneTab && (
            <a
              className="btn secondary"
              href={getStandaloneBrowserUrl()}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open in Browser to Sign In
            </a>
          )}
        </div>
      )}

      {statusMessage && (
        <div className="form-alert success" role="status" id="formMessage">
          <p>{statusMessage}</p>
          <a className="btn secondary small" href="#signs-map-panel">
            View on the map ↑
          </a>
        </div>
      )}

      <div className="disclaimer">
        <strong>Privacy &amp; community care:</strong> Sightings appear right away using
        approximate city/region pins only. Noah’s Crew monitors the map and removes spam or
        inappropriate submissions.
      </div>
    </form>
  );
}
