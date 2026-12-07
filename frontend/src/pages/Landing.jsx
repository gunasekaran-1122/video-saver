import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Brand from "../components/Brand";
import ThemeToggle from "../components/ThemeToggle";

const features = [
  {
    title: "YouTube downloads",
    description: "Save videos in the quality you need — from compact 360p to crisp 1080p Full HD.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="5" width="20" height="14" rx="4" />
        <path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    title: "Instagram support",
    description: "Download reels, posts and videos from Instagram with a single paste.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="2" width="20" height="20" rx="6" />
        <circle cx="12" cy="12" r="4" />
        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
      </svg>
    ),
  },
  {
    title: "Audio extraction",
    description: "Convert any supported video into a clean MP3 audio file in seconds.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 18V5l12-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="18" cy="16" r="3" />
      </svg>
    ),
  },
  {
    title: "Instant preview",
    description: "See the thumbnail, title and duration before you commit to a download.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    ),
  },
  {
    title: "Organised library",
    description: "Every download is saved to your personal history, ready to grab again anytime.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
      </svg>
    ),
  },
  {
    title: "Private & secure",
    description: "Your account is protected with verified email and secure token-based sessions.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    ),
  },
];

const steps = [
  { number: "01", title: "Create an account", text: "Sign up with your email and verify it with a one-time code." },
  { number: "02", title: "Paste a video link", text: "Drop a YouTube or Instagram URL into the download studio." },
  { number: "03", title: "Preview & choose", text: "Check the video details, pick a platform and quality." },
  { number: "04", title: "Download & keep", text: "Your file is saved to your library and available anytime." },
];

