import { motion } from 'framer-motion';
import { useState, useEffect } from 'react';
import {
  User,
  Mail,
  Smartphone,
  Stethoscope,
  Save,
  X,
  Edit3,
  Shield,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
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
import { toast } from 'react-toastify';
import { authApi } from '@/lib/api/auth';
import { cn } from '@/lib/utils/cn';

const DENTIST_CATEGORIES = [
  'General Dentist',
  'Periodontist',
  'Endodontist',
  'Orthodontist',
  'Prosthodontist',
  'Oral Surgeon',
];

export default function ProfilePage() {
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [profile, setProfile] = useState<any>(null);
  const [formData, setFormData] = useState<any>({});

  const fetchProfile = async () => {
    setIsLoading(true);
    try {
      const response = await authApi.getProfile();
      setProfile(response.data);
      setFormData({
        full_name: response.data.full_name || '',
        preferred_salutation: response.data.preferred_salutation || '',
        dentist_category: response.data.dentist_category || 'General Dentist',
        mobile_phone_number: response.data.mobile_phone_number || '',
      });
    } catch (error) {
      toast.error('Failed to load profile');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await authApi.updateProfile(formData);
      toast.success('Profile updated successfully');
      setIsEditing(false);
      fetchProfile();
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Update failed');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setFormData({
      full_name: profile?.full_name || '',
      preferred_salutation: profile?.preferred_salutation || '',
      dentist_category: profile?.dentist_category || 'General Dentist',
      mobile_phone_number: profile?.mobile_phone_number || '',
    });
    setIsEditing(false);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center mesh-gradient">
        <RefreshCw className="w-10 h-10 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <PageTransition>
      <div className="min-h-screen mesh-gradient py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto space-y-8">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-4">
            <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}>
              <h1 className="text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Your Profile
              </h1>
              <p className="text-slate-500 dark:text-slate-400 mt-2 text-lg">
                Manage your clinical credentials and account settings.
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex gap-3"
            >
              {!isEditing ? (
                <Button
                  onClick={() => setIsEditing(true)}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold h-12 px-6 rounded-2xl shadow-lg transition-all hover:scale-[1.02]"
                >
                  <Edit3 className="w-4 h-4 mr-2" />
                  Edit Profile
                </Button>
              ) : (
                <>
                  <Button
                    variant="ghost"
                    onClick={handleCancel}
                    className="font-bold h-12 px-6 rounded-2xl text-slate-500"
                  >
                    <X className="w-4 h-4 mr-2" />
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSave}
                    disabled={isSaving}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-12 px-6 rounded-2xl shadow-lg transition-all hover:scale-[1.02]"
                  >
                    {isSaving ? (
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4 mr-2" />
                    )}
                    Save Changes
                  </Button>
                </>
              )}
            </motion.div>
          </div>

          {/* Main Content */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Summary Card */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="lg:col-span-1"
            >
              <Card className="glass border-white/40 shadow-xl rounded-[2.5rem] overflow-hidden text-center p-8 h-full flex flex-col items-center justify-center">
                <div className="relative mb-6">
                  <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-emerald-400 rounded-3xl flex items-center justify-center shadow-lg transform rotate-3">
                    <User className="w-12 h-12 text-white transform -rotate-3" />
                  </div>
                  <div className="absolute -bottom-2 -right-2 w-8 h-8 bg-white dark:bg-slate-900 rounded-full flex items-center justify-center shadow-md border-4 border-slate-50 dark:border-slate-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  </div>
                </div>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                  {profile?.full_name}
                </h2>
                <p className="text-blue-600 font-bold text-sm uppercase tracking-widest mt-1">
                  {profile?.dentist_category}
                </p>

                <div className="mt-8 pt-8 border-t border-slate-100 dark:border-slate-800 w-full space-y-4">
                  <div className="flex items-center justify-start gap-3 p-3 bg-slate-50/50 dark:bg-slate-900/50 rounded-2xl">
                    <Shield className="w-5 h-5 text-slate-400" />
                    <div className="text-left">
                      <p className="text-[10px] uppercase tracking-tighter text-slate-400 font-bold">
                        Verification
                      </p>
                      <p className="text-sm font-bold text-emerald-500">Active Profile</p>
                    </div>
                  </div>
                </div>
              </Card>
            </motion.div>

            {/* Details Card */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="lg:col-span-2"
            >
              <Card className="glass border-white/40 shadow-xl rounded-[2.5rem] overflow-hidden">
                <CardHeader className="border-b border-slate-100 dark:border-slate-800 p-8 pt-10">
                  <CardTitle>Account Details</CardTitle>
                  <CardDescription>Update your personal and clinical information.</CardDescription>
                </CardHeader>
                <CardContent className="p-8 space-y-8">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    {/* Full Name */}
                    <div className="space-y-3">
                      <label className="text-sm font-bold text-slate-500 uppercase tracking-wider ml-1">
                        Full Name
                      </label>
                      <div className="relative group">
                        <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                        <Input
                          disabled={!isEditing}
                          value={formData.full_name}
                          onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                          className={cn(
                            'pl-12 h-14 bg-white/50 dark:bg-slate-900/50 rounded-2xl border-white/20 transition-all font-medium',
                            !isEditing && 'opacity-80 bg-slate-50 border-transparent shadow-none'
                          )}
                        />
                      </div>
                    </div>

                    {/* Email (Read Only) */}
                    <div className="space-y-3">
                      <label className="text-sm font-bold text-slate-500 uppercase tracking-wider ml-1">
                        Work Email
                      </label>
                      <div className="relative group">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                        <Input
                          disabled
                          value={profile?.email}
                          className="pl-12 h-14 bg-slate-50/50 dark:bg-slate-900/50 rounded-2xl border-transparent opacity-60 shadow-none font-medium"
                        />
                      </div>
                    </div>

                    {/* Salutation */}
                    <div className="space-y-3">
                      <label className="text-sm font-bold text-slate-500 uppercase tracking-wider ml-1">
                        Preferred Salutation
                      </label>
                      <Input
                        disabled={!isEditing}
                        value={formData.preferred_salutation}
                        onChange={(e) =>
                          setFormData({ ...formData, preferred_salutation: e.target.value })
                        }
                        className={cn(
                          'h-14 bg-white/50 dark:bg-slate-900/50 rounded-2xl border-white/20 transition-all font-medium',
                          !isEditing && 'opacity-80 bg-slate-50 border-transparent shadow-none'
                        )}
                        placeholder="e.g. Dr."
                      />
                    </div>

                    {/* Phone */}
                    <div className="space-y-3">
                      <label className="text-sm font-bold text-slate-500 uppercase tracking-wider ml-1">
                        Mobile Number
                      </label>
                      <div className="relative group">
                        <Smartphone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                        <Input
                          disabled={!isEditing}
                          value={formData.mobile_phone_number}
                          onChange={(e) =>
                            setFormData({ ...formData, mobile_phone_number: e.target.value })
                          }
                          className={cn(
                            'pl-12 h-14 bg-white/50 dark:bg-slate-900/50 rounded-2xl border-white/20 transition-all font-medium',
                            !isEditing && 'opacity-80 bg-slate-50 border-transparent shadow-none'
                          )}
                        />
                      </div>
                    </div>

                    {/* Category */}
                    <div className="md:col-span-2 space-y-3">
                      <label className="text-sm font-bold text-slate-500 uppercase tracking-wider ml-1">
                        Dentist Category
                      </label>
                      <div className="relative group">
                        <Stethoscope className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 z-10" />
                        <select
                          disabled={!isEditing}
                          value={formData.dentist_category}
                          onChange={(e) =>
                            setFormData({ ...formData, dentist_category: e.target.value })
                          }
                          className={cn(
                            'flex h-14 w-full rounded-2xl border border-white/20 bg-white/50 dark:bg-slate-900/50 pl-12 pr-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-all items-center',
                            !isEditing &&
                              'opacity-80 bg-slate-50 border-transparent shadow-none pointer-events-none'
                          )}
                        >
                          {DENTIST_CATEGORIES.map((cat) => (
                            <option key={cat}>{cat}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </CardContent>
                <CardFooter className="bg-slate-50/50 dark:bg-slate-900/50 p-6 flex justify-center text-xs text-slate-400 font-bold uppercase tracking-widest gap-2">
                  <Shield className="w-4 h-4" />
                  SmileScribe Cloud Security
                </CardFooter>
              </Card>
            </motion.div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
