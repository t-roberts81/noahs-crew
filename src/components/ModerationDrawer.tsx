import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  db,
  getStandaloneBrowserUrl,
  handleFirestoreError,
  isAdminUser,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from '../firebase';
import { SIGN_BY_ID, type Inquiry, type Sighting, type SightingStatus } from '../types';
import { SignIcon } from './SignIcon';

interface ModerationDrawerProps {
  open: boolean;
  user: User | null;
  onClose: () => void;
}

type AdminTab = 'pending' | 'approved' | 'inquiries';

export function ModerationDrawer({ open, user, onClose }: ModerationDrawerProps) {
  const isAdmin = isAdminUser(user);
  const [activeTab, setActiveTab] = useState<AdminTab>('pending');
  const [allSightings, setAllSightings] = useState<Sighting[]>([]);
  const [mySightings, setMySightings] = useState<Sighting[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsStandaloneTab, setNeedsStandaloneTab] = useState(false);

  useEffect(() => {
    if (!open || !user) {
      setAllSightings([]);
      setMySightings([]);
      setInquiries([]);
      return;
    }

    const unsubscribers: Array<() => void> = [];

    if (isAdmin) {
      const unsubSightings = onSnapshot(
        collection(db, 'sightings'),
        (snap) => {
          const rows: Sighting[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Sighting, 'id'>),
          }));
          rows.sort(
            (a, b) =>
              (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
          setAllSightings(rows);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'sightings');
          } catch {
            // logged via handleFirestoreError
          }
        }
      );
      unsubscribers.push(unsubSightings);

      const unsubInquiries = onSnapshot(
        collection(db, 'inquiries'),
        (snap) => {
          const rows: Inquiry[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Inquiry, 'id'>),
          }));
          rows.sort(
            (a, b) =>
              (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
          setInquiries(rows);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'inquiries');
          } catch {
            // logged via handleFirestoreError
          }
        }
      );
      unsubscribers.push(unsubInquiries);
    } else {
      const mySightingsQ = query(
        collection(db, 'sightings'),
        where('ownerId', '==', user.uid)
      );
      const unsubMine = onSnapshot(
        mySightingsQ,
        (snap) => {
          const rows: Sighting[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Sighting, 'id'>),
          }));
          rows.sort(
            (a, b) =>
              (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
          setMySightings(rows);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'sightings');
          } catch {
            // logged via handleFirestoreError
          }
        }
      );
      unsubscribers.push(unsubMine);

      const myInquiriesQ = query(
        collection(db, 'inquiries'),
        where('ownerId', '==', user.uid)
      );
      const unsubMyInq = onSnapshot(
        myInquiriesQ,
        (snap) => {
          const rows: Inquiry[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Inquiry, 'id'>),
          }));
          rows.sort(
            (a, b) =>
              (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
          setInquiries(rows);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'inquiries');
          } catch {
            // logged via handleFirestoreError
          }
        }
      );
      unsubscribers.push(unsubMyInq);
    }

    return () => {
      unsubscribers.forEach((fn) => fn());
    };
  }, [open, user, isAdmin]);

  if (!open) return null;

  const handleSignIn = async () => {
    setAuthError(null);
    setNeedsStandaloneTab(false);
    const res = await signInWithGoogle();
    if (!res.user && res.errorMessage) {
      setAuthError(res.errorMessage);
      setNeedsStandaloneTab(res.needsStandaloneTab);
    }
  };

  const handleUpdateSightingStatus = async (
    sightingId: string,
    nextStatus: SightingStatus
  ) => {
    setBusyId(sightingId);
    try {
      await updateDoc(doc(db, 'sightings', sightingId), {
        status: nextStatus,
        reviewedAt: serverTimestamp(),
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `sightings/${sightingId}`);
      } catch {
        // logged
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSighting = async (sightingId: string) => {
    setBusyId(sightingId);
    try {
      await deleteDoc(doc(db, 'sightings', sightingId));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `sightings/${sightingId}`);
      } catch {
        // logged
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkInquiryReviewed = async (inquiryId: string) => {
    setBusyId(inquiryId);
    try {
      await updateDoc(doc(db, 'inquiries', inquiryId), { status: 'reviewed' });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `inquiries/${inquiryId}`);
      } catch {
        // logged
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteInquiry = async (inquiryId: string) => {
    setBusyId(inquiryId);
    try {
      await deleteDoc(doc(db, 'inquiries', inquiryId));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `inquiries/${inquiryId}`);
      } catch {
        // logged
      }
    } finally {
      setBusyId(null);
    }
  };

  const pendingSightings = allSightings.filter((s) => s.status === 'pending');
  const approvedSightings = allSightings.filter((s) => s.status === 'approved');
  const declinedSightings = allSightings.filter((s) => s.status === 'declined');

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Crew account and review portal"
      onClick={onClose}
    >
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <div className="kicker">{isAdmin ? 'Crew Review Portal' : 'Noah’s Crew Account'}</div>
            <h3>{isAdmin ? 'Submissions & Messages' : 'My Shared Moments'}</h3>
          </div>
          <button
            type="button"
            className="icon-close-btn"
            aria-label="Close portal"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="drawer-body">
          {!user ? (
            <div className="drawer-signin-card">
              <p>
                Sign in with Google to track the review status of your shared Signs of Noah—or, for
                Noah’s Crew organizers, to approve community sightings and read messages.
              </p>
              <button
                type="button"
                className="btn"
                onClick={handleSignIn}
                id="drawer-signin-btn"
              >
                Sign in with Google
              </button>
              {authError && (
                <div className="form-alert error" role="alert" style={{ marginTop: '14px' }}>
                  <p>{authError}</p>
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
            </div>
          ) : (
            <>
              <div className="account-strip">
                <div>
                  <strong>{user.displayName || 'Signed-in member'}</strong>
                  <span className="note" style={{ display: 'block' }}>
                    {user.email} {isAdmin ? '• Crew Admin' : ''}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn secondary small"
                  onClick={() => signOutUser()}
                >
                  Sign out
                </button>
              </div>

              {isAdmin ? (
                <>
                  <div className="drawer-tabs" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'pending'}
                      className={`drawer-tab ${activeTab === 'pending' ? 'active' : ''}`}
                      onClick={() => setActiveTab('pending')}
                    >
                      Pending ({pendingSightings.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'approved'}
                      className={`drawer-tab ${activeTab === 'approved' ? 'active' : ''}`}
                      onClick={() => setActiveTab('approved')}
                    >
                      Published ({approvedSightings.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'inquiries'}
                      className={`drawer-tab ${activeTab === 'inquiries' ? 'active' : ''}`}
                      onClick={() => setActiveTab('inquiries')}
                    >
                      Messages ({inquiries.length})
                    </button>
                  </div>

                  {activeTab === 'pending' && (
                    <div className="review-list">
                      {pendingSightings.length === 0 ? (
                        <p className="empty-state-note">
                          No sightings waiting for review right now.
                        </p>
                      ) : (
                        pendingSightings.map((item) => (
                          <article key={item.id} className="review-card">
                            <div className="review-card-top">
                              <span className="review-sign-pill">
                                <SignIcon type={item.signType} size={18} />
                                {SIGN_BY_ID[item.signType].label}
                              </span>
                              <span className="status-badge pending">Pending</span>
                            </div>
                            <h4>{item.locationLabel}</h4>
                            <p className="review-meta">
                              {item.sightingDate ? `Seen ${item.sightingDate} • ` : ''}
                              {item.displayName ? `By ${item.displayName}` : 'Anonymous'} • Approx.{' '}
                              {item.lat.toFixed(2)}, {item.lng.toFixed(2)}
                            </p>
                            {item.photoDataUrl && (
                              <img
                                src={item.photoDataUrl}
                                alt={`Sighting photo from ${item.locationLabel}`}
                                className="review-photo"
                              />
                            )}
                            <p className="review-story">{item.story}</p>
                            <div className="review-actions">
                              <button
                                type="button"
                                className="btn small"
                                disabled={busyId === item.id}
                                onClick={() => handleUpdateSightingStatus(item.id, 'approved')}
                              >
                                Approve &amp; publish
                              </button>
                              <button
                                type="button"
                                className="btn secondary small"
                                disabled={busyId === item.id}
                                onClick={() => handleUpdateSightingStatus(item.id, 'declined')}
                              >
                                Decline
                              </button>
                              <button
                                type="button"
                                className="btn-link-danger"
                                disabled={busyId === item.id}
                                onClick={() => handleDeleteSighting(item.id)}
                              >
                                Delete
                              </button>
                            </div>
                          </article>
                        ))
                      )}

                      {declinedSightings.length > 0 && (
                        <details className="declined-details">
                          <summary>Declined submissions ({declinedSightings.length})</summary>
                          <div className="review-list" style={{ marginTop: '12px' }}>
                            {declinedSightings.map((item) => (
                              <article key={item.id} className="review-card muted">
                                <div className="review-card-top">
                                  <strong>{item.locationLabel}</strong>
                                  <span className="status-badge declined">Declined</span>
                                </div>
                                <p className="review-story">{item.story}</p>
                                <div className="review-actions">
                                  <button
                                    type="button"
                                    className="btn secondary small"
                                    disabled={busyId === item.id}
                                    onClick={() => handleUpdateSightingStatus(item.id, 'approved')}
                                  >
                                    Approve instead
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-link-danger"
                                    disabled={busyId === item.id}
                                    onClick={() => handleDeleteSighting(item.id)}
                                  >
                                    Delete
                                  </button>
                                </div>
                              </article>
                            ))}
                          </div>
                        </details>
                      )}
                    </div>
                  )}

                  {activeTab === 'approved' && (
                    <div className="review-list">
                      {approvedSightings.length === 0 ? (
                        <p className="empty-state-note">
                          No approved sightings published on the map yet.
                        </p>
                      ) : (
                        approvedSightings.map((item) => (
                          <article key={item.id} className="review-card">
                            <div className="review-card-top">
                              <span className="review-sign-pill">
                                <SignIcon type={item.signType} size={18} />
                                {SIGN_BY_ID[item.signType].label}
                              </span>
                              <span className="status-badge approved">Published</span>
                            </div>
                            <h4>{item.locationLabel}</h4>
                            <p className="review-story">{item.story}</p>
                            <div className="review-actions">
                              <button
                                type="button"
                                className="btn secondary small"
                                disabled={busyId === item.id}
                                onClick={() => handleUpdateSightingStatus(item.id, 'pending')}
                              >
                                Move back to pending
                              </button>
                              <button
                                type="button"
                                className="btn-link-danger"
                                disabled={busyId === item.id}
                                onClick={() => handleDeleteSighting(item.id)}
                              >
                                Remove
                              </button>
                            </div>
                          </article>
                        ))
                      )}
                    </div>
                  )}

                  {activeTab === 'inquiries' && (
                    <div className="review-list">
                      {inquiries.length === 0 ? (
                        <p className="empty-state-note">No community messages yet.</p>
                      ) : (
                        inquiries.map((inq) => (
                          <article key={inq.id} className="review-card">
                            <div className="review-card-top">
                              <span className="review-sign-pill">{inq.topic}</span>
                              <span className={`status-badge ${inq.status === 'reviewed' ? 'approved' : 'pending'}`}>
                                {inq.status === 'reviewed' ? 'Reviewed' : 'New'}
                              </span>
                            </div>
                            <h4>{inq.name}</h4>
                            {inq.contactEmail && (
                              <p className="review-meta">Reply to: {inq.contactEmail}</p>
                            )}
                            <p className="review-story">{inq.message}</p>
                            <div className="review-actions">
                              {inq.status !== 'reviewed' && (
                                <button
                                  type="button"
                                  className="btn small"
                                  disabled={busyId === inq.id}
                                  onClick={() => handleMarkInquiryReviewed(inq.id)}
                                >
                                  Mark reviewed
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn-link-danger"
                                disabled={busyId === inq.id}
                                onClick={() => handleDeleteInquiry(inq.id)}
                              >
                                Delete
                              </button>
                            </div>
                          </article>
                        ))
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="review-list">
                  <h4 className="drawer-subheading">Your shared Signs of Noah</h4>
                  {mySightings.length === 0 ? (
                    <p className="empty-state-note">
                      You haven’t shared a Sign of Noah yet. Use the form on the page anytime you
                      spot a whale, teddy bear, cardinal, rainbow, or fox.
                    </p>
                  ) : (
                    mySightings.map((item) => (
                      <article key={item.id} className="review-card">
                        <div className="review-card-top">
                          <span className="review-sign-pill">
                            <SignIcon type={item.signType} size={18} />
                            {SIGN_BY_ID[item.signType].label}
                          </span>
                          <span className={`status-badge ${item.status}`}>
                            {item.status === 'approved'
                              ? 'Published'
                              : item.status === 'declined'
                              ? 'Not published'
                              : 'Pending review'}
                          </span>
                        </div>
                        <h4>{item.locationLabel}</h4>
                        <p className="review-story">{item.story}</p>
                        {item.status === 'pending' && (
                          <div className="review-actions">
                            <button
                              type="button"
                              className="btn-link-danger"
                              disabled={busyId === item.id}
                              onClick={() => handleDeleteSighting(item.id)}
                            >
                              Withdraw submission
                            </button>
                          </div>
                        )}
                      </article>
                    ))
                  )}

                  {inquiries.length > 0 && (
                    <>
                      <h4 className="drawer-subheading" style={{ marginTop: '20px' }}>
                        Your sent messages
                      </h4>
                      {inquiries.map((inq) => (
                        <article key={inq.id} className="review-card">
                          <div className="review-card-top">
                            <span className="review-sign-pill">{inq.topic}</span>
                            <span className={`status-badge ${inq.status === 'reviewed' ? 'approved' : 'pending'}`}>
                              {inq.status === 'reviewed' ? 'Reviewed' : 'Sent'}
                            </span>
                          </div>
                          <p className="review-story">{inq.message}</p>
                        </article>
                      ))}
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
