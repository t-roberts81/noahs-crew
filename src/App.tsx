import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, handleFirestoreError, isAdminUser, OperationType } from './firebase';
import {
  AWARENESS_TOPICS,
  CRISIS_LIFELINES,
  HELPFUL_RESOURCES,
  NOAHS_WIND_PHONE_URL,
  SIGNS_LIST,
  SUPPORT_GUIDES,
  SUPPORT_US_LINKS,
  type AwarenessTopic,
  type InquiryTopic,
  type NewsPost,
  type Sighting,
  type SignType,
  type SupportGuide,
} from './types';
import { SignIcon } from './components/SignIcon';
import { SignsMap } from './components/SignsMap';
import { SignsGallery } from './components/SignsGallery';
import { ShareSignForm } from './components/ShareSignForm';
import { ModerationDrawer, type AdminTab } from './components/ModerationDrawer';
import { RecentNewsSection } from './components/RecentNewsSection';
import { ContactSection } from './components/ContactSection';
import { trackEvent } from './utils/analytics';
import { useDialogAccessibility } from './utils/useDialogAccessibility';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<AdminTab>('map');
  const [storyModalOpen, setStoryModalOpen] = useState(false);
  const [activeGuide, setActiveGuide] = useState<SupportGuide | null>(null);
  const [activeTopic, setActiveTopic] = useState<AwarenessTopic>(AWARENESS_TOPICS[0]);
  const [contactPresetTopic, setContactPresetTopic] = useState<InquiryTopic>('general');
  const [contactPresetNonce, setContactPresetNonce] = useState(0);

  const [approvedSightings, setApprovedSightings] = useState<Sighting[]>([]);
  const [publishedNews, setPublishedNews] = useState<NewsPost[]>([]);
  const [activeFilter, setActiveFilter] = useState<SignType | 'all'>('all');
  const [copiedShare, setCopiedShare] = useState(false);

  const storyModalRef = useDialogAccessibility(storyModalOpen, () => setStoryModalOpen(false));
  const guideModalRef = useDialogAccessibility(Boolean(activeGuide), () => setActiveGuide(null));

  const isAdmin = isAdminUser(user);

  const openPortal = (tab: AdminTab = 'map') => {
    setDrawerTab(tab);
    setDrawerOpen(true);
  };

  // Deep links from the weekly news digest email:
  //   ?review=<newsPostId>  -> open the Crew Portal news editor on that draft
  //   ?portal=news          -> open the Crew Portal news tab
  const [reviewPostId, setReviewPostId] = useState<string | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const review = params.get('review');
    const portal = params.get('portal');
    if (review && /^[A-Za-z0-9_-]{1,128}$/.test(review)) {
      setReviewPostId(review);
      openPortal('news');
    } else if (portal === 'news') {
      openPortal('news');
    }
    if (review || portal) {
      params.delete('review');
      params.delete('portal');
      const qs = params.toString();
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`
      );
    }
  }, []);

  const jumpToContactWithTopic = (topic: InquiryTopic) => {
    setContactPresetTopic(topic);
    setContactPresetNonce((prev) => prev + 1);
    const contactEl = document.getElementById('contact');
    contactEl?.scrollIntoView({ behavior: 'smooth' });
  };

  // Track Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
    });
    return () => unsub();
  }, []);

  // Publicly approved sightings stream (matches firestore.rules where status == 'approved')
  useEffect(() => {
    const approvedQ = query(
      collection(db, 'sightings'),
      where('status', '==', 'approved')
    );
    const unsub = onSnapshot(
      approvedQ,
      (snap) => {
        const rows: Sighting[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Sighting, 'id'>),
        }));
        rows.sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
        );
        setApprovedSightings(rows);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'sightings');
        } catch {
          // logged via handleFirestoreError
        }
      }
    );
    return () => unsub();
  }, []);

  // Publicly published recent news & events stream (matches firestore.rules where published == true)
  useEffect(() => {
    const newsQ = query(
      collection(db, 'news'),
      where('published', '==', true)
    );
    const unsub = onSnapshot(
      newsQ,
      (snap) => {
        const rows: NewsPost[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<NewsPost, 'id'>),
        }));
        rows.sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
        );
        setPublishedNews(rows);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'news');
        } catch {
          // logged via handleFirestoreError
        }
      }
    );
    return () => unsub();
  }, []);

  const handleShareSite = async () => {
    const shareUrl = 'https://noahs-crew.org/';
    try {
      if (navigator.share) {
        await navigator.share({
          title: "Noah's Crew",
          text: "Remembering Noah, supporting families affected by stillbirth, and raising awareness.",
          url: shareUrl,
        });
        return;
      }
    } catch {
      // fall through to clipboard
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 3000);
    } catch {
      setCopiedShare(false);
    }
  };

  return (
    <div className="site-shell">
      <a className="skip-link" href="#home">
        Skip to main content
      </a>

      <header className="site-header">
        <div className="container nav-bar">
          <a className="brand" href="#home" aria-label="Noah's Crew home">
            {/* Swap public/images/noah-bear-emblem.jpg with the official Noah Bear logo anytime */}
            <img
              src="/images/noah-bear-emblem.jpg"
              alt="Noah's Crew emblem"
              className="brand-emblem"
            />
            <span className="brand-text">
              Noah’s Crew
              <small>REMEMBER • SUPPORT • AWARENESS</small>
            </span>
          </a>

          <button
            type="button"
            className="menu-toggle"
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={menuOpen}
            aria-controls="navigation"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? '✕' : '☰'}
          </button>

          <nav id="navigation" aria-label="Primary" className={menuOpen ? 'open' : ''}>
            <a href="#story" onClick={() => setMenuOpen(false)}>
              Noah’s Story
            </a>
            <a href="#signs" onClick={() => setMenuOpen(false)}>
              Signs of Noah
            </a>
            <a href="#wind-phone" onClick={() => setMenuOpen(false)}>
              Wind Phone
            </a>
            <a href="#support" onClick={() => setMenuOpen(false)}>
              Family Support
            </a>
            <a href="#awareness" onClick={() => setMenuOpen(false)}>
              Awareness
            </a>
            <a href="#support-us" onClick={() => setMenuOpen(false)}>
              Get Involved
            </a>
            <a
              className="btn small nav-cta-mobile"
              href="#share-sign"
              onClick={() => setMenuOpen(false)}
            >
              Share a Sign
            </a>
            {user && (
              <button
                type="button"
                className="nav-account-mobile"
                onClick={() => {
                  setMenuOpen(false);
                  openPortal('map');
                }}
              >
                {isAdmin ? 'Crew Portal' : 'My Signs'}
              </button>
            )}
          </nav>

          <div className="nav-right">
            {user && (
              <button
                type="button"
                className="btn secondary small nav-portal-btn"
                onClick={() => openPortal('map')}
                id="open-portal-btn"
              >
                {isAdmin ? 'Crew Portal' : 'My Signs'}
              </button>
            )}
            <a className="btn small nav-cta" href="#share-sign">
              Share a Sign
            </a>
          </div>
        </div>
      </header>

      <main id="home">
        <section className="hero">
          <div className="hero-media" aria-hidden="true" />
          <div className="container">
            <div className="hero-content">
              <p className="eyebrow">A community built from love</p>
              <h1>
                Remembering Noah.
                <br />
                Supporting families.
                <br />
                Raising awareness.
              </h1>
              <p className="hero-lead">
                Noah’s Crew honors Noah’s memory, walks alongside families affected by stillbirth,
                and helps make sure no family ever has to navigate loss feeling alone.
              </p>
              <div className="hero-actions">
                <a className="btn light" href="#story">
                  Meet Noah
                </a>
                <a className="btn ghost-light" href="#share-sign">
                  Share a Sign of Noah
                </a>
              </div>
              <a className="hero-support-link" href="#support">
                Navigating a recent loss? Find gentle support &amp; 24/7 resources{' '}
                <span aria-hidden="true">→</span>
              </a>
            </div>
          </div>
          <div className="hero-curve" aria-hidden="true" />
        </section>

        <section id="mission" className="section">
          <div className="container split-feature">
            <div>
              <div className="kicker">Why Noah’s Crew</div>
              <h2>Every baby matters. Every family matters.</h2>
              <p className="lead">
                Noah’s Crew brings remembrance, family support, and stillbirth awareness together in
                one caring, steady community.
              </p>
              <p className="body-copy">
                We want bereaved families to find trustworthy, compassionate resources, loved ones
                to feel comfortable speaking their baby’s name, and Noah’s memory to continue
                bringing warmth and meaningful change to others.
              </p>
              <a className="text-link" href="#support-us">
                Learn how to support our mission <span aria-hidden="true">→</span>
              </a>
            </div>

            <figure className="emblem-frame">
              {/* Replace public/images/noah-bear-emblem.jpg with the official Noah Bear logo when ready */}
              <img
                src="/images/noah-bear-emblem.jpg"
                alt="Illustration of a gentle cream teddy bear holding a pale blue heart inside a coastal wreath"
              />
              <figcaption>In loving memory of Noah — forever part of our crew.</figcaption>
            </figure>
          </div>
        </section>

        <section id="signs" className="section section-soft">
          <div className="container">
            <div className="section-heading">
              <div className="kicker">A special connection</div>
              <h2>Signs of Noah</h2>
              <p>
                Whales, teddy bears, cardinals, rainbows, and foxes—five special signs that remind
                us of Noah and connect our growing community near and far. Select any sign below to
                filter the live map.
              </p>
            </div>

            <div className="grid five">
              {SIGNS_LIST.map((sign) => {
                const isSelected = activeFilter === sign.id;
                return (
                  <button
                    key={sign.id}
                    type="button"
                    aria-pressed={isSelected}
                    className={`card symbol-card ${isSelected ? 'active' : ''}`}
                    onClick={() =>
                      setActiveFilter((prev) => (prev === sign.id ? 'all' : sign.id))
                    }
                  >
                    <div className="symbol" style={{ background: sign.bgTint }}>
                      <SignIcon type={sign.id} size={56} decorative />
                    </div>
                    <h3>{sign.plural}</h3>
                    <p>{sign.shortDesc}</p>
                  </button>
                );
              })}
            </div>

            <div className="spacer-md" />

            <SignsMap
              sightings={approvedSightings}
              activeFilter={activeFilter}
              onFilterChange={setActiveFilter}
            />

            <SignsGallery sightings={approvedSightings} activeFilter={activeFilter} />
          </div>
        </section>

        <section id="story" className="section">
          <div className="container split-feature reverse-mobile">
            <div>
              <div className="kicker">Always part of our crew</div>
              <h2>Meet Noah</h2>
              <p className="lead">
                Our miracle baby boy, deeply loved little brother to Benjamin, and the heart behind
                everything Noah’s Crew does.
              </p>
              <p className="body-copy">
                After years of miscarriages, failed IVF transfers, and a stage 4 endometriosis
                diagnosis, one final egg retrieval gave Ashley and Tom a single embryo—and that
                embryo became Noah. Every scan and check-up brought peace and joy until, at nearly
                36 weeks, Noah was stillborn on December 12, 2024.
              </p>
              <blockquote className="editorial-quote">
                “He was healthy. He was loved. He was our miracle. Just as there were no words for
                our joy, there were no words for our heartbreak.”
                <cite>— Ashley, Noah’s mom</cite>
              </blockquote>
              <button
                type="button"
                className="btn"
                onClick={() => setStoryModalOpen(true)}
                id="open-story-btn"
              >
                Read Noah’s full story
              </button>
            </div>

            <figure className="story-art-frame">
              {/* Replace or pair with family photographs when shared */}
              <img
                src="/images/signs-of-noah.jpg"
                alt="Coastal watercolor illustration showing a red cardinal, rainbow, blue whale, teddy bear, and fox"
              />
              <figcaption>
                The five Signs of Noah—whales, teddy bears, cardinals, rainbows, and foxes.
              </figcaption>
            </figure>
          </div>
        </section>

        <section id="wind-phone" className="section section-soft wind-phone-section">
          <div className="container">
            <div className="wind-phone-card">
              <figure className="wind-phone-media">
                <img
                  src="/images/wind-phone.jpg"
                  alt="Watercolor illustration of a peaceful wooden wind phone shelter along a New England woodland trail with a red cardinal nearby"
                />
              </figure>
              <div className="wind-phone-copy">
                <div className="kicker">A quiet place to speak to loved ones</div>
                <h2>Wind Phones &amp; Noah’s Wind Phone</h2>
                <p className="lead">
                  A wind phone is an unconnected telephone tucked into a peaceful outdoor space
                  where anyone carrying grief can pick up the receiver and let the wind carry
                  unspoken words, memories, and love to someone they miss.
                </p>
                <p className="body-copy">
                  Inspired by the original <em>Kaze no Denwa</em> in Japan, wind phones offer a
                  gentle, private place to pause and feel close. You can visit Noah’s Wind Phone in
                  Uxbridge, Massachusetts—whether to say hello to Noah or to speak to your own
                  loved one.
                </p>
                <div className="wind-phone-actions">
                  <a
                    className="btn"
                    href={NOAHS_WIND_PHONE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    id="noahs-wind-phone-link"
                    onClick={() => trackEvent('wind_phone_click', { location: 'uxbridge_ma' })}
                  >
                    Visit Noah’s Wind Phone (Uxbridge, MA) <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        <RecentNewsSection
          posts={publishedNews}
          isAdmin={isAdmin}
          onOpenNewsComposer={() => openPortal('news')}
        />

        <section id="support" className="section section-soft">
          <div className="container">
            <div className="section-heading">
              <div className="kicker">You are not alone</div>
              <h2>Support &amp; Resources</h2>
              <p>
                Finding your way after a loss can feel overwhelming. Here are gentle starting
                points alongside communities and organizations that truly helped our family.
              </p>
            </div>

            <div className="lifelines-bar" role="region" aria-label="Immediate 24/7 support">
              <div className="lifelines-intro">
                <div className="kicker">Immediate support</div>
                <h3>If today feels especially heavy, someone is ready to listen.</h3>
              </div>
              <div className="lifelines-grid">
                {CRISIS_LIFELINES.map((line) => (
                  <a
                    key={line.id}
                    href={line.href}
                    className="lifeline-card"
                    onClick={() =>
                      trackEvent('resource_click', {
                        resource_id: line.id,
                        resource_name: line.name,
                      })
                    }
                  >
                    <strong>{line.name}</strong>
                    <span className="lifeline-number">{line.actionLabel}</span>
                    <span className="lifeline-note">{line.description}</span>
                  </a>
                ))}
              </div>
            </div>

            <div className="grid three">
              {SUPPORT_GUIDES.map((guide) => (
                <article key={guide.id} className="card support-card">
                  <div className="symbol support-symbol" aria-hidden="true">
                    {guide.symbol}
                  </div>
                  <h3>{guide.title}</h3>
                  <p>{guide.summary}</p>
                  <button
                    type="button"
                    className="text-link button-link"
                    onClick={() => setActiveGuide(guide)}
                  >
                    Read gentle guidance <span aria-hidden="true">→</span>
                  </button>
                </article>
              ))}
            </div>

            <div className="helpful-resources-block">
              <div className="helpful-resources-head">
                <div className="kicker">Trusted communities</div>
                <h3>Resources That Helped Us</h3>
                <p>
                  Organizations, podcasts, and peer communities that offered real comfort and
                  connection along our journey.
                </p>
              </div>

              <div className="grid two">
                {HELPFUL_RESOURCES.map((res) => (
                  <a
                    key={res.id}
                    href={res.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="card helpful-resource-card"
                    id={`resource-${res.id}`}
                    onClick={() =>
                      trackEvent('resource_click', {
                        resource_id: res.id,
                        resource_name: res.name,
                      })
                    }
                  >
                    <span className="helpful-resource-tag">{res.tag}</span>
                    <h4>{res.name}</h4>
                    <p>{res.description}</p>
                    <span className="text-link">
                      Visit resource <span aria-hidden="true">↗</span>
                    </span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="awareness" className="section">
          <div className="container awareness-layout">
            <div className="awareness-intro">
              <div className="kicker">Breaking the silence</div>
              <h2>Stillbirth awareness matters.</h2>
              <p className="lead">
                Every family deserves compassion, honest information, and a care team that listens
                closely to their questions.
              </p>
              <p className="body-copy">
                This section shares clear, carefully sourced information about stillbirth,
                prevention research, and community awareness initiatives. Educational materials and
                clinical references are reviewed alongside trusted medical organizations.
              </p>
            </div>

            <div className="resource-list" role="tablist" aria-label="Stillbirth awareness topics">
              {AWARENESS_TOPICS.map((topic) => {
                const selected = activeTopic.id === topic.id;
                return (
                  <button
                    key={topic.id}
                    id={`awareness-tab-${topic.id}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls="awareness-tabpanel"
                    className={`resource-btn ${selected ? 'active' : ''}`}
                    onClick={() => setActiveTopic(topic)}
                  >
                    <strong>{topic.title}</strong>
                    <span>{topic.subtitle}</span>
                  </button>
                );
              })}
            </div>

            <div
              id="awareness-tabpanel"
              role="tabpanel"
              aria-labelledby={`awareness-tab-${activeTopic.id}`}
              className="awareness-detail-box"
              aria-live="polite"
            >
              <div className="kicker">{activeTopic.subtitle}</div>
              <h3>{activeTopic.title}</h3>
              <p>{activeTopic.overview}</p>
              <ul>
                {activeTopic.keyPoints.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="support-us" className="section section-warm">
          <div className="container">
            <div className="section-heading">
              <div className="kicker">Support Us</div>
              <h2>Help carry Noah’s legacy forward.</h2>
              <p>
                Every shirt worn, every sibling care package item gifted, and every conversation
                shared helps bring comfort to grieving families and keeps Noah’s memory shining.
              </p>
            </div>

            <div className="grid two support-us-featured">
              <article className="card support-us-card">
                <div className="support-us-top">
                  <div className="symbol support-us-symbol" aria-hidden="true">
                    👕
                  </div>
                  <span className="tbd-badge">
                    {SUPPORT_US_LINKS.apparelShopUrl ? 'Shop open' : 'Launching soon'}
                  </span>
                </div>
                <h3>Noah’s Crew Apparel</h3>
                <p>
                  Show your love for Noah and help raise stillbirth awareness with official Noah’s
                  Crew apparel. Proceeds support our remembrance initiatives and family care
                  efforts.
                </p>
                <div className="support-us-actions">
                  {SUPPORT_US_LINKS.apparelShopUrl ? (
                    <a
                      className="btn"
                      href={SUPPORT_US_LINKS.apparelShopUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Shop Noah’s Crew Apparel <span aria-hidden="true">↗</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => jumpToContactWithTopic('general')}
                    >
                      Get notified when apparel launches <span aria-hidden="true">→</span>
                    </button>
                  )}
                </div>
              </article>

              <article className="card support-us-card">
                <div className="support-us-top">
                  <div className="symbol support-us-symbol" aria-hidden="true">
                    🎁
                  </div>
                  <span className="tbd-badge">
                    {SUPPORT_US_LINKS.siblingWishlistUrl
                      ? 'Wish list live'
                      : 'Amazon Wish List coming soon'}
                  </span>
                </div>
                <h3>Sibling Care Packages</h3>
                <p>
                  Big brothers and big sisters grieve deeply, too. Purchase comfort items,
                  storybooks, and keepsakes from our Amazon Wish List to help us assemble sibling
                  care packages for families after loss.
                </p>
                <div className="support-us-actions">
                  {SUPPORT_US_LINKS.siblingWishlistUrl ? (
                    <a
                      className="btn"
                      href={SUPPORT_US_LINKS.siblingWishlistUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      View Amazon Wish List <span aria-hidden="true">↗</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => jumpToContactWithTopic('volunteer')}
                    >
                      Ask how to gift care package items <span aria-hidden="true">→</span>
                    </button>
                  )}
                </div>
              </article>
            </div>

            <div className="grid two support-us-secondary">
              <article className="card involved-card compact-card">
                <div className="compact-card-row">
                  <span className="compact-card-icon" aria-hidden="true">
                    📣
                  </span>
                  <div>
                    <h3>Spread awareness</h3>
                    <p>
                      Share Noah’s Crew with friends and family to help make conversations about
                      stillbirth open, gentle, and visible.
                    </p>
                    <button
                      type="button"
                      className="btn secondary small"
                      onClick={handleShareSite}
                      style={{ marginTop: '14px' }}
                    >
                      {copiedShare ? 'Link copied (noahs-crew.org)' : 'Share noahs-crew.org'}
                    </button>
                  </div>
                </div>
              </article>

              <article className="card involved-card compact-card">
                <div className="compact-card-row">
                  <span className="compact-card-icon" aria-hidden="true">
                    🤝
                  </span>
                  <div>
                    <h3>Volunteer or partner</h3>
                    <p>
                      Connect with us about sibling care package drives, community remembrance
                      events, and local partnerships.
                    </p>
                    <button
                      type="button"
                      className="text-link button-link"
                      onClick={() => jumpToContactWithTopic('partnership')}
                      style={{ marginTop: '12px' }}
                    >
                      Reach out to partner <span aria-hidden="true">→</span>
                    </button>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section id="share-sign" className="section section-soft">
          <div className="container">
            <div className="section-heading">
              <div className="kicker">Share a moment</div>
              <h2>Have you seen a sign of Noah?</h2>
              <p>
                Whether it was a whale, teddy bear, cardinal, rainbow, or fox, enter the city and
                state where you saw it and your sighting will appear right away on our community
                map.
              </p>
            </div>

            <ShareSignForm user={user} />
          </div>
        </section>

        <ContactSection
          user={user}
          presetTopic={contactPresetTopic}
          presetNonce={contactPresetNonce}
        />
      </main>

      <footer className="site-footer">
        <div className="container">
          <div className="footer-grid">
            <div>
              <h3>Noah’s Crew</h3>
              <p>
                Remembering Noah. Supporting families. Raising awareness. A community built from
                love, remembrance, and steady connection.
              </p>
              <p className="footer-domain">noahs-crew.org</p>
              <div className="footer-social-row" aria-label="Instagram pages">
                <a
                  href="https://www.instagram.com/noahscrewresearchandsupport/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-ig-item"
                  aria-label="Noah's Crew Research and Support on Instagram"
                  id="footer-instagram-crew"
                  onClick={() => trackEvent('instagram_click', { account: 'noahs_crew' })}
                >
                  <span className="footer-ig-badge">
                    <svg
                      viewBox="0 0 48 48"
                      width="36"
                      height="36"
                      xmlns="http://www.w3.org/2000/svg"
                      aria-hidden="true"
                    >
                      <defs>
                        <radialGradient id="ig-grad-crew" cx="30%" cy="107%" r="150%">
                          <stop offset="0%" stopColor="#fdf497" />
                          <stop offset="5%" stopColor="#fdf497" />
                          <stop offset="45%" stopColor="#fd5949" />
                          <stop offset="60%" stopColor="#d6249f" />
                          <stop offset="90%" stopColor="#285aeb" />
                        </radialGradient>
                      </defs>
                      <rect width="48" height="48" rx="12" fill="url(#ig-grad-crew)" />
                      <rect
                        x="11"
                        y="11"
                        width="26"
                        height="26"
                        rx="7.5"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="2.8"
                      />
                      <circle
                        cx="24"
                        cy="24"
                        r="6.2"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="2.8"
                      />
                      <circle cx="31.3" cy="16.7" r="1.7" fill="#ffffff" />
                    </svg>
                  </span>
                  <span className="footer-ig-label">Noah’s Crew</span>
                </a>

                <a
                  href="https://www.instagram.com/always_my_noah_bear"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-ig-item"
                  aria-label="Remembering Noah on Instagram"
                  id="footer-instagram-noah"
                  onClick={() => trackEvent('instagram_click', { account: 'remembering_noah' })}
                >
                  <span className="footer-ig-badge">
                    <svg
                      viewBox="0 0 48 48"
                      width="36"
                      height="36"
                      xmlns="http://www.w3.org/2000/svg"
                      aria-hidden="true"
                    >
                      <defs>
                        <radialGradient id="ig-grad-noah" cx="30%" cy="107%" r="150%">
                          <stop offset="0%" stopColor="#fdf497" />
                          <stop offset="5%" stopColor="#fdf497" />
                          <stop offset="45%" stopColor="#fd5949" />
                          <stop offset="60%" stopColor="#d6249f" />
                          <stop offset="90%" stopColor="#285aeb" />
                        </radialGradient>
                      </defs>
                      <rect width="48" height="48" rx="12" fill="url(#ig-grad-noah)" />
                      <rect
                        x="11"
                        y="11"
                        width="26"
                        height="26"
                        rx="7.5"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="2.8"
                      />
                      <circle
                        cx="24"
                        cy="24"
                        r="6.2"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="2.8"
                      />
                      <circle cx="31.3" cy="16.7" r="1.7" fill="#ffffff" />
                    </svg>
                  </span>
                  <span className="footer-ig-label">Remembering Noah</span>
                </a>
              </div>
            </div>

            <div>
              <h4>Explore</h4>
              <a href="#mission">Our Mission</a>
              <a href="#story">Noah’s Story</a>
              <a href="#wind-phone">Noah’s Wind Phone</a>
              <a href="#news">Recent News &amp; Events</a>
              <a href="#signs">Signs of Noah</a>
            </div>

            <div>
              <h4>Support &amp; Connect</h4>
              <a href="#support">Support &amp; Resources</a>
              <a href="#awareness">Stillbirth Awareness</a>
              <a href="#support-us">Support Us</a>
              <a href="#share-sign">Share a Sign</a>
              <a href="#contact">Contact Us</a>
              <button
                type="button"
                className="footer-admin-btn"
                id="open-portal-footer-btn"
                onClick={() => openPortal('map')}
              >
                {isAdmin ? 'Crew Admin Portal' : user ? 'My Shared Signs' : 'Organizer Sign In'}
              </button>
            </div>
          </div>

          <div className="footer-bottom">
            <span>© {new Date().getFullYear()} Noah’s Crew. All rights reserved.</span>
            <span>
              Created with love in memory of Noah • Interactive map powered by Google Maps (subject
              to{' '}
              <a
                href="https://maps.google.com/help/terms_maps/"
                target="_blank"
                rel="noopener noreferrer"
              >
                Google Maps Terms
              </a>{' '}
              &amp;{' '}
              <a
                href="https://policies.google.com/privacy"
                target="_blank"
                rel="noopener noreferrer"
              >
                Privacy Policy
              </a>
              ).
            </span>
          </div>
        </div>
      </footer>

      <ModerationDrawer
        open={drawerOpen}
        user={user}
        initialTab={drawerTab}
        reviewPostId={reviewPostId}
        onReviewHandled={() => setReviewPostId(null)}
        onClose={() => setDrawerOpen(false)}
      />

      {storyModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Noah's Story"
          onClick={() => setStoryModalOpen(false)}
        >
          <div
            className="story-modal"
            ref={storyModalRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-header">
              <div>
                <div className="kicker">December 12, 2024 • Always in Our Hearts</div>
                <h3>Remembering Noah</h3>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                aria-label="Close Noah's Story"
                onClick={() => setStoryModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <div className="story-modal-body">
              <img
                src="/images/signs-of-noah.jpg"
                alt="Five Signs of Noah coastal watercolor illustration"
                className="story-modal-image"
              />
              <p className="lead">
                When Ashley and Tom married in 2016, they dreamed of growing their family. With the
                help of IVF, they welcomed their first son, Benjamin, in 2019—and from the time he
                could talk, Benjamin wanted to be a big brother.
              </p>
              <p>
                After years of miscarriages, failed transfers, and heartbreak, Ashley was diagnosed
                with stage 4 endometriosis. One last egg retrieval gave them a single embryo, and
                that embryo became their son, Noah. Every scan and check-up brought peace and joy.
              </p>
              <blockquote className="editorial-quote">
                “He was healthy. He was loved. He was our miracle. Just as there were no words for
                our joy, there were no words for our heartbreak.”
                <cite>— Ashley</cite>
              </blockquote>
              <p>
                At nearly 36 weeks, on December 12, 2024, Noah died. Six weeks later, Ashley found{' '}
                <strong>Empty Arms Bereavement Support</strong> and began attending virtual support
                groups—a community that became a desperately needed lifeline.
              </p>
              <blockquote className="editorial-quote">
                “Support groups were the only place I felt like I could breathe, where I didn’t
                have to pretend to be okay, where I could be completely myself and say, ‘This
                hurts,’ and people understood without me having to explain. Empty Arms helped me
                survive the darkest time of my life.”
                <cite>— Ashley</cite>
              </blockquote>
              <p>
                Benjamin grieves deeply for his little brother and talks about Noah often. Playing
                with other bereaved siblings at an Empty Arms event gave him an important moment of
                connection where he left feeling less alone—and inspired our mission to create
                sibling care packages for big brothers and big sisters navigating loss.
              </p>
              <p>
                Noah’s Crew grew from that same love and gratitude: to keep Noah’s name spoken
                aloud, to help families find real support when they need it most, and to stay
                connected through the five Signs of Noah—whales, teddy bears, cardinals, rainbows,
                and foxes.
              </p>
              <a
                className="text-link"
                href="#support"
                onClick={() => setStoryModalOpen(false)}
              >
                Explore the support communities that helped our family{' '}
                <span aria-hidden="true">→</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {activeGuide && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={activeGuide.title}
          onClick={() => setActiveGuide(null)}
        >
          <div
            className="story-modal"
            ref={guideModalRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-header">
              <div>
                <div className="kicker">Support &amp; Resources</div>
                <h3>
                  <span aria-hidden="true">{activeGuide.symbol}</span> {activeGuide.title}
                </h3>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                aria-label="Close support guide"
                onClick={() => setActiveGuide(null)}
              >
                ✕
              </button>
            </div>
            <div className="story-modal-body">
              <p className="lead">{activeGuide.summary}</p>
              <ul className="guide-list">
                {activeGuide.details.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <div className="disclaimer">{activeGuide.note}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
