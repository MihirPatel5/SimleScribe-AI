import { motion } from 'framer-motion';
import { MoreVertical, FileText, Calendar, Mail, User, Trash2, ShieldAlert, History } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import type { Patient } from '@/lib/api/patient';
import { useState } from 'react';

interface PatientListProps {
  patients: Patient[];
  onSelect: (patient: Patient) => void;
  onAction: (patient: Patient, action: string) => void;
  isLoading?: boolean;
}

export function PatientList({ patients, onSelect, onAction, isLoading }: PatientListProps) {
  const [patientToDelete, setPatientToDelete] = useState<Patient | null>(null);

  const handleDelete = async () => {
    if (patientToDelete) {
      onAction(patientToDelete, 'delete');
      setPatientToDelete(null);
    }
  };
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="h-48 rounded-[2.5rem] bg-slate-100 dark:bg-slate-800 animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (patients.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="w-24 h-24 bg-slate-100 dark:bg-slate-900 rounded-full flex items-center justify-center mb-6">
          <User className="w-12 h-12 text-slate-400" />
        </div>
        <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">No patients found</h3>
        <p className="text-slate-500 max-w-sm">
          Try adjusting your search filters or add a new patient to your clinic.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
      {patients.map((patient, index) => (
        <motion.div
          key={patient.id}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: index * 0.05 }}
          whileHover={{ scale: 1.02, y: -4 }}
        >
          <Card
            className="group rounded-[2.5rem] border-slate-200 dark:border-white/5 hover:border-blue-500/50 hover:shadow-2xl hover:shadow-blue-500/10 transition-all cursor-pointer overflow-hidden"
            onClick={() => onSelect(patient)}
          >
            <CardContent className="p-0">
              <div className="p-8 space-y-6">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-blue-600 flex items-center justify-center text-white text-xl font-bold shadow-lg shadow-blue-500/30 group-hover:scale-110 transition-transform">
                      {patient.patient_name.charAt(0)}
                    </div>
                    <div>
                      <h4 className="text-lg font-bold text-slate-900 dark:text-white truncate max-w-[150px]">
                        {patient.patient_name}
                      </h4>
                      <p className="text-xs text-slate-500 font-medium">
                        ID: {patient.patient_id || 'N/A'}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant={patient.is_active ? 'success' : 'secondary'}
                    className="rounded-xl px-3 py-1"
                  >
                    {patient.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
                    <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-lg">
                      <Mail className="w-4 h-4" />
                    </div>
                    <span className="truncate">{patient.email || 'No email provided'}</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
                    <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-lg">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <span>Born: {patient.date_of_birth || 'N/A'}</span>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-slate-50/50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <Button
                  variant="ghost"
                  size="sm"
                  className="font-bold text-slate-600 hover:text-blue-600 hover:bg-blue-50"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAction(patient, 'history');
                  }}
                >
                  <History className="w-4 h-4 mr-2" />
                  History
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="font-bold text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAction(patient, 'new-note');
                  }}
                >
                  <FileText className="w-4 h-4 mr-2" />
                  New Note
                </Button>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-slate-400 hover:text-red-500 transition-colors"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPatientToDelete(patient);
                    }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-slate-400 hover:text-slate-900"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAction(patient, 'menu');
                    }}
                  >
                    <MoreVertical className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      ))}
      <Dialog open={!!patientToDelete} onOpenChange={() => setPatientToDelete(null)}>
        <DialogContent className="sm:max-w-md glass border-white/40 dark:border-white/5 rounded-[2.5rem] p-0 overflow-hidden">
          <DialogHeader className="p-8 pb-0">
            <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 rounded-2xl flex items-center justify-center mb-6 text-red-600">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <DialogTitle className="text-2xl font-bold">Delete Patient Record?</DialogTitle>
            <DialogDescription className="text-slate-500">
              This will permanently remove{' '}
              <span className="font-bold text-slate-900 dark:text-white">
                {patientToDelete?.patient_name}'s
              </span>{' '}
              clinical history. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="p-8 pt-4 bg-slate-50/50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800">
            <Button
              variant="ghost"
              onClick={() => setPatientToDelete(null)}
              className="font-bold rounded-xl"
            >
              Cancel
            </Button>
            <Button
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700 text-white font-bold h-12 px-8 rounded-xl shadow-lg shadow-red-500/20 active:scale-95 transition-all"
            >
              Delete Permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
