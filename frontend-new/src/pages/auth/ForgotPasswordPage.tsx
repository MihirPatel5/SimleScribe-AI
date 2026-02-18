import { motion } from 'framer-motion';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, ArrowLeft, RefreshCw, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '@/components/ui/card';
import { PageTransition } from '@/components/shared/PageTransition';
import { StaticLogo } from '@/components/shared/AnimatedLogo';
import { toast } from 'react-toastify';
import { authApi } from '@/lib/api/auth';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    setIsLoading(true);
    try {
      await authApi.sendPasswordResetEmail(email);
      setIsSubmitted(true);
      toast.success('Reset instructions sent!');
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Failed to send reset email');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <PageTransition>
      <div className="relative min-h-screen w-full flex items-center justify-center overflow-hidden mesh-gradient">
        <div className="absolute top-[-10%] right-[-10%] w-[60%] h-[60%] bg-blue-400/10 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[60%] h-[60%] bg-emerald-400/10 rounded-full blur-[120px] pointer-events-none" />

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative z-10 w-full max-w-md px-4"
        >
          <Card className="glass border-white/40 shadow-2xl rounded-[2.5rem] overflow-hidden">
            <CardHeader className="text-center pt-10 px-8">
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="mx-auto mb-6"
              >
                <StaticLogo size="sm" />
              </motion.div>
              <CardTitle className="text-2xl font-bold tracking-tight">Forgot Password?</CardTitle>
              <CardDescription className="text-slate-500 dark:text-slate-400 mt-2 px-4">
                Enter your email below and we'll send you instructions to reset your password.
              </CardDescription>
            </CardHeader>

            <CardContent className="px-8 pb-8">
              {!isSubmitted ? (
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="space-y-2">
                    <div className="relative group">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                      <Input
                        type="email"
                        placeholder="Enter your work email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="pl-12 h-14 bg-white/50 dark:bg-slate-900/50 border-white/40 dark:border-white/10 rounded-2xl focus:ring-4 focus:ring-blue-500/10 transition-all font-medium"
                        required
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={isLoading || !email}
                    className="w-full h-14 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl shadow-lg transition-all hover:scale-[1.02] active:scale-[0.98]"
                  >
                    {isLoading ? (
                      <RefreshCw className="w-5 h-5 animate-spin" />
                    ) : (
                      <div className="flex items-center">
                        Send Reset Instructions
                        <Send className="w-4 h-4 ml-2" />
                      </div>
                    )}
                  </Button>
                </form>
              ) : (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-center space-y-6"
                >
                  <div className="w-16 h-16 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center mx-auto">
                    <Mail className="w-8 h-8 text-blue-600" />
                  </div>
                  <div className="space-y-2">
                    <h3 className="font-bold text-lg">Check your email</h3>
                    <p className="text-slate-500 dark:text-slate-400">
                      We've sent reset instructions to{' '}
                      <span className="text-slate-900 dark:text-white font-semibold">{email}</span>.
                    </p>
                  </div>
                  <Button
                    onClick={() => setIsSubmitted(false)}
                    variant="outline"
                    className="w-full h-12 rounded-2xl border-white/40 font-bold"
                  >
                    Use a different email
                  </Button>
                </motion.div>
              )}
            </CardContent>

            <CardFooter className="pb-10 pt-0 flex justify-center border-t border-white/10 mt-2">
              <button
                onClick={() => navigate('/login')}
                className="mt-8 flex items-center text-slate-500 hover:text-blue-600 font-bold transition-colors"
              >
                <ArrowLeft className="w-5 h-5 mr-2" />
                Back to Sign In
              </button>
            </CardFooter>
          </Card>
        </motion.div>
      </div>
    </PageTransition>
  );
}
