import React, { useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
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
import {
  NEWS_CATEGORY_META,
  SIGN_BY_ID,
  type BlockedUser,
  type Inquiry,
  type NewsCategory,
  type NewsPost,
  type Sighting,
  type SightingStatus,
} from '../types';
import { SignIcon } from './SignIcon';
import { resizeImageToDataUrl } from '../utils/imageResize';
import { useDialogAccessibility } from '../utils/useDialogAccessibility';

export type AdminTab = 'map' | 'news' | 'inquiries';

interface ModerationDrawerProps {
  open: boolean;
  user: User | null;
  initialTab?: AdminTab;
  /** News post id to open in the editor (deep link from the weekly digest email). */
  reviewPostId?: string | null;
  onReviewHandled?: () => void;
  onClose: () => void;
}

export function ModerationDrawer({
  open,
  user,
  initialTab = 'map',
  reviewPostId = null,
  onReviewHandled,
  onClose,
}: ModerationDrawerProps) {
  const isAdmin = isAdminUser(user);
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [allSightings, setAllSightings] = useState<Sighting[]>([]);
  const [mySightings, setMySightings] = useState<Sighting[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [newsPosts, setNewsPosts] = useState<NewsPost[]>([]);
  const [newsLoaded, setNewsLoaded] = useState(false);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsStandaloneTab, setNeedsStandaloneTab] = useState(false);

  // Admin News composer state
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [newsCategory, setNewsCategory] = useState<NewsCategory>('update');
  const [newsTitle, setNewsTitle] = useState('');
  const [newsDate, setNewsDate] = useState('');
  const [newsLocation, setNewsLocation] = useState('');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsBody, setNewsBody] = useState('');
  const [newsPhotoUrl, setNewsPhotoUrl] = useState('');
  const [newsPhotoCaption, setNewsPhotoCaption] = useState('');
  const [newsPublished, setNewsPublished] = useState(true);
  const [newsSaving, setNewsSaving] = useState(false);
  const [newsFeedback, setNewsFeedback] = useState<string | null>(null);
  const [newsError, setNewsError] = useState<string | null>(null);
  const newsPhotoRef = useRef<HTMLInputElement | null>(null);
  const drawerBodyRef = useRef<HTMLDivElement | null>(null);
  const drawerPanelRef = useDialogAccessibility(open, onClose);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setConfirmKey(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open || !user) {
      setAllSightings([]);
      setMySightings([]);
      setBlockedUsers([]);
      setNewsPosts([]);
      setNewsLoaded(false);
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

      const unsubBlocked = onSnapshot(
        collection(db, 'blockedUsers'),
        (snap) => {
          const rows: BlockedUser[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<BlockedUser, 'id'>),
          }));
          rows.sort(
            (a, b) =>
              (b.blockedAt?.toMillis?.() ?? 0) - (a.blockedAt?.toMillis?.() ?? 0)
          );
          setBlockedUsers(rows);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'blockedUsers');
          } catch {
            // logged via handleFirestoreError
          }
        }
      );
      unsubscribers.push(unsubBlocked);

      const unsubNews = onSnapshot(
        collection(db, 'news'),
        (snap) => {
          const rows: NewsPost[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NewsPost, 'id'>),
          }));
          rows.sort(
            (a, b) =>
              (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
          setNewsPosts(rows);
          setNewsLoaded(true);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'news');
          } catch {
            // logged via handleFirestoreError
          }
        }
      );
      unsubscribers.push(unsubNews);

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

  // Deep link from the weekly digest: open the requested draft in the editor.
  useEffect(() => {
    if (!open || !reviewPostId || !isAdmin || !newsLoaded) return;
    setActiveTab('news');
    const post = newsPosts.find((p) => p.id === reviewPostId);
    if (post) {
      setEditingPostId(post.id);
      setNewsCategory(post.category);
      setNewsTitle(post.title);
      setNewsDate(post.eventDate);
      setNewsLocation(post.eventLocation);
      setNewsSummary(post.summary);
      setNewsBody(post.body);
      setNewsPhotoUrl(post.photoDataUrl);
      setNewsPhotoCaption(post.photoCaption);
      setNewsPublished(true);
      setNewsError(null);
      setNewsFeedback(
        post.published
          ? 'This post is already live. Any changes you save will update it.'
          : 'Reviewing a draft from the weekly stillbirth news digest. Edit anything below, then click “Save & publish” (or uncheck Publish to keep it as a draft).'
      );
    } else {
      setNewsFeedback(null);
      setNewsError('That digest draft could not be found. It may have already been deleted.');
    }
    onReviewHandled?.();
  }, [open, reviewPostId, isAdmin, newsLoaded, newsPosts, onReviewHandled]);

  if (!open) return null;

  const resetNewsForm = () => {
    setEditingPostId(null);
    setNewsCategory('update');
    setNewsTitle('');
    setNewsDate('');
    setNewsLocation('');
    setNewsSummary('');
    setNewsBody('');
    setNewsPhotoUrl('');
    setNewsPhotoCaption('');
    setNewsPublished(true);
    setNewsError(null);
    if (newsPhotoRef.current) newsPhotoRef.current.value = '';
  };

  const startEditPost = (post: NewsPost) => {
    setEditingPostId(post.id);
    setNewsCategory(post.category);
    setNewsTitle(post.title);
    setNewsDate(post.eventDate);
    setNewsLocation(post.eventLocation);
    setNewsSummary(post.summary);
    setNewsBody(post.body);
    setNewsPhotoUrl(post.photoDataUrl);
    setNewsPhotoCaption(post.photoCaption);
    setNewsPublished(post.published);
    setNewsFeedback(null);
    setNewsError(null);
    drawerBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNewsPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setNewsError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setNewsPhotoUrl('');
      return;
    }
    if (!file.type.startsWith('image/')) {
      setNewsError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setNewsPhotoUrl(dataUrl);
    } catch (err) {
      setNewsError(err instanceof Error ? err.message : 'Unable to prepare photo.');
    }
  };

  const handleSaveNewsPost = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    setNewsError(null);
    setNewsFeedback(null);

    const trimmedTitle = newsTitle.trim();
    const trimmedSummary = newsSummary.trim();
    const trimmedBody = newsBody.trim();
    const trimmedLocation = newsLocation.trim();
    const trimmedCaption = newsPhotoCaption.trim();

    if (trimmedTitle.length < 3 || trimmedTitle.length > 140) {
      setNewsError('Headline must be between 3 and 140 characters.');
      return;
    }
    if (trimmedSummary.length < 5 || trimmedSummary.length > 320) {
      setNewsError('Short summary must be between 5 and 320 characters.');
      return;
    }
    if (trimmedBody.length < 10 || trimmedBody.length > 6000) {
      setNewsError('Full story or details must be between 10 and 6000 characters.');
      return;
    }

    setNewsSaving(true);
    try {
      if (editingPostId) {
        try {
          await updateDoc(doc(db, 'news', editingPostId), {
            category: newsCategory,
            title: trimmedTitle,
            summary: trimmedSummary,
            body: trimmedBody,
            eventDate: newsDate.trim(),
            eventLocation: trimmedLocation.slice(0, 120),
            photoDataUrl: newsPhotoUrl,
            photoCaption: trimmedCaption.slice(0, 180),
            published: newsPublished,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `news/${editingPostId}`);
        }
        resetNewsForm();
        setNewsFeedback('Post updated.');
      } else {
        try {
          await addDoc(collection(db, 'news'), {
            category: newsCategory,
            title: trimmedTitle,
            summary: trimmedSummary,
            body: trimmedBody,
            eventDate: newsDate.trim(),
            eventLocation: trimmedLocation.slice(0, 120),
            photoDataUrl: newsPhotoUrl,
            photoCaption: trimmedCaption.slice(0, 180),
            published: newsPublished,
            authorId: user.uid,
            authorName: 'Noah’s Crew',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'news');
        }
        resetNewsForm();
        setNewsFeedback(
          newsPublished
            ? 'Published to Recent News & Events.'
            : 'Saved privately as a draft.'
        );
      }
    } catch (err) {
      setNewsError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Could not save the post right now. Please try again.'
      );
    } finally {
      setNewsSaving(false);
    }
  };

  const handleTogglePublishPost = async (post: NewsPost) => {
    setBusyId(post.id);
    try {
      await updateDoc(doc(db, 'news', post.id), {
        published: !post.published,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `news/${post.id}`);
      } catch {
        // logged
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteNewsPost = async (postId: string) => {
    setBusyId(postId);
    try {
      await deleteDoc(doc(db, 'news', postId));
      if (editingPostId === postId) resetNewsForm();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `news/${postId}`);
      } catch {
        // logged
      }
    } finally {
      setBusyId(null);
    }
  };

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

  const handleRemoveAndBlock = async (item: Sighting) => {
    if (!user || !isAdmin || item.ownerId === user.uid) return;
    setBusyId(item.id);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'sightings', item.id));
      // Skip if another admin already blocked this account (blockedBy is immutable).
      if (!blockedUsers.some((b) => b.id === item.ownerId)) {
        batch.set(doc(db, 'blockedUsers', item.ownerId), {
          reason: `Removed sighting from ${item.locationLabel}`.slice(0, 200),
          blockedBy: user.uid,
          blockedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `blockedUsers/${item.ownerId}`);
      } catch {
        // logged
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleUnblockUser = async (blockedUid: string) => {
    setBusyId(blockedUid);
    try {
      await deleteDoc(doc(db, 'blockedUsers', blockedUid));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `blockedUsers/${blockedUid}`);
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

  const liveSightings = allSightings.filter((s) => s.status === 'approved');
  const hiddenSightings = allSightings.filter((s) => s.status !== 'approved');
  const unreadInquiryCount = inquiries.filter((inq) => inq.status !== 'reviewed').length;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Crew account and moderation portal"
      onClick={onClose}
    >
      <div
        className="drawer-panel"
        ref={drawerPanelRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-header">
          <div>
            <div className="kicker">{isAdmin ? 'Crew Admin Portal' : 'Noah’s Crew Account'}</div>
            <h3>{isAdmin ? 'Map Posts, News & Messages' : 'My Shared Moments'}</h3>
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

        <div className="drawer-body" ref={drawerBodyRef}>
          {!user ? (
            <div className="drawer-signin-card">
              <p>
                Sign in with Google to view or remove Signs of Noah you’ve shared—or, for Noah’s
                Crew organizers, to moderate map posts, block spam accounts, publish news &amp;
                events, and read messages.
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
                      aria-selected={activeTab === 'map'}
                      className={`drawer-tab ${activeTab === 'map' ? 'active' : ''}`}
                      onClick={() => {
                        setActiveTab('map');
                        setConfirmKey(null);
                      }}
                    >
                      Map Posts ({liveSightings.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'news'}
                      className={`drawer-tab ${activeTab === 'news' ? 'active' : ''}`}
                      onClick={() => {
                        setActiveTab('news');
                        setConfirmKey(null);
                      }}
                    >
                      News ({newsPosts.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'inquiries'}
                      className={`drawer-tab ${activeTab === 'inquiries' ? 'active' : ''}`}
                      onClick={() => {
                        setActiveTab('inquiries');
                        setConfirmKey(null);
                      }}
                    >
                      Messages ({inquiries.length})
                      {unreadInquiryCount > 0 && (
                        <span className="nav-badge" aria-label={`${unreadInquiryCount} new`}>
                          {unreadInquiryCount}
                        </span>
                      )}
                    </button>
                  </div>

                  {activeTab === 'map' && (
                    <div className="review-list">
                      {liveSightings.length === 0 ? (
                        <p className="empty-state-note">
                          No sightings posted on the map yet. New sightings appear here
                          automatically so you can remove spam or block accounts anytime.
                        </p>
                      ) : (
                        liveSightings.map((item) => (
                          <article key={item.id} className="review-card">
                            <div className="review-card-top">
                              <span className="review-sign-pill">
                                <SignIcon type={item.signType} size={18} decorative />
                                {SIGN_BY_ID[item.signType].label}
                              </span>
                              <span className="status-badge approved">Live on Map</span>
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
                                className="btn secondary small"
                                disabled={busyId === item.id}
                                onClick={() => handleUpdateSightingStatus(item.id, 'declined')}
                              >
                                Hide
                              </button>
                              {confirmKey === `del-sighting-${item.id}` ? (
                                <span className="confirm-inline">
                                  <button
                                    type="button"
                                    className="btn accent-btn small"
                                    disabled={busyId === item.id}
                                    onClick={() => {
                                      setConfirmKey(null);
                                      void handleDeleteSighting(item.id);
                                    }}
                                  >
                                    Confirm delete
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-link-subtle"
                                    onClick={() => setConfirmKey(null)}
                                  >
                                    Cancel
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className="btn-link-danger"
                                  disabled={busyId === item.id}
                                  onClick={() => setConfirmKey(`del-sighting-${item.id}`)}
                                >
                                  Delete
                                </button>
                              )}
                              {item.ownerId !== user.uid &&
                                (confirmKey === `block-${item.id}` ? (
                                  <span className="confirm-inline">
                                    <button
                                      type="button"
                                      className="btn accent-btn small"
                                      disabled={busyId === item.id}
                                      onClick={() => {
                                        setConfirmKey(null);
                                        void handleRemoveAndBlock(item);
                                      }}
                                    >
                                      Confirm remove &amp; block
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-link-subtle"
                                      onClick={() => setConfirmKey(null)}
                                    >
                                      Cancel
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn-link-danger"
                                    disabled={busyId === item.id}
                                    onClick={() => setConfirmKey(`block-${item.id}`)}
                                  >
                                    Remove &amp; block account
                                  </button>
                                ))}
                            </div>
                          </article>
                        ))
                      )}

                      {hiddenSightings.length > 0 && (
                        <details className="declined-details">
                          <summary>Hidden or pending posts ({hiddenSightings.length})</summary>
                          <div className="review-list" style={{ marginTop: '12px' }}>
                            {hiddenSightings.map((item) => (
                              <article key={item.id} className="review-card muted">
                                <div className="review-card-top">
                                  <strong>{item.locationLabel}</strong>
                                  <span className="status-badge declined">{item.status}</span>
                                </div>
                                <p className="review-story">{item.story}</p>
                                <div className="review-actions">
                                  <button
                                    type="button"
                                    className="btn secondary small"
                                    disabled={busyId === item.id}
                                    onClick={() => handleUpdateSightingStatus(item.id, 'approved')}
                                  >
                                    Restore to map
                                  </button>
                                  {confirmKey === `del-hidden-${item.id}` ? (
                                    <span className="confirm-inline">
                                      <button
                                        type="button"
                                        className="btn accent-btn small"
                                        disabled={busyId === item.id}
                                        onClick={() => {
                                          setConfirmKey(null);
                                          void handleDeleteSighting(item.id);
                                        }}
                                      >
                                        Confirm delete
                                      </button>
                                      <button
                                        type="button"
                                        className="btn-link-subtle"
                                        onClick={() => setConfirmKey(null)}
                                      >
                                        Cancel
                                      </button>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      className="btn-link-danger"
                                      disabled={busyId === item.id}
                                      onClick={() => setConfirmKey(`del-hidden-${item.id}`)}
                                    >
                                      Delete
                                    </button>
                                  )}
                                </div>
                              </article>
                            ))}
                          </div>
                        </details>
                      )}

                      {blockedUsers.length > 0 && (
                        <details className="declined-details blocked-users-box">
                          <summary>Blocked accounts ({blockedUsers.length})</summary>
                          <div className="review-list" style={{ marginTop: '12px' }}>
                            {blockedUsers.map((entry) => (
                              <article key={entry.id} className="review-card muted">
                                <div className="review-card-top">
                                  <strong>Account {entry.id.slice(0, 10)}…</strong>
                                  <span className="status-badge declined">Blocked</span>
                                </div>
                                {entry.reason && <p className="review-meta">{entry.reason}</p>}
                                <div className="review-actions">
                                  <button
                                    type="button"
                                    className="btn secondary small"
                                    disabled={busyId === entry.id}
                                    onClick={() => handleUnblockUser(entry.id)}
                                  >
                                    Unblock
                                  </button>
                                </div>
                              </article>
                            ))}
                          </div>
                        </details>
                      )}
                    </div>
                  )}

                  {activeTab === 'news' && (
                    <div className="review-list">
                      <form className="news-composer" onSubmit={handleSaveNewsPost} noValidate>
                        <div className="news-composer-head">
                          <h4>{editingPostId ? 'Edit news post' : 'Post news, story, or event'}</h4>
                          {editingPostId && (
                            <button
                              type="button"
                              className="btn-link-subtle"
                              onClick={resetNewsForm}
                            >
                              Cancel edit
                            </button>
                          )}
                        </div>

                        <div className="composer-fields">
                          <div className="field">
                            <label htmlFor="newsCategory">Category</label>
                            <select
                              id="newsCategory"
                              value={newsCategory}
                              onChange={(e) => setNewsCategory(e.target.value as NewsCategory)}
                            >
                              <option value="update">Update</option>
                              <option value="story">Shared Story</option>
                              <option value="event">Upcoming Event</option>
                            </select>
                          </div>

                          <div className="field">
                            <label htmlFor="newsTitle">Headline *</label>
                            <input
                              id="newsTitle"
                              type="text"
                              maxLength={140}
                              required
                              value={newsTitle}
                              onChange={(e) => setNewsTitle(e.target.value)}
                              placeholder="Example: Annual Remembrance Walk in October"
                            />
                          </div>

                          <div className="composer-row">
                            <div className="field">
                              <label htmlFor="newsDate">Date (optional)</label>
                              <input
                                id="newsDate"
                                type="date"
                                value={newsDate}
                                onChange={(e) => setNewsDate(e.target.value)}
                              />
                            </div>
                            <div className="field">
                              <label htmlFor="newsLocation">Location (optional)</label>
                              <input
                                id="newsLocation"
                                type="text"
                                maxLength={120}
                                value={newsLocation}
                                onChange={(e) => setNewsLocation(e.target.value)}
                                placeholder="City or venue"
                              />
                            </div>
                          </div>

                          <div className="field">
                            <label htmlFor="newsSummary">Short summary *</label>
                            <input
                              id="newsSummary"
                              type="text"
                              maxLength={320}
                              required
                              value={newsSummary}
                              onChange={(e) => setNewsSummary(e.target.value)}
                              placeholder="One or two sentences shown on the card"
                            />
                          </div>

                          <div className="field">
                            <label htmlFor="newsBody">Full story or event details *</label>
                            <textarea
                              id="newsBody"
                              maxLength={6000}
                              required
                              value={newsBody}
                              onChange={(e) => setNewsBody(e.target.value)}
                              placeholder="Share the full update, story, or event schedule..."
                            />
                          </div>

                          <div className="field">
                            <label htmlFor="newsPhoto">Photo (optional)</label>
                            <input
                              ref={newsPhotoRef}
                              id="newsPhoto"
                              type="file"
                              accept="image/*"
                              onChange={handleNewsPhotoChange}
                            />
                          </div>

                          {newsPhotoUrl && (
                            <div className="photo-preview-card">
                              <img src={newsPhotoUrl} alt="News photo preview" />
                              <div style={{ flex: 1 }}>
                                <input
                                  type="text"
                                  maxLength={180}
                                  value={newsPhotoCaption}
                                  onChange={(e) => setNewsPhotoCaption(e.target.value)}
                                  placeholder="Optional photo caption"
                                  style={{ marginBottom: '8px' }}
                                />
                                <button
                                  type="button"
                                  className="btn-link-danger"
                                  onClick={() => {
                                    setNewsPhotoUrl('');
                                    setNewsPhotoCaption('');
                                    if (newsPhotoRef.current) newsPhotoRef.current.value = '';
                                  }}
                                >
                                  Remove photo
                                </button>
                              </div>
                            </div>
                          )}

                          <label className="checkbox">
                            <input
                              type="checkbox"
                              checked={newsPublished}
                              onChange={(e) => setNewsPublished(e.target.checked)}
                            />
                            <span>Publish immediately on the Recent News section</span>
                          </label>

                          <button
                            type="submit"
                            className="btn small"
                            disabled={newsSaving}
                            id="save-news-post-btn"
                          >
                            {newsSaving
                              ? 'Saving...'
                              : editingPostId
                              ? newsPublished
                                ? 'Save & publish'
                                : 'Save as draft'
                              : newsPublished
                              ? 'Publish post'
                              : 'Save draft'}
                          </button>

                          {newsError && (
                            <div className="form-alert error" role="alert">
                              {newsError}
                            </div>
                          )}
                          {newsFeedback && (
                            <div className="form-alert success" role="status">
                              {newsFeedback}
                            </div>
                          )}
                        </div>
                      </form>

                      <h4 className="drawer-subheading" style={{ marginTop: '10px' }}>
                        All posts ({newsPosts.length})
                      </h4>

                      {newsPosts.length === 0 ? (
                        <p className="empty-state-note">
                          No news posts yet. Use the form above to publish your first update,
                          story, or upcoming event.
                        </p>
                      ) : (
                        newsPosts.map((post) => (
                          <article key={post.id} className="review-card">
                            <div className="review-card-top">
                              <span className="review-sign-pill">
                                {NEWS_CATEGORY_META[post.category].label}
                              </span>
                              <span
                                className={`status-badge ${post.published ? 'approved' : 'pending'}`}
                              >
                                {post.published ? 'Published' : 'Draft'}
                              </span>
                            </div>
                            <h4>{post.title}</h4>
                            {(post.eventDate || post.eventLocation) && (
                              <p className="review-meta">
                                {[post.eventDate, post.eventLocation].filter(Boolean).join(' • ')}
                              </p>
                            )}
                            {post.photoDataUrl && (
                              <img
                                src={post.photoDataUrl}
                                alt={post.photoCaption || post.title}
                                className="review-photo"
                              />
                            )}
                            <p className="review-story">{post.summary}</p>
                            <div className="review-actions">
                              <button
                                type="button"
                                className="btn secondary small"
                                onClick={() => startEditPost(post)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn secondary small"
                                disabled={busyId === post.id}
                                onClick={() => handleTogglePublishPost(post)}
                              >
                                {post.published ? 'Unpublish' : 'Publish'}
                              </button>
                              {confirmKey === `del-news-${post.id}` ? (
                                <span className="confirm-inline">
                                  <button
                                    type="button"
                                    className="btn accent-btn small"
                                    disabled={busyId === post.id}
                                    onClick={() => {
                                      setConfirmKey(null);
                                      void handleDeleteNewsPost(post.id);
                                    }}
                                  >
                                    Confirm delete
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-link-subtle"
                                    onClick={() => setConfirmKey(null)}
                                  >
                                    Cancel
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className="btn-link-danger"
                                  disabled={busyId === post.id}
                                  onClick={() => setConfirmKey(`del-news-${post.id}`)}
                                >
                                  Delete
                                </button>
                              )}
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
                              <span
                                className={`status-badge ${
                                  inq.status === 'reviewed' ? 'approved' : 'pending'
                                }`}
                              >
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
                              {confirmKey === `del-inq-${inq.id}` ? (
                                <span className="confirm-inline">
                                  <button
                                    type="button"
                                    className="btn accent-btn small"
                                    disabled={busyId === inq.id}
                                    onClick={() => {
                                      setConfirmKey(null);
                                      void handleDeleteInquiry(inq.id);
                                    }}
                                  >
                                    Confirm delete
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-link-subtle"
                                    onClick={() => setConfirmKey(null)}
                                  >
                                    Cancel
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className="btn-link-danger"
                                  disabled={busyId === inq.id}
                                  onClick={() => setConfirmKey(`del-inq-${inq.id}`)}
                                >
                                  Delete
                                </button>
                              )}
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
                            <SignIcon type={item.signType} size={18} decorative />
                            {SIGN_BY_ID[item.signType].label}
                          </span>
                          <span className={`status-badge ${item.status}`}>
                            {item.status === 'approved'
                              ? 'Live on Map'
                              : item.status === 'declined'
                              ? 'Hidden'
                              : 'Pending'}
                          </span>
                        </div>
                        <h4>{item.locationLabel}</h4>
                        <p className="review-story">{item.story}</p>
                        <div className="review-actions">
                          {confirmKey === `del-mine-${item.id}` ? (
                            <span className="confirm-inline">
                              <button
                                type="button"
                                className="btn accent-btn small"
                                disabled={busyId === item.id}
                                onClick={() => {
                                  setConfirmKey(null);
                                  void handleDeleteSighting(item.id);
                                }}
                              >
                                Confirm removal
                              </button>
                              <button
                                type="button"
                                className="btn-link-subtle"
                                onClick={() => setConfirmKey(null)}
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="btn-link-danger"
                              disabled={busyId === item.id}
                              onClick={() => setConfirmKey(`del-mine-${item.id}`)}
                            >
                              Remove my post
                            </button>
                          )}
                        </div>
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
                            <span
                              className={`status-badge ${
                                inq.status === 'reviewed' ? 'approved' : 'pending'
                              }`}
                            >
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
