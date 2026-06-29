import './App.css'

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  motion, AnimatePresence,
  useMotionValue, useTransform, useSpring,
  useInView, useScroll, useAnimationControls
} from 'framer-motion';
import {
  LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';
import { distributorAPI, reportsAPI, deleteDistributor } from './firebaseAPI';

/* ═══════════════════════════════════════════════
   GLOBAL ANIMATION VARIANTS
══════════════════════════════════════════════════ */
const pageVariants = {
  initial: { opacity: 0, y: 40, scale: 0.96, filter: 'blur(4px)' },
  animate: { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] } },
  exit:    { opacity: 0, y: -30, scale: 0.96, filter: 'blur(4px)', transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] } }
};

const staggerContainer = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08, delayChildren: 0.12 } }
};

const fadeUp = {
  hidden: { opacity: 0, y: 28, scale: 0.95 },
  show:   { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 280, damping: 24 } }
};

const fadeLeft = {
  hidden: { opacity: 0, x: -30 },
  show:   { opacity: 1, x: 0, transition: { type: 'spring', stiffness: 220, damping: 22 } }
};

/* ═══════════════════════════════════════════════
   HOOKS
══════════════════════════════════════════════════ */

// Animated number counter
function useCounter(target, duration = 1.4) {
  const [count, setCount] = useState(0);
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });

  useEffect(() => {
    if (!inView) return;
    const numeric = parseFloat(String(target).replace(/[^0-9.]/g, '')) || 0;
    const steps = 70;
    let frame = 0;
    const timer = setInterval(() => {
      frame++;
      const progress = 1 - Math.pow(1 - frame / steps, 3); // ease-out cubic
      setCount(parseFloat((numeric * progress).toFixed(2)));
      if (frame >= steps) { setCount(numeric); clearInterval(timer); }
    }, (duration * 1000) / steps);
    return () => clearInterval(timer);
  }, [inView, target, duration]);

  return { ref, count };
}

// 3D tilt from mouse position
function useTilt() {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotateX = useTransform(y, [-0.5, 0.5], [8, -8]);
  const rotateY = useTransform(x, [-0.5, 0.5], [-8, 8]);
  const sRotateX = useSpring(rotateX, { stiffness: 300, damping: 30 });
  const sRotateY = useSpring(rotateY, { stiffness: 300, damping: 30 });

  const handleMouse = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - rect.left) / rect.width - 0.5);
    y.set((e.clientY - rect.top) / rect.height - 0.5);
  };
  const handleLeave = () => { x.set(0); y.set(0); };

  return { rotateX: sRotateX, rotateY: sRotateY, handleMouse, handleLeave };
}

/* ═══════════════════════════════════════════════
   CANVAS PARTICLE SYSTEM
══════════════════════════════════════════════════ */
function ParticleCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId;

    const resize = () => {
      canvas.width  = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const N = 55;
    const particles = Array.from({ length: N }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 2 + 0.5,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      alpha: Math.random() * 0.5 + 0.1,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach(p => {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0) p.x = canvas.width;
        if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height;
        if (p.y > canvas.height) p.y = 0;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${p.alpha})`;
        ctx.fill();
      });

      // Draw connecting lines
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 120) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(255,255,255,${0.12 * (1 - dist / 120)})`;
            ctx.lineWidth = 0.5;
            ctx.stroke();
          }
        }
      }
      animId = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed', inset: 0,
        pointerEvents: 'none', zIndex: 0,
        opacity: 0.55
      }}
    />
  );
}

/* ═══════════════════════════════════════════════
   MOUSE SPOTLIGHT
══════════════════════════════════════════════════ */
function MouseSpotlight() {
  const mouseX = useMotionValue(-400);
  const mouseY = useMotionValue(-400);
  const sX = useSpring(mouseX, { stiffness: 90, damping: 20 });
  const sY = useSpring(mouseY, { stiffness: 90, damping: 20 });

  useEffect(() => {
    const onMove = (e) => { mouseX.set(e.clientX); mouseY.set(e.clientY); };
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  return (
    <motion.div
      style={{
        position: 'fixed',
        width: 400, height: 400,
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(20,184,166,0.08) 0%, transparent 70%)',
        pointerEvents: 'none',
        zIndex: 0,
        x: sX, y: sY,
        translateX: '-50%', translateY: '-50%',
      }}
    />
  );
}

/* ═══════════════════════════════════════════════
   FLOATING ORBS
══════════════════════════════════════════════════ */
function FloatingOrbs() {
  return (
    <>
      <div className="orb orb-1" />
      <div className="orb orb-2" />
      <div className="orb orb-3" />
    </>
  );
}

/* ═══════════════════════════════════════════════
   SCROLL PROGRESS BAR
══════════════════════════════════════════════════ */
function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 200, damping: 30, restDelta: 0.001 });

  return (
    <motion.div
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, height: 3,
        background: 'linear-gradient(90deg, #14b8a6, #0f766e, #5eead4)',
        transformOrigin: '0%',
        scaleX,
        zIndex: 9999,
      }}
    />
  );
}

/* ═══════════════════════════════════════════════
   CONFETTI BURST
══════════════════════════════════════════════════ */
function ConfettiBurst({ trigger }) {
  const pieces = Array.from({ length: 22 });
  const colors = ['#14b8a6','#0f766e','#5eead4','#fbbf24','#34d399','#60a5fa','#f472b6'];

  if (!trigger) return null;

  return (
    <div style={{ position: 'fixed', top: '30%', left: '50%', zIndex: 9998, pointerEvents: 'none' }}>
      {pieces.map((_, i) => {
        const angle = (i / pieces.length) * 360;
        const dist = 80 + Math.random() * 120;
        return (
          <motion.div
            key={i}
            initial={{ opacity: 1, x: 0, y: 0, scale: 0, rotate: 0 }}
            animate={{
              opacity: [1, 1, 0],
              x: Math.cos((angle * Math.PI) / 180) * dist,
              y: Math.sin((angle * Math.PI) / 180) * dist - 80,
              scale: [0, 1.2, 0.8],
              rotate: angle * 3,
            }}
            transition={{ duration: 0.9 + Math.random() * 0.4, ease: 'easeOut' }}
            style={{
              position: 'absolute',
              width: 8 + Math.random() * 8,
              height: 8 + Math.random() * 8,
              borderRadius: Math.random() > 0.5 ? '50%' : '2px',
              background: colors[i % colors.length],
              boxShadow: `0 0 6px ${colors[i % colors.length]}88`,
            }}
          />
        );
      })}
    </div>
  );
}

/* ═══════════════════════════════════════════════
   TYPEWRITER TEXT
══════════════════════════════════════════════════ */
function TypewriterText({ text, delay = 0 }) {
  const letters = text.split('');
  return (
    <span aria-label={text}>
      {letters.map((ch, i) => (
        <motion.span
          key={i}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: delay + i * 0.028, type: 'spring', stiffness: 300, damping: 24 }}
          style={{ display: 'inline-block', whiteSpace: ch === ' ' ? 'pre' : undefined }}
        >
          {ch}
        </motion.span>
      ))}
    </span>
  );
}

/* ═══════════════════════════════════════════════
   SKELETON LOADER
══════════════════════════════════════════════════ */
function SkeletonRow() {
  return (
    <tr>
      {[40, 18, 14, 16, 12, 10].map((w, i) => (
        <td key={i} style={{ padding: '16px 18px' }}>
          <div className="skeleton" style={{ width: `${w}%`, height: 14, borderRadius: 6 }} />
        </td>
      ))}
    </tr>
  );
}

function SkeletonCard() {
  return (
    <div style={{ background: 'white', borderRadius: 14, padding: '22px 24px', boxShadow: 'var(--shadow-sm)' }}>
      <div className="skeleton" style={{ width: '40%', height: 11, borderRadius: 6, marginBottom: 12 }} />
      <div className="skeleton" style={{ width: '65%', height: 28, borderRadius: 8 }} />
    </div>
  );
}

