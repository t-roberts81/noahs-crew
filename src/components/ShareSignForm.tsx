import React, { useRef, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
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

interface ShareSignFormProps {
  user: User | null;
  draftCoords: { lat: number; lng: number } | null;
  onRequestPickOnMap: () => void;
  onClearDraftCoords: () => void;
  onSubmitted?: () => void;
}

const MAX_PHOTO_DATA_URL_LENGTH = 340000;

async function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Please choose a valid image file (JPEG, PNG, or WebP).'));
      img.onload = () => {
        const maxSide = 960;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Your browser could not prepare the image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let quality = 0.78;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > MAX_PHOTO_DATA_URL_LENGTH && quality > 0.35) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > MAX_PHOTO_DATA_URL_LENGTH) {
          reject(new Error('That image is still too large after resizing. Please choose a smaller photo.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ShareSignForm({
  user,
  draftCoords,
  onRequestPickOnMap,
  onClearDraftCoords,
  onSubmitted,
}: ShareSignFormProps) {
  const [signType, setSignType] = useState<SignType | ''>('');
  const [sightingDate, setSightingDate] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [story, setStory] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [permissionGranted, setPermissionGranted] = useState(false);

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
    if (!draftCoords) {
      setErrorMessage(
        'Please drop an approximate pin on the community map above so your approved sign can appear in the right area.'
      );
      onRequestPickOnMap();
      return;
    }
    if (!permissionGranted) {
      setErrorMessage('Please confirm permission for Noah’s Crew to review your submission.');
      return;
    }

    setSubmitting(true);
    try {
      let currentUser = auth.currentUser || user;
      if (!currentUser) {
        const authResult = await signInWithGoogle();
        if (!authResult.user) {
          setNeedsStandaloneTab(authResult.needsStandaloneTab);
          setErrorMessage(
            authResult.errorMessage ||
              'Please sign in with Google to submit your sign for review.'
          );
          setSubmitting(false);
          return;
        }
        currentUser = authResult.user;
      }

      const payload = {
        signType,
        sightingDate: sightingDate.trim(),
        locationLabel: trimmedLocation,
        lat: draftCoords.lat,
        lng: draftCoords.lng,
        story: trimmedStory,
        displayName: displayName.trim().slice(0, 80),
        photoDataUrl,
        permissionGranted: true,
        status: 'pending' as const,
        ownerId: currentUser.uid,
        createdAt: serverTimestamp(),
      };

      try {
        await addDoc(collection(db, 'sightings'), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'sightings');
      }

      setSignType('');
      setSightingDate('');
      setLocationLabel('');
      setStory('');
      setDisplayName('');
      setPhotoDataUrl('');
      setPermissionGranted(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      onClearDraftCoords();

      setStatusMessage(
        'Thank you for sharing this moment. Your Sign of Noah has been received and will appear on the community map once reviewed by Noah’s Crew.'
      );
      onSubmitted?.();
    } catch (err) {
      setErrorMessage(
        err instanceof Error && err.message.startsWith('{')
          ? 'We could not save your submission right now. Please sign in and try again.'
          : err instanceof Error
          ? err.message
          : 'Unable to submit your sign right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="form-wrap" id="signForm" onSubmit={handleSubmit} noValidate>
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
                    <SignIcon type={sign.id} size={28} />
                  </span>
                  <span className="sign-picker-label">{sign.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="field">
          <label htmlFor="location">Where did you see it? (City, State or Country) *</label>
          <input
            id="location"
            type="text"
            maxLength={120}
            required
            value={locationLabel}
            onChange={(e) => setLocationLabel(e.target.value)}
            placeholder="Example: Worcester, Massachusetts"
          />
        </div>

        <div className="field">
          <label htmlFor="sightingDate">When did you see it?</label>
          <input
            id="sightingDate"
            type="date"
            value={sightingDate}
            onChange={(e) => setSightingDate(e.target.value)}
          />
        </div>

        <div className="field full">
          <label>Approximate map pin *</label>
          <div className={`map-pin-picker-box ${draftCoords ? 'has-pin' : ''}`}>
            <div>
              {draftCoords ? (
                <>
                  <strong>Approximate area pinned</strong>
                  <span className="note" style={{ display: 'block' }}>
                    Coordinates: {draftCoords.lat.toFixed(2)}, {draftCoords.lng.toFixed(2)} (rounded
                    to general area for privacy)
                  </span>
                </>
              ) : (
                <>
                  <strong>Mark your general area on the map</strong>
                  <span className="note" style={{ display: 'block' }}>
                    Click below to drop an approximate city or region pin on the Signs of Noah map
                    above.
                  </span>
                </>
              )}
            </div>
            <div className="pin-box-actions">
              <button
                type="button"
                className="btn secondary"
                onClick={onRequestPickOnMap}
                id="form-pick-map-btn"
              >
                {draftCoords ? 'Move pin on map' : 'Pick spot on map'}
              </button>
              {draftCoords && (
                <button
                  type="button"
                  className="btn-link-subtle"
                  onClick={onClearDraftCoords}
                >
                  Clear
                </button>
              )}
            </div>
          </div>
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
          <label htmlFor="yourName">Your name or initials (optional, shown if approved)</label>
          <input
            id="yourName"
            type="text"
            maxLength={80}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="First name, initials, or leave blank"
          />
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
          <span className="note">Automatically resized for sharing; reviewed before publication.</span>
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
              I give Noah’s Crew permission to review this submission for possible publication on
              the community map. I understand it will not appear publicly unless approved. *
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
              ? 'Submitting...'
              : user
              ? 'Submit your sign for review'
              : 'Sign in with Google & submit sign'}
          </button>
          <p className="note">
            Please avoid including exact home addresses or private personal details.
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
          {statusMessage}
        </div>
      )}

      <div className="disclaimer">
        <strong>Privacy &amp; review note:</strong> Every submission is personally reviewed by
        Noah’s Crew before appearing on the public map. Public pins show approximate locations only.
      </div>
    </form>
  );
}
