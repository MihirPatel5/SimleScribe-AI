import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'react-toastify';

interface PatientDetails {
    manualPatientName: string;
    manualPatientId: string;
    manualPatientEmail: string;
    manualPatientYearOfBirth: string;
}

interface EmailUnassignedNoteModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSendEmail: (details: PatientDetails) => Promise<void>;
    isLoading?: boolean;
    isInfoSheetsOnly?: boolean;
    isClinicalNoteSelected?: boolean;
}

export const EmailUnassignedNoteModal: React.FC<EmailUnassignedNoteModalProps> = ({
    isOpen,
    onClose,
    onSendEmail,
    isLoading = false,
    isInfoSheetsOnly = false,
    isClinicalNoteSelected = false,
}) => {
    const [patientFirstName, setPatientFirstName] = useState('');
    const [patientIdNumber, setPatientIdNumber] = useState('');
    const [patientEmail, setPatientEmail] = useState('');
    const [patientYob, setPatientYob] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Validation
        if (isInfoSheetsOnly) {
            if (!patientEmail.trim()) {
                toast.error('Patient Email Address is required.');
                return;
            }
        } else if (isClinicalNoteSelected) {
            if (!patientEmail.trim()) {
                toast.error('Patient Email Address is required.');
                return;
            }

            if (!patientYob.match(/^\d{4}$/)) {
                toast.error('Year of Birth must be 4 digits (e.g., 1985).');
                return;
            }

            const yobNumber = parseInt(patientYob, 10);
            const currentYear = new Date().getFullYear();
            if (yobNumber > currentYear) {
                toast.error('Year of Birth cannot be in the future.');
                return;
            }
        } else {
            if (!patientIdNumber.trim()) {
                toast.error('Patient ID Number is required.');
                return;
            }

            if (!patientEmail.trim()) {
                toast.error('Patient Email Address is required.');
                return;
            }

            if (!patientYob.match(/^\d{4}$/)) {
                toast.error('Year of Birth must be 4 digits (e.g., 1985).');
                return;
            }

            const yobNumber = parseInt(patientYob, 10);
            const currentYear = new Date().getFullYear();
            if (yobNumber > currentYear) {
                toast.error('Year of Birth cannot be in the future.');
                return;
            }
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(patientEmail)) {
            toast.error('Please enter a valid email address.');
            return;
        }

        await onSendEmail({
            manualPatientName: patientFirstName.trim() || 'Patient',
            manualPatientId: isInfoSheetsOnly ? '' : patientIdNumber.trim(),
            manualPatientEmail: patientEmail.trim(),
            manualPatientYearOfBirth: isInfoSheetsOnly ? '' : patientYob.trim(),
        });
    };

    const handleClose = () => {
        setPatientFirstName('');
        setPatientIdNumber('');
        setPatientEmail('');
        setPatientYob('');
        onClose();
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
            <DialogContent className="sm:max-w-md bg-white rounded-3xl border-none shadow-2xl">
                <DialogHeader>
                    <DialogTitle className="text-xl font-bold text-slate-900">
                        {isInfoSheetsOnly
                            ? 'Email Info Sheets/Care Guide'
                            : isClinicalNoteSelected
                                ? 'Email Clinical Note/Care Guides'
                                : 'Email Unassigned Note'}
                    </DialogTitle>
                    <DialogDescription className="text-slate-500">
                        {isInfoSheetsOnly
                            ? 'Enter patient details to email Info Sheets/Care Guide.'
                            : isClinicalNoteSelected
                                ? 'Enter patient details to email the clinical note and any selected care guides.'
                                : 'Enter patient details to send this note.'}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-4 py-4">
                    <div className="space-y-2">
                        <Label htmlFor="firstName" className="text-sm font-semibold text-slate-700">
                            Patient's First Name <span className="text-slate-400 font-normal">(optional)</span>
                        </Label>
                        <Input
                            id="firstName"
                            placeholder="e.g., John"
                            value={patientFirstName}
                            onChange={(e) => setPatientFirstName(e.target.value)}
                            className="rounded-xl border-slate-200 focus:ring-blue-500"
                            disabled={isLoading}
                        />
                    </div>

                    {!isInfoSheetsOnly && (
                        <div className="space-y-2">
                            <Label htmlFor="patientId" className="text-sm font-semibold text-slate-700">
                                {isClinicalNoteSelected ? (
                                    <>
                                        Patient ID in PMS <span className="text-slate-400 font-normal">(optional)</span>
                                    </>
                                ) : (
                                    <>
                                        Patient ID Number <span className="text-rose-500">*</span>
                                    </>
                                )}
                            </Label>
                            <Input
                                id="patientId"
                                placeholder={isClinicalNoteSelected ? 'Enter Patient ID in PMS (optional)' : 'Enter Patient ID'}
                                value={patientIdNumber}
                                onChange={(e) => setPatientIdNumber(e.target.value)}
                                className="rounded-xl border-slate-200 focus:ring-blue-500"
                                required={!isClinicalNoteSelected}
                                disabled={isLoading}
                            />
                        </div>
                    )}

                    <div className="space-y-2">
                        <Label htmlFor="email" className="text-sm font-semibold text-slate-700">
                            Patient Email Address <span className="text-rose-500">*</span>
                        </Label>
                        <Input
                            id="email"
                            type="email"
                            placeholder="patient@example.com"
                            value={patientEmail}
                            onChange={(e) => setPatientEmail(e.target.value)}
                            className="rounded-xl border-slate-200 focus:ring-blue-500"
                            required
                            disabled={isLoading}
                        />
                    </div>

                    {!isInfoSheetsOnly && (
                        <div className="space-y-2">
                            <Label htmlFor="yob" className="text-sm font-semibold text-slate-700">
                                Patient Year of Birth (for PDF Password) <span className="text-rose-500">*</span>
                            </Label>
                            <Input
                                id="yob"
                                placeholder="e.g., 1985"
                                value={patientYob}
                                onChange={(e) => setPatientYob(e.target.value)}
                                maxLength={4}
                                className="rounded-xl border-slate-200 focus:ring-blue-500"
                                required
                                disabled={isLoading}
                            />
                        </div>
                    )}

                    <DialogFooter className="flex gap-2 pt-4">
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={handleClose}
                            className="flex-1 rounded-xl font-bold h-12"
                            disabled={isLoading}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            className="flex-1 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-200 font-bold h-12"
                            disabled={isLoading}
                        >
                            {isLoading ? 'Sending...' : 'Send Email'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
};
