import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Clock, LogOut, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '@/components/ui/card';

interface SessionWarningModalProps {
  isOpen: boolean;
  timeRemaining: number | null;
  onExtend: () => void;
  onLogout: () => void;
}

export function SessionWarningModal({
  isOpen,
  timeRemaining,
  onExtend,
  onLogout,
}: SessionWarningModalProps) {
  if (!isOpen && !timeRemaining) return null;

  const minutes = Math.floor((timeRemaining || 0) / 60);
  const seconds = (timeRemaining || 0) % 60;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
            onClick={onExtend}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative z-10 w-full max-w-md"
          >
            <Card className="glass border-white/20 shadow-2xl rounded-[2rem] overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-amber-500 to-orange-600" />

              <CardHeader className="text-center pt-10">
                <div className="mx-auto w-16 h-16 bg-amber-100 dark:bg-amber-900/30 rounded-2xl flex items-center justify-center mb-6">
                  <Clock className="w-8 h-8 text-amber-600 animate-pulse" />
                </div>
                <CardTitle className="text-2xl font-bold tracking-tight">
                  Session Expiring Soon
                </CardTitle>
                <CardDescription className="text-slate-500 dark:text-slate-400 mt-2 px-4">
                  For your security, you will be logged out in{' '}
                  <span className="font-bold text-red-500 text-lg tabular-nums">
                    {minutes}:{seconds.toString().padStart(2, '0')}
                  </span>
                </CardDescription>
              </CardHeader>

              <CardContent className="px-8 pb-4">
                <div className="p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-900/30 rounded-2xl flex gap-3 text-amber-800 dark:text-amber-200 text-sm">
                  <AlertTriangle className="w-5 h-5 flex-shrink-0" />
                  <p>
                    To comply with medical documentation standards, inactive sessions are
                    automatically terminated.
                  </p>
                </div>
              </CardContent>

              <CardFooter className="p-8 pt-4 flex flex-col sm:flex-row gap-3">
                <Button
                  onClick={onLogout}
                  variant="ghost"
                  className="flex-1 h-12 rounded-xl font-bold text-slate-500"
                >
                  <LogOut className="w-4 h-4 mr-2" />
                  Logout
                </Button>
                <Button
                  onClick={onExtend}
                  className="flex-1 h-12 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-lg transition-all hover:scale-[1.02]"
                >
                  <ShieldCheck className="w-4 h-4 mr-2" />
                  Extend Session
                </Button>
              </CardFooter>
            </Card>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
