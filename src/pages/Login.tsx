
import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import AppLayout from "@/components/layout/AppLayout";
import { useToast } from "@/hooks/use-toast";
import { useGoogleAuth } from "@/hooks/useGoogleAuth";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Chrome, Mail, ShieldCheck } from "lucide-react";
import Captcha from "@/components/ui/captcha";
import { resolvePostLoginRoute } from "@/utils/onboardingStatus";

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [captchaVerified, setCaptchaVerified] = useState(false);
  const [mfaStep, setMfaStep] = useState(false);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaVerifying, setMfaVerifying] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { signInWithGoogle, isLoading: googleLoading } = useGoogleAuth();
  const { user, mfaRequired, refreshMfaStatus, signOut } = useAuth();

  // Enter MFA step if an active session still needs aal2 verification (e.g. OAuth or page reload)
  useEffect(() => {
    if (!mfaRequired) return;
    setMfaStep(true);
    let active = true;
    supabase.auth.mfa.listFactors().then(({ data }) => {
      if (!active) return;
      const totpFactor = data?.totp.find((factor) => factor.status === "verified");
      if (totpFactor) {
        setMfaFactorId(totpFactor.id);
      }
    }).catch((err) => {
      console.error("Failed to load MFA factors:", err);
    });
    return () => {
      active = false;
    };
  }, [mfaRequired]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!captchaVerified) {
      toast({
        title: "Verification required",
        description: "Please complete the captcha verification.",
        variant: "destructive",
      });
      return;
    }
    
    setIsLoading(true);
    
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        toast({
          title: "Login failed",
          description: error.message,
          variant: "destructive",
        });
      } else {
        const needsMfa = await refreshMfaStatus();
        if (needsMfa) {
          const { data: factorsData } = await supabase.auth.mfa.listFactors();
          const totpFactor = factorsData?.totp.find((factor) => factor.status === "verified");
          if (totpFactor) {
            setMfaFactorId(totpFactor.id);
          }
          setMfaCode("");
          setMfaStep(true);
          return;
        }

        const route = await resolvePostLoginRoute(data.user);
        if (route === "/home") {
          toast({
            title: "Login successful",
            description: "Welcome back to HidroAlly!",
          });
        }
        navigate(route, { replace: true });
      }
    } catch (error) {
      toast({
        title: "Login failed",
        description: "An unexpected error occurred. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = mfaCode.replace(/\D/g, "").slice(0, 6);
    if (cleaned.length !== 6) {
      toast({
        title: "Invalid code",
        description: "Please enter the 6-digit code from your authenticator app.",
        variant: "destructive",
      });
      return;
    }

    setMfaVerifying(true);
    try {
      let factorId = mfaFactorId;
      if (!factorId) {
        const { data: factorsData, error: factorsError } = await supabase.auth.mfa.listFactors();
        if (factorsError) throw factorsError;
        const totpFactor = factorsData?.totp.find((factor) => factor.status === "verified");
        if (!totpFactor) {
          throw new Error("No verified authenticator app found for this account.");
        }
        factorId = totpFactor.id;
        setMfaFactorId(factorId);
      }

      const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId,
      });
      if (challengeError) throw challengeError;

      const { data: verifyData, error: verifyError } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challengeData.id,
        code: cleaned,
      });
      if (verifyError) throw verifyError;

      await refreshMfaStatus();
      const verifiedUser = verifyData?.user ?? user;
      const route = verifiedUser ? await resolvePostLoginRoute(verifiedUser) : "/home";
      if (route === "/home") {
        toast({
          title: "Login successful",
          description: "Welcome back to HidroAlly!",
        });
      }
      navigate(route, { replace: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Invalid code. Please try again.";
      toast({
        title: "Verification failed",
        description: message,
        variant: "destructive",
      });
      setMfaCode("");
    } finally {
      setMfaVerifying(false);
    }
  };

  const handleCancelMfa = async () => {
    setMfaStep(false);
    setMfaCode("");
    setMfaFactorId(null);
    await signOut();
  };

  if (mfaStep || mfaRequired) {
    return (
      <AppLayout isAuthenticated={false}>
        <div className="flex justify-center items-center min-h-[100dvh] w-full auth-lilac-page px-4 py-10">
          <Card className="w-full max-w-md auth-lilac-card border shadow-2xl rounded-3xl relative pb-6">
            <CardHeader className="space-y-2 text-center pt-8">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--auth-card)] border border-[var(--auth-edge)] shadow-sm">
                <ShieldCheck className="h-7 w-7 text-[var(--auth-ink)]" />
              </div>
              <CardTitle className="text-2xl font-bold text-[var(--auth-ink)]">
                Two-Factor Verification
              </CardTitle>
              <CardDescription>
                Enter the 6-digit code from your authenticator app to finish signing in.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleVerifyMfa} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="mfa-code">6-digit verification code</Label>
                  <Input
                    id="mfa-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="000000"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    maxLength={6}
                    autoFocus
                    required
                    className="text-center text-2xl tracking-[0.4em] h-14 font-mono"
                  />
                </div>
                <Button
                  type="submit"
                  className="w-full bg-[var(--auth-action)] text-[var(--auth-action-ink)] hover:bg-[var(--auth-action-hover)] font-bold h-14 rounded-lg text-base"
                  disabled={mfaVerifying || mfaCode.length !== 6}
                >
                  {mfaVerifying ? "Verifying..." : "Verify & Continue"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCancelMfa}
                  disabled={mfaVerifying}
                  className="w-full h-12 rounded-lg"
                >
                  Back to login
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout isAuthenticated={false}>
      <div className="flex justify-center items-center min-h-[100dvh] w-full auth-lilac-page px-4 py-10">
        <Card className="w-full max-w-md auth-lilac-card border shadow-2xl rounded-3xl relative pb-6">
          <CardHeader className="space-y-2 text-center pt-8">
            <img src="/sweatsmart-logo.png" alt="HidroAlly" className="w-14 h-14 mx-auto object-contain" />
            <CardTitle className="text-2xl font-bold text-[var(--auth-ink)]">Welcome back to HidroAlly</CardTitle>
            <CardDescription>
              Enter your credentials to access your account
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            
              <div className="space-y-3">
                <Button
                  className="w-full bg-[var(--auth-card)] text-[var(--auth-ink)] border border-[var(--auth-edge)] hover:bg-[var(--auth-page)] h-14 rounded-lg flex justify-center items-center font-semibold"
                  onClick={signInWithGoogle}
                  disabled={googleLoading}
                >
                  <Chrome className="mr-2 h-5 w-5" />
                  {googleLoading ? "Connecting..." : "Continue with Google"}
                </Button>

                <Button
                  className="w-full bg-[var(--auth-action)] text-[var(--auth-action-ink)] hover:bg-[var(--auth-action-hover)] h-14 rounded-lg flex justify-center items-center font-semibold"
                  onClick={(e) => { e.preventDefault(); document.getElementById("email")?.focus(); }}
                >
                  <Mail className="mr-2 h-5 w-5" />
                  Continue with email
                </Button>
              </div>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <Separator className="w-full" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-[var(--auth-card)] rounded-full px-3 text-muted-foreground">
                  Or continue with email
                </span>
              </div>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  <Link
                    to="/forgot-password"
                    className="text-sm text-primary hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <PasswordInput
                  id="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              
              <Captcha onVerify={setCaptchaVerified} />
              
              <Button 
                type="submit" 
                className="w-full bg-[var(--auth-action)] text-[var(--auth-action-ink)] hover:bg-[var(--auth-action-hover)] font-bold h-14 rounded-lg text-base"
                disabled={isLoading || !captchaVerified}
              >
                {isLoading ? "Logging in..." : "Login"}
              </Button>
            </form>
          </CardContent>
          <CardFooter className="flex flex-col space-y-4 mt-auto">
            <div className="text-center text-sm w-full">
              Don't have an account?{" "}
              <Link to="/register" className="text-primary hover:underline font-semibold">
                Sign up
              </Link>
            </div>
            <div className="text-center text-xs text-muted-foreground pt-4 border-t w-full">
              BY LOGGING IN, YOU AGREE TO OUR{" "}
              <Link to="/terms" className="underline hover:text-primary transition-colors">
                TERMS OF SERVICE
              </Link>{" "}
              AND{" "}
              <Link to="/privacy" className="underline hover:text-primary transition-colors">
                PRIVACY POLICY
              </Link>
            </div>
          </CardFooter>
        </Card>
      </div>
    </AppLayout>
  );
};

export default Login;
