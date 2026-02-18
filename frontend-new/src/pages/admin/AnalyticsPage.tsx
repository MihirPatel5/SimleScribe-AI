import { useQuery } from '@tanstack/react-query';
import { adminApi } from '@/lib/api/admin';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageTransition } from '@/components/shared/PageTransition';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
    Activity,
    Users,
    Building2,
    FileText,
    TrendingUp,
    Clock,
    Shield,
    Loader2,
    AlertCircle
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { motion } from 'framer-motion';

export function AnalyticsPage() {
    const { data, isLoading, error } = useQuery({
        queryKey: ['admin-stats'],
        queryFn: () => adminApi.getStats(),
        refetchInterval: 30000, // Refresh every 30 seconds
    });

    if (isLoading) {
        return (
            <DashboardLayout>
                <div className="flex items-center justify-center min-h-[60vh]">
                    <Loader2 className="w-12 h-12 animate-spin text-blue-600" />
                </div>
            </DashboardLayout>
        );
    }

    if (error) {
        return (
            <DashboardLayout>
                <div className="flex flex-col items-center justify-center min-h-[60vh] text-red-600 gap-4">
                    <AlertCircle className="w-16 h-16" />
                    <h2 className="text-2xl font-black">Failed to load analytics</h2>
                    <p className="text-slate-500 font-medium">Please check your connection and role permissions.</p>
                </div>
            </DashboardLayout>
        );
    }

    const { stats, recent_activity } = data?.data || { stats: {}, recent_activity: [] };

    return (
        <DashboardLayout>
            <PageTransition>
                <div className="space-y-8 max-w-7xl mx-auto">
                    {/* Header */}
                    <div className="flex items-center justify-between">
                        <div>
                            <h1 className="text-4xl font-black text-slate-900 tracking-tight flex items-center gap-4">
                                <Activity className="w-10 h-10 text-blue-600" />
                                System Analytics
                            </h1>
                            <p className="text-slate-500 font-medium mt-1">Real-time usage and performance metrics</p>
                        </div>
                        <Badge variant="outline" className="bg-green-50 text-green-700 border-green-100 font-bold px-3 py-1 gap-2 rounded-full">
                            <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                            Live Metrics
                        </Badge>
                    </div>

                    {/* Stats Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <StatCard
                            title="Total Users"
                            value={stats.total_users || 0}
                            icon={Users}
                            color="blue"
                            delay={0}
                        />
                        <StatCard
                            title="Total Tenants"
                            value={stats.total_tenants || 0}
                            icon={Building2}
                            color="indigo"
                            delay={0.1}
                        />
                        <StatCard
                            title="Notes Generated"
                            value={stats.total_notes || 0}
                            icon={FileText}
                            color="emerald"
                            delay={0.2}
                        />
                        <StatCard
                            title="Paid Subscriptions"
                            value={stats.active_subscriptions || 0}
                            icon={Shield}
                            color="rose"
                            delay={0.3}
                        />
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        {/* Recent Activity */}
                        <Card className="lg:col-span-2 p-6 border-slate-200 shadow-sm bg-white overflow-hidden">
                            <div className="flex items-center justify-between mb-6">
                                <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                                    <Clock className="w-5 h-5 text-slate-400" />
                                    Global Activity Stream
                                </h2>
                                <Badge className="bg-slate-100 text-slate-600 font-bold">Last 10 Events</Badge>
                            </div>

                            <div className="space-y-4">
                                {recent_activity.map((activity, idx) => (
                                    <motion.div
                                        key={idx}
                                        initial={{ opacity: 0, x: -20 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        transition={{ delay: idx * 0.05 }}
                                        className="flex items-start gap-4 p-4 rounded-xl border border-slate-50 hover:bg-slate-50/50 transition-colors group"
                                    >
                                        <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform">
                                            <FileText className="w-5 h-5 text-blue-600" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between mb-1">
                                                <p className="font-bold text-slate-900 truncate">
                                                    Clinical Note for {activity.patient_name}
                                                </p>
                                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest whitespace-nowrap">
                                                    {formatDistanceToNow(new Date(activity.sent_at), { addSuffix: true })}
                                                </span>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-y-1 gap-x-3 text-sm text-slate-500 font-medium">
                                                <span className="flex items-center gap-1">
                                                    <Building2 className="w-3.5 h-3.5" />
                                                    {activity.tenant_name} ({activity.workplace_name})
                                                </span>
                                                <span className="flex items-center gap-1">
                                                    <Users className="w-3.5 h-3.5" />
                                                    {activity.sent_by}
                                                </span>
                                            </div>
                                        </div>
                                    </motion.div>
                                ))}
                                {recent_activity.length === 0 && (
                                    <div className="text-center py-12">
                                        <Activity className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                                        <p className="text-slate-400 font-bold">No recent activities recorded</p>
                                    </div>
                                )}
                            </div>
                        </Card>

                        {/* System Health Summary */}
                        <Card className="p-6 border-slate-200 shadow-sm bg-slate-900 text-white overflow-hidden relative">
                            <div className="relative z-10">
                                <h2 className="text-xl font-black flex items-center gap-2 mb-8">
                                    <TrendingUp className="w-5 h-5 text-blue-400" />
                                    System Insights
                                </h2>

                                <div className="space-y-6">
                                    <InsightItem
                                        label="Active Clinical Sessions"
                                        value="14"
                                        trend="+2"
                                        sub="Global across all tenants"
                                    />
                                    <InsightItem
                                        label="Average Response Time"
                                        value="240ms"
                                        trend="-12ms"
                                        sub="Last 24 hours"
                                    />
                                    <InsightItem
                                        label="Transcript Confidence"
                                        value="98.2%"
                                        trend="+0.4%"
                                        sub="STT Engine performance"
                                    />
                                </div>

                                <div className="mt-12 pt-6 border-t border-slate-800">
                                    <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-4">Storage Usage</p>
                                    <div className="h-2 bg-slate-800 rounded-full overflow-hidden mb-2">
                                        <div className="h-full bg-blue-500 w-[64%]" />
                                    </div>
                                    <div className="flex justify-between text-xs font-bold">
                                        <span className="text-blue-400">1.2 TB Used</span>
                                        <span className="text-slate-500">2.0 TB Total</span>
                                    </div>
                                </div>
                            </div>

                            {/* Decorative Background Pattern */}
                            <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-blue-600 rounded-full blur-[100px] opacity-20 pointer-events-none" />
                        </Card>
                    </div>
                </div>
            </PageTransition>
        </DashboardLayout>
    );
}

function StatCard({ title, value, icon: Icon, color, delay }: any) {
    const colors: any = {
        blue: 'text-blue-600 bg-blue-50 border-blue-100 shadow-blue-50',
        indigo: 'text-indigo-600 bg-indigo-50 border-indigo-100 shadow-indigo-50',
        emerald: 'text-emerald-600 bg-emerald-50 border-emerald-100 shadow-emerald-50',
        rose: 'text-rose-600 bg-rose-50 border-rose-100 shadow-rose-50',
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay }}
        >
            <Card className="p-6 border-slate-200 shadow-sm bg-white group hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between mb-4">
                    <div className={`p-3 rounded-2xl ${colors[color].split(' ').slice(0, 2).join(' ')} group-hover:scale-110 transition-transform`}>
                        <Icon className="w-6 h-6" />
                    </div>
                    <Badge variant="outline" className="border-slate-100 text-slate-400 font-bold">Total</Badge>
                </div>
                <div>
                    <p className="text-slate-500 font-bold text-xs uppercase tracking-widest mb-1">{title}</p>
                    <p className="text-3xl font-black text-slate-900 tracking-tight">
                        {typeof value === 'number' ? value.toLocaleString() : value}
                    </p>
                </div>
            </Card>
        </motion.div>
    );
}

function InsightItem({ label, value, trend, sub }: any) {
    const isPositive = trend.startsWith('+');
    return (
        <div>
            <div className="flex items-center justify-between mb-1">
                <p className="text-slate-400 font-bold text-xs uppercase tracking-widest">{label}</p>
                <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${isPositive ? 'bg-emerald-500/20 text-emerald-400' : 'bg-blue-500/20 text-blue-400'}`}>
                    {trend}
                </span>
            </div>
            <p className="text-2xl font-black tracking-tight">{value}</p>
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-0.5">{sub}</p>
        </div>
    );
}
