import React, { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { markOnboarded, nameFromAuth, werePermissionsAsked } from "@/utils/onboardingStatus";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useProfile } from "@/hooks/useProfile";
import { Sparkles, ArrowRight } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { useQuery } from "@tanstack/react-query";
import ClinicalProfileFields from "@/components/profile/ClinicalProfileFields";
import { clinicalAnswersToSave, welcomeForAccount } from "@/utils/clinicalProfile";

const MandatoryOnboarding = () => {
  const { profile } = useProfile();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const { data: hasSavedLogs = false, isLoading: historyLoading } = useQuery({
    queryKey: ['onboarding-existing-logs', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('episodes').select('id').eq('user_id', user!.id).limit(1);
      if (error) throw error;
      return !!data?.length;
    },
    retry: false,
  });
  const welcome = welcomeForAccount(profile, hasSavedLogs);

  const [step, setStep] = useState<1 | 2>(1);

  const [formData, setFormData] = useState({
    age: "",
    biological_sex: "",
    gender_identity: "",
    diagnosis_type: "",
    country: "",
    // Clinical Profile fields
    onset_bracket: "",
    family_history: "",
    night_sweats: "",
    on_medication: "", // "yes" | "no" | ""
    conditions: [] as string[],
  });

  // Prefill anything the user already gave us so they never re-type it.
  useEffect(() => {
    if (!profile) return;
    setFormData((prev) => ({
      age: prev.age || (profile.age ? String(profile.age) : ""),
      biological_sex: prev.biological_sex || (profile as any).biological_sex || "",
      gender_identity: prev.gender_identity || (profile as any).gender_identity || "",
      diagnosis_type: prev.diagnosis_type || (profile as any).diagnosis_type || "",
      country: prev.country || (profile as any).country || "",
      onset_bracket: prev.onset_bracket || (profile as any).onset_bracket || "",
      family_history: prev.family_history || (profile as any).family_history || "",
      night_sweats: prev.night_sweats || (profile as any).night_sweats || "",
      on_medication: prev.on_medication || ((profile as any).on_medication === true ? "yes" : (profile as any).on_medication === false ? "no" : ""),
      conditions: prev.conditions?.length ? prev.conditions : (profile as any).conditions || [],
    }));
  }, [profile]);

  const [isSaving, setIsSaving] = useState(false);

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.age || !formData.biological_sex || !formData.gender_identity || !formData.diagnosis_type || !formData.country) {
      toast({
        title: "Missing fields",
        description: "Please fill in all fields to continue.",
        variant: "destructive"
      });
      return;
    }
    setStep(2);
  };

  const handleCompleteAll = async (skipStep2 = false) => {
    if (!user) return;
    setIsSaving(true);

    try {
      const payload: Record<string, unknown> = {
        user_id: user.id,
        age: parseInt(formData.age),
        biological_sex: formData.biological_sex,
        gender_identity: formData.gender_identity,
        diagnosis_type: formData.diagnosis_type,
        country: formData.country,
        is_profile_complete: true,
      };

      if (!skipStep2) {
        Object.assign(payload, clinicalAnswersToSave(formData));
      }

      if (!profile?.display_name?.trim()) {
        const n = nameFromAuth(user);
        if (n) payload.display_name = n;
      }

      const { error } = await supabase
        .from("profiles")
        .upsert(payload as never, { onConflict: "user_id" })
        .select("user_id")
        .single();

      if (!error) {
        markOnboarded(user.id);
        window.dispatchEvent(new CustomEvent("sweatsmart:profile-updated"));
        toast({
          title: "Profile setup complete ✨",
          description: `${welcome}, your hyperhidrosis digital companion 😊`,
        });
        navigate(werePermissionsAsked(user.id) ? "/home" : "/setup-profile", { replace: true });
      } else {
        throw error;
      }
    } catch (error) {
      console.error(error);
      toast({
        title: "Setup failed",
        description: "There was a problem saving your details. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AppLayout isAuthenticated={true}>
      <div className="flex justify-center items-center min-h-[80vh] p-4 bg-[#E9E4FA]">
        <Card className="w-full max-w-md shadow-lg border-0 bg-white/90 backdrop-blur">
          {step === 1 ? (
            <>
              <CardHeader className="text-center space-y-3 pb-6">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-pink-500 shadow-lg mb-2">
                  <Sparkles className="h-8 w-8 text-white" />
                </div>
                <CardTitle className="text-2xl font-black text-gray-800">
                  {historyLoading ? "HidroAlly" : welcome}
                </CardTitle>
                <CardDescription className="text-sm leading-relaxed text-gray-600">
                  To personalize your experience and insights, please tell us a little bit about yourself.
                </CardDescription>
              </CardHeader>

              <CardContent>
                <form onSubmit={handleStep1Submit} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="age" className="font-semibold text-gray-700">Age</Label>
                    <Input
                      id="age"
                      type="number"
                      min="1"
                      max="120"
                      placeholder="Enter your age"
                      value={formData.age}
                      onChange={(e) => setFormData({...formData, age: e.target.value})}
                      className="rounded-xl bg-gray-50/50"
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="biological_sex" className="font-semibold text-gray-700">Biological Sex</Label>
                    <select
                      id="biological_sex"
                      value={formData.biological_sex}
                      onChange={(e) => setFormData({...formData, biological_sex: e.target.value})}
                      className="flex h-10 w-full rounded-xl border border-input bg-gray-50/50 px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      required
                    >
                      <option value="" disabled>Select option</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Intersex">Intersex</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="gender_identity" className="font-semibold text-gray-700">Gender Identity</Label>
                    <select
                      id="gender_identity"
                      value={formData.gender_identity}
                      onChange={(e) => setFormData({...formData, gender_identity: e.target.value})}
                      className="flex h-10 w-full rounded-xl border border-input bg-gray-50/50 px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      required
                    >
                      <option value="" disabled>Select option</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Non-binary">Non-binary</option>
                      <option value="Self-describe">Self-describe</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="diagnosis_type" className="font-semibold text-gray-700">Primary Diagnosis Type</Label>
                    <select
                      id="diagnosis_type"
                      value={formData.diagnosis_type}
                      onChange={(e) => setFormData({...formData, diagnosis_type: e.target.value})}
                      className="flex h-10 w-full rounded-xl border border-input bg-gray-50/50 px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      required
                    >
                      <option value="" disabled>Select option</option>
                      <option value="Primary Focal">Primary Focal</option>
                      <option value="Secondary General">Secondary General</option>
                      <option value="Unsure">Unsure</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="country" className="font-semibold text-gray-700">Country</Label>
                    <Input
                      id="country"
                      type="text"
                      placeholder="e.g. United States"
                      value={formData.country}
                      onChange={(e) => setFormData({...formData, country: e.target.value})}
                      className="rounded-xl bg-gray-50/50"
                      required
                    />
                  </div>

                  <Button
                    type="submit"
                    className="w-full h-12 rounded-xl bg-violet-600 hover:bg-violet-700 text-md font-bold mt-2 shadow-md shadow-violet-200"
                  >
                    Continue
                    <ArrowRight className="ml-2 h-5 w-5" />
                  </Button>
                </form>
              </CardContent>
            </>
          ) : (
            <>
              <CardHeader className="text-center space-y-2 pb-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 text-violet-600 mb-1">
                  🩺
                </div>
                <CardTitle className="text-xl font-bold text-gray-800">
                  Help us understand you better
                </CardTitle>
                <CardDescription className="text-xs text-gray-500">
                  Optional clinical profile (30 seconds). Sharpen your pattern analysis.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <ClinicalProfileFields value={formData} disabled={isSaving}
                  onChange={answers => setFormData(prev => ({ ...prev, ...answers }))} />

                <div className="pt-3 space-y-2">
                  <Button
                    type="button"
                    onClick={() => handleCompleteAll(false)}
                    disabled={isSaving}
                    className="w-full h-11 rounded-xl bg-violet-600 hover:bg-violet-700 text-sm font-bold shadow-md shadow-violet-200"
                  >
                    {isSaving ? "Saving..." : "Save & Complete Setup"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => handleCompleteAll(true)}
                    disabled={isSaving}
                    className="w-full h-10 rounded-xl text-xs font-semibold text-gray-500 hover:text-gray-800"
                  >
                    Skip for now
                  </Button>
                </div>
              </CardContent>
            </>
          )}
        </Card>
      </div>
    </AppLayout>
  );
};

export default MandatoryOnboarding;
