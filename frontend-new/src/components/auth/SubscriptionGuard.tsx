import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldAlert, Sparkles, ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { subscriptionApi } from '@/lib/api/subscription';
import { useWorkplaceStore } from '@/lib/store/workplaceStore';
import { useAuthStore } from '@/lib/store/authStore';
import { toast } from 'react-toastify';

interface SubscriptionGuardProps {
  children: React.ReactNode;
}

export function SubscriptionGuard({ children }: SubscriptionGuardProps) {
  const [showTrialModal, setShowTrialModal] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const { activeWorkplace } = useWorkplaceStore();

  const handleUpgrade = async () => {
    if (!activeWorkplace) return;
    setIsRedirecting(true);
    try {
      const response = await subscriptionApi.createCheckoutSession(activeWorkplace.id);
      if (response.data.checkout_url) {
        window.location.href = response.data.checkout_url;
      }
    } catch (error) {
      console.error('Checkout error:', error);
      toast.error('Failed to initiate checkout. Please try again.');
    } finally {
      setIsRedirecting(false);
    }
  };

  const { profile, fetchProfile } = useAuthStore();

  React.useEffect(() => {
    if (!profile) {
      fetchProfile();
    }
  }, [profile, fetchProfile]);

  // Check real subscription status from backend profile
  const hasAccess = profile?.subscription_active ?? true; // Default to true while loading to avoid flickering

  if (!hasAccess) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] p-8 text-center bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-200 dark:border-white/5 shadow-xl">
        <div className="w-20 h-20 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center mb-6">
          <ShieldAlert className="w-10 h-10 text-blue-600" />
        </div>
        <h3 className="text-2xl font-bold mb-2">Subscription Required</h3>
        <p className="text-slate-500 max-w-md mb-8">
          To access clinical records and advanced note generation, please upgrade to a SmileScribe
          Pro plan.
        </p>
        <Button
          onClick={() => setShowTrialModal(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold h-12 px-8 rounded-xl shadow-lg shadow-blue-500/20 active:scale-95 transition-all"
        >
          View Plans
        </Button>

        <TrialModal
          isOpen={showTrialModal}
          onClose={() => setShowTrialModal(false)}
          onUpgrade={handleUpgrade}
          isRedirecting={isRedirecting}
        />
      </div>
    );
  }

  return <>{children}</>;
}

function TrialModal({
  isOpen,
  onClose,
  onUpgrade,
  isRedirecting,
}: {
  isOpen: boolean;
  onClose: () => void;
  onUpgrade: () => void;
  isRedirecting: boolean;
}) {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md glass border-white/40 dark:border-white/5 rounded-[2.5rem] p-0 overflow-hidden">
        <div className="p-8 space-y-6">
          <div className="flex justify-center">
            <div className="p-4 bg-blue-50 dark:bg-blue-900/30 rounded-full relative">
              <Sparkles className="w-10 h-10 text-blue-600" />
              <motion.div
                animate={{ scale: [1, 1.2, 1] }}
                transition={{ repeat: Infinity, duration: 2 }}
                className="absolute -top-1 -right-1 w-4 h-4 bg-emerald-500 rounded-full border-2 border-white dark:border-slate-900"
              />
            </div>
          </div>

          <div className="text-center space-y-2">
            <DialogTitle className="text-2xl font-bold">Start Your 14-Day Free Trial</DialogTitle>
            <DialogDescription className="text-slate-500">
              Experience the full power of SmileScribe AI. No credit card required to start.
            </DialogDescription>
          </div>

          <div className="grid gap-4">
            {[
              'Unlimited Clinical Notes',
              'AI Voice Recognition',
              'Bulk Patient Import',
              'Custom Templates',
            ].map((feature, i) => (
              <div
                key={i}
                className="flex items-center gap-3 text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                <div className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
                  <div className="w-2 h-2 bg-emerald-500 rounded-full" />
                </div>
                {feature}
              </div>
            ))}
          </div>
        </div>

        <DialogFooter className="p-8 pt-4 bg-slate-50/50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800">
          <Button
            variant="ghost"
            onClick={onClose}
            className="font-bold rounded-xl"
            disabled={isRedirecting}
          >
            Later
          </Button>
          <Button
            onClick={onUpgrade}
            disabled={isRedirecting}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold h-12 px-8 rounded-xl shadow-lg shadow-blue-500/20 group"
          >
            {isRedirecting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Redirecting...
              </>
            ) : (
              <>
                Start Trial
                <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