/* ═══════════════════════════════════════════════
   3D TILT STAT CARD
══════════════════════════════════════════════════ */
function StatCard({ title, value, color, icon, delay = 0 }) {
  const { ref: countRef, count } = useCounter(value);
  const tilt = useTilt();

  const raw    = String(value);
  const prefix = raw.startsWith('₹') ? '₹' : raw.startsWith('+') ? '+' : '';
  const suffix = raw.endsWith(' Cases') ? ' Cases' : raw.endsWith(' Outlets') ? ' Outlets' : '';

  return (
    <motion.div
      ref={countRef}
      style={{
        perspective: 800,
        rotateX: tilt.rotateX, rotateY: tilt.rotateY,
        transformStyle: 'preserve-3d',
      }}
      onMouseMove={tilt.handleMouse}
      onMouseLeave={tilt.handleLeave}
      initial={{ opacity: 0, y: 36, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 200, damping: 20, delay }}
      whileTap={{ scale: 0.97 }}
      className="stat-card"
    >
      {/* Animated gradient top bar */}
      <motion.div className="stat-card-bar"
        animate={{ backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'] }}
        transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
      />

      {icon && (
        <motion.div
          style={{ fontSize: 30, marginBottom: 10, display: 'inline-block' }}
          animate={{ y: [0, -4, 0], rotate: [0, 6, -6, 0] }}
          transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
        >
          {icon}
        </motion.div>
      )}

      <motion.h4 style={{ margin: '0 0 6px 0', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', fontWeight: 700 }}>
        {title}
      </motion.h4>

      <motion.span
        className="stat-value"
        style={{ fontSize: 30, fontWeight: 800, color: color || 'var(--primary)', display: 'block' }}
      >
        {prefix}
        {count >= 1000 ? Math.round(count).toLocaleString('en-IN') : Math.round(count)}
        {suffix}
      </motion.span>

      {/* Corner glow */}
      <motion.div
        style={{
          position: 'absolute', bottom: -24, right: -24,
          width: 90, height: 90,
          background: `radial-gradient(circle, ${color || 'rgba(20,184,166,0.3)'} 0%, transparent 70%)`,
          borderRadius: '50%',
        }}
        animate={{ scale: [1, 1.4, 1], opacity: [0.18, 0.3, 0.18] }}
        transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
      />
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════
   MAGNETIC BUTTON
══════════════════════════════════════════════════ */
function MagneticButton({ children, onClick, style, className, disabled, type = 'button' }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 200, damping: 20 });
  const sy = useSpring(y, { stiffness: 200, damping: 20 });

  const handleMouse = (e) => {
    if (disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    x.set((e.clientX - cx) * 0.35);
    y.set((e.clientY - cy) * 0.35);
  };
  const handleLeave = () => { x.set(0); y.set(0); };

  return (
    <motion.button
      type={type}
      className={`btn-primary ${className || ''}`}
      style={style}
      onClick={onClick}
      disabled={disabled}
      onMouseMove={handleMouse}
      onMouseLeave={handleLeave}
      whileHover={!disabled ? { scale: 1.04 } : {}}
      whileTap={!disabled ? { scale: 0.95 } : {}}
      style={{ x: sx, y: sy, ...style }}
    >
      {children}
    </motion.button>
  );
}

/* ═══════════════════════════════════════════════
   FILTER BUTTON (shared layout pill)
══════════════════════════════════════════════════ */
function FilterButton({ label, active, onClick }) {
  return (
    <motion.button
      onClick={onClick}
      layout
      whileTap={{ scale: 0.91 }}
      animate={{
        scale: active ? 1.06 : 1,
        boxShadow: active ? '0 8px 24px rgba(15,118,110,0.45)' : '0 2px 8px rgba(0,0,0,0.07)',
      }}
      transition={{ type: 'spring', stiffness: 380, damping: 26 }}
      style={{
        padding: '9px 22px',
        border: active ? 'none' : '1.5px solid var(--border)',
        borderRadius: 10,
        cursor: 'pointer',
        fontWeight: 700,
        fontSize: 13,
        color: active ? 'white' : 'var(--text-dark)',
        background: active ? 'linear-gradient(135deg, var(--primary), var(--accent))' : 'white',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {active && (
        <motion.div
          layoutId="filterPill"
          style={{
            position: 'absolute', inset: 0,
            background: 'linear-gradient(135deg, var(--primary), var(--accent))',
            borderRadius: 10, zIndex: 0,
          }}
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        />
      )}
      <span style={{ position: 'relative', zIndex: 1 }}>{label}</span>
    </motion.button>
  );
}

/* ═══════════════════════════════════════════════
   ANIMATED WAVE SVG (header decoration)
══════════════════════════════════════════════════ */
function WaveDecoration() {
  return (
    <motion.svg
      viewBox="0 0 1440 60"
      style={{ position: 'absolute', bottom: -1, left: 0, right: 0, width: '100%', display: 'block', pointerEvents: 'none' }}
      preserveAspectRatio="none"
    >
      <motion.path
        d="M0,30 C360,60 1080,0 1440,30 L1440,60 L0,60 Z"
        fill="rgba(240,253,250,0.08)"
        animate={{ d: [
          "M0,30 C360,60 1080,0 1440,30 L1440,60 L0,60 Z",
          "M0,20 C300,50 1140,10 1440,40 L1440,60 L0,60 Z",
          "M0,30 C360,60 1080,0 1440,30 L1440,60 L0,60 Z",
        ]}}
        transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
      />
    </motion.svg>
  );
}

/* ═══════════════════════════════════════════════
   SECTION TITLE
══════════════════════════════════════════════════ */
function SectionTitle({ icon, text, light = false }) {
  return (
    <motion.div
      variants={fadeLeft}
      initial="hidden"
      animate="show"
      style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}
    >
      <motion.span
        style={{ fontSize: 28 }}
        animate={{ rotate: [0, 15, -15, 0], y: [0, -3, 0] }}
        transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
      >
        {icon}
      </motion.span>
      <h2 style={{ margin: 0, fontWeight: 800, fontSize: 22, color: light ? 'white' : 'var(--primary)', textShadow: light ? '0 2px 12px rgba(0,0,0,0.2)' : 'none' }}>
        <TypewriterText text={text} delay={0.1} />
      </h2>
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════
   1. ENTRY FORM
══════════════════════════════════════════════════ */
function EntryForm({ onFormSuccess }) {
  const [formData, setFormData] = useState({
    territory_coverage: '', monthly_off_take: '', returns: '',
    outstanding_dues: '', new_outlet_additions: '', status: 'Active'
  });
  const [errors, setErrors]     = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [confetti, setConfetti] = useState(false);

  const validate = () => {
    let e = {};
    if (!formData.territory_coverage.trim()) e.territory_coverage = 'Territory Coverage is mandatory.';
    if (formData.monthly_off_take === '' || Number(formData.monthly_off_take) < 0) e.monthly_off_take = 'Must be ≥ 0';
    if (formData.returns === '' || Number(formData.returns) < 0) e.returns = 'Must be ≥ 0';
    if (formData.outstanding_dues === '' || Number(formData.outstanding_dues) < 0) e.outstanding_dues = 'Must be ≥ 0';
    if (formData.new_outlet_additions === '' || Number(formData.new_outlet_additions) < 0) e.new_outlet_additions = 'Must be ≥ 0';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setIsSubmitting(true);
    setFeedback('');
    try {
      const result = await distributorAPI.create(formData);
      if (result.success) {
        setFeedback('Record securely committed to the central storage engine.');
        setConfetti(true);
        setTimeout(() => setConfetti(false), 1200);
        setFormData({ territory_coverage: '', monthly_off_take: '', returns: '', outstanding_dues: '', new_outlet_additions: '', status: 'Active' });
        if (onFormSuccess) onFormSuccess();
      } else {
        setFeedback(`Error: ${result.message}`);
      }
    } catch (_) {
      setFeedback('Communication framework encountered an error.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const fields = [
    { key: 'territory_coverage',   label: 'Territory Coverage Route',     placeholder: 'e.g. Hyderabad North District A', type: 'text',   icon: '📍' },
    { key: 'monthly_off_take',     label: 'Monthly Off-take (Cases Sold)', type: 'number', icon: '📦' },
    { key: 'returns',              label: 'Returns (Defective/Expired)',   type: 'number', icon: '↩️' },
    { key: 'outstanding_dues',     label: 'Outstanding Dues (₹ INR)',      type: 'number', step: '0.01', icon: '💰' },
    { key: 'new_outlet_additions', label: 'New Outlet Additions',          type: 'number', icon: '🏪' },
  ];

  return (
    <>
      <ConfettiBurst trigger={confetti} />
      <motion.div
        variants={pageVariants} initial="initial" animate="animate" exit="exit"
        style={{ maxWidth: 1280, margin: '0 auto', padding: 28, background: 'var(--bg-card)', borderRadius: 20, boxShadow: 'var(--shadow-lg)', backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.35)', position: 'relative', overflow: 'hidden' }}
      >
        {/* Shimmer sweep */}
        <motion.div className="card-shimmer"
          animate={{ left: ['-60%', '140%'] }}
          transition={{ duration: 4, repeat: Infinity, ease: 'linear', repeatDelay: 2 }}
        />

        <SectionTitle icon="📋" text="Log Distributor Performance Metrics" />

        <AnimatePresence>
          {feedback && (
            <motion.div
              initial={{ opacity: 0, y: -18, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 320, damping: 24 }}
              className="feedback-success"
              style={{ marginBottom: 22 }}
            >
              {feedback}
            </motion.div>
          )}
        </AnimatePresence>

        <motion.form
          onSubmit={handleSubmit}
          variants={staggerContainer}
          initial="hidden"
          animate="show"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 24 }}
        >
          {fields.map((field, idx) => (
            <motion.div key={field.key} variants={fadeUp} custom={idx}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 8, fontSize: 13 }}>
                <motion.span
                  animate={{ rotate: [0, 10, -10, 0] }}
                  transition={{ duration: 4 + idx, repeat: Infinity, ease: 'easeInOut' }}
                >
                  {field.icon}
                </motion.span>
                {field.label}
              </label>
              <motion.input
                type={field.type}
                step={field.step}
                value={formData[field.key]}
                onChange={e => setFormData({ ...formData, [field.key]: e.target.value })}
                placeholder={field.placeholder}
                className="form-input"
                whileFocus={{ scale: 1.02, boxShadow: '0 0 0 4px rgba(20,184,166,0.15)' }}
                style={{ border: errors[field.key] ? '2px solid var(--danger)' : undefined }}
              />
              <AnimatePresence>
                {errors[field.key] && (
                  <motion.span
                    initial={{ opacity: 0, y: -4, height: 0 }}
                    animate={{ opacity: 1, y: 0, height: 'auto' }}
                    exit={{ opacity: 0, y: -4, height: 0 }}
                    style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4, display: 'block', fontWeight: 600 }}
                  >
                    ⚠ {errors[field.key]}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.div>
          ))}

          <motion.div variants={fadeUp}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 8, fontSize: 13 }}>
              <motion.span animate={{ rotate: [0, 10, -10, 0] }} transition={{ duration: 5, repeat: Infinity }}>🔖</motion.span>
              Onboarding Status Lifecycle
            </label>
            <motion.select
              value={formData.status}
              onChange={e => setFormData({ ...formData, status: e.target.value })}
              className="form-input"
              whileFocus={{ scale: 1.02 }}
              style={{ cursor: 'pointer' }}
            >
              <option value="Active">Active</option>
              <option value="Completed">Completed</option>
              <option value="Archived">Archived</option>
            </motion.select>
          </motion.div>

          <motion.div variants={fadeUp} style={{ gridColumn: '1 / -1', textAlign: 'right', marginTop: 8 }}>
            <MagneticButton type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <motion.span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                  animate={{ opacity: [1, 0.6, 1] }} transition={{ duration: 1, repeat: Infinity }}
                >
                  <motion.span
                    style={{ display: 'inline-block', width: 14, height: 14, border: '2px solid rgba(255,255,255,0.4)', borderTopColor: 'white', borderRadius: '50%' }}
                    animate={{ rotate: 360 }}
                    transition={{ duration: 0.65, repeat: Infinity, ease: 'linear' }}
                  />
                  Processing…
                </motion.span>
              ) : '🚀 Commit Framework Record'}
            </MagneticButton>
          </motion.div>
        </motion.form>
      </motion.div>
    </>
  );
}

/* ═══════════════════════════════════════════════
   2. DASHBOARD
══════════════════════════════════════════════════ */
function Dashboard({ onViewDetail }) {
  const [data, setData]               = useState([]);
  const [loading, setLoading]         = useState(true);
  const [search, setSearch]           = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage]               = useState(1);
  const [totalPages, setTotalPages]   = useState(1);

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const result = await distributorAPI.getList(page, search, statusFilter);
      if (result.success) { setData(result.data); setTotalPages(result.pagination.total_pages); }
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchRecords(); }, [page, statusFilter, search]);

  const statusMap = {
    Active:    { bg: '#e0f2fe', color: '#0369a1' },
    Completed: { bg: '#dcfce7', color: '#15803d' },
    Archived:  { bg: '#f3f4f6', color: '#374151' },
  };

  return (
    <motion.div
      variants={pageVariants} initial="initial" animate="animate" exit="exit"
      style={{ maxWidth: 1280, margin: '24px auto', padding: 28, background: 'var(--bg-card)', borderRadius: 20, boxShadow: 'var(--shadow-lg)', backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.35)', position: 'relative', overflow: 'hidden' }}
    >
      {/* Shimmer */}
      <motion.div className="card-shimmer"
        animate={{ left: ['-60%', '140%'] }}
        transition={{ duration: 5, repeat: Infinity, ease: 'linear', repeatDelay: 3 }}
      />

      <SectionTitle icon="🗂" text="Distributor Workspace Log" />

      {/* Controls */}
      <motion.div
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 220, damping: 22, delay: 0.15 }}
        style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 28 }}
      >
        {/* Search */}
        <form onSubmit={e => { e.preventDefault(); setPage(1); fetchRecords(); }} style={{ display: 'flex', gap: 10, flex: 1, minWidth: 260 }}>
          <div className="search-wrapper">
            <span className="search-icon">🔍</span>
            <motion.input
              type="text"
              placeholder="Search by Territory…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="search-input"
              whileFocus={{ boxShadow: '0 0 0 4px rgba(20,184,166,0.14)', scale: 1.01 }}
            />
          </div>
          <MagneticButton type="submit" style={{ padding: '10px 22px', fontSize: 13 }}>
            Search
          </MagneticButton>
        </form>

        {/* Filter Pills */}
        <motion.div
          style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
          variants={staggerContainer} initial="hidden" animate="show"
        >
          {['', 'Active', 'Completed', 'Archived'].map(s => (
            <FilterButton key={s} label={s || 'All Routes'} active={statusFilter === s} onClick={() => { setStatusFilter(s); setPage(1); }} />
          ))}
        </motion.div>
      </motion.div>

      {/* Table / Loading / Empty */}
      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div key="skel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ overflowX: 'auto' }}
          >
            <table className="data-table">
              <thead>
                <tr>
                  {['Territory Coverage','Monthly Off-take','Returns','Outstanding Dues','Status','Actions'].map(h => (
                    <th key={h} style={{ padding: '14px 18px', textAlign: h === 'Actions' ? 'center' : 'left' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)}
              </tbody>
            </table>
          </motion.div>
        ) : data.length === 0 ? (
          <motion.div key="empty"
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 200, damping: 22 }}
            className="empty-state"
          >
            <motion.div
              style={{ fontSize: 56, marginBottom: 12 }}
              animate={{ y: [0, -10, 0], rotate: [0, 5, -5, 0] }}
              transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
            >
              📭
            </motion.div>
            <h3 style={{ color: 'var(--primary)', marginBottom: 8, fontWeight: 800 }}>No Distributor Metrics Found</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Modify filters or add new distributor records.</p>
          </motion.div>
        ) : (
          <motion.div key="table"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            style={{ overflowX: 'auto' }}
          >
            <table className="data-table">
              <thead>
                <tr>
                  {['Territory Coverage','Monthly Off-take','Returns','Outstanding Dues','Status','Actions'].map((h, i) => (
                    <motion.th key={h}
                      initial={{ opacity: 0, y: -12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.05 }}
                      style={{ padding: '14px 18px', textAlign: h === 'Actions' ? 'center' : 'left' }}
                    >
                      {h}
                    </motion.th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.map((row, idx) => {
                  const sc = statusMap[row.status] || statusMap.Archived;
                  return (
                    <motion.tr key={row.id}
                      custom={idx}
                      initial={{ opacity: 0, x: -24 }}
                      animate={{ opacity: 1, x: 0, transition: { delay: idx * 0.05, type: 'spring', stiffness: 210, damping: 26 } }}
                      whileHover={{ x: 8, backgroundColor: 'rgba(20,184,166,0.04)', transition: { type: 'spring', stiffness: 400, damping: 28 } }}
                    >
                      <td style={{ padding: '16px 18px', fontWeight: 600 }}>{row.territory_coverage}</td>
                      <td style={{ padding: '16px 18px' }}>
                        <span style={{ fontWeight: 700 }}>{Number(row.monthly_off_take).toLocaleString()}</span>
                        <span style={{ color: 'var(--text-muted)', fontSize: 12 }}> cases</span>
                      </td>
                      <td style={{ padding: '16px 18px', color: row.returns > 50 ? 'var(--danger)' : 'inherit', fontWeight: row.returns > 50 ? 700 : 400 }}>
                        {row.returns > 50 && <span style={{ marginRight: 4 }}>⚠</span>}
                        {row.returns} cases
                      </td>
                      <td style={{ padding: '16px 18px', fontWeight: 700, color: parseFloat(row.outstanding_dues) > 0 ? 'var(--danger)' : 'var(--success)' }}>
                        ₹{parseFloat(row.outstanding_dues).toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '16px 18px' }}>
                        <motion.span
                          className="badge"
                          style={{ background: sc.bg, color: sc.color }}
                          initial={{ scale: 0, rotate: -10 }}
                          animate={{ scale: 1, rotate: 0 }}
                          transition={{ type: 'spring', stiffness: 320, delay: idx * 0.04 + 0.1 }}
                        >
                          {row.status}
                        </motion.span>
                      </td>
                      <td style={{ padding: '16px 18px', textAlign: 'center' }}>
                        <motion.button
                          onClick={() => onViewDetail(row.id)}
                          whileHover={{ scale: 1.1, boxShadow: '0 4px 18px var(--primary-glow)', color: 'white', background: 'linear-gradient(135deg,var(--primary),var(--accent))' }}
                          whileTap={{ scale: 0.9 }}
                          style={{ padding: '7px 16px', background: 'none', border: '1.5px solid var(--primary)', color: 'var(--primary)', borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 12, transition: 'background 0.2s, color 0.2s' }}
                        >
                          View ↗
                        </motion.button>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>

            {/* Pagination */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 }}
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 26, paddingTop: 18, borderTop: '1px solid var(--border)' }}
            >
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                Page <b style={{ color: 'var(--primary)' }}>{page}</b> of <b>{totalPages}</b>
              </span>
              <div style={{ display: 'flex', gap: 10 }}>
                {[
                  { label: '← Prev', disabled: page === 1, action: () => setPage(p => Math.max(p - 1, 1)) },
                  { label: 'Next →', disabled: page === totalPages, action: () => setPage(p => Math.min(p + 1, totalPages)) }
                ].map(btn => (
                  <motion.button key={btn.label}
                    disabled={btn.disabled}
                    onClick={btn.action}
                    className="page-btn"
                    whileHover={!btn.disabled ? { scale: 1.06, y: -2 } : {}}
                    whileTap={!btn.disabled ? { scale: 0.94 } : {}}
                  >
                    {btn.label}
                  </motion.button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════
   3. DETAIL VIEW
══════════════════════════════════════════════════ */
function DetailCard({ item, idx }) {
  const tilt = useTilt();
  return (
    <motion.div
      style={{
        padding: 20, background: '#f8fafc', borderRadius: 14,
        border: '1px solid var(--border)', position: 'relative', overflow: 'hidden',
        perspective: 600, rotateX: tilt.rotateX, rotateY: tilt.rotateY,
        transformStyle: 'preserve-3d'
      }}
      onMouseMove={tilt.handleMouse}
      onMouseLeave={tilt.handleLeave}
      whileHover={{ boxShadow: 'var(--shadow-md)', y: -4 }}
      variants={fadeUp}
    >
      <motion.div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: `linear-gradient(90deg, ${item.color}, var(--accent))` }}
        animate={{ backgroundPosition: ['0%', '200%'] }}
        transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
      />
      <motion.span style={{ fontSize: 24 }}
        animate={{ y: [0, -3, 0] }} transition={{ duration: 3 + idx * 0.5, repeat: Infinity }}
      >{item.icon}</motion.span>
      <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', marginTop: 8 }}>{item.label}</span>
      <span style={{ fontSize: 20, fontWeight: 800, color: item.color }}>{item.value}</span>
    </motion.div>
  );
}

function DetailView({ id, onBack }) {
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    territory_coverage: '',
    monthly_off_take: '',
    returns: '',
    outstanding_dues: '',
    new_outlet_additions: '',
    status: 'Active'
  });
  const [editError, setEditError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const fetchDetail = useCallback(() => {
    setLoading(true);
    distributorAPI.getDetail(id)
      .then(r => {
        if (r.success) {
          setRecord(r.data);
          setEditForm({
            territory_coverage: r.data.territory_coverage || '',
            monthly_off_take: r.data.monthly_off_take || 0,
            returns: r.data.returns || 0,
            outstanding_dues: r.data.outstanding_dues || 0,
            new_outlet_additions: r.data.new_outlet_additions || 0,
            status: r.data.status || 'Active'
          });
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const handleStatusChange = async (newStatus) => {
    if (newStatus === record.status) return;
    setStatusUpdating(true);
    try {
      const res = await distributorAPI.updateStatus(id, newStatus);
      if (res.success) {
        await fetchDetail();
      } else {
        alert(`Failed to update status: ${res.message}`);
      }
    } catch (err) {
      console.error(err);
      alert('Error updating status.');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editForm.territory_coverage.trim()) {
      setEditError('Territory Coverage is mandatory.');
      return;
    }
    if (Number(editForm.monthly_off_take) < 0 || Number(editForm.returns) < 0 || Number(editForm.outstanding_dues) < 0 || Number(editForm.new_outlet_additions) < 0) {
      setEditError('Values must be ≥ 0');
      return;
    }
    setIsSubmitting(true);
    setEditError('');
    try {
      const res = await distributorAPI.update(id, editForm);
      if (res.success) {
        setIsEditing(false);
        await fetchDetail();
      } else {
        setEditError(res.message || 'Error updating record.');
      }
    } catch (err) {
      setEditError('Communication error during update.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (window.confirm('Are you sure you want to delete this distributor ledger? This action is irreversible.')) {
      try {
        const res = await deleteDistributor(id);
        if (res.success) {
          onBack();
        } else {
          alert(`Failed to delete: ${res.message}`);
        }
      } catch (err) {
        console.error(err);
        alert('Error deleting distributor.');
      }
    }
  };

  if (loading) return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 80 }}
    >
      <div className="spinner" />
      <motion.p animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.5, repeat: Infinity }}
        style={{ color: 'white', marginTop: 18, fontWeight: 600 }}
      >
        Loading distributor record…
      </motion.p>
    </motion.div>
  );

  if (!record) return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ color: 'white', padding: 24 }}>Record not found.</motion.div>;

  const offTakeNum = Number(record.monthly_off_take) || 0;
  const returnsNum = Number(record.returns) || 0;
  const netCases = offTakeNum - returnsNum;
  const returnRate = offTakeNum > 0 ? ((returnsNum / offTakeNum) * 100).toFixed(1) : '0.0';
  const newOutletsNum = Number(record.new_outlet_additions) || 0;
  const outstandingDuesNum = parseFloat(record.outstanding_dues) || 0;

  // Rating and Tier computation
  let performanceTier = '👍 Standard Operations';
  let tierColor = 'var(--primary)';
  if (outstandingDuesNum === 0 && Number(returnRate) < 5.0 && offTakeNum > 100) {
    performanceTier = '⭐️⭐️⭐️⭐️⭐️ Elite Tier';
    tierColor = '#0f766e';
  } else if (outstandingDuesNum > 5000 || Number(returnRate) > 15.0) {
    performanceTier = '⚠️ Risk Alert Tier';
    tierColor = 'var(--danger)';
  } else if (outstandingDuesNum === 0 && newOutletsNum > 2) {
    performanceTier = '🚀 High growth Node';
    tierColor = 'var(--success)';
  }

  const infoCards = [
    { label: 'TERRITORY',        value: record.territory_coverage,                             icon: '📍', color: 'var(--primary)' },
    { label: 'MONTHLY OFF-TAKE', value: `${offTakeNum.toLocaleString()} cases`,                    icon: '📦', color: 'var(--primary)' },
    { label: 'NEW OUTLETS ADDED',value: `${newOutletsNum} outlets`,                            icon: '🏪', color: 'var(--success)' },
    { label: 'RETURNS LOGGED',   value: `${returnsNum.toLocaleString()} cases`,                            icon: '↩️', color: 'var(--danger)'  },
    { label: 'OUTSTANDING DUES', value: `₹${outstandingDuesNum.toLocaleString('en-IN')}`, icon: '💰', color: outstandingDuesNum > 0 ? 'var(--danger)' : 'var(--success)'  },
  ];

  const statusMap = {
    Active:    { bg: '#e0f2fe', color: '#0369a1' },
    Completed: { bg: '#dcfce7', color: '#15803d' },
    Archived:  { bg: '#f3f4f6', color: '#374151' },
  };
  const sc = statusMap[record.status] || statusMap.Archived;

  return (
    <motion.div
      variants={pageVariants} initial="initial" animate="animate" exit="exit"
      style={{ maxWidth: 1280, margin: '24px auto', padding: 28, background: 'var(--bg-card)', borderRadius: 20, boxShadow: 'var(--shadow-lg)', backdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.35)', position: 'relative', overflow: 'hidden' }}
    >
      <motion.div className="card-shimmer"
        animate={{ left: ['-60%', '140%'] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: 'linear', repeatDelay: 3 }}
      />

      {/* Control Buttons header */}
      <motion.div
        initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 220, damping: 22 }}
        style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 28 }}
        className="no-print"
      >
        <div style={{ display: 'flex', gap: 12 }}>
          <motion.button onClick={onBack}
            whileHover={{ x: -5, scale: 1.04 }} whileTap={{ scale: 0.94 }}
            style={{ background: '#64748b', color: '#fff', border: 'none', padding: '10px 22px', borderRadius: 10, cursor: 'pointer', fontWeight: 700, fontSize: 13 }}
          >
            ← Back
          </motion.button>
          {!isEditing && (
            <>
              <motion.button onClick={() => setIsEditing(true)}
                whileHover={{ scale: 1.04, y: -2 }} whileTap={{ scale: 0.94 }}
                style={{ background: 'white', color: 'var(--primary)', border: '1.5px solid var(--primary)', padding: '9px 20px', borderRadius: 10, cursor: 'pointer', fontWeight: 700, fontSize: 13 }}
              >
                ✏️ Edit Ledger
              </motion.button>
              <motion.button onClick={handleDelete}
                whileHover={{ scale: 1.04, y: -2, background: 'var(--danger)', color: 'white' }} whileTap={{ scale: 0.94 }}
                style={{ background: 'white', color: 'var(--danger)', border: '1.5px solid var(--danger)', padding: '9px 20px', borderRadius: 10, cursor: 'pointer', fontWeight: 700, fontSize: 13, transition: 'background 0.2s, color 0.2s' }}
              >
                🗑️ Delete Record
              </motion.button>
            </>
          )}
        </div>
        
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <MagneticButton onClick={() => window.print()} style={{ fontSize: 13 }}>
            🖨 Print / Export PDF
          </MagneticButton>
        </div>
      </motion.div>

      {isEditing ? (
        // EDIT MODE FORM
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: 'spring', stiffness: 240, damping: 22 }}
          style={{ padding: '8px 4px' }}
        >
          <SectionTitle icon="✏️" text={`Modify Ledger Metrics — ${record.territory_coverage}`} />
          {editError && (
            <div style={{ background: 'rgba(239,68,68,0.1)', color: 'var(--danger)', border: '1px solid var(--danger)', borderRadius: 8, padding: 12, marginBottom: 18, fontWeight: 600, fontSize: 13 }}>
              ⚠️ {editError}
            </div>
          )}
          <form onSubmit={handleSaveEdit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 20 }}>
            <div>
              <label style={{ display: 'block', fontWeight: 700, marginBottom: 8, fontSize: 13 }}>📍 Territory Route</label>
              <input
                type="text"
                value={editForm.territory_coverage}
                onChange={e => setEditForm({ ...editForm, territory_coverage: e.target.value })}
                className="form-input"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontWeight: 700, marginBottom: 8, fontSize: 13 }}>📦 Monthly Off-Take (Cases)</label>
              <input
                type="number"
                value={editForm.monthly_off_take}
                onChange={e => setEditForm({ ...editForm, monthly_off_take: e.target.value })}
                className="form-input"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontWeight: 700, marginBottom: 8, fontSize: 13 }}>🏪 New Outlet Additions</label>
              <input
                type="number"
                value={editForm.new_outlet_additions}
                onChange={e => setEditForm({ ...editForm, new_outlet_additions: e.target.value })}
                className="form-input"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontWeight: 700, marginBottom: 8, fontSize: 13 }}>↩️ Returns (Cases)</label>
              <input
                type="number"
                value={editForm.returns}
                onChange={e => setEditForm({ ...editForm, returns: e.target.value })}
                className="form-input"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontWeight: 700, marginBottom: 8, fontSize: 13 }}>💰 Outstanding Dues (₹)</label>
              <input
                type="number"
                step="0.01"
                value={editForm.outstanding_dues}
                onChange={e => setEditForm({ ...editForm, outstanding_dues: e.target.value })}
                className="form-input"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontWeight: 700, marginBottom: 8, fontSize: 13 }}>🔖 Onboarding Status</label>
              <select
                value={editForm.status}
                onChange={e => setEditForm({ ...editForm, status: e.target.value })}
                className="form-input"
                style={{ cursor: 'pointer' }}
              >
                <option value="Active">Active</option>
                <option value="Completed">Completed</option>
                <option value="Archived">Archived</option>
              </select>
            </div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 14 }}>
              <motion.button
                type="button"
                onClick={() => setIsEditing(false)}
                whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }}
                style={{ background: '#e2e8f0', color: 'var(--text-dark)', border: 'none', padding: '12px 28px', borderRadius: 10, cursor: 'pointer', fontWeight: 700, fontSize: 14 }}
              >
                Cancel
              </motion.button>
              <MagneticButton type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Saving…' : '💾 Save Changes'}
              </MagneticButton>
            </div>
          </form>
        </motion.div>
      ) : (
        // DETAIL DISPLAY MODE
        <div id="printable-area">
          <motion.div
            initial={{ opacity: 0, x: -26 }} animate={{ opacity: 1, x: 0 }}
            transition={{ type: 'spring', stiffness: 200, damping: 22, delay: 0.1 }}
            style={{ marginBottom: 28, paddingBottom: 16, borderBottom: '2px solid var(--border)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}
          >
            <div>
              <h2 style={{ color: 'var(--primary)', margin: '0 0 4px 0', fontWeight: 800 }}>
                Uday Food & Beverages — Distributor Ledger Card
              </h2>
              <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: 0 }}>System Reference Key: #{record.id}</p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }} className="no-print">
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Current Stage:</span>
              <motion.span
                className="badge"
                style={{ background: sc.bg, color: sc.color, fontSize: 13, padding: '6px 16px' }}
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 300 }}
              >
                {record.status}
              </motion.span>
            </div>
          </motion.div>

          {/* Quick Status Stage Stepper selector in details page */}
          <div className="no-print" style={{ background: '#f8fafc', border: '1px solid var(--border)', borderRadius: 14, padding: '16px 20px', marginBottom: 28, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16 }}>
            <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-dark)' }}>Change Lifecycle Status:</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {['Active', 'Completed', 'Archived'].map(stage => {
                const isActive = record.status === stage;
                const config = statusMap[stage];
                return (
                  <motion.button
                    key={stage}
                    disabled={statusUpdating}
                    onClick={() => handleStatusChange(stage)}
                    whileTap={{ scale: 0.93 }}
                    animate={{
                      scale: isActive ? 1.05 : 1,
                      boxShadow: isActive ? `0 4px 14px ${config.color}35` : '0 1px 3px rgba(0,0,0,0.05)',
                    }}
                    style={{
                      padding: '7px 16px',
                      borderRadius: 8,
                      border: isActive ? 'none' : '1px solid var(--border)',
                      background: isActive ? config.bg : 'white',
                      color: isActive ? config.color : 'var(--text-muted)',
                      fontWeight: 700,
                      fontSize: 12,
                      cursor: statusUpdating ? 'not-allowed' : 'pointer',
                      opacity: statusUpdating && !isActive ? 0.6 : 1,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    {isActive && <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: 'currentColor' }} />}
                    {stage}
                  </motion.button>
                );
              })}
            </div>
            {statusUpdating && (
              <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                Updating Firestore…
              </span>
            )}
          </div>

          {/* Info Cards with 3D tilt */}
          <motion.div
            variants={staggerContainer} initial="hidden" animate="show"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 28 }}
          >
            {infoCards.map((item, idx) => (
              <DetailCard key={item.label} item={item} idx={idx} />
            ))}
          </motion.div>

          {/* CALCULATED PERFORMANCE INSIGHTS */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25, type: 'spring' }}
            style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20, marginBottom: 36 }}
          >
            {/* Net cases card */}
            <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--border)', padding: 22, position: 'relative' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>📦 Net Delivered Cases</span>
                <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--primary)' }}>{netCases.toLocaleString()} Cases</span>
              </div>
              <div style={{ height: 6, background: '#f1f5f9', borderRadius: 3, overflow: 'hidden', marginBottom: 10 }}>
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${offTakeNum > 0 ? (netCases / offTakeNum) * 100 : 0}%` }}
                  transition={{ duration: 1, ease: 'easeOut' }}
                  style={{ height: '100%', background: 'linear-gradient(90deg, var(--primary), var(--accent))' }}
                />
              </div>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {offTakeNum > 0 ? `${((netCases / offTakeNum) * 100).toFixed(1)}% of shipped items successfully completed delivery.` : 'No shipments logged.'}
              </span>
            </div>

            {/* Return Rate card */}
            <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--border)', padding: 22 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>↩️ Return Rate Ratio</span>
                <span style={{ fontSize: 18, fontWeight: 800, color: Number(returnRate) > 15.0 ? 'var(--danger)' : 'var(--success)' }}>{returnRate}%</span>
              </div>
              <div style={{ height: 6, background: '#f1f5f9', borderRadius: 3, overflow: 'hidden', marginBottom: 10 }}>
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(Number(returnRate), 100)}%` }}
                  transition={{ duration: 1, ease: 'easeOut' }}
                  style={{ height: '100%', background: Number(returnRate) > 15.0 ? 'var(--danger)' : 'var(--success)' }}
                />
              </div>
              <span style={{ fontSize: 12, fontWeight: 600, color: Number(returnRate) > 15.0 ? 'var(--danger)' : 'var(--success)' }}>
                {Number(returnRate) > 15.0 ? '⚠️ High returns warning: Above acceptable 15.0% threshold.' : '✅ Acceptable threshold bounds.'}
              </span>
            </div>

            {/* Performance tier card */}
            <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--border)', padding: 22, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>🏆 Operations Rating Tier</span>
              <span style={{ fontSize: 20, fontWeight: 800, color: tierColor, marginBottom: 6 }}>{performanceTier}</span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Classification based on outstanding dues, shipment volume, and returns status parameters.
              </span>
            </div>
          </motion.div>

          {/* Audit Timeline */}
          <motion.h3
            initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.35 }}
            style={{ borderBottom: '2px solid var(--border)', paddingBottom: 10, marginBottom: 22, fontWeight: 800, color: 'var(--primary)' }}
          >
            🔒 System Immutable Audit Logs
          </motion.h3>

          <div className="timeline" style={{ marginTop: 20 }}>
            {record.history && record.history.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: 13, fontStyle: 'italic' }}>No audit history records available for this ledger.</p>
            ) : (
              record.history && record.history.map((log, idx) => (
                <motion.div key={log.id}
                  initial={{ opacity: 0, x: -28 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ type: 'spring', stiffness: 200, damping: 24, delay: idx * 0.09 + 0.4 }}
                  whileHover={{ x: 8 }}
                  style={{ marginBottom: 26, position: 'relative' }}
                >
                  <motion.div className="timeline-dot"
                    animate={{ boxShadow: ['0 0 0 3px rgba(20,184,166,0.25)', '0 0 0 8px rgba(20,184,166,0.06)', '0 0 0 3px rgba(20,184,166,0.25)'] }}
                    transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                  />
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                    {new Date(log.created_at).toLocaleString()}
                  </span>
                  <p style={{ margin: '6px 0 5px 0', fontWeight: 600, fontSize: 14 }}>{log.action_taken}</p>
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 300, delay: idx * 0.09 + 0.5 }}
                    style={{ fontSize: 11, background: '#f1f5f9', padding: '3px 10px', borderRadius: 20, fontWeight: 700, color: 'var(--text-muted)' }}
                  >
                    Stage: {log.status}
                  </motion.span>
                </motion.div>
              ))
            )}
          </div>
        </div>
      )}
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════
   4. REPORTS VIEW