export default function Landing() {
  const { user, isAdmin } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const dashboardPath = isAdmin ? "/admin/users" : "/dashboard";

  return (
    <div className="landing">
      <header className="landing-nav-wrap">
        <nav className="landing-nav" aria-label="Main navigation">
          <Brand to="/" className="landing-brand" />

          <div className="landing-links">
            <a href="#home">Home</a>
            <a href="#features">Features</a>
            <a href="#how-it-works">How it works</a>
            <a href="#about">About</a>
          </div>

          <div className="landing-actions">
            <ThemeToggle className="landing-theme-toggle" />
            {user ? (
              <Link to={dashboardPath} className="btn-primary">
                Go to dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn-ghost">
                  Login
                </Link>
                <Link to="/register" className="btn-primary">
                  Sign Up
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="landing-menu-btn"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
          >
            {menuOpen ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <line x1="3" y1="7" x2="21" y2="7" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="17" x2="21" y2="17" />
              </svg>
            )}
          </button>
        </nav>

        {menuOpen && (
          <div className="landing-mobile-menu">
            <a href="#home" onClick={() => setMenuOpen(false)}>Home</a>
            <a href="#features" onClick={() => setMenuOpen(false)}>Features</a>
            <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
            <a href="#about" onClick={() => setMenuOpen(false)}>About</a>
            <div className="landing-mobile-theme">
              <span>Appearance</span>
              <ThemeToggle showLabel />
            </div>
            <div className="landing-mobile-actions">
              {user ? (
                <Link to={dashboardPath} className="btn-primary" onClick={() => setMenuOpen(false)}>
                  Go to dashboard
                </Link>
              ) : (
                <>
                  <Link to="/login" className="btn-ghost" onClick={() => setMenuOpen(false)}>Login</Link>
                  <Link to="/register" className="btn-primary" onClick={() => setMenuOpen(false)}>Sign Up</Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main>
        <section id="home" className="hero-section">
          <div className="hero-bg-orb orb-one" aria-hidden="true" />
          <div className="hero-bg-orb orb-two" aria-hidden="true" />
          <div className="hero-inner">
            <div className="hero-copy">
              <span className="hero-eyebrow">
                <span className="hero-dot" /> Fast · Secure · HD downloads
              </span>
              <h1>
                Save your favourite videos, <span>beautifully organised.</span>
              </h1>
              <p>
                VideoSaver lets you preview and download videos from YouTube, Instagram and more —
                in HD video or MP3 audio, all in one clean library.
              </p>
              <div className="hero-cta">
                <Link to={user ? dashboardPath : "/register"} className="btn-primary btn-large">
                  Get Started
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="5" y1="12" x2="19" y2="12" />
                    <polyline points="12 5 19 12 12 19" />
                  </svg>
                </Link>
                <a href="#how-it-works" className="btn-outline btn-large">
                  How it works
                </a>
              </div>
              <div className="hero-trust">
                <span>YouTube</span>
                <span>Instagram</span>
                <span>Audio</span>
                <span>HD quality</span>
              </div>
            </div>

            <div className="hero-visual" aria-hidden="true">
              <div className="hero-card">
                <div className="hero-card-bar">
                  <span className="window-dot" />
                  <span className="window-dot" />
                  <span className="window-dot" />
                  <span className="hero-card-title">VideoSaver Studio</span>
                </div>
                <div className="hero-video">
                  <div className="hero-video-thumb">
                    <span className="hero-play">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </span>
                    <span className="hero-quality">HD</span>
                  </div>
                  <div className="hero-video-lines">
                    <span />
                    <span className="short" />
                    <div className="hero-meta-pills">
                      <span>YouTube</span>
                      <span>4:12</span>
                    </div>
                  </div>
                </div>
                <div className="hero-progress"><span /></div>
                <div className="hero-card-actions">
                  <span className="hero-download-btn">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" y1="15" x2="12" y2="3" />
                    </svg>
                    Download
                  </span>
                  <span className="hero-format">MP4 · 1080p</span>
                </div>
              </div>
              <div className="hero-chips">
                <span className="floating-chip chip-one">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="2" y="5" width="20" height="14" rx="4" /><path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none" /></svg>
                  YouTube
                </span>
                <span className="floating-chip chip-two">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="2" y="2" width="20" height="20" rx="6" /><circle cx="12" cy="12" r="4" /></svg>
                  Instagram
                </span>
                <span className="floating-chip chip-three">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /></svg>
                  MP3
                </span>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="landing-section features-section">
          <div className="section-heading">
            <span className="section-eyebrow">Features</span>
            <h2>Everything you need to save videos</h2>
            <p>One simple workspace for previewing, downloading and organising media.</p>
          </div>
          <div className="feature-grid">
            {features.map((feature) => (
              <article className="feature-card" key={feature.title}>
                <div className="feature-icon">{feature.icon}</div>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="how-it-works" className="landing-section how-section">
          <div className="section-heading">
            <span className="section-eyebrow">How it works</span>
            <h2>From link to library in four steps</h2>
            <p>No complicated setup. Just paste, preview and download.</p>
          </div>
          <div className="steps-grid">
            {steps.map((step) => (
              <article className="step-card" key={step.number}>
                <span className="step-number">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="about" className="landing-section about-section">
          <div className="about-copy">
            <span className="section-eyebrow">About VideoSaver</span>
            <h2>A simpler way to keep the videos you love.</h2>
            <p>
              VideoSaver was built for people who want a clean, reliable place to save videos
              without ads, clutter or confusing tools. Preview what you are downloading, choose
              the format that fits, and keep everything in one personal library.
            </p>
            <p>
              Your account is protected with email verification and secure token-based sessions.
              Your downloads are private to you and always just a click away.
            </p>
            <Link to={user ? dashboardPath : "/register"} className="btn-primary">
              {user ? "Open my dashboard" : "Create free account"}
            </Link>
          </div>
          <div className="about-stats">
            <div className="about-stat">
              <strong>HD</strong>
              <span>Video quality up to 1080p</span>
            </div>
            <div className="about-stat">
              <strong>MP3</strong>
              <span>Clean audio extraction</span>
            </div>
            <div className="about-stat">
              <strong>2+</strong>
              <span>Supported platforms</span>
            </div>
            <div className="about-stat">
              <strong>100%</strong>
              <span>Private to your account</span>
            </div>
          </div>
        </section>

        <section className="cta-band">
          <div>
            <h2>Ready to save your first video?</h2>
            <p>Create a free VideoSaver account and start building your library today.</p>
          </div>
          <Link to={user ? dashboardPath : "/register"} className="btn-white btn-large">
            {user ? "Go to dashboard" : "Get Started"}
          </Link>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <Brand to="/" className="landing-brand" />
            <p>Preview, download and organise videos in one modern workspace.</p>
          </div>
          <div className="footer-links">
            <div>
              <h4>Product</h4>
              <a href="#features">Features</a>
              <a href="#how-it-works">How it works</a>
              <a href="#about">About</a>
            </div>
            <div>
              <h4>Account</h4>
              <Link to="/login">Login</Link>
              <Link to="/register">Sign Up</Link>
              <Link to="/forgot-password">Forgot password</Link>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} VideoSaver. All rights reserved.</span>
          <span>Made for people who love saving videos.</span>
        </div>
      </footer>
    </div>
  );
}
