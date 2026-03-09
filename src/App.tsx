import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Coffee, Flame, ClipboardList, Package, Trash2, LayoutDashboard, Sparkles, Loader2, BrainCircuit, ShoppingBag, History, ChevronRight, Settings } from 'lucide-react';
import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { getFirestore, collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, serverTimestamp, getDoc, setDoc, increment, getDocs } from 'firebase/firestore';
import { app } from './firebase';
import { callGemini } from './gemini';
import type { GreenBean, RoastedBean, RoastSession, RoastProfile, TabType, ModalType } from './types';

const auth = getAuth(app);
const db = getFirestore(app);
const APP_ID = 'oxo-roast-v1';

// ── Oxocarbon palette ──────────────────────────────────────────
const C = {
  base: '#161616', e01: '#262626', e02: '#393939', e03: '#525252', e04: '#6f6f6f',
  text: '#f4f4f4', sub: '#a8a8a8',
  green: '#42be65', teal: '#08bdba', cyan: '#3ddbd9', blue: '#78a9ff',
  purple: '#be95ff', pink: '#ff7eb6', magenta: '#ee5396', red: '#fa4d56',
};

// ── Shared styles ─────────────────────────────────────────────
const inputStyle: React.CSSProperties = {
  width: '100%', background: C.base, border: `1px solid ${C.e02}`,
  borderRadius: 0, padding: '6px 10px', color: C.text,
  fontFamily: '"IBM Plex Mono", monospace', fontSize: 12, outline: 'none',
};
const btnBase: React.CSSProperties = {
  fontFamily: '"IBM Plex Mono", monospace', cursor: 'pointer',
  fontSize: 12, border: 'none', borderRadius: 0,
};

// ── Sub-components ────────────────────────────────────────────

