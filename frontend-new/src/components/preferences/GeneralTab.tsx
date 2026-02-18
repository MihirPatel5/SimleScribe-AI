import React, { useState, useEffect } from 'react';
import { User, Smartphone, Mail, Stethoscope, Save, RefreshCw } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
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

export const GeneralTab: React.FC = () => {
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

    if (isLoading) return <div className="p-8 text-center text-slate-500">Loading profile...</div>;

    return (
        <div className="space-y-6">
            <Card className="border-slate-200 shadow-sm rounded-3xl overflow-hidden">
                <CardHeader className="bg-slate-50/50 border-b border-slate-100 p-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle className="text-xl">Account Details</CardTitle>
                            <CardDescription>Manage your clinical credentials and contact information.</CardDescription>
                        </div>
                        {!isEditing ? (
                            <Button variant="outline" onClick={() => setIsEditing(true)} className="rounded-xl">
                                Edit Profile
                            </Button>
                        ) : (
                            <div className="flex gap-2">
                                <Button variant="ghost" onClick={() => setIsEditing(false)} className="rounded-xl">
                                    Cancel
                                </Button>
                                <Button
                                    onClick={handleSave}
                                    disabled={isSaving}
                                    className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl"
                                >
                                    {isSaving ? <RefreshCw className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                                    Save
                                </Button>
                            </div>
                        )}
                    </div>
                </CardHeader>
                <CardContent className="p-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-slate-500 uppercase">Full Name</label>
                            <div className="relative">
                                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <Input
                                    disabled={!isEditing}
                                    value={formData.full_name}
                                    onChange={e => setFormData({ ...formData, full_name: e.target.value })}
                                    className="pl-10 rounded-xl"
                                />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-slate-500 uppercase">Email Address</label>
                            <div className="relative">
                                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <Input disabled value={profile?.email} className="pl-10 rounded-xl bg-slate-50 border-transparent" />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-slate-500 uppercase">Mobile Number</label>
                            <div className="relative">
                                <Smartphone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <Input
                                    disabled={!isEditing}
                                    value={formData.mobile_phone_number}
                                    onChange={e => setFormData({ ...formData, mobile_phone_number: e.target.value })}
                                    className="pl-10 rounded-xl"
                                />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-slate-500 uppercase">Clinical Category</label>
                            <div className="relative">
                                <Stethoscope className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 z-10" />
                                <select
                                    disabled={!isEditing}
                                    value={formData.dentist_category}
                                    onChange={e => setFormData({ ...formData, dentist_category: e.target.value })}
                                    className={cn(
                                        "flex h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all",
                                        !isEditing && "bg-slate-50 opacity-100 pointer-events-none border-transparent"
                                    )}
                                >
                                    {DENTIST_CATEGORIES.map(cat => <option key={cat}>{cat}</option>)}
                                </select>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};
