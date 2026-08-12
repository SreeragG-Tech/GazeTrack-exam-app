import React from 'react';
import { motion, AnimatePresence } from 'motion/react';

// 1. Premium Animated Card Wrapper
interface AnimatedCardProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
  delay?: number;
  hoverEffect?: boolean;
}

export const AnimatedCard: React.FC<AnimatedCardProps> = ({
  children,
  className = '',
  id,
  delay = 0,
  hoverEffect = true,
}) => {
  return (
    <motion.div
      id={id}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.4,
        delay,
        ease: [0.16, 1, 0.3, 1], // premium custom cubic easing
      }}
      whileHover={hoverEffect ? {
        scale: 1.005,
        borderColor: 'rgba(56, 189, 248, 0.25)', // slight sky glow border
        boxShadow: '0 10px 30px -15px rgba(0, 0, 0, 0.7), 0 0 20px -5px rgba(56, 189, 248, 0.05)',
      } : undefined}
      className={`transition-colors duration-300 border border-slate-900 rounded-xl overflow-hidden ${className}`}
    >
      {children}
    </motion.div>
  );
};

// 2. High-performance Animated Button with hover elevation, subtle glow and click feedback
interface AnimatedButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'success';
  className?: string;
}

export const AnimatedButton: React.FC<AnimatedButtonProps> = ({
  children,
  variant = 'secondary',
  className = '',
  disabled,
  ...props
}) => {
  const getVariantStyles = () => {
    if (disabled) return 'opacity-50 cursor-not-allowed border-slate-800 text-slate-500 bg-slate-950';
    switch (variant) {
      case 'primary':
        return 'bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white shadow-lg shadow-sky-950/40 border-sky-500/20';
      case 'success':
        return 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-950/40 border-emerald-500/20';
      case 'danger':
        return 'bg-gradient-to-r from-rose-700 to-red-700 hover:from-rose-600 hover:to-red-600 text-white shadow-lg shadow-rose-950/40 border-rose-500/20';
      case 'ghost':
        return 'bg-transparent text-slate-400 hover:text-white hover:bg-slate-900/50 border-transparent';
      case 'secondary':
      default:
        return 'bg-slate-900/90 border-slate-800 text-slate-200 hover:bg-slate-850 hover:text-white';
    }
  };

  return (
    <motion.button
      whileHover={!disabled ? {
        scale: 1.02,
        boxShadow: variant === 'primary' 
          ? '0 0 15px rgba(14, 165, 233, 0.3)' 
          : variant === 'success'
          ? '0 0 15px rgba(16, 185, 129, 0.3)'
          : variant === 'danger'
          ? '0 0 15px rgba(244, 63, 94, 0.3)'
          : '0 0 10px rgba(255, 255, 255, 0.05)',
      } : undefined}
      whileTap={!disabled ? { scale: 0.98 } : undefined}
      disabled={disabled}
      className={`relative overflow-hidden px-4 py-2 text-xs font-bold rounded-lg border transition-all duration-250 flex items-center justify-center gap-1.5 cursor-pointer font-sans select-none ${getVariantStyles()} ${className}`}
      {...props}
    >
      <span className="relative z-10 flex items-center gap-1.5">{children}</span>
      {/* Soft overlay animation on hover */}
      {!disabled && (
        <motion.div
          className="absolute inset-0 bg-white/5 opacity-0 hover:opacity-100 transition-opacity duration-300"
          initial={false}
        />
      )}
    </motion.button>
  );
};

// 3. Question Change Swipe Transition
interface QuestionSwipeProps {
  children: React.ReactNode;
  questionId: number | string;
}

export const QuestionSwipe: React.FC<QuestionSwipeProps> = ({
  children,
  questionId,
}) => {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={questionId}
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -20 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="w-full h-full flex flex-col justify-between"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

// 4. Tab Transition Wrapper
interface TabTransitionProps {
  children: React.ReactNode;
  activeTab: string;
  className?: string;
}

export const TabTransition: React.FC<TabTransitionProps> = ({
  children,
  activeTab,
  className = '',
}) => {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={activeTab}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.2, ease: 'easeInOut' }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

// 5. Timer Component with dynamic pulse and warnings
interface AnimatedTimerProps {
  timeInSeconds: number;
}

export const AnimatedTimer: React.FC<AnimatedTimerProps> = ({ timeInSeconds }) => {
  const formatTimer = (sec: number) => {
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  };

  const isLowTime = timeInSeconds < 60; // Final minute

  return (
    <motion.div
      animate={isLowTime ? {
        scale: [1, 1.03, 1],
        color: ['#f87171', '#ef4444', '#f87171'],
      } : {}}
      transition={isLowTime ? {
        duration: 1.5,
        repeat: Infinity,
        ease: 'easeInOut',
      } : {}}
      className={`flex items-center gap-1.5 text-xs font-mono font-bold bg-slate-950/80 border px-3 py-1 rounded-lg select-none ${
        isLowTime 
          ? 'border-rose-500/50 text-rose-400 bg-rose-950/10' 
          : timeInSeconds < 300 
            ? 'border-amber-500/30 text-amber-400' 
            : 'border-slate-800 text-slate-300'
      }`}
    >
      <span className="w-2 h-2 rounded-full bg-current animate-pulse shrink-0" />
      <span>{formatTimer(timeInSeconds)}</span>
    </motion.div>
  );
};

// 6. Premium Interactive Input Field with animated states
interface InteractiveInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  status?: 'default' | 'success' | 'warning' | 'error';
  statusMessage?: string;
}

export const InteractiveInput: React.FC<InteractiveInputProps> = ({
  label,
  status = 'default',
  statusMessage,
  className = '',
  id,
  onFocus,
  onBlur,
  ...props
}) => {
  const [focused, setFocused] = React.useState(false);

  const getBorderColor = () => {
    if (focused) {
      if (status === 'error') return 'border-rose-500 shadow-[0_0_15px_rgba(244,63,94,0.15)]';
      if (status === 'warning') return 'border-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.15)]';
      if (status === 'success') return 'border-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.15)]';
      return 'border-sky-500 shadow-[0_0_15px_rgba(14,165,233,0.15)]';
    }
    if (status === 'error') return 'border-rose-900/50';
    if (status === 'warning') return 'border-amber-900/50';
    if (status === 'success') return 'border-emerald-900/50';
    return 'border-slate-800';
  };

  return (
    <div className={`space-y-1 text-left w-full ${className}`}>
      <label className="text-[10px] uppercase text-slate-500 font-extrabold tracking-wider block transition-all duration-300">
        {label}
      </label>
      <div className="relative rounded-lg overflow-hidden">
        <motion.input
          id={id}
          className={`w-full bg-slate-950/80 text-xs px-3.5 py-2.5 rounded-lg text-slate-200 outline-none transition-all duration-300 font-sans border ${getBorderColor()}`}
          onFocus={(e) => {
            setFocused(true);
            if (onFocus) onFocus(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            if (onBlur) onBlur(e);
          }}
          {...props}
        />
      </div>
      {statusMessage && (
        <p className={`text-[10px] font-medium ${
          status === 'error' ? 'text-rose-400' : status === 'warning' ? 'text-amber-400' : 'text-emerald-400'
        }`}>
          {statusMessage}
        </p>
      )}
    </div>
  );
};