══════════════════════════════════════════════════ */
function ReportsView() {
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading]       = useState(true);

  useEffect(() => {
    reportsAPI.getSummary()
      .then(j => { if (j.success) setReportData(j); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 80 }}
    >
      <div className="spinner" />
      <motion.p animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.5, repeat: Infinity }}
        style={{ color: 'white', marginTop: 18, fontWeight: 600 }}
      >
        Aggregating analytics data…
      </motion.p>
    </motion.div>
  );

  if (!reportData) return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ color: 'white', padding: 24 }}>Data processing exception.</motion.div>;

  const { metrics } = reportData;

  const statCards = [
    { title: 'Total Tracked Operations', value: metrics.total_distributors,                              color: 'var(--primary)', icon: '📊', delay: 0 },
    { title: 'Gross Output Off-Take',     value: `${Number(metrics.total_off_take)} Cases`,              color: 'var(--primary)', icon: '📦', delay: 0.09 },
    { title: 'Aggregate Arrears',         value: `₹${Number(metrics.total_dues)}`,                      color: '#dc2626',        icon: '💰', delay: 0.18 },
    { title: 'Market Expansion Nodes',    value: `+${metrics.total_new_outlets} Outlets`,               color: '#16a34a',        icon: '🏪', delay: 0.27 },
  ];

  const statusBreakdown = [
    { label: 'Active',    count: metrics.active_count,    color: '#0369a1', bg: '#e0f2fe' },
    { label: 'Completed', count: metrics.completed_count, color: '#15803d', bg: '#dcfce7' },
    { label: 'Archived',  count: metrics.archived_count,  color: '#374151', bg: '#f3f4f6' },
  ];

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit"
      style={{ maxWidth: 1280, margin: '24px auto', padding: 28 }}
    >
      <SectionTitle icon="📈" text="Performance Analytics Engine" light />

      {/* Stat Cards */}
      <motion.div
        variants={staggerContainer} initial="hidden" animate="show"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 20, marginBottom: 28 }}
      >
        {statCards.map(c => <StatCard key={c.title} {...c} />)}
      </motion.div>

      {/* Status breakdown */}
      <motion.div
        variants={staggerContainer} initial="hidden" animate="show"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 16, marginBottom: 32 }}
      >
        {statusBreakdown.map((s, i) => (
          <motion.div key={s.label} variants={fadeUp}
            whileHover={{ scale: 1.04, y: -5, boxShadow: 'var(--shadow-md)' }}
            style={{ background: 'white', borderRadius: 14, padding: '18px 22px', boxShadow: 'var(--shadow-sm)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative', overflow: 'hidden' }}
          >
            <motion.div
              style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: s.color, borderRadius: '14px 0 0 14px' }}
              initial={{ scaleY: 0 }} animate={{ scaleY: 1 }}
              transition={{ type: 'spring', stiffness: 200, damping: 20, delay: i * 0.1 + 0.3 }}
            />
            <span style={{ fontWeight: 700, color: 'var(--text-muted)', fontSize: 14, paddingLeft: 12 }}>{s.label}</span>
            <motion.span
              className="badge"
              style={{ background: s.bg, color: s.color, fontSize: 15, fontWeight: 800 }}
              initial={{ scale: 0 }} animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 320, delay: i * 0.1 + 0.45 }}
            >
              {s.count}
            </motion.span>
          </motion.div>
        ))}
      </motion.div>

      {/* Charts */}
      <motion.div
        variants={staggerContainer} initial="hidden" animate="show"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))', gap: 28 }}
      >
        <motion.div variants={fadeUp} className="chart-container"
          whileHover={{ y: -6, boxShadow: 'var(--shadow-lg)' }}
        >
          <h3 style={{ marginBottom: 16, fontSize: 15, fontWeight: 700, color: 'var(--text-dark)' }}>
            📈 Off-Take Velocity (30-Day Trend)
          </h3>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <LineChart data={reportData.timeSeries30Days}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.06)" />
                <XAxis dataKey="date" stroke="var(--text-muted)" tick={{ fontSize: 11 }} />
                <YAxis stroke="var(--text-muted)" tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid var(--border)', boxShadow: 'var(--shadow-md)' }} />
                <Legend />
                <Line type="monotone" dataKey="offTake" stroke="#0f766e" strokeWidth={3} name="Cases Handled"
                  activeDot={{ r: 8, fill: '#14b8a6', stroke: '#fff', strokeWidth: 2 }}
                  dot={{ fill: '#0f766e', r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        <motion.div variants={fadeUp} className="chart-container"
          whileHover={{ y: -6, boxShadow: 'var(--shadow-lg)' }}
        >
          <h3 style={{ marginBottom: 16, fontSize: 15, fontWeight: 700, color: 'var(--text-dark)' }}>
            📊 Outlets & Returns Distribution
          </h3>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={reportData.timeSeries30Days}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.06)" />
                <XAxis dataKey="date" stroke="var(--text-muted)" tick={{ fontSize: 11 }} />
                <YAxis stroke="var(--text-muted)" tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid var(--border)', boxShadow: 'var(--shadow-md)' }} />
                <Legend />
                <Bar dataKey="newOutlets" fill="#16a34a" name="Outlets Registered" radius={[6, 6, 0, 0]} />
                <Bar dataKey="returns"    fill="#ef4444" name="Returns Rejected"   radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════
   5. LOGIN PAGE
══════════════════════════════════════════════════ */
const VALID_USER = 'admin';
const VALID_PASS = 'uday@2024';

function LoginPage({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [shake, setShake]       = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    // Simulate a brief async check for UX feel
    await new Promise(r => setTimeout(r, 700));
    if (username.trim() === VALID_USER && password === VALID_PASS) {
      onLogin();
    } else {
      setLoading(false);
      setError('Invalid username or password.');
      setShake(true);
      setTimeout(() => setShake(false), 600);
    }
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      position: 'relative', overflow: 'hidden',
      background: 'linear-gradient(135deg, #064e3b 0%, #0f766e 45%, #14b8a6 100%)'
    }}>
      {/* Background layers */}
      <FloatingOrbs />
      <ParticleCanvas />
      <MouseSpotlight />

      {/* Decorative rings */}
      <motion.div
        style={{
          position: 'absolute', width: 520, height: 520,
          border: '1.5px solid rgba(255,255,255,0.1)', borderRadius: '50%',
          top: '50%', left: '50%', translateX: '-50%', translateY: '-50%',
          pointerEvents: 'none',
        }}
        animate={{ rotate: 360 }}
        transition={{ duration: 30, repeat: Infinity, ease: 'linear' }}
      />
      <motion.div
        style={{
          position: 'absolute', width: 720, height: 720,
          border: '1px solid rgba(255,255,255,0.06)', borderRadius: '50%',
          top: '50%', left: '50%', translateX: '-50%', translateY: '-50%',
          pointerEvents: 'none',
        }}
        animate={{ rotate: -360 }}
        transition={{ duration: 45, repeat: Infinity, ease: 'linear' }}
      />

      {/* Card */}
      <motion.div
        initial={{ opacity: 0, y: 60, scale: 0.92 }}
        animate={shake
          ? { x: [-10, 10, -8, 8, -4, 4, 0], opacity: 1, scale: 1, y: 0 }
          : { opacity: 1, y: 0, scale: 1, x: 0 }
        }
        transition={shake
          ? { duration: 0.5, ease: 'easeInOut' }
          : { type: 'spring', stiffness: 200, damping: 22 }
        }
        style={{
          position: 'relative', zIndex: 10,
          width: 420, padding: '44px 40px 40px',
          background: 'rgba(255,255,255,0.97)',
          borderRadius: 24,
          boxShadow: '0 32px 80px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.4)',
          backdropFilter: 'blur(20px)',
          overflow: 'hidden',
        }}
      >
        {/* Card top bar */}
        <motion.div
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4,
            background: 'linear-gradient(90deg, #064e3b, #0f766e, #14b8a6, #5eead4, #14b8a6)',
            backgroundSize: '300%',
          }}
          animate={{ backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'] }}
          transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
        />

        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <motion.div
            style={{ fontSize: 52, display: 'inline-block', marginBottom: 12 }}
            animate={{ rotate: [0, 10, -10, 0], y: [0, -4, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
          >🏭</motion.div>
          <h1 style={{
            margin: '0 0 4px', fontSize: 20, fontWeight: 800,
            background: 'linear-gradient(135deg, #064e3b, #0f766e)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
          }}>Uday Food & Beverages</h1>
          <p style={{ margin: 0, fontSize: 12.5, color: '#64748b', letterSpacing: '0.06em', textTransform: 'uppercase', fontWeight: 600 }}>
            Control Matrix — Secure Access
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} autoComplete="off">
          {/* Username */}
          <div style={{ marginBottom: 18 }}>
            <label style={{ display: 'block', fontWeight: 700, fontSize: 12.5, color: '#374151', marginBottom: 7, letterSpacing: '0.04em' }}>
              USERNAME
            </label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', fontSize: 16, pointerEvents: 'none' }}>👤</span>
              <motion.input
                id="login-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={e => { setUsername(e.target.value); setError(''); }}
                placeholder="Enter username"
                whileFocus={{ boxShadow: '0 0 0 4px rgba(20,184,166,0.15)' }}
                style={{
                  width: '100%', padding: '11px 14px 11px 40px',
                  border: `2px solid ${error ? '#ef4444' : '#e2e8f0'}`,
                  borderRadius: 10, fontSize: 14, outline: 'none',
                  fontFamily: 'Inter, sans-serif', color: '#0f172a',
                  background: '#fff', boxSizing: 'border-box',
                  transition: 'border-color 0.2s',
                }}
              />
            </div>
          </div>

          {/* Password */}
          <div style={{ marginBottom: 24 }}>
            <label style={{ display: 'block', fontWeight: 700, fontSize: 12.5, color: '#374151', marginBottom: 7, letterSpacing: '0.04em' }}>
              PASSWORD
            </label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', fontSize: 16, pointerEvents: 'none' }}>🔒</span>
              <motion.input
                id="login-password"
                type={showPass ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={e => { setPassword(e.target.value); setError(''); }}
                placeholder="Enter password"
                whileFocus={{ boxShadow: '0 0 0 4px rgba(20,184,166,0.15)' }}
                style={{
                  width: '100%', padding: '11px 42px 11px 40px',
                  border: `2px solid ${error ? '#ef4444' : '#e2e8f0'}`,
                  borderRadius: 10, fontSize: 14, outline: 'none',
                  fontFamily: 'Inter, sans-serif', color: '#0f172a',
                  background: '#fff', boxSizing: 'border-box',
                  transition: 'border-color 0.2s',
                }}
              />
              <button
                type="button"
                onClick={() => setShowPass(p => !p)}
                style={{
                  position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, padding: 0,
                  lineHeight: 1, color: '#94a3b8',
                }}
                aria-label="Toggle password visibility"
              >
                {showPass ? '🙈' : '👁️'}
              </button>
            </div>
          </div>

          {/* Error */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -8, height: 0 }}
                animate={{ opacity: 1, y: 0, height: 'auto' }}
                exit={{ opacity: 0, y: -8, height: 0 }}
                style={{
                  background: '#fef2f2', border: '1px solid #fecaca',
                  borderLeft: '4px solid #ef4444', borderRadius: 8,
                  padding: '10px 14px', marginBottom: 16,
                  color: '#b91c1c', fontSize: 13, fontWeight: 600,
                }}
              >
                ⚠️ {error}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Submit */}
          <motion.button
            id="login-submit"
            type="submit"
            disabled={loading || !username || !password}
            whileHover={!loading ? { scale: 1.03 } : {}}
            whileTap={!loading ? { scale: 0.97 } : {}}
            style={{
              width: '100%', padding: '13px',
              background: 'linear-gradient(135deg, #064e3b, #0f766e, #14b8a6)',
              backgroundSize: '200%',
              color: 'white', border: 'none', borderRadius: 10,
              fontWeight: 700, fontSize: 15,
              fontFamily: 'Inter, sans-serif',
              cursor: loading || !username || !password ? 'not-allowed' : 'pointer',
              opacity: !username || !password ? 0.6 : 1,
              boxShadow: '0 6px 24px rgba(15,118,110,0.4)',
              transition: 'opacity 0.2s',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}
          >
            {loading ? (
              <>
                <motion.span
                  style={{ display: 'inline-block', width: 16, height: 16, border: '2.5px solid rgba(255,255,255,0.35)', borderTopColor: 'white', borderRadius: '50%' }}
                  animate={{ rotate: 360 }}
                  transition={{ duration: 0.7, repeat: Infinity, ease: 'linear' }}
                />
                Verifying…
              </>
            ) : '🔐 Sign In'}
          </motion.button>
        </form>

        {/* Footer note */}
        <p style={{ textAlign: 'center', marginTop: 20, marginBottom: 0, fontSize: 11.5, color: '#94a3b8' }}>
          Authorised personnel only
        </p>
      </motion.div>
    </div>
  );
}

/* ═══════════════════════════════════════════════
   6. APP ROOT
══════════════════════════════════════════════════ */
export default function App() {
  const [isLoggedIn, setIsLoggedIn]   = useState(false);
  const [currentView, setCurrentView] = useState('dashboard');
  const [selectedId, setSelectedId]   = useState(null);
  const [refreshKey, setRefreshKey]   = useState(0);

  const handleFormSuccess = () => { setRefreshKey(p => p + 1); setCurrentView('dashboard'); };
  const navigateToDetail  = (id) => { setSelectedId(id); setCurrentView('detail'); };
  const handleSignOut     = () => { setIsLoggedIn(false); setCurrentView('dashboard'); };

  if (!isLoggedIn) {
    return <LoginPage onLogin={() => setIsLoggedIn(true)} />;
  }

  const navItems = [
    { key: 'dashboard', label: '🗂 Workspace Log'      },
    { key: 'entry',     label: '➕ Add Distributor'    },
    { key: 'reports',   label: '📈 Analytics Center'   },
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.7 }}
      style={{ minHeight: '100vh', position: 'relative' }}
    >
      {/* LAYERED BACKGROUNDS */}
      <FloatingOrbs />
      <ParticleCanvas />
      <MouseSpotlight />
      <ScrollProgress />

      {/* HEADER */}
      <motion.header
        initial={{ y: -90, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 160, damping: 22, delay: 0.1 }}
        style={{
          background: 'linear-gradient(135deg, rgba(6,78,59,0.97) 0%, rgba(15,118,110,0.95) 50%, rgba(20,184,166,0.92) 100%)',
          color: 'white', padding: '14px 36px',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          position: 'sticky', top: 3, zIndex: 100,
          backdropFilter: 'blur(20px)',
          borderBottom: '1px solid rgba(255,255,255,0.12)',
          boxShadow: '0 4px 30px rgba(0,0,0,0.2)',
        }}
        className="no-print"
      >
        {/* Animated wave bottom */}
        <WaveDecoration />

        {/* Logo */}
        <motion.div style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'default' }}
          whileHover={{ scale: 1.04 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        >
          <motion.span style={{ fontSize: 28 }}
            animate={{ rotate: [0, 12, -12, 0], y: [0, -2, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
          >🏭</motion.span>
          <h1 className="logo-text" style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>
            Uday Food & Beverages — Control Matrix
          </h1>
        </motion.div>

        {/* Nav + Sign Out */}
        <motion.nav style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          variants={staggerContainer} initial="hidden" animate="show"
        >
          {navItems.map(({ key, label }) => (
            <motion.button
              key={key}
              onClick={() => setCurrentView(key)}
              className={`nav-btn${currentView === key ? ' active' : ''}`}
              whileHover={{ scale: 1.06, y: -1 }}
              whileTap={{ scale: 0.93 }}
              style={{
                background: currentView === key ? 'rgba(255,255,255,0.18)' : 'transparent',
                color: 'white',
                border: currentView === key ? '1px solid rgba(255,255,255,0.28)' : '1px solid transparent',
                padding: '8px 18px', borderRadius: 8, cursor: 'pointer',
                fontWeight: 600, fontSize: 13,
                backdropFilter: currentView === key ? 'blur(10px)' : 'none',
                transition: 'background 0.2s, border 0.2s', position: 'relative',
              }}
            >
              {label}
              {currentView === key && (
                <motion.div
                  layoutId="navActive"
                  style={{ position: 'absolute', bottom: 3, left: '18%', right: '18%', height: 2, background: 'rgba(255,255,255,0.85)', borderRadius: 2 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                />
              )}
            </motion.button>
          ))}

          {/* Sign Out */}
          <motion.button
            onClick={handleSignOut}
            whileHover={{ scale: 1.06, y: -1 }}
            whileTap={{ scale: 0.93 }}
            style={{
              background: 'rgba(239,68,68,0.15)',
              color: 'white',
              border: '1px solid rgba(239,68,68,0.4)',
              padding: '8px 16px', borderRadius: 8, cursor: 'pointer',
              fontWeight: 600, fontSize: 13, marginLeft: 8,
              display: 'flex', alignItems: 'center', gap: 5,
            }}
          >
            🚪 Sign Out
          </motion.button>
        </motion.nav>
      </motion.header>

      {/* MAIN */}
      <main style={{ padding: '16px', minHeight: 'calc(100vh - 68px)', position: 'relative', zIndex: 1 }}>
        <AnimatePresence mode="wait">
          {currentView === 'dashboard' && (
            <motion.div key="dashboard" variants={pageVariants} initial="initial" animate="animate" exit="exit">
              <Dashboard key={refreshKey} onViewDetail={navigateToDetail} />
            </motion.div>
          )}
          {currentView === 'entry' && (
            <motion.div key="entry" variants={pageVariants} initial="initial" animate="animate" exit="exit">
              <EntryForm onFormSuccess={handleFormSuccess} />
            </motion.div>
          )}
          {currentView === 'detail' && (
            <motion.div key="detail" variants={pageVariants} initial="initial" animate="animate" exit="exit">
              <DetailView id={selectedId} onBack={() => setCurrentView('dashboard')} />
            </motion.div>
          )}
          {currentView === 'reports' && (
            <motion.div key="reports" variants={pageVariants} initial="initial" animate="animate" exit="exit">
              <ReportsView />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </motion.div>
  );
}