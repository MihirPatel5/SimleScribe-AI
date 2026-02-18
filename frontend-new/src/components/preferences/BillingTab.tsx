import React from 'react';
import { CreditCard, Zap, CheckCircle2, AlertCircle, ExternalLink } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export const BillingTab: React.FC = () => {
    const userRole = localStorage.getItem('userRole');
    const isOwner = userRole === 'Tenant Admin' || userRole === 'Super Admin';

    return (
        <div className="max-w-4xl space-y-6">
            <Card className="border-slate-200 shadow-sm rounded-3xl overflow-hidden">
                <CardHeader className="p-8 pt-10">
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle className="text-2xl">Subscription Status</CardTitle>
                            <CardDescription>View and manage clinical subscription for your surgery.</CardDescription>
                        </div>
                        <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-transparent px-4 py-1.5 rounded-full font-bold">
                            Active Plan
                        </Badge>
                    </div>
                </CardHeader>
                <CardContent className="p-8 pt-0 space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="p-6 bg-slate-50/50 rounded-3xl border border-slate-100 space-y-4">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
                                    <Zap className="w-6 h-6 text-blue-600" />
                                </div>
                                <div>
                                    <div className="text-xs font-bold text-slate-400 uppercase tracking-widest">Current Plan</div>
                                    <div className="text-xl font-extrabold text-slate-900">Standard Clinical</div>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <div className="flex items-center gap-2 text-sm text-slate-600 font-medium">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                    Infinite Clinical Note Generation
                                </div>
                                <div className="flex items-center gap-2 text-sm text-slate-600 font-medium">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                    Advanced AI Note Logic
                                </div>
                                <div className="flex items-center gap-2 text-sm text-slate-600 font-medium">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                    Post-Op & Care Call Automation
                                </div>
                            </div>
                        </div>

                        <div className="p-6 bg-slate-900 rounded-3xl text-white space-y-4">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center">
                                    <CreditCard className="w-6 h-6 text-white" />
                                </div>
                                <div>
                                    <div className="text-xs font-bold text-white/40 uppercase tracking-widest">Payment Method</div>
                                    <div className="text-lg font-bold">Visa ending in •••• 4242</div>
                                </div>
                            </div>
                            <div className="pt-4 mt-4 border-t border-white/10">
                                {isOwner ? (
                                    <Button className="w-full bg-white text-slate-900 hover:bg-slate-100 rounded-2xl font-bold h-12">
                                        Open Stripe Portal
                                        <ExternalLink className="w-4 h-4 ml-2" />
                                    </Button>
                                ) : (
                                    <div className="flex items-start gap-2 p-3 bg-white/5 rounded-xl">
                                        <AlertCircle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                                        <div className="text-[11px] text-white/60 leading-tight">
                                            Billing management is restricted to Practice Managers only. Please contact your surgery admin for billing enquiries.
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="p-6 border border-blue-50 bg-blue-50/20 rounded-3xl">
                        <h4 className="font-bold text-slate-900 flex items-center gap-2">
                            <CheckCircle2 className="w-5 h-5 text-blue-500" />
                            Next Billing Cycle
                        </h4>
                        <p className="text-sm text-slate-600 mt-1">
                            Your subscription will automatically renew on **March 18, 2026**. No action is required.
                        </p>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};
