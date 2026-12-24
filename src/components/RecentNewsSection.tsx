import React, { useMemo, useState } from 'react';
import {
  NEWS_CATEGORY_META,
  type NewsCategory,
  type NewsPost,
} from '../types';
import { trackEvent } from '../utils/analytics';
import { useDialogAccessibility } from '../utils/useDialogAccessibility';

interface RecentNewsSectionProps {
  posts: NewsPost[];
  isAdmin: boolean;
  onOpenNewsComposer: () => void;
}

function formatNewsDate(dateStr?: string, fallbackMs?: number): string {
  if (dateStr) {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        });
      }
    }
  }
  if (fallbackMs) {
    return new Date(fallbackMs).toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return '';
}

const URL_PATTERN = /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/g;

/** Render plain text with http(s) URLs turned into safe external links. */
function linkify(text: string): React.ReactNode[] {
  return text.split(URL_PATTERN).map((part, idx) =>
    idx % 2 === 1 ? (
      <a key={idx} href={part} target="_blank" rel="noopener noreferrer nofollow">
        {part}
      </a>
    ) : (
      part
    )
  );
}

export function RecentNewsSection({
  posts,
  isAdmin,
  onOpenNewsComposer,
}: RecentNewsSectionProps) {
  const [categoryFilter, setCategoryFilter] = useState<NewsCategory | 'all'>('all');
  const [activePost, setActivePost] = useState<NewsPost | null>(null);
  const modalRef = useDialogAccessibility(Boolean(activePost), () => setActivePost(null));

  const filteredPosts = useMemo(() => {
    if (categoryFilter === 'all') return posts;
    return posts.filter((p) => p.category === categoryFilter);
  }, [posts, categoryFilter]);

  const categories: Array<{ id: NewsCategory | 'all'; label: string; count: number }> = [
    { id: 'all', label: 'All posts', count: posts.length },
    {
      id: 'update',
      label: 'Updates',
      count: posts.filter((p) => p.category === 'update').length,
    },
    {
      id: 'story',
      label: 'Stories',
      count: posts.filter((p) => p.category === 'story').length,
    },
    {
      id: 'event',
      label: 'Upcoming Events',
      count: posts.filter((p) => p.category === 'event').length,
    },
  ];

  return (
    <section id="news" className="section section-warm">
      <div className="container">
        <div className="news-section-header">
          <div className="news-heading-copy">
            <div className="kicker">Community journal</div>
            <h2>Recent News &amp; Events</h2>
            <p className="lead">
              Updates from Noah’s Crew, shared stories from our community, and upcoming
              remembrance gatherings and awareness events.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              className="btn"
              onClick={onOpenNewsComposer}
              id="open-news-composer-btn"
            >
              + Post update or event
            </button>
          )}
        </div>

        {posts.length > 0 && (
          <div className="news-filter-bar" role="toolbar" aria-label="Filter recent news">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                aria-pressed={categoryFilter === cat.id}
                className={`filter-chip ${categoryFilter === cat.id ? 'active' : ''}`}
                onClick={() => setCategoryFilter(cat.id)}
              >
                {cat.label} ({cat.count})
              </button>
            ))}
          </div>
        )}

        {filteredPosts.length === 0 ? (
          <div className="news-empty-card">
            <div className="news-empty-icon" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                width="28"
                height="28"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
                <path d="M18 14h-8" />
                <path d="M15 18h-5" />
                <path d="M10 6h8v4h-8V6Z" />
              </svg>
            </div>
            <h3>
              {posts.length === 0
                ? 'Community updates & events coming soon'
                : 'No posts in this category yet'}
            </h3>
            <p>
              {posts.length === 0
                ? 'This is where Noah’s Crew shares community updates, family stories, photos, and upcoming remembrance walks or awareness gatherings.'
                : 'Check back soon or view all posts to see the latest from Noah’s Crew.'}
            </p>
            <div className="news-empty-actions">
              {posts.length > 0 && (
                <button
                  type="button"
                  className="btn secondary small"
                  onClick={() => setCategoryFilter('all')}
                >
                  View all posts
                </button>
              )}
              {isAdmin ? (
                <button
                  type="button"
                  className="btn small"
                  onClick={onOpenNewsComposer}
                >
                  Write first post
                </button>
              ) : (
                <a
                  className="btn secondary small"
                  href="https://www.instagram.com/noahscrewresearchandsupport/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Follow Noah’s Crew on Instagram <span aria-hidden="true">↗</span>
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="news-grid">
            {filteredPosts.map((post) => {
              const catMeta = NEWS_CATEGORY_META[post.category];
              const displayDate = formatNewsDate(
                post.eventDate,
                post.createdAt?.toMillis?.()
              );
              return (
                <article key={post.id} className="news-card">
                  {post.photoDataUrl ? (
                    <div className="news-card-media">
                      <img
                        src={post.photoDataUrl}
                        alt={post.photoCaption || post.title}
                      />
                    </div>
                  ) : (
                    <div
                      className="news-card-banner"
                      style={{ background: catMeta.bgTint }}
                    >
                      <span
                        className="news-banner-mark"
                        style={{ color: catMeta.accent }}
                      >
                        {catMeta.label}
                      </span>
                    </div>
                  )}

                  <div className="news-card-body">
                    <div className="news-card-meta">
                      <span
                        className="news-category-pill"
                        style={{
                          background: catMeta.bgTint,
                          color: catMeta.accent,
                        }}
                      >
                        {catMeta.label}
                      </span>
                      {displayDate && <span className="news-date">{displayDate}</span>}
                    </div>

                    <h3>{post.title}</h3>

                    {post.eventLocation && (
                      <p className="news-location">
                        <span aria-hidden="true">📍</span> {post.eventLocation}
                      </p>
                    )}

                    <p className="news-summary">{post.summary}</p>

                    <button
                      type="button"
                      className="text-link button-link"
                      onClick={() => {
                        trackEvent('news_article_open', {
                          category: post.category,
                          post_title: post.title.slice(0, 80),
                        });
                        setActivePost(post);
                      }}
                    >
                      Read full {post.category === 'event' ? 'details' : 'post'}{' '}
                      <span aria-hidden="true">→</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {activePost && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={activePost.title}
          onClick={() => setActivePost(null)}
        >
          <div
            ref={modalRef}
            tabIndex={-1}
            className="story-modal news-reader-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-header">
              <div>
                <div className="news-card-meta" style={{ marginBottom: '6px' }}>
                  <span
                    className="news-category-pill"
                    style={{
                      background: NEWS_CATEGORY_META[activePost.category].bgTint,
                      color: NEWS_CATEGORY_META[activePost.category].accent,
                    }}
                  >
                    {NEWS_CATEGORY_META[activePost.category].label}
                  </span>
                  {formatNewsDate(
                    activePost.eventDate,
                    activePost.createdAt?.toMillis?.()
                  ) && (
                    <span className="news-date">
                      {formatNewsDate(
                        activePost.eventDate,
                        activePost.createdAt?.toMillis?.()
                      )}
                    </span>
                  )}
                </div>
                <h3>{activePost.title}</h3>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                aria-label="Close post"
                onClick={() => setActivePost(null)}
              >
                ✕
              </button>
            </div>

            <div className="story-modal-body">
              {activePost.eventLocation && (
                <p className="news-modal-location">
                  <strong>Location:</strong> {activePost.eventLocation}
                </p>
              )}

              {activePost.photoDataUrl && (
                <figure className="news-modal-figure">
                  <img
                    src={activePost.photoDataUrl}
                    alt={activePost.photoCaption || activePost.title}
                    className="story-modal-image"
                    style={{ marginBottom: activePost.photoCaption ? '8px' : '0' }}
                  />
                  {activePost.photoCaption && (
                    <figcaption className="note">{activePost.photoCaption}</figcaption>
                  )}
                </figure>
              )}

              <p className="lead">{activePost.summary}</p>
              <div className="news-modal-content">
                {activePost.body.split(/\n{2,}/).map((paragraph, idx) => (
                  <p key={idx}>{linkify(paragraph)}</p>
                ))}
              </div>
              <p className="note" style={{ marginTop: '20px' }}>
                Posted by {activePost.authorName || 'Noah’s Crew'}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
