import { useEffect, useState } from 'react';
import { useProfile } from '@/hooks/useProfile';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { clinicalAnswersFrom, clinicalAnswersToSave } from '@/utils/clinicalProfile';
import ClinicalProfileFields from './ClinicalProfileFields';

export default function ClinicalProfileSection() {
  const { profile, updateProfile } = useProfile();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [answers, setAnswers] = useState(() => clinicalAnswersFrom(profile));
  useEffect(() => { if (!editing) setAnswers(clinicalAnswersFrom(profile)); }, [profile, editing]);

  const save = async () => {
    setSaving(true);
    const ok = await updateProfile(clinicalAnswersToSave(answers));
    setSaving(false);
    if (ok) {
      setEditing(false);
      toast({ title: 'Clinical profile saved', description: 'Your answers have been saved to your account.' });
    } else toast({ title: 'Could not save clinical profile', description: 'Your changes are still here. Please try again.', variant: 'destructive' });
  };

  return <section aria-label="Clinical Profile" className="rounded-3xl border border-border bg-card p-6 space-y-6">
    <div><h3 className="text-base font-bold">Clinical Profile</h3><p className="text-sm text-muted-foreground mt-2">Help us understand you better. These answers are optional.</p></div>
    {editing ? <>
      <ClinicalProfileFields value={answers} onChange={setAnswers} disabled={saving} />
      <div className="flex flex-wrap gap-3">
        <Button className="min-h-14" disabled={saving} onClick={save}>{saving ? 'Saving...' : 'Save Clinical Profile'}</Button>
        <Button className="min-h-14" variant="outline" disabled={saving} onClick={() => setEditing(false)}>Cancel</Button>
      </div>
    </> : <>
      <dl className="space-y-4">
        {[
          ['Sweating started', profile?.onset_bracket || 'Not answered'],
          ['Family history', profile?.family_history || 'Not answered'],
          ['Night sweats', profile?.night_sweats || 'Not answered'],
          ['Regular medicine', profile?.on_medication === true ? 'Yes' : profile?.on_medication === false ? 'No' : 'Not answered'],
          ['Health conditions', profile?.conditions?.join(', ') || 'Not answered'],
        ].map(([label, value]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-sm font-semibold mt-1">{value}</dd></div>)}
      </dl>
      <Button className="min-h-14" variant="outline" onClick={() => setEditing(true)}>Edit Clinical Profile</Button>
    </>}
  </section>;
}
