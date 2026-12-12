import { Label } from '@/components/ui/label';
import type { ClinicalAnswers } from '@/utils/clinicalProfile';

const questions = [
  { key: 'onset_bracket', label: 'How old were you when the sweating started?', options: ['Childhood under 13', 'Teens 13-19', '20-25', '26-39', '40 or older', 'Not sure'] },
  { key: 'family_history', label: 'Does anyone in your family sweat a lot?', options: ['Yes', 'No', 'Not sure'] },
  { key: 'night_sweats', label: 'Do you ever wake up with your clothes or bedsheets soaked?', options: ['Never', 'Sometimes', 'Often'] },
] as const;

export default function ClinicalProfileFields({ value, onChange, disabled = false }: {
  value: ClinicalAnswers; onChange: (value: ClinicalAnswers) => void; disabled?: boolean;
}) {
  return <div className="space-y-6">
    {questions.map(({ key, label, options }) => <div key={key} className="space-y-2">
      <Label htmlFor={`clinical-${key}`}>{label}</Label>
      <select id={`clinical-${key}`} value={value[key]} disabled={disabled}
        onChange={e => onChange({ ...value, [key]: e.target.value })}
        className="flex min-h-14 w-full rounded-xl border border-input bg-background px-3 text-sm">
        <option value="">Select option</option>
        {options.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
    </div>)}
    <div className="space-y-2">
      <Label htmlFor="clinical-on_medication">Do you take any regular medicine?</Label>
      <select id="clinical-on_medication" value={value.on_medication} disabled={disabled}
        onChange={e => onChange({ ...value, on_medication: e.target.value })}
        className="flex min-h-14 w-full rounded-xl border border-input bg-background px-3 text-sm">
        <option value="">Select option</option><option value="yes">Yes</option><option value="no">No</option>
      </select>
    </div>
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="text-sm font-medium">Any health conditions?</legend>
      <div className="flex flex-wrap gap-2">
        {['Diabetes', 'Thyroid problem', 'High blood pressure', 'Pregnancy or menopause', 'Other', 'None'].map(condition => {
          const selected = value.conditions.includes(condition);
          return <button key={condition} type="button" aria-pressed={selected}
            onClick={() => onChange({ ...value, conditions: selected ? value.conditions.filter(c => c !== condition) : [...value.conditions, condition] })}
            className={`min-h-14 min-w-14 rounded-xl border px-3 text-sm ${selected ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-input'}`}>
            {condition}
          </button>;
        })}
      </div>
    </fieldset>
  </div>;
}
