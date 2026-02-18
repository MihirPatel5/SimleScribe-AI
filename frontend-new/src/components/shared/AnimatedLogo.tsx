import Lottie from 'lottie-react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils/cn';

interface AnimatedLogoProps {
  size?: 'sm' | 'md' | 'lg';
  loop?: boolean;
  autoplay?: boolean;
  className?: string;
}

const sizeMap = {
  sm: 'w-16 h-16',
  md: 'w-24 h-24',
  lg: 'w-32 h-32',
};

// Placeholder animation data
const logoAnimationData = {
  v: '5.5.7',
  fr: 30,
  ip: 0,
  op: 60,
  w: 200,
  h: 200,
  nm: 'SmileScribe Logo',
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: 'Shape Layer 1',
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 1, k: [{ t: 0, s: [0], e: [360] }, { t: 60 }] },
        p: { a: 0, k: [100, 100, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [100, 100, 100] },
      },
      ao: 0,
      shapes: [
        {
          ty: 'gr',
          it: [
            {
              ty: 'rc',
              d: 1,
              s: { a: 0, k: [100, 100] },
              p: { a: 0, k: [0, 0] },
              r: { a: 0, k: 10 },
            },
            {
              ty: 'fl',
              c: { a: 0, k: [0.145, 0.388, 0.922, 1] },
              o: { a: 0, k: 100 },
            },
          ],
        },
      ],
      ip: 0,
      op: 60,
      st: 0,
    },
  ],
};

export function AnimatedLogo({
  size = 'md',
  loop = false,
  autoplay = true,
  className = '',
}: AnimatedLogoProps) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      className={cn(sizeMap[size], 'flex items-center justify-center', className)}
    >
      <Lottie animationData={logoAnimationData} loop={loop} autoplay={autoplay} />
    </motion.div>
  );
}

// Static logo fallback
export function StaticLogo({
  size = 'md',
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  return (
    <div className={cn(sizeMap[size], 'flex items-center justify-center', className)}>
      <svg viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="100" cy="100" r="80" fill="#2563eb" />
        <path
          d="M70 90 Q100 110 130 90"
          stroke="white"
          strokeWidth="8"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="75" cy="75" r="8" fill="white" />
        <circle cx="125" cy="75" r="8" fill="white" />
      </svg>
    </div>
  );
}
