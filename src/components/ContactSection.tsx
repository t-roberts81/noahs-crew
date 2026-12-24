import React, { useEffect, useState } from 'react';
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
import type { InquiryTopic } from '../types';
import { trackEvent } from '../utils/analytics';

interface ContactSectionProps {
  user: User | null;
  presetTopic?: InquiryTopic;
  presetNonce?: number;
}

export function ContactSection({ user, presetTopic, presetNonce }: ContactSectionProps) {
  const [topic, setTopic] = useState<InquiryTopic>(presetTopic || 'general');
  const [name, setName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsStandaloneTab, setNeedsStandaloneTab] = useState(false);

  useEffect(() => {
    if (presetTopic) {
      setTopic(presetTopic);
    }
  }, [presetTopic, presetNonce]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setNeedsStandaloneTab(false);

    const trimmedName = name.trim();
    const trimmedMessage = message.trim();
    const trimmedEmail = contactEmail.trim();

    if (trimmedName.length < 1 || trimmedName.length > 100) {
      setErrorMsg('Please enter your name.');
      return;
    }
    if (trimmedMessage.length < 5 || trimmedMessage.length > 2000) {
      setErrorMsg('Please include a message (5–2000 characters).');
      return;
    }

    setSubmitting(true);
    try {
      let currentUser = auth.currentUser || user;
      if (!currentUser) {
        const res = await signInWithGoogle();
        if (!res.user) {
          setNeedsStandaloneTab(res.needsStandaloneTab);
          setErrorMsg(
            res.errorMessage || 'Please sign in with Google to send a private message.'
          );
          setSubmitting(false);
          return;
        }
        currentUser = res.user;
      }

      try {
        await addDoc(collection(db, 'inquiries'), {
          topic,
          name: trimmedName,
          contactEmail: trimmedEmail || currentUser.email || '',
          message: trimmedMessage,
          status: 'new',
          ownerId: currentUser.uid,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'inquiries');
      }

      trackEvent('contact_submitted', { topic });

      setName('');
      setContactEmail('');
      setMessage('');
      setTopic('general');
      setSuccessMsg(
        'Thank you for reaching out. Your private note has been delivered to Noah’s Crew.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message.startsWith('{')
          ? 'Could not send your message right now. Please try again.'
          : err instanceof Error
          ? err.message
          : 'Unable to send your message right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="contact" className="section">
      <div className="container">
        <div className="contact-split">
          <div className="contact-intro">
            <div className="kicker">Connect with us</div>
            <h2>We’re glad you’re here.</h2>
            <p className="lead">
              Questions about Noah’s Crew, family resources, sibling care packages, apparel, or
              volunteering? Send us a private note and we’ll respond with care.
            </p>
            <div className="contact-email-card">
              <span className="contact-email-label">Personal, private care</span>
              <p className="note" style={{ margin: '6px 0 0' }}>
                Every note sent through this form is read personally by Noah’s family and kept
                strictly private. You can also reach out to us anytime on Instagram.
              </p>
            </div>
          </div>

          <form className="form-wrap compact" id="contactForm" onSubmit={handleSubmit} noValidate>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="contactName">Your name *</label>
                <input
                  id="contactName"
                  type="text"
                  maxLength={100}
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                />
              </div>

              <div className="field">
                <label htmlFor="contactTopic">How can we connect?</label>
                <select
                  id="contactTopic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value as InquiryTopic)}
                >
                  <option value="general">General question / apparel &amp; wish list updates</option>
                  <option value="resources">Family support &amp; resources</option>
                  <option value="volunteer">Volunteering &amp; care packages</option>
                  <option value="partnership">Community partnership</option>
                </select>
              </div>

              <div className="field full">
                <label htmlFor="contactEmail">Reply email (optional, kept private)</label>
                <input
                  id="contactEmail"
                  type="email"
                  maxLength={160}
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>

              <div className="field full">
                <label htmlFor="contactMessage">Your message *</label>
                <textarea
                  id="contactMessage"
                  required
                  maxLength={2000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share how we can help or how you’d like to be involved..."
                />
              </div>

              <div className="field full">
                <button
                  type="submit"
                  className="btn"
                  disabled={submitting}
                  id="submit-contact-btn"
                >
                  {submitting
                    ? 'Sending...'
                    : user
                    ? 'Send private message'
                    : 'Sign in with Google & send message'}
                </button>
                {!user && (
                  <p className="note" style={{ marginTop: '8px', marginBottom: 0 }}>
                    You’ll be asked to sign in with Google to help keep our inbox free of spam.
                  </p>
                )}
              </div>
            </div>

            {errorMsg && (
              <div className="form-alert error" role="alert">
                <p>{errorMsg}</p>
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

            {successMsg && (
              <div className="form-alert success" role="status">
                {successMsg}
              </div>
            )}
          </form>
        </div>
      </div>
    </section>
  );
}
