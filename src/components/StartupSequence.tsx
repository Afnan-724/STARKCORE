import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import { ArcReactor, StarkLogo } from './StarkBrand';

interface StartupSequenceProps {
  onComplete: () => void;
}

export const StartupSequence: React.FC<StartupSequenceProps> = ({ onComplete }) => {
  useEffect(() => {
    const timer = window.setTimeout(onComplete, 1300);
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#040507] px-6 overflow-hidden"
    >
      {/* Subtle radial titanium spotlight */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(220,38,38,0.12)_0%,rgba(245,158,11,0.06)_30%,transparent_65%)]" />
      <div className="pointer-events-none hud-scan-beam absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400/35 to-transparent" />

      <motion.div
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10"
      >
        <ArcReactor size="xl" state="thinking" label="Initializing Arc Reactor" />
      </motion.div>

      <motion.div
        initial={{ y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.2, duration: 0.45 }}
        className="relative z-10 mt-8 flex flex-col items-center"
      >
        <StarkLogo size={38} />
        <p className="mt-3 text-sm text-amber-100/75 tracking-wide">
          Your Life. Your Mission. Your Command.
        </p>

        {/* Metallic power-up bar */}
        <div className="mt-6 w-52 h-[2px] rounded-full bg-white/10 overflow-hidden">
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '0%' }}
            transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1] }}
            className="h-full w-full bg-gradient-to-r from-red-600 via-amber-400 to-cyan-400"
          />
        </div>
      </motion.div>

      <button
        type="button"
        onClick={onComplete}
        className="relative z-10 mt-8 min-h-[44px] px-5 text-xs font-medium text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
      >
        Enter Command Center
      </button>
    </motion.div>
  );
};
