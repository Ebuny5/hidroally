// ── ANATOMICAL ZONE LISTS ───────────────────────────────────────────────────
export const PRIMARY_ZONES = [
  { id: "palms", label: "Palms", icon: "✋" },
  { id: "underarms", label: "Underarms", icon: "👕" },
  { id: "soles", label: "Soles", icon: "🦶" },
  { id: "feet", label: "Feet", icon: "👟" },
  { id: "face", label: "Face", icon: "👤" },
  { id: "scalp", label: "Scalp", icon: "🧢" },
  { id: "hands", label: "Hands", icon: "👋" },
  { id: "legs", label: "Legs", icon: "🦵" },
];

// Head and Neck are now distinct, separate zones
export const TRUNCAL_ZONES = [
  { id: "head", label: "Head", icon: "👤" },
  { id: "neck", label: "Neck", icon: "🧣" },
  { id: "trunk", label: "Trunk / Full Torso", icon: "👕" },
  { id: "chest", label: "Chest", icon: "🫁" },
  { id: "back", label: "Back", icon: "🥋" },
  { id: "groin", label: "Groin", icon: "🩲" },
  { id: "thighs", label: "Thighs", icon: "🦵" },
  { id: "entire_body", label: "Entire Body", icon: "🌐" },
];

// ── 4 COMPREHENSIVE TRIGGER PHASES ──────────────────────────────────────────
export const TRIGGER_GROUPS = [
  {
    phase: "Phase 1: Environment & Situation",
    desc: "Physical surroundings and thermal changes that amplify eccrine activity",
    colorKey: "sky" as const,
    customType: "environment",
    placeholder: "e.g. Humid subway, A/C blast...",
    items: [
      { id: "hot_temperature", label: "Hot Temperature", type: "environment", icon: "🌡️" },
      { id: "humidity", label: "High Humidity", type: "environment", icon: "💧" },
      { id: "transitional_temp", label: "Temperature Shift", type: "environment", icon: "🔄" },
      { id: "sun_exposure", label: "Sun Exposure", type: "environment", icon: "☀️" },
      { id: "synthetic_fabrics", label: "Synthetic Fabrics", type: "environment", icon: "🧶" },
      { id: "poor_ventilation", label: "Poor Airflow / No Ventilation", type: "environment", icon: "🚪" },
      { id: "crowded_spaces", label: "Crowded Space", type: "social", icon: "👥" },
      { id: "bright_lights", label: "Bright Lights", type: "environment", icon: "💡" },
      { id: "loud_noises", label: "Loud Noises", type: "environment", icon: "🔊" },
      { id: "no_trigger", label: "No Clear Trigger", type: "spontaneous", icon: "❓" },
    ]
  },
  {
    phase: "Phase 2: Emotional & Cognitive",
    desc: "Psychological and cognitive catalysts that activate the sympathetic fight-or-flight reflex",
    colorKey: "rose" as const,
    customType: "emotional",
    placeholder: "e.g. Job interview, Social worry...",
    items: [
      { id: "work_pressure", label: "Work Pressure", type: "emotional", icon: "💼" },
      { id: "fear", label: "Fear", type: "emotional", icon: "😱" },
      { id: "stress", label: "Stress", type: "emotional", icon: "⚡" },
      { id: "anxiety", label: "Anxiety", type: "emotional", icon: "🧠" },
      { id: "anticipatory", label: "Anticipatory Sweating", type: "emotional", icon: "⏳" },
      { id: "public_speaking", label: "Public Speaking", type: "social", icon: "🎙️" },
      { id: "nervousness", label: "Nervousness", type: "emotional", icon: "😬" },
      { id: "embarrassment", label: "Embarrassment", type: "emotional", icon: "😳" },
      { id: "excitement", label: "Excitement", type: "emotional", icon: "🤩" },
      { id: "anger", label: "Anger / Frustration", type: "emotional", icon: "💢" },
    ]
  },
  {
    phase: "Phase 3: Physical, Dietary & Lifestyle",
    desc: "Locomotion, exertion, stimulants, and gustatory triggers elevating core temperature",
    colorKey: "orange" as const,
    customType: "physical",
    placeholder: "e.g. Cycling, Energy drink...",
    items: [
      { id: "dancing", label: "Dancing", type: "physical", icon: "💃" },
      { id: "trekking", label: "Trekking / Walking", type: "physical", icon: "🥾" },
      { id: "physical_exertion", label: "Exercise / Exertion", type: "physical", icon: "🏃" },
      { id: "spicy_food", label: "Spicy Food", type: "dietary", icon: "🌶️" },
      { id: "caffeine", label: "Caffeine / Coffee", type: "dietary", icon: "☕" },
      { id: "hot_drinks", label: "Hot Drinks", type: "dietary", icon: "🍵" },
      { id: "alcohol", label: "Alcohol", type: "dietary", icon: "🍷" },
      { id: "heavy_meals", label: "Heavy Meals", type: "dietary", icon: "🍽️" },
      { id: "nicotine", label: "Nicotine", type: "lifestyle", icon: "🚬" },
    ]
  },
  {
    phase: "Phase 4: Medication, Systemic & Hormonal",
    desc: "Pharmacological and endocrine changes that alter central thermoregulation",
    colorKey: "purple" as const,
    customType: "medication",
    placeholder: "e.g. Antidepressant, Thyroid flare...",
    items: [
      { id: "bp_meds", label: "Blood Pressure Medication", type: "medication", icon: "💊" },
      { id: "diabetes_meds", label: "Insulin / Diabetes Medication", type: "medication", icon: "💉" },
      { id: "new_medication", label: "New Medication", type: "medication", icon: "🔔" },
      { id: "supplements", label: "Supplements / Herbal", type: "dietary", icon: "🌿" },
      { id: "hormonal", label: "Hormonal / Menopause", type: "systemic", icon: "🧬" },
      { id: "fever", label: "Fever / Infection", type: "systemic", icon: "🤒" },
    ]
  }
];

