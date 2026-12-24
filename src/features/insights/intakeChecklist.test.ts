import { describe, expect, it } from "bun:test";
import { intakeChecklist, patientFromProfile } from "./clinicalReportPdf";

const find = (items: ReturnType<typeof intakeChecklist>, label: string) => items.find(i => i.label.startsWith(label));

describe("clinician checklist follows the person's own profile answers", () => {
  it("marks answered profile questions as reported in the app, with the answer they chose", () => {
    const patient = patientFromProfile({ biological_sex: "female", onset_bracket: "Childhood under 13", family_history: "Yes", night_sweats: "Never", on_medication: false, conditions: ["Diabetes", "None"] });
    const items = intakeChecklist(patient.sex, patient.intake);
    expect(find(items, "Age when sweating started")?.reported).toBe("Childhood under 13");
    expect(find(items, "Family history")?.reported).toBe("Yes");
    expect(find(items, "Sweating during sleep")?.reported).toBe("Never");
    expect(find(items, "Known health conditions")?.reported).toBe("Diabetes");
  });

  it("leaves everything open for the doctor when the profile is not filled", () => {
    const items = intakeChecklist("female", patientFromProfile({}).intake);
    expect(items.filter(i => i.reported).length).toBe(0);
    expect(find(items, "Known health conditions")).toBe(undefined);
  });

  it("never ticks a 'Not sure' answer or items the app does not ask", () => {
    const items = intakeChecklist("male", { onset: "Not sure", familyHistory: "Not sure", onMedication: true });
    expect(find(items, "Age when sweating started")?.reported).toBe(undefined);
    expect(find(items, "Family history")?.reported).toBe(undefined);
    expect(find(items, "Current medicines")?.reported).toBe(undefined);
    expect(find(items, "Bilateral")?.reported).toBe(undefined);
    expect(find(items, "Prior treatments")?.reported).toBe(undefined);
  });
});
