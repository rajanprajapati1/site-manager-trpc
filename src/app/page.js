// src/app/page.js
'use client';

import { trpc } from './trpc-provider';
import { useState, useEffect } from 'react';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';

async function fetchGraphQL() {
  try {
    const response = await fetch('/api/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: `
          query {
            graphqlHello
          }
        `,
      }),
    });
    const { data } = await response.json();
    return data?.graphqlHello || 'No response';
  } catch (err) {
    return 'GraphQL request failed';
  }
}

const getCardHeight = (siteId) => {
  if (!siteId) return 320;
  const heights = [280, 350, 420, 490];
  const hash = parseInt(siteId.slice(-4), 16);
  const index = isNaN(hash) ? 0 : hash % heights.length;
  return heights[index];
};

function MasonryGrid({ sites, user, activeColOwnerId, deleteSiteMutation }) {
  const [columnCount, setColumnCount] = useState(3);
  
  useEffect(() => {
    const handleResize = () => {
      const w = window.innerWidth;
      if (w < 600) setColumnCount(1);
      else if (w < 900) setColumnCount(2);
      else if (w < 1200) setColumnCount(3);
      else setColumnCount(4);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const columns = Array.from({ length: columnCount }, () => []);
  sites.forEach((site, index) => {
    columns[index % columnCount].push(site);
  });

  return (
    <div style={{ display: 'flex', gap: '24px', width: '100%' }}>
      {columns.map((columnSites, colIdx) => (
        <div key={colIdx} style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {columnSites.map((site) => {
            const h = getCardHeight(site._id);
            return (
              <div key={site._id} className="iframe-card" style={{ height: h }}>
                <div className="iframe-blocker" onClick={() => window.open(site.url, '_blank')} />
                <div className="card-hover-overlay" />
                
                <div className="card-details">
                  <h3 style={{ fontSize: 15, fontWeight: 700 }}>{site.title}</h3>
                  <p style={{ fontSize: 11, fontFamily: 'var(--font-mono)', marginTop: 4, color: 'rgba(255,255,255,0.7)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {site.url}
                  </p>
                  {site.description && (
                    <p style={{ fontSize: 12, marginTop: 8, color: 'rgba(255,255,255,0.9)' }}>
                      {site.description}
                    </p>
                  )}
                  {user && activeColOwnerId === user._id && deleteSiteMutation && (
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`Delete bookmark "${site.title}"?`)) {
                          deleteSiteMutation.mutate(site._id);
                        }
                      }}
                      style={styles.deleteOverlayBtn}
                    >
                      Remove Bookmark
                    </button>
                  )}
                  <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.6)', marginTop: 8, display: 'block' }}>
                    Click to open link &rarr;
                  </span>
                </div>

                <div className="iframe-wrapper" style={{ height: h }}>
                  <iframe 
                    src={site.url} 
                    className="iframe-element" 
                    title={site.title}
                    sandbox="allow-scripts allow-same-origin"
                    onError={(e) => console.log('Iframe load error')}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  const utils = trpc.useUtils();

  const { data: user, isLoading: userLoading } = trpc.me.useQuery(undefined, {
    retry: false,
  });

  const { data: publicSites = [], isLoading: publicSitesLoading } = trpc.getAllPublicSites.useQuery();

  const { data: collections = [], isLoading: collectionsLoading } = trpc.getCollections.useQuery(undefined, {
    enabled: !!user,
  });

  const [viewMode, setViewMode] = useState('gallery');
  const [selectedColId, setSelectedColId] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isLogin, setIsLogin] = useState(true);

  const { data: activeCol } = trpc.getCollectionById.useQuery(selectedColId, {
    enabled: !!selectedColId,
  });

  const { data: activeColSites = [], isLoading: activeColSitesLoading } = trpc.getSitesInCollection.useQuery(selectedColId, {
    enabled: !!selectedColId,
  });

  const registerMutation = trpc.register.useMutation({
    onSuccess: () => {
      setSuccessMsg('Register successful! Please log in.');
      setErrorMsg('');
      setIsLogin(true);
      setRegName('');
      setRegEmail('');
      setRegPassword('');
    },
    onError: (err) => setErrorMsg(err.message || 'Register failed'),
  });

  const loginMutation = trpc.login.useMutation({
    onSuccess: () => {
      utils.me.invalidate();
      utils.getCollections.invalidate();
      utils.getAllPublicSites.invalidate();
      setShowAuthModal(false);
      setViewMode('dashboard');
      setErrorMsg('');
      setSuccessMsg('');
    },
    onError: (err) => setErrorMsg(err.message || 'Login failed'),
  });

  const logoutMutation = trpc.logout.useMutation({
    onSuccess: () => {
      utils.me.setData(undefined, null);
      utils.me.invalidate();
      utils.getAllPublicSites.invalidate();
      setSelectedColId(null);
      setViewMode('gallery');
    },
  });

  const createColMutation = trpc.createCollection.useMutation({
    onSuccess: () => {
      utils.getCollections.invalidate();
      utils.getAllPublicSites.invalidate();
      setIsCreatingCol(false);
      setColName('');
      setColDesc('');
      setColPublic(false);
    },
  });

  const toggleColPrivacyMutation = trpc.toggleCollectionPrivacy.useMutation({
    onSuccess: () => {
      utils.getCollections.invalidate();
      utils.getAllPublicSites.invalidate();
      if (selectedColId) utils.getCollectionById.invalidate(selectedColId);
    },
  });

  const deleteColMutation = trpc.deleteCollection.useMutation({
    onSuccess: () => {
      utils.getCollections.invalidate();
      utils.getAllPublicSites.invalidate();
      setSelectedColId(null);
    },
  });

  const createSiteMutation = trpc.createSite.useMutation({
    onSuccess: () => {
      if (selectedColId) {
        utils.getSitesInCollection.invalidate(selectedColId);
        utils.getCollections.invalidate();
        utils.getCollectionById.invalidate(selectedColId);
        utils.getAllPublicSites.invalidate();
      }
      setIsAddingSite(false);
      setSiteTitle('');
      setSiteUrl('');
      setSiteDesc('');
    },
  });

  const deleteSiteMutation = trpc.deleteSite.useMutation({
    onSuccess: () => {
      if (selectedColId) {
        utils.getSitesInCollection.invalidate(selectedColId);
        utils.getCollections.invalidate();
        utils.getCollectionById.invalidate(selectedColId);
        utils.getAllPublicSites.invalidate();
      }
    },
  });

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');

  const [isCreatingCol, setIsCreatingCol] = useState(false);
  const [colName, setColName] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colPublic, setColPublic] = useState(false);

  const [isAddingSite, setIsAddingSite] = useState(false);
  const [siteTitle, setSiteTitle] = useState('');
  const [siteUrl, setSiteUrl] = useState('');
  const [siteDesc, setSiteDesc] = useState('');

  const [graphqlData, setGraphqlData] = useState('Not queried');
  const [testingGql, setTestingGql] = useState(false);

  const handleLoginSubmit = (e) => {
    e.preventDefault();
    loginMutation.mutate({ email: loginEmail, password: loginPassword });
  };

  const handleRegisterSubmit = (e) => {
    e.preventDefault();
    registerMutation.mutate({ name: regName, email: regEmail, password: regPassword });
  };

  const handleCreateColSubmit = (e) => {
    e.preventDefault();
    createColMutation.mutate({ name: colName, description: colDesc, isPublic: colPublic });
  };

  const handleAddSiteSubmit = (e) => {
    e.preventDefault();
    let formatted = siteUrl;
    if (!/^https?:\/\//i.test(formatted)) {
      formatted = 'https://' + formatted;
    }
    createSiteMutation.mutate({
      title: siteTitle,
      url: formatted,
      description: siteDesc,
      collectionId: selectedColId,
    });
  };

  const runGraphQL = async () => {
    setTestingGql(true);
    const res = await fetchGraphQL();
    setGraphqlData(res);
    setTestingGql(false);
  };

  if (userLoading) {
    return (
      <div style={styles.centerSpinner}>
        <div style={styles.spinner}></div>
        <p style={{ marginTop: 12, color: 'var(--text-secondary)' }}>Loading Curated Hub...</p>
      </div>
    );
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      
      <header className="navbar">
        <div className="nav-container">
          <div 
            className="brand" 
            style={{ cursor: 'pointer' }}
            onClick={() => { setSelectedColId(null); setViewMode('gallery'); }}
          >
            Saved<span>Sites</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <button 
              onClick={() => { setSelectedColId(null); setViewMode('gallery'); }} 
              style={{
                ...styles.headerNavBtn,
                color: viewMode === 'gallery' ? 'var(--primary-action)' : 'var(--text-secondary)'
              }}
            >
              Public Feed
            </button>

            {user ? (
              <>
                <button 
                  onClick={() => { setSelectedColId(null); setViewMode('dashboard'); }} 
                  style={{
                    ...styles.headerNavBtn,
                    color: viewMode === 'dashboard' ? 'var(--primary-action)' : 'var(--text-secondary)'
                  }}
                >
                  My collections
                </button>
                <div style={styles.userStatus}>
                  Hi, <strong>{user.name}</strong>
                </div>
                <button onClick={() => logoutMutation.mutate()} className="curated-btn secondary" style={{ padding: '8px 16px', fontSize: 13 }}>
                  Log Out
                </button>
              </>
            ) : (
              <button 
                onClick={() => { setShowAuthModal(true); setErrorMsg(''); setSuccessMsg(''); }} 
                className="curated-btn primary"
                style={{ padding: '8px 18px', fontSize: 13 }}
              >
                Sign In / Login
              </button>
            )}
          </div>
        </div>
      </header>

      {selectedColId ? (
        <main className="container" style={{ padding: '40px 24px', flex: 1 }}>
          <button onClick={() => setSelectedColId(null)} className="curated-btn secondary" style={{ marginBottom: 24, padding: '6px 12px' }}>
            &larr; Back to gallery
          </button>

          {activeCol ? (
            <div>
              <div style={styles.colHeader}>
                <div>
                  <h1>{activeCol.name}</h1>
                  {activeCol.description && (
                    <p style={{ color: 'var(--text-secondary)', marginTop: 8, fontSize: 15 }}>
                      {activeCol.description}
                    </p>
                  )}
                  <p style={{ color: 'var(--text-secondary)', fontSize: 12, marginTop: 12 }}>
                    Curated by {activeCol.ownerName} &bull; {activeColSites.length} site{activeColSites.length !== 1 ? 's' : ''}
                  </p>
                </div>

                {user && activeCol.userId === user._id && (
                  <div style={{ display: 'flex', gap: 12 }}>
                    <button 
                      onClick={() => toggleColPrivacyMutation.mutate(activeCol._id)}
                      style={{
                        ...styles.toggleBtn,
                        backgroundColor: activeCol.isPublic ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)',
                        borderColor: activeCol.isPublic ? 'var(--success)' : 'var(--private-badge)',
                        color: activeCol.isPublic ? 'var(--success)' : 'var(--private-badge)',
                      }}
                    >
                      {activeCol.isPublic ? (
                        <>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/></svg>
                          🔓 PUBLIC: CLICK TO MAKE PRIVATE
                        </>
                      ) : (
                        <>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                          🔒 PRIVATE: CLICK TO MAKE PUBLIC
                        </>
                      )}
                    </button>

                    <button 
                      onClick={() => {
                        if (confirm(`Delete collection "${activeCol.name}"? This deletes all its bookmarks permanently.`)) {
                          deleteColMutation.mutate(activeCol._id);
                        }
                      }}
                      className="curated-btn danger"
                      style={{ padding: '8px 12px' }}
                    >
                      Delete Collection
                    </button>
                  </div>
                )}
              </div>

              <div style={styles.collectionPanel}>
                <div style={{ flex: 1 }}>
                  {activeColSitesLoading ? (
                    <p style={{ color: 'var(--text-secondary)' }}>Loading websites...</p>
                  ) : activeColSites.length === 0 ? (
                    <div style={styles.emptyState}>No websites saved in this collection yet.</div>
                  ) : (
                    <MasonryGrid 
                      sites={activeColSites} 
                      user={user} 
                      activeColOwnerId={activeCol.userId} 
                      deleteSiteMutation={deleteSiteMutation} 
                    />
                  )}
                </div>

                {user && activeCol.userId === user._id && (
                  <div style={{ width: '100%', maxWidth: 300 }}>
                    <div style={styles.addCardForm}>
                      <h3 style={{ marginBottom: 16 }}>Save Website</h3>
                      <form onSubmit={handleAddSiteSubmit}>
                        <div className="form-group">
                          <label className="form-label">Website Title</label>
                          <input 
                            type="text" 
                            className="curated-input" 
                            placeholder="e.g. Figma Design" 
                            value={siteTitle}
                            onChange={(e) => setSiteTitle(e.target.value)}
                            required
                          />
                        </div>
                        <div className="form-group">
                          <label className="form-label">URL / Website Link</label>
                          <input 
                            type="text" 
                            className="curated-input text-mono" 
                            placeholder="figma.com" 
                            value={siteUrl}
                            onChange={(e) => setSiteUrl(e.target.value)}
                            required
                          />
                        </div>
                        <div className="form-group">
                          <label className="form-label">Note / Description</label>
                          <textarea 
                            className="curated-input" 
                            style={{ height: 80, resize: 'none' }}
                            placeholder="Quick bookmark note..." 
                            value={siteDesc}
                            onChange={(e) => setSiteDesc(e.target.value)}
                          />
                        </div>
                        <button type="submit" className="curated-btn primary" style={{ width: '100%' }} disabled={createSiteMutation.isLoading}>
                          {createSiteMutation.isLoading ? 'Saving...' : 'Add Site'}
                        </button>
                      </form>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </main>
      ) : viewMode === 'gallery' ? (
        <main className="container" style={{ padding: '40px 24px', flex: 1 }}>
          <div style={styles.banner}>
            <h1>Curated Public Showcase</h1>
            <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>
              Inspect and discover collections and resources saved publicly by our curators.
            </p>
          </div>

          {publicSitesLoading ? (
            <div style={{ textAlign: 'center', padding: '60px 0' }}>
              <div style={styles.spinner}></div>
              <p style={{ marginTop: 12, color: 'var(--text-secondary)' }}>Loading gallery feed...</p>
            </div>
          ) : publicSites.length === 0 ? (
            <div style={styles.emptyState}>No public websites have been shared yet. Login and share yours!</div>
          ) : (
            <div style={{ marginTop: 16 }}>
              <MasonryGrid 
                sites={publicSites} 
                user={user} 
                deleteSiteMutation={deleteSiteMutation} 
              />
            </div>
          )}
        </main>
      ) : (
        <main className="container" style={{ padding: '40px 24px', flex: 1 }}>
          <div style={styles.colHeader}>
            <div>
              <h1>Personal Collections Workspace</h1>
              <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>
                Manage your websites, organize them into folders, and toggle visibility.
              </p>
            </div>
            
            <button 
              onClick={() => setIsCreatingCol(!isCreatingCol)} 
              className="curated-btn primary"
              style={{ padding: '8px 16px', fontSize: 13 }}
            >
              {isCreatingCol ? 'Cancel' : '+ New Collection'}
            </button>
          </div>

          {isCreatingCol && (
            <div style={styles.newColFormBox}>
              <h3 style={{ marginBottom: 16 }}>Create New Collection</h3>
              <form onSubmit={handleCreateColSubmit} style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
                <div style={{ flex: 1, minWidth: 200 }} className="form-group">
                  <label className="form-label">Collection Name</label>
                  <input 
                    type="text" 
                    className="curated-input" 
                    placeholder="e.g. Developer Tools" 
                    value={colName}
                    onChange={(e) => setColName(e.target.value)}
                    required
                  />
                </div>
                <div style={{ flex: 2, minWidth: 280 }} className="form-group">
                  <label className="form-label">Note / Summary (Optional)</label>
                  <input 
                    type="text" 
                    className="curated-input" 
                    placeholder="A short note..." 
                    value={colDesc}
                    onChange={(e) => setColDesc(e.target.value)}
                  />
                </div>
                <div style={{ marginBottom: 28, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input 
                    type="checkbox" 
                    id="colPublicCheck"
                    checked={colPublic}
                    onChange={(e) => setColPublic(e.target.checked)}
                    style={{ width: 16, height: 16, cursor: 'pointer' }}
                  />
                  <label htmlFor="colPublicCheck" style={{ fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>Make Public</label>
                </div>
                <div style={{ marginBottom: 20 }}>
                  <button type="submit" className="curated-btn primary" disabled={createColMutation.isLoading}>
                    {createColMutation.isLoading ? 'Creating...' : 'Create Collection'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {collectionsLoading ? (
            <div style={{ textAlign: 'center', padding: '60px 0' }}>
              <div style={styles.spinner}></div>
              <p style={{ marginTop: 12, color: 'var(--text-secondary)' }}>Loading collections...</p>
            </div>
          ) : collections.length === 0 ? (
            <div style={styles.emptyState}>
              No collections found. Create a new collection using the button above to get started!
            </div>
          ) : (
            <div style={styles.collectionGrid}>
              {collections.map((col) => (
                <div key={col._id} onClick={() => setSelectedColId(col._id)} className="curated-card">
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                      <h3 style={{ fontSize: 17 }}>{col.name}</h3>
                      <span className={`badge ${col.isPublic ? 'public' : 'private'}`}>
                        {col.isPublic ? 'Public' : 'Private'}
                      </span>
                    </div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>
                      {col.description || 'No description provided.'}
                    </p>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                    <span className="text-mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {col.siteCount} Saved Bookmark{col.siteCount !== 1 ? 's' : ''}
                    </span>
                    <span style={{ fontSize: 13, color: 'var(--primary-action)', fontWeight: 600 }}>Open &rarr;</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div style={styles.devPanel}>
            <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
              DEV // SCHEMATIC CHECK
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 8 }}>
              <button onClick={runGraphQL} className="curated-btn secondary" style={{ padding: '6px 12px', fontSize: 12 }} disabled={testingGql}>
                {testingGql ? 'Fetching...' : 'Check GraphQL Resolver'}
              </button>
              <code style={{ fontSize: 12, fontFamily: 'var(--font-mono)', background: 'var(--bg-page)', padding: '6px 12px', borderRadius: 4, border: '1px solid var(--border)' }}>
                {graphqlData}
              </code>
            </div>
          </div>
        </main>
      )}

      <Dialog open={showAuthModal} onClose={() => setShowAuthModal(false)} className="modal-overlay">
        <DialogPanel className="modal-content">
          <button className="modal-close-btn" onClick={() => setShowAuthModal(false)}>
            &times;
          </button>
          
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <DialogTitle as="h2" style={{ fontSize: 24, fontWeight: 800 }}>
              {isLogin ? 'Access Portal' : 'Register Account'}
            </DialogTitle>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 6 }}>
              {isLogin ? 'Sign in to access your curated dashboard.' : 'Sign up to start curating links.'}
            </p>
          </div>

          {errorMsg && <div style={styles.errorAlert}>{errorMsg}</div>}
          {successMsg && <div style={styles.successAlert}>{successMsg}</div>}

          {isLogin ? (
            <form onSubmit={handleLoginSubmit}>
              <div className="form-group">
                <label className="form-label">Email Address</label>
                <input 
                  type="email" 
                  className="curated-input" 
                  placeholder="name@domain.com"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Password</label>
                <input 
                  type="password" 
                  className="curated-input" 
                  placeholder="••••••••"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="curated-btn primary" style={{ width: '100%', marginTop: 8 }} disabled={loginMutation.isLoading}>
                {loginMutation.isLoading ? 'Authenticating...' : 'Sign In'}
              </button>

              <div style={{ textAlign: 'center', marginTop: 16 }}>
                <button 
                  type="button" 
                  onClick={() => { setIsLogin(false); setErrorMsg(''); setSuccessMsg(''); }} 
                  style={styles.modalSwitchBtn}
                >
                  Need an account? Sign up
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit}>
              <div className="form-group">
                <label className="form-label">Full Name</label>
                <input 
                  type="text" 
                  className="curated-input" 
                  placeholder="Robin"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Email Address</label>
                <input 
                  type="email" 
                  className="curated-input" 
                  placeholder="name@domain.com"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Password</label>
                <input 
                  type="password" 
                  className="curated-input" 
                  placeholder="Min. 6 characters"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="curated-btn primary" style={{ width: '100%', marginTop: 8 }} disabled={registerMutation.isLoading}>
                {registerMutation.isLoading ? 'Creating account...' : 'Create Account'}
              </button>

              <div style={{ textAlign: 'center', marginTop: 16 }}>
                <button 
                  type="button" 
                  onClick={() => { setIsLogin(true); setErrorMsg(''); setSuccessMsg(''); }} 
                  style={styles.modalSwitchBtn}
                >
                  Already have an account? Sign in
                </button>
              </div>
            </form>
          )}
        </DialogPanel>
      </Dialog>

    </div>
  );
}

const styles = {
  centerSpinner: {
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    height: '100vh',
    width: '100vw',
    background: 'var(--bg-page)',
  },
  spinner: {
    width: '28px',
    height: '28px',
    border: '3px solid var(--border)',
    borderTop: '3px solid var(--primary-action)',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite',
  },
  headerNavBtn: {
    background: 'none',
    border: 'none',
    fontSize: '14.5px',
    fontWeight: '700',
    cursor: 'pointer',
    padding: '8px 12px',
    transition: 'color 0.2s ease',
  },
  userStatus: {
    fontSize: '13.5px',
    color: 'var(--text-secondary)',
  },
  authMain: {
    flex: 1,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    padding: '40px 20px',
  },
  authContainer: {
    width: '100%',
    maxWidth: '380px',
    display: 'flex',
    flexDirection: 'column',
    gap: '24px',
  },
  authHeader: {
    textAlign: 'center',
  },
  authCard: {
    background: 'var(--bg-surface)',
    border: '1px solid var(--border)',
    borderRadius: '12px',
    padding: '32px',
    boxShadow: '0 4px 20px rgba(26, 26, 46, 0.02)',
  },
  errorAlert: {
    padding: '12px 16px',
    background: 'rgba(239, 68, 68, 0.05)',
    border: '1px solid rgba(239, 68, 68, 0.2)',
    borderRadius: '8px',
    color: 'var(--private-badge)',
    fontSize: '13.5px',
    fontWeight: '500',
    marginBottom: '16px',
  },
  successAlert: {
    padding: '12px 16px',
    background: 'rgba(16, 185, 129, 0.05)',
    border: '1px solid rgba(16, 185, 129, 0.2)',
    borderRadius: '8px',
    color: 'var(--success)',
    fontSize: '13.5px',
    fontWeight: '500',
    marginBottom: '16px',
  },
  banner: {
    marginBottom: '32px',
  },
  colHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: '24px',
    marginBottom: '32px',
  },
  toggleBtn: {
    border: '1px solid',
    borderRadius: '8px',
    padding: '10px 18px',
    fontSize: '11px',
    fontWeight: '800',
    letterSpacing: '0.8px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
  },
  collectionPanel: {
    display: 'flex',
    gap: '32px',
    flexWrap: 'wrap-reverse',
  },
  emptyState: {
    background: 'var(--bg-surface)',
    border: '1px dashed var(--border)',
    borderRadius: '12px',
    padding: '48px 24px',
    textAlign: 'center',
    color: 'var(--text-secondary)',
    fontSize: '14.5px',
    width: '100%',
  },
  addCardForm: {
    background: 'var(--bg-surface)',
    border: '1px solid var(--border)',
    borderRadius: '12px',
    padding: '24px',
    position: 'sticky',
    top: '100px',
  },
  deleteOverlayBtn: {
    marginTop: '12px',
    padding: '6px 12px',
    background: 'rgba(239, 68, 68, 0.2)',
    color: '#ff6b6b',
    border: 'none',
    borderRadius: '4px',
    fontSize: '11px',
    fontWeight: '700',
    cursor: 'pointer',
    width: '100%',
    textAlign: 'center',
  },
  newColFormBox: {
    background: 'var(--bg-surface)',
    border: '1px solid var(--border)',
    borderRadius: '12px',
    padding: '24px',
    marginBottom: '32px',
    boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
  },
  collectionGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
    gap: '24px',
  },
  modalSwitchBtn: {
    background: 'none',
    border: 'none',
    fontSize: '13px',
    color: 'var(--primary-action)',
    fontWeight: '600',
    cursor: 'pointer',
  },
  devPanel: {
    marginTop: '80px',
    paddingTop: '24px',
    borderTop: '1px solid var(--border)',
  },
};
