import { useState, useRef, useEffect } from 'react';
import { ShieldCheck, RefreshCw, KeyRound, ArrowRight } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { toast } from 'react-toastify';
import { workplaceApi } from '@/lib/api/workplace';

interface WorkplaceVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  workplaceId: number;
  workplaceName: string;
  onSuccess: () => void;
}

export function WorkplaceVerificationModal({
  isOpen,
  onClose,
  workplaceId,
  workplaceName,
  onSuccess,
}: WorkplaceVerificationModalProps) {
  const [otp, setOtp] = useState<string[]>(Array(6).fill(''));
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (isOpen) {
      setOtp(Array(6).fill(''));
      setTimeout(() => inputsRef.current[0]?.focus(), 100);
      handleRequestOTP();
    }
  }, [isOpen]);

  const handleRequestOTP = async () => {
    setIsResending(true);
    try {
      await workplaceApi.requestAccess(workplaceId);
      toast.success('Verification code sent to your mobile');
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Failed to send verification code');
    } finally {
      setIsResending(false);
    }
  };

  const handleOtpChange = (value: string, index: number) => {
    if (!/^\d*$/.test(value)) return;
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);
    if (value && index < 5) inputsRef.current[index + 1]?.focus();
  };

  const handleOtpKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
  };

  const handleVerifyAccess = async () => {
    const fullOtp = otp.join('');
    if (fullOtp.length < 6) {
      toast.error('Please enter the 6-digit code');
      return;
    }

    setIsLoading(true);
    try {
      await workplaceApi.verifyAccess(workplaceId, fullOtp);
      localStorage.setItem(`verification_timestamp_${workplaceId}`, new Date().toISOString());
      const verified = JSON.parse(localStorage.getItem('verifiedWorkplaces') || '[]');
      if (!verified.includes(workplaceId)) {
        localStorage.setItem('verifiedWorkplaces', JSON.stringify([...verified, workplaceId]));
      }
      toast.success(`Access to ${workplaceName} verified!`);
      onSuccess();
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Invalid verification code');
      setOtp(Array(6).fill(''));
      inputsRef.current[0]?.focus();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[450px] glass border-white/40 dark:border-white/5 rounded-[2.5rem] p-8 overflow-hidden">
        <DialogHeader className="text-center p-0">
          <div className="mx-auto w-16 h-16 bg-blue-100 dark:bg-blue-900/30 rounded-2xl flex items-center justify-center mb-6">
            <KeyRound className="w-8 h-8 text-blue-600" />
          </div>
          <DialogTitle className="text-2xl font-bold">Secure Access Required</DialogTitle>
          <DialogDescription className="text-slate-500 mt-2">
            To access{' '}
            <span className="text-slate-900 dark:text-white font-bold">{workplaceName}</span>,
            please enter the encryption key sent to your clinical mobile device.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-8 mt-8">
          <div className="flex justify-center gap-2 sm:gap-3">
            {otp.map((digit, index) => (
              <input
                key={index}
                ref={(el) => {
                  if (el) inputsRef.current[index] = el;
                }}
                type="text"
                maxLength={1}
                inputMode="numeric"
                value={digit}
                onChange={(e) => handleOtpChange(e.target.value, index)}
                onKeyDown={(e) => handleOtpKeyDown(e, index)}
                className="w-10 h-14 sm:w-12 sm:h-16 text-center text-2xl font-bold bg-white/50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all"
              />
            ))}
          </div>

          <div className="flex flex-col gap-4">
            <Button
              onClick={handleVerifyAccess}
              disabled={isLoading || otp.join('').length < 6}
              className="w-full h-14 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl shadow-lg transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              {isLoading ? (
                <RefreshCw className="w-5 h-5 animate-spin" />
              ) : (
                <div className="flex items-center">
                  Unlock Workplace
                  <ArrowRight className="w-5 h-5 ml-2" />
                </div>
              )}
            </Button>

            <button
              onClick={handleRequestOTP}
              disabled={isResending}
              className="text-sm font-bold text-slate-500 hover:text-blue-600 transition-colors flex items-center justify-center"
            >
              {isResending ? (
                <RefreshCw className="w-4 h-4 animate-spin mr-2" />
              ) : (
                <RefreshCw className="w-4 h-4 mr-2" />
              )}
              Resend Verification Key
            </button>
          </div>
        </div>

        <div className="mt-8 flex items-center justify-center gap-2 text-xs font-semibold text-slate-400 uppercase tracking-widest">
          <ShieldCheck className="w-4 h-4" />
          HIPAA & AHPRA Compliant
        </div>
      </DialogContent>
    </Dialog>
  );
}