function NavItem({ active, onClick, icon, label, color }: {
  active: boolean; onClick: () => void; icon: React.ReactNode; label: string; color: string;
}) {
  return (
    <button onClick={onClick} style={{
      ...btnBase, display: 'flex', alignItems: 'center', gap: 8,
      width: '100%', padding: '7px 12px',
      background: active ? `${color}18` : 'transparent',
      color: active ? color : C.e04,
      borderLeft: active ? `2px solid ${color}` : '2px solid transparent',
      transition: 'all 0.1s',
    }}>
      {icon}
      <span style={{ fontSize: 11, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{label}</span>
      {active && <ChevronRight size={10} style={{ marginLeft: 'auto' }} />}
    </button>
  );
}

function Panel({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{
      background: C.e01, border: `1px solid ${C.e02}`,
      borderRadius: 0, ...style,
    }}>
      {children}
    </div>
  );
}

function StatBlock({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <Panel style={{ padding: '14px 16px', borderLeft: `3px solid ${accent}`, flex: 1, minWidth: 0 }}>
      <div style={{ color: C.e04, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6 }}>{label}</div>
      <div style={{ color: C.text, fontSize: 20, fontWeight: 600, letterSpacing: '-0.02em' }}>{value}</div>
    </Panel>
  );
}

function Tag({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span style={{
      background: `${color}22`, color, border: `1px solid ${color}44`,
      padding: '1px 6px', fontSize: 10, letterSpacing: '0.06em',
      textTransform: 'uppercase', borderRadius: 0,
    }}>{children}</span>
  );
}

function Empty({ msg, action, actionLabel }: { msg: string; action?: () => void; actionLabel?: string }) {
  return (
    <div style={{ textAlign: 'center', padding: '48px 24px', color: C.e03 }}>
      <div style={{ fontSize: 11, letterSpacing: '0.05em', marginBottom: 12 }}>{msg}</div>
      {action && actionLabel && (
        <button onClick={action} style={{ ...btnBase, padding: '6px 14px', background: `${C.blue}22`, color: C.blue, border: `1px solid ${C.blue}44`, fontSize: 11 }}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

function Modal({ open, onClose, title, accent, children }: {
  open: boolean; onClose: () => void; title: string; accent: string; children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{ background: C.e01, border: `1px solid ${accent}66`, width: '100%', maxWidth: 440, maxHeight: '90vh', overflowY: 'auto', borderRadius: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderBottom: `1px solid ${C.e02}`, background: `${accent}11` }}>
          <span style={{ color: accent, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 }}>{title}</span>
          <button onClick={onClose} style={{ ...btnBase, color: C.e04, background: 'none', fontSize: 16, padding: '0 4px' }}>&times;</button>
        </div>
        <div style={{ padding: 16 }}>{children}</div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ color: C.e04, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>{label}</div>
      {children}
    </div>
  );
}

function Btn({ onClick, color, children, type = 'button', disabled, full }: {
  onClick?: () => void; color: string; children: React.ReactNode;
  type?: 'button' | 'submit'; disabled?: boolean; full?: boolean;
}) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} style={{
      ...btnBase, padding: '7px 14px', fontSize: 11,
      background: disabled ? C.e02 : `${color}22`,
      color: disabled ? C.e04 : color,
      border: `1px solid ${disabled ? C.e02 : color + '66'}`,
      width: full ? '100%' : undefined,
      opacity: disabled ? 0.5 : 1,
      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
      letterSpacing: '0.04em', textTransform: 'uppercase',
    }}>
      {children}
    </button>
  );
}

// ── Main App ─────────────────────────────────────────────────

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [greenBeans, setGreenBeans] = useState<GreenBean[]>([]);
  const [roastedBeans, setRoastedBeans] = useState<RoastedBean[]>([]);
  const [roastSessions, setRoastSessions] = useState<RoastSession[]>([]);
  const [profiles, setProfiles] = useState<RoastProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState<ModalType>(null);
  const [notification, setNotification] = useState<{ msg: string; ok: boolean } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);
  const [selectedBeanForAi, setSelectedBeanForAi] = useState('');
  const [formData, setFormData] = useState<any>({});
  const [sessionBatches, setSessionBatches] = useState(1);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    return onAuthStateChanged(auth, async u => {
      if (u) { setUser(u); setAuthLoading(false); }
      else { try { await signInAnonymously(auth); } catch { setAuthLoading(false); } }
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    const base = `artifacts/${APP_ID}/users/${user.uid}`;
    const u1 = onSnapshot(collection(db, base, 'green_inventory'), s =>
      setGreenBeans(s.docs.map(d => ({ id: d.id, ...d.data() } as GreenBean)).sort((a, b) => a.name.localeCompare(b.name))));
    const u2 = onSnapshot(collection(db, base, 'roasted_inventory'), s =>
      setRoastedBeans(s.docs.map(d => ({ id: d.id, ...d.data() } as RoastedBean)).sort((a, b) => a.name.localeCompare(b.name))));
    const u3 = onSnapshot(collection(db, base, 'roast_sessions'), s =>
      setRoastSessions(s.docs.map(d => ({ id: d.id, ...d.data() } as RoastSession)).sort((a, b) => (b.date?.seconds || 0) - (a.date?.seconds || 0))));
    const u4 = onSnapshot(collection(db, base, 'profiles'), s => {
      setProfiles(s.docs.map(d => ({ id: d.id, ...d.data() } as RoastProfile)));
      setLoading(false);
    });
    return () => { u1(); u2(); u3(); u4(); };
  }, [user]);

  const totalGreen = useMemo(() => greenBeans.reduce((a, b) => a + b.weightLbs, 0), [greenBeans]);
  const totalRoasted = useMemo(() => roastedBeans.reduce((a, b) => a + b.weightLbs, 0), [roastedBeans]);
  const totalValue = useMemo(() => greenBeans.reduce((a, b) => a + b.weightLbs * b.costPerLb, 0), [greenBeans]);

  const notify = (msg: string, ok: boolean) => {
    setNotification({ msg, ok });
    setTimeout(() => setNotification(null), 3000);
  };

  const openModal = (type: ModalType) => {
    setModalType(type); setFormData({}); setIsModalOpen(true);
    setSelectedBeanForAi(''); setSessionBatches(1); setAnalysisResult(null);
  };
  const closeModal = () => { setIsModalOpen(false); setModalType(null); setAnalysisResult(null); };

  const base = user ? `artifacts/${APP_ID}/users/${user.uid}` : '';
  const f = (key: string) => (e: React.ChangeEvent<any>) => setFormData((p: any) => ({ ...p, [key]: e.target.value }));

  const addBean = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, base, 'green_inventory'), {
        ...formData, weightLbs: parseFloat(formData.weightLbs) || 0,
        costPerLb: parseFloat(formData.costPerLb) || 0, purchaseDate: serverTimestamp(),
      });
      notify('inventory updated', true); closeModal();
    } catch { notify('failed to add', false); }
  };

  const logSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const green = sessionBatches * 6;
    const roasted = parseFloat(formData.totalRoastedWeight) || 0;
    const shrinkage = ((green - roasted) / green) * 100;
    const bean = greenBeans.find(b => b.id === formData.beanId);
    if (!bean) return notify('select a bean', false);
    if (bean.weightLbs < green) return notify(`need ${green}lbs, have ${bean.weightLbs.toFixed(1)}`, false);
    try {
      await addDoc(collection(db, base, 'roast_sessions'), {
        ...formData, batchCount: sessionBatches, beanName: bean.name,
        totalGreenWeight: green, totalRoastedWeight: roasted, shrinkage, date: serverTimestamp(),
      });
      await updateDoc(doc(db, base, 'green_inventory', bean.id), { weightLbs: increment(-green) });
      const rRef = doc(db, base, 'roasted_inventory', bean.id);
      const rDoc = await getDoc(rRef);
      if (rDoc.exists()) await updateDoc(rRef, { weightLbs: increment(roasted), lastRoastDate: serverTimestamp(), name: bean.name });
      else await setDoc(rRef, { name: bean.name, weightLbs: roasted, lastRoastDate: serverTimestamp() });
      notify('session logged', true); closeModal();
    } catch (err) { console.error(err); notify('failed to log', false); }
  };

  const addProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await addDoc(collection(db, base, 'profiles'), formData); notify('profile created', true); closeModal(); }
    catch { notify('error creating profile', false); }
  };

  const del = async (col: string, id: string) => {
    if (!window.confirm('delete?')) return;
    try { await deleteDoc(doc(db, base, col, id)); notify('deleted', true); }
    catch { notify('delete failed', false); }
  };

  const genAI = async () => {
    const bean = greenBeans.find(b => b.id === selectedBeanForAi);
    if (!bean) return;
    setAiLoading(true);
    try {
      const r = JSON.parse((await callGemini(`Master coffee roaster. Bean: ${bean.name}, ${bean.origin}, ${bean.process}. Return strict JSON only: {"name":"...","chargeTemp":"...","description":"..."}`)).replace(/```json|```/g, '').trim());
      setFormData((p: any) => ({ ...p, name: r.name, chargeTemp: r.chargeTemp, description: r.description }));
      notify('ai profile generated', true);
    } catch { notify('ai failed', false); }
    finally { setAiLoading(false); }
  };

  const analyzeAI = async (s: RoastSession) => {
    setModalType('analysis'); setAnalysisResult(null); setAiLoading(true); setIsModalOpen(true);
    try { setAnalysisResult(await callGemini(`Coffee QC. Bean: ${s.beanName}. ${s.batchCount} batches. ${s.totalGreenWeight}lbs green → ${s.totalRoastedWeight}lbs roasted. Shrinkage: ${s.shrinkage.toFixed(1)}%. Notes: ${s.notes||'none'}.\n3-bullet analysis: 1. shrinkage assessment 2. flavor prediction 3. improvement suggestion`)); }
    catch { setAnalysisResult('analysis unavailable'); }
    finally { setAiLoading(false); }
  };

  // ── Clear all data ────────────────────────────────────────────
  const clearAllData = async (which: 'all' | 'green' | 'roasted' | 'sessions' | 'profiles') => {
    const labels: Record<string, string> = {
      all: 'ALL data (green inventory, roasted stock, sessions, profiles)',
      green: 'all green inventory',
      roasted: 'all roasted stock',
      sessions: 'all roast sessions',
      profiles: 'all profiles',
    };
    if (!window.confirm(`Delete ${labels[which]}? This cannot be undone.`)) return;
    setClearing(true);
    const cols = which === 'all'
      ? ['green_inventory','roasted_inventory','roast_sessions','profiles']
      : which === 'sessions' ? ['roast_sessions'] : [which === 'green' ? 'green_inventory' : which === 'roasted' ? 'roasted_inventory' : which];
    try {
      for (const col of cols) {
        const snap = await getDocs(collection(db, base, col));
        await Promise.all(snap.docs.map(d => deleteDoc(doc(db, base, col, d.id))));
      }
      notify(`cleared ${labels[which]}`, true);
    } catch { notify('clear failed', false); }
    finally { setClearing(false); }
  };

  const navItems: { tab: TabType; label: string; icon: React.ReactNode; color: string }[] = [
    { tab: 'dashboard',          label: 'dashboard',     icon: <LayoutDashboard size={13} />, color: C.blue   },
    { tab: 'green_inventory',    label: 'green stock',   icon: <Package size={13} />,         color: C.green  },
    { tab: 'roasted_inventory',  label: 'roasted',       icon: <ShoppingBag size={13} />,     color: C.teal   },
    { tab: 'sessions',           label: 'sessions',      icon: <History size={13} />,         color: C.pink   },
    { tab: 'profiles',           label: 'profiles',      icon: <ClipboardList size={13} />,   color: C.purple },
    { tab: 'settings',           label: 'settings',      icon: <Settings size={13} />,        color: C.e04    },
  ];

  if (authLoading) return (
    <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.base, color: C.e03, fontFamily: '"IBM Plex Mono", monospace', fontSize: 11, letterSpacing: '0.1em' }}>
      initializing oxo.roast...
    </div>
  );

  const activeNav = navItems.find(n => n.tab === activeTab)!;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: C.base, overflow: 'hidden' }}>

      {/* Toast */}
      {notification && (
        <div style={{
          position: 'fixed', top: 12, right: 12, zIndex: 200,
          background: C.e01, border: `1px solid ${notification.ok ? C.green : C.red}`,
          borderLeft: `3px solid ${notification.ok ? C.green : C.red}`,
          padding: '7px 14px', color: notification.ok ? C.green : C.red,
          fontSize: 11, letterSpacing: '0.05em', fontFamily: '"IBM Plex Mono", monospace',
        }}>
          {notification.ok ? '✓' : '✗'} {notification.msg}
        </div>
      )}

      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', height: 36, borderBottom: `1px solid ${C.e02}`, background: C.e01, padding: '0 14px', gap: 10, flexShrink: 0 }}>
        <Coffee size={13} style={{ color: C.pink }} />
        <span style={{ color: C.text, fontSize: 12, fontWeight: 600, letterSpacing: '0.08em' }}>OXO</span>
        <span style={{ color: C.pink, fontSize: 12, fontWeight: 600, letterSpacing: '0.08em' }}>.ROAST</span>
        <span style={{ color: C.e03, fontSize: 10, marginLeft: 4 }}>v2.0</span>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 16, alignItems: 'center' }}>
          {[
            { label: `${totalGreen.toFixed(0)}lb green`, color: C.green },
            { label: `${totalRoasted.toFixed(0)}lb roasted`, color: C.teal },
            { label: `$${totalValue.toFixed(0)}`, color: C.purple },
          ].map(t => (
            <span key={t.label} style={{ color: t.color, fontSize: 10, letterSpacing: '0.04em' }}>{t.label}</span>
          ))}
        </div>
      </div>

      {/* Body */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>

        {/* Sidebar */}
        <div style={{ width: 180, background: C.e01, borderRight: `1px solid ${C.e02}`, display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
          <div style={{ padding: '8px 0', flex: 1 }}>
            {navItems.map(n => (
              <NavItem key={n.tab} active={activeTab === n.tab} onClick={() => setActiveTab(n.tab)} icon={n.icon} label={n.label} color={n.color} />
            ))}
          </div>
          <div style={{ padding: '8px 14px', borderTop: `1px solid ${C.e02}`, color: C.e03, fontSize: 10 }}>
            <div>uid:{user?.uid?.slice(0, 8)}</div>
            <div style={{ color: C.green, marginTop: 2 }}>● connected</div>
          </div>
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflow: 'auto', padding: 20 }}>

          {/* Section header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, paddingBottom: 10, borderBottom: `1px solid ${C.e02}` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ color: activeNav.color, display: 'flex' }}>{activeNav.icon}</span>
              <span style={{ color: C.text, fontSize: 13, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase' }}>{activeNav.label}</span>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {activeTab === 'green_inventory' && (
                <Btn color={C.green} onClick={() => openModal('addBean')}><Plus size={11} /> add lot</Btn>
              )}
              {activeTab === 'sessions' && (
                <Btn color={C.pink} onClick={() => openModal('logSession')}><Flame size={11} /> log session</Btn>
              )}
              {activeTab === 'profiles' && (
                <Btn color={C.purple} onClick={() => openModal('addProfile')}><Plus size={11} /> new profile</Btn>
              )}
            </div>
          </div>

          {/* ── Dashboard ── */}
          {activeTab === 'dashboard' && (
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 8, marginBottom: 20 }}>
                <StatBlock label="green stock" value={`${totalGreen.toFixed(1)} lbs`} accent={C.green} />
                <StatBlock label="roasted stock" value={`${totalRoasted.toFixed(1)} lbs`} accent={C.teal} />
                <StatBlock label="total value" value={`$${totalValue.toFixed(0)}`} accent={C.purple} />
                <StatBlock label="sessions" value={roastSessions.length.toString()} accent={C.pink} />
              </div>

              <div style={{ color: C.e04, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>recent activity</div>
              {roastSessions.length === 0 ? (
                <Empty msg="no sessions logged" action={() => { setActiveTab('sessions'); openModal('logSession'); }} actionLabel="log first session" />
              ) : (
                <Panel>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${C.e02}` }}>
                        {['date','bean','batches','yield','shrinkage'].map(h => (
                          <th key={h} style={{ padding: '7px 12px', color: C.e04, fontWeight: 400, textAlign: h === 'batches' ? 'center' : h === 'yield' || h === 'shrinkage' ? 'right' : 'left', textTransform: 'uppercase', letterSpacing: '0.06em', fontSize: 10 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {roastSessions.slice(0, 8).map(s => (
                        <tr key={s.id} style={{ borderBottom: `1px solid ${C.e02}` }}>
                          <td style={{ padding: '7px 12px', color: C.e04 }}>{s.date ? new Date(s.date.seconds*1000).toLocaleDateString() : '—'}</td>
                          <td style={{ padding: '7px 12px', color: C.text }}>{s.beanName}</td>
                          <td style={{ padding: '7px 12px', color: C.pink, textAlign: 'center' }}>{s.batchCount}</td>
                          <td style={{ padding: '7px 12px', color: C.sub, textAlign: 'right' }}>{s.totalRoastedWeight}lb</td>
                          <td style={{ padding: '7px 12px', color: C.green, textAlign: 'right' }}>{s.shrinkage.toFixed(1)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Panel>
              )}
            </div>
          )}

          {/* ── Green Inventory ── */}
          {activeTab === 'green_inventory' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {loading ? <div style={{ color: C.e04, fontSize: 11 }}>loading...</div> :
               greenBeans.length === 0 ? <Empty msg="no green beans in inventory" action={() => openModal('addBean')} actionLabel="add first lot" /> :
               greenBeans.map(b => (
                <Panel key={b.id} style={{ padding: '12px 14px', borderLeft: `3px solid ${C.green}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                    <div>
                      <div style={{ color: C.text, fontWeight: 600, marginBottom: 2 }}>{b.name}</div>
                      <div style={{ color: C.e04, fontSize: 10 }}>{b.origin} / {b.process}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <Tag color={C.green}>{b.weightLbs.toFixed(1)} lbs</Tag>
                      <button onClick={() => del('green_inventory', b.id)} style={{ ...btnBase, color: C.e03, background: 'none', padding: 4 }}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 20, fontSize: 11 }}>
                    <span style={{ color: C.e04 }}>cost/lb <span style={{ color: C.sub }}>${b.costPerLb?.toFixed(2)}</span></span>
                    <span style={{ color: C.e04 }}>value <span style={{ color: C.green }}>${(b.weightLbs * b.costPerLb).toFixed(0)}</span></span>
                    {b.notes && <span style={{ color: C.e04, fontStyle: 'italic' }}>{b.notes}</span>}
                  </div>
                </Panel>
              ))}
            </div>
          )}

          {/* ── Roasted Stock ── */}
          {activeTab === 'roasted_inventory' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {roastedBeans.length === 0 ? <Empty msg="no roasted stock — log a session to populate" action={() => { setActiveTab('sessions'); openModal('logSession'); }} actionLabel="log session" /> :
               roastedBeans.map(b => (
                <Panel key={b.id} style={{ padding: '12px 14px', borderLeft: `3px solid ${C.teal}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ color: C.text, fontWeight: 600, marginBottom: 2 }}>{b.name}</div>
                    <div style={{ color: C.e04, fontSize: 10 }}>{b.lastRoastDate ? `last roast ${new Date(b.lastRoastDate.seconds*1000).toLocaleDateString()}` : 'no date'}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ color: C.teal, fontSize: 18, fontWeight: 600 }}>{b.weightLbs.toFixed(1)}</div>
                    <div style={{ color: C.e04, fontSize: 10 }}>lbs in stock</div>
                  </div>
                </Panel>
              ))}
            </div>
          )}

          {/* ── Sessions ── */}
          {activeTab === 'sessions' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {roastSessions.length === 0 ? <Empty msg="no sessions logged" action={() => openModal('logSession')} actionLabel="log first session" /> :
               roastSessions.map(s => (
                <Panel key={s.id} style={{ padding: '12px 14px', borderLeft: `3px solid ${C.pink}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                    <div>
                      <div style={{ color: C.text, fontWeight: 600, marginBottom: 2 }}>{s.beanName}</div>
                      <div style={{ color: C.e04, fontSize: 10 }}>{s.date ? new Date(s.date.seconds*1000).toLocaleDateString() : '—'}{s.profileName ? ` · ${s.profileName}` : ''}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <Btn color={C.purple} onClick={() => analyzeAI(s)}><BrainCircuit size={11} /> analyze</Btn>
                      <button onClick={() => del('roast_sessions', s.id)} style={{ ...btnBase, color: C.e03, background: 'none', padding: 4 }}><Trash2 size={12} /></button>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 20, fontSize: 11 }}>
                    <span style={{ color: C.e04 }}>batches <span style={{ color: C.pink }}>{s.batchCount}</span></span>
                    <span style={{ color: C.e04 }}>green <span style={{ color: C.sub }}>{s.totalGreenWeight}lb</span></span>
                    <span style={{ color: C.e04 }}>yield <span style={{ color: C.sub }}>{s.totalRoastedWeight}lb</span></span>
                    <span style={{ color: C.e04 }}>shrinkage <span style={{ color: C.green }}>{s.shrinkage.toFixed(1)}%</span></span>
                  </div>
                  {s.notes && <div style={{ color: C.e04, fontSize: 10, marginTop: 6, fontStyle: 'italic' }}>{s.notes}</div>}
                </Panel>
              ))}
            </div>
          )}

          {/* ── Profiles ── */}
          {activeTab === 'profiles' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {profiles.length === 0 ? <Empty msg="no profiles — create one or generate with ai" action={() => openModal('addProfile')} actionLabel="create profile" /> :
               profiles.map(p => (
                <Panel key={p.id} style={{ padding: '12px 14px', borderLeft: `3px solid ${C.purple}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <div style={{ color: C.text, fontWeight: 600 }}>{p.name}</div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <Tag color={C.purple}>{p.chargeTemp}°C</Tag>
                      <button onClick={() => del('profiles', p.id)} style={{ ...btnBase, color: C.e03, background: 'none', padding: 4 }}><Trash2 size={12} /></button>
                    </div>
                  </div>
                  <div style={{ color: C.e04, fontSize: 11 }}>{p.description}</div>
                </Panel>
              ))}
            </div>
          )}

          {/* ── Settings ── */}
          {activeTab === 'settings' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 480 }}>

              <Panel style={{ padding: '14px 16px', borderLeft: `3px solid ${C.blue}` }}>
                <div style={{ color: C.e04, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>app info</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: C.e04 }}>version</span><span style={{ color: C.sub }}>2.0</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: C.e04 }}>user id</span><span style={{ color: C.sub, fontFamily: '"IBM Plex Mono", monospace' }}>{user?.uid?.slice(0, 16)}...</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: C.e04 }}>green lots</span><span style={{ color: C.green }}>{greenBeans.length}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: C.e04 }}>roasted items</span><span style={{ color: C.teal }}>{roastedBeans.length}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: C.e04 }}>sessions</span><span style={{ color: C.pink }}>{roastSessions.length}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: C.e04 }}>profiles</span><span style={{ color: C.purple }}>{profiles.length}</span>
                  </div>
                </div>
              </Panel>

              <Panel style={{ padding: '14px 16px', borderLeft: `3px solid ${C.red}` }}>
                <div style={{ color: C.red, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>danger zone</div>
                <div style={{ color: C.e04, fontSize: 10, marginBottom: 12 }}>These actions are permanent and cannot be undone.</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[
                    { label: 'clear green inventory',   action: () => clearAllData('green'),    color: C.red  },
                    { label: 'clear roasted stock',     action: () => clearAllData('roasted'),  color: C.red  },
                    { label: 'clear all sessions',      action: () => clearAllData('sessions'), color: C.red  },
                    { label: 'clear all profiles',      action: () => clearAllData('profiles'), color: C.red  },
                  ].map(({ label, action, color }) => (
                    <button key={label} onClick={action} disabled={clearing} style={{
                      ...btnBase, padding: '7px 12px', textAlign: 'left',
                      background: `${color}11`, color: clearing ? C.e03 : color,
                      border: `1px solid ${color}33`, fontSize: 11,
                      letterSpacing: '0.04em', textTransform: 'uppercase',
                      display: 'flex', alignItems: 'center', gap: 8,
                    }}>
                      <Trash2 size={11} /> {label}
                    </button>
                  ))}
                  <div style={{ borderTop: `1px solid ${C.e02}`, paddingTop: 8 }}>
                    <button onClick={() => clearAllData('all')} disabled={clearing} style={{
                      ...btnBase, padding: '8px 12px', width: '100%', textAlign: 'left',
                      background: `${C.red}22`, color: clearing ? C.e03 : C.red,
                      border: `1px solid ${C.red}66`, fontSize: 11,
                      letterSpacing: '0.04em', textTransform: 'uppercase',
                      display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600,
                    }}>
                      <Trash2 size={11} /> {clearing ? 'clearing...' : 'clear ALL data'}
                    </button>
                  </div>
                </div>
              </Panel>

            </div>
          )}
        </div>
      </div>

      {/* Statusline */}
      <div style={{ height: 22, background: C.e01, borderTop: `1px solid ${C.e02}`, display: 'flex', alignItems: 'center', padding: '0 12px', gap: 12, flexShrink: 0, fontSize: 10, color: C.e04, letterSpacing: '0.04em' }}>
        <span style={{ background: activeNav.color, color: C.base, padding: '0 8px', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', lineHeight: '22px', marginLeft: -12, marginRight: 4 }}>
          {activeNav.label}
        </span>
        <span style={{ color: C.e04 }}>oxo.roast</span>
        <span style={{ marginLeft: 'auto' }}>{greenBeans.length} lots · {roastSessions.length} sessions · {profiles.length} profiles</span>
        <span style={{ color: C.green }}>●</span>
      </div>

      {/* ── Modals ── */}
      <Modal open={isModalOpen && modalType === 'addBean'} onClose={closeModal} title="add green bean lot" accent={C.green}>
        <form onSubmit={addBean}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Field label="name *"><input style={inputStyle} placeholder="Ethiopia Yirgacheffe" value={formData.name||''} onChange={f('name')} required /></Field>
            <Field label="origin *"><input style={inputStyle} placeholder="Ethiopia" value={formData.origin||''} onChange={f('origin')} required /></Field>
          </div>
          <Field label="process">
            <select style={inputStyle} value={formData.process||''} onChange={f('process')}>
              <option value="">—</option>
              {['Washed','Natural','Honey','Anaerobic','Wet-Hulled'].map(p => <option key={p}>{p}</option>)}
            </select>
          </Field>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Field label="weight (lbs) *"><input style={inputStyle} type="number" step="0.1" min="0" placeholder="0.0" value={formData.weightLbs||''} onChange={f('weightLbs')} required /></Field>
            <Field label="cost/lb *"><input style={inputStyle} type="number" step="0.01" min="0" placeholder="0.00" value={formData.costPerLb||''} onChange={f('costPerLb')} required /></Field>
          </div>
          <Field label="notes"><textarea style={{ ...inputStyle, height: 60, resize: 'vertical' }} placeholder="processing notes..." value={formData.notes||''} onChange={f('notes')} /></Field>
          <Btn type="submit" color={C.green} full>add to inventory</Btn>
        </form>
      </Modal>

      <Modal open={isModalOpen && modalType === 'logSession'} onClose={closeModal} title="log roast session" accent={C.pink}>
        <form onSubmit={logSession}>
          <Field label="bean *">
            <select style={inputStyle} value={formData.beanId||''} onChange={f('beanId')} required>
              <option value="">select bean</option>
              {greenBeans.map(b => <option key={b.id} value={b.id}>{b.name} ({b.weightLbs.toFixed(1)}lbs)</option>)}
            </select>
          </Field>
          <Field label={`batches — ${sessionBatches * 6}lbs green`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button type="button" onClick={() => setSessionBatches(Math.max(1, sessionBatches-1))} style={{ ...btnBase, background: C.e02, color: C.text, padding: '4px 10px' }}>-</button>
              <span style={{ color: C.text, fontSize: 16, fontWeight: 600, minWidth: 24, textAlign: 'center' }}>{sessionBatches}</span>
              <button type="button" onClick={() => setSessionBatches(sessionBatches+1)} style={{ ...btnBase, background: C.e02, color: C.text, padding: '4px 10px' }}>+</button>
            </div>
          </Field>
          <Field label="roasted weight (lbs) *"><input style={inputStyle} type="number" step="0.1" min="0" placeholder="0.0" value={formData.totalRoastedWeight||''} onChange={f('totalRoastedWeight')} required /></Field>
          <Field label="profile used">
            <select style={inputStyle} value={formData.profileName||''} onChange={f('profileName')}>
              <option value="">none</option>
              {profiles.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="notes"><textarea style={{ ...inputStyle, height: 60, resize: 'vertical' }} placeholder="observations..." value={formData.notes||''} onChange={f('notes')} /></Field>
          <Btn type="submit" color={C.pink} full>log session</Btn>
        </form>
      </Modal>

      <Modal open={isModalOpen && modalType === 'addProfile'} onClose={closeModal} title="new roast profile" accent={C.purple}>
        <form onSubmit={addProfile}>
          <Field label="generate from bean">
            <select style={inputStyle} value={selectedBeanForAi} onChange={e => setSelectedBeanForAi(e.target.value)}>
              <option value="">select bean for ai generation</option>
              {greenBeans.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <div style={{ marginBottom: 14 }}>
            <Btn color={C.purple} onClick={genAI} disabled={!selectedBeanForAi || aiLoading} full>
              {aiLoading ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
              {aiLoading ? 'generating...' : 'generate with ai'}
            </Btn>
          </div>
          <Field label="profile name *"><input style={inputStyle} placeholder="City+ Nordic Light" value={formData.name||''} onChange={f('name')} required /></Field>
          <Field label="charge temp (°C) *"><input style={inputStyle} type="number" placeholder="200" value={formData.chargeTemp||''} onChange={f('chargeTemp')} required /></Field>
          <Field label="description"><textarea style={{ ...inputStyle, height: 60, resize: 'vertical' }} placeholder="roast strategy..." value={formData.description||''} onChange={f('description')} /></Field>
          <Btn type="submit" color={C.purple} full>save profile</Btn>
        </form>
      </Modal>

      <Modal open={isModalOpen && modalType === 'analysis'} onClose={closeModal} title="ai session analysis" accent={C.purple}>
        <div style={{ minHeight: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {aiLoading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, color: C.purple }}>
              <Loader2 size={20} className="animate-spin" />
              <span style={{ fontSize: 11, letterSpacing: '0.05em' }}>analyzing...</span>
            </div>
          ) : (
            <pre style={{ color: C.sub, fontSize: 11, whiteSpace: 'pre-wrap', lineHeight: 1.6, margin: 0, fontFamily: '"IBM Plex Mono", monospace' }}>{analysisResult}</pre>
          )}
        </div>
      </Modal>
    </div>
  );
}
